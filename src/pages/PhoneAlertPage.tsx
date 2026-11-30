import { useCallback, useEffect, useRef, useState } from 'react'
import { Phone, PhoneOff, ShieldAlert, Volume2, Wifi, WifiOff, CheckCircle2, AlertTriangle } from 'lucide-react'

interface IncomingCall {
    clip_id: string
    video_id: string
    camera_name: string
    stage: string
    score: number
    caption: string
    snapshot_path?: string
    timestamp: string
}

function toWsBase(raw: string): string {
    const clean = raw.trim().replace(/\/+$/, '')
    if (clean.startsWith('https://')) return 'wss://' + clean.slice(8)
    if (clean.startsWith('http://')) return 'ws://' + clean.slice(7)
    if (clean.startsWith('wss://') || clean.startsWith('ws://')) return clean
    return `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${clean}`
}

function toHttpBase(raw: string): string {
    const clean = raw.trim().replace(/\/+$/, '')
    if (clean.startsWith('wss://')) return 'https://' + clean.slice(6)
    if (clean.startsWith('ws://')) return 'http://' + clean.slice(5)
    if (clean.startsWith('https://') || clean.startsWith('http://')) return clean
    return `${window.location.protocol}//${clean}`
}

export default function PhoneAlertPage() {
    const params = new URLSearchParams(window.location.search)
    const defaultUrl = params.get('backend') || localStorage.getItem('safenest_phone_backend') || window.location.origin

    const [serverUrl, setServerUrl] = useState(defaultUrl)
    const [deviceName, setDeviceName] = useState(
        () => localStorage.getItem('safenest_phone_name') || 'Mobile Browser Guard'
    )
    const [deviceId] = useState(() => {
        const existing = localStorage.getItem('safenest_phone_id')
        if (existing) return existing
        const id = `web_${Math.random().toString(36).slice(2, 10)}`
        localStorage.setItem('safenest_phone_id', id)
        return id
    })

    const [armed, setArmed] = useState(false)
    const [connected, setConnected] = useState(false)
    const [wakeLocked, setWakeLocked] = useState(false)
    const [callState, setCallState] = useState<'idle' | 'ringing' | 'connected'>('idle')
    const [activeCall, setActiveCall] = useState<IncomingCall | null>(null)
    const [logs, setLogs] = useState<string[]>([])

    const wsRef = useRef<WebSocket | null>(null)
    const reconnectTimerRef = useRef<number | null>(null)
    const pingTimerRef = useRef<number | null>(null)
    const audioCtxRef = useRef<AudioContext | null>(null)
    const ringIntervalRef = useRef<number | null>(null)
    const wakeLockRef = useRef<WakeLockSentinel | null>(null)
    const shouldStayArmedRef = useRef(false)

    const addLog = useCallback((msg: string) => {
        const ts = new Date().toLocaleTimeString()
        setLogs(prev => [`[${ts}] ${msg}`, ...prev].slice(0, 20))
    }, [])

    const stopRingtone = useCallback(() => {
        if (ringIntervalRef.current != null) {
            window.clearInterval(ringIntervalRef.current)
            ringIntervalRef.current = null
        }
        try { navigator.vibrate?.(0) } catch { /* ignore */ }
    }, [])

    const playRingBurst = useCallback(() => {
        const ctx = audioCtxRef.current
        if (!ctx) return
        if (ctx.state === 'suspended') {
            ctx.resume().catch(() => {})
        }
        const now = ctx.currentTime
        const gain = ctx.createGain()
        gain.gain.setValueAtTime(0.001, now)
        gain.gain.exponentialRampToValueAtTime(0.35, now + 0.05)
        gain.gain.setValueAtTime(0.35, now + 1.0)
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.15)
        gain.connect(ctx.destination)

        const osc1 = ctx.createOscillator()
        const osc2 = ctx.createOscillator()
        osc1.type = 'sine'
        osc2.type = 'sine'
        osc1.frequency.setValueAtTime(440, now)
        osc2.frequency.setValueAtTime(480, now)
        osc1.connect(gain)
        osc2.connect(gain)
        osc1.start(now)
        osc2.start(now)
        osc1.stop(now + 1.2)
        osc2.stop(now + 1.2)

        try { navigator.vibrate?.([500, 250, 500]) } catch { /* ignore */ }
    }, [])

    const startRinging = useCallback((call: IncomingCall) => {
        stopRingtone()
        setActiveCall(call)
        setCallState('ringing')
        addLog(`INCOMING CALL: ${call.camera_name} [${call.stage} ${Math.round(call.score * 100)}%]`)
        playRingBurst()
        ringIntervalRef.current = window.setInterval(playRingBurst, 2600)
    }, [addLog, playRingBurst, stopRingtone])

    const speakBriefing = useCallback((call: IncomingCall) => {
        try {
            window.speechSynthesis?.cancel()
            const cleanMsg = String(call.caption || 'Critical security alert detected.')
                .replace(/\[\d+(?:\.\d+)?s\s*[–-]\s*\d+(?:\.\d+)?s\]\s*/gi, '')
                .replace(/\(margin=[^)]+\)/gi, '')
                .replace(/Classification:\s*/gi, '')
                .replace(/_/g, ' ')
                .trim()
            const text = `SafeNest security alert on ${call.camera_name}. ${call.stage} priority. ${cleanMsg}`
            window.setTimeout(() => {
                try {
                    const utter = new SpeechSynthesisUtterance(text)
                    utter.rate = 0.98
                    utter.pitch = 1.0
                    utter.volume = 1.0
                    const voices = window.speechSynthesis?.getVoices() || []
                    const eng = voices.find(v => /en/i.test(v.lang))
                    if (eng) utter.voice = eng
                    window.speechSynthesis?.speak(utter)
                } catch { /* ignore */ }
            }, 150)
        } catch { /* ignore */ }
    }, [])

    const sendCallResponse = useCallback(async (action: 'accepted' | 'declined' | 'false_alarm') => {
        if (!activeCall) return
        stopRingtone()
        try { window.speechSynthesis?.cancel() } catch { /* ignore */ }

        const payload = {
            type: 'response',
            clip_id: activeCall.clip_id,
            video_id: activeCall.video_id,
            action,
            device_id: deviceId,
            caption: activeCall.caption,
            stage: activeCall.stage,
            score: activeCall.score,
        }

        let sentViaWs = false
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify(payload))
            sentViaWs = true
        }
        if (!sentViaWs) {
            try {
                await fetch(`${toHttpBase(serverUrl)}/api/alerts/${encodeURIComponent(activeCall.clip_id)}/respond`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                })
            } catch { /* ignore */ }
        }

        addLog(`Responded '${action}' for ${activeCall.clip_id}`)
        setCallState('idle')
        setActiveCall(null)
    }, [activeCall, addLog, deviceId, serverUrl, stopRingtone])

    const disconnect = useCallback(() => {
        shouldStayArmedRef.current = false
        setArmed(false)
        setConnected(false)
        stopRingtone()
        if (reconnectTimerRef.current != null) {
            window.clearTimeout(reconnectTimerRef.current)
            reconnectTimerRef.current = null
        }
        if (pingTimerRef.current != null) {
            window.clearInterval(pingTimerRef.current)
            pingTimerRef.current = null
        }
        if (wsRef.current) {
            wsRef.current.close()
            wsRef.current = null
        }
        try {
            wakeLockRef.current?.release()
            wakeLockRef.current = null
            setWakeLocked(false)
        } catch { /* ignore */ }
        addLog('Disarmed device')
    }, [addLog, stopRingtone])

    const connectWs = useCallback((url: string, devName: string) => {
        if (!shouldStayArmedRef.current) return
        const wsBase = toWsBase(url)
        const fullUrl = `${wsBase}/ws/device/alerts?device_id=${encodeURIComponent(deviceId)}&device_name=${encodeURIComponent(devName)}&platform=mobile-web`

        try {
            wsRef.current?.close()
            const ws = new WebSocket(fullUrl)
            wsRef.current = ws

            ws.onopen = () => {
                setConnected(true)
                addLog(`Connected to ${wsBase}`)
                if (pingTimerRef.current != null) window.clearInterval(pingTimerRef.current)
                pingTimerRef.current = window.setInterval(() => {
                    if (ws.readyState === WebSocket.OPEN) {
                        ws.send(JSON.stringify({ type: 'ping' }))
                    }
                }, 20000)
            }

            ws.onmessage = (ev) => {
                try {
                    const data = JSON.parse(ev.data)
                    if (data.type === 'incoming_call') {
                        startRinging({
                            clip_id: data.clip_id || `alert_${Date.now()}`,
                            video_id: data.video_id || 'webcam',
                            camera_name: data.camera_name || 'Laptop Webcam',
                            stage: data.stage || 'Stage C',
                            score: Number(data.score ?? 0.9),
                            caption: data.caption || 'Critical security alert detected.',
                            snapshot_path: data.snapshot_path,
                            timestamp: data.timestamp || new Date().toISOString(),
                        })
                    }
                } catch { /* ignore */ }
            }

            ws.onclose = () => {
                setConnected(false)
                if (pingTimerRef.current != null) {
                    window.clearInterval(pingTimerRef.current)
                    pingTimerRef.current = null
                }
                if (shouldStayArmedRef.current) {
                    reconnectTimerRef.current = window.setTimeout(() => connectWs(url, devName), 3500)
                }
            }

            ws.onerror = () => {
                setConnected(false)
            }
        } catch {
            if (shouldStayArmedRef.current) {
                reconnectTimerRef.current = window.setTimeout(() => connectWs(url, devName), 3500)
            }
        }
    }, [addLog, deviceId, startRinging])

    const armPhone = async () => {
        localStorage.setItem('safenest_phone_backend', serverUrl)
        localStorage.setItem('safenest_phone_name', deviceName)

        // Unlock Web Audio + SpeechSynthesis on user gesture
        try {
            const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
            if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx()
            await audioCtxRef.current.resume()
        } catch { /* ignore */ }
        try {
            if (window.speechSynthesis) {
                window.speechSynthesis.getVoices()
                const u = new SpeechSynthesisUtterance(' ')
                u.volume = 0
                window.speechSynthesis.speak(u)
            }
        } catch { /* ignore */ }

        // Keep screen awake during demo if browser supports Wake Lock
        try {
            if ('wakeLock' in navigator) {
                wakeLockRef.current = await navigator.wakeLock.request('screen')
                setWakeLocked(true)
            }
        } catch {
            setWakeLocked(false)
        }

        shouldStayArmedRef.current = true
        setArmed(true)
        connectWs(serverUrl, deviceName)
    }

    useEffect(() => {
        return () => disconnect()
    }, [disconnect])

    const triggerLocalTest = async () => {
        try {
            const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
            if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx()
            await audioCtxRef.current.resume()
        } catch { /* ignore */ }

        try {
            if (window.speechSynthesis) {
                window.speechSynthesis.getVoices()
                const u = new SpeechSynthesisUtterance(' ')
                u.volume = 0
                window.speechSynthesis.speak(u)
            }
        } catch { /* ignore */ }

        startRinging({
            clip_id: `alert_preview_${Date.now()}`,
            video_id: 'live_feed',
            camera_name: 'Main Entrance Camera',
            stage: 'Stage C',
            score: 0.94,
            snapshot_path: '/api/videos/live_feed/frame',
            caption: 'Unauthorized masked individual detected near the monitored entrance. Immediate verification required.',
            timestamp: new Date().toISOString(),
        })
    }

    // Full-Screen Incoming / Connected Call UI
    if (callState !== 'idle' && activeCall) {
        const snapshotUrl = activeCall.snapshot_path
            ? `${toHttpBase(serverUrl)}${activeCall.snapshot_path}`
            : null

        return (
            <div className="min-h-screen bg-slate-950 text-white flex flex-col justify-between p-6 sm:p-8 select-none">
                <div className="text-center space-y-3 pt-6">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-500/20 border border-red-500/40 text-red-300 text-xs font-bold tracking-widest uppercase">
                        <span className={`w-2 h-2 rounded-full ${callState === 'ringing' ? 'bg-red-500 animate-ping' : 'bg-emerald-400'}`} />
                        {callState === 'ringing' ? 'Incoming Security Call' : 'Connected · AI Voice Briefing'}
                    </div>
                    <h1 className="text-3xl font-bold tracking-tight">SafeNest AI Dispatch</h1>
                    <p className="text-sm font-semibold text-blue-300">
                        {activeCall.camera_name} · {activeCall.stage} ({Math.round(activeCall.score * 100)}%)
                    </p>
                </div>

                <div className="my-6 max-w-md w-full mx-auto space-y-4">
                    {snapshotUrl && (
                        <img
                            src={snapshotUrl}
                            alt="Incident snapshot"
                            onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none' }}
                            className="w-full max-h-56 object-cover rounded-2xl border border-slate-800 shadow-lg"
                        />
                    )}
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 text-sm text-slate-200 leading-relaxed">
                        {activeCall.caption}
                    </div>
                </div>

                <div className="max-w-md w-full mx-auto pb-6">
                    {callState === 'ringing' ? (
                        <div className="grid grid-cols-2 gap-4">
                            <button
                                onClick={() => sendCallResponse('declined')}
                                className="cursor-pointer py-4 rounded-2xl bg-red-600 hover:bg-red-700 font-bold text-base flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-all"
                            >
                                <PhoneOff className="w-5 h-5" />
                                <span>Decline</span>
                            </button>
                            <button
                                onClick={() => {
                                    stopRingtone()
                                    setCallState('connected')
                                    speakBriefing(activeCall)
                                }}
                                className="cursor-pointer py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 font-bold text-base flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-all"
                            >
                                <Phone className="w-5 h-5" />
                                <span>Answer</span>
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            <button
                                onClick={() => sendCallResponse('accepted')}
                                className="cursor-pointer w-full py-4 rounded-2xl bg-blue-600 hover:bg-blue-700 font-bold text-sm flex items-center justify-center gap-2"
                            >
                                <CheckCircle2 className="w-4 h-4" />
                                <span>Acknowledge & End Call</span>
                            </button>
                            <div className="grid grid-cols-2 gap-3">
                                <button
                                    onClick={() => speakBriefing(activeCall)}
                                    className="cursor-pointer py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5"
                                >
                                    <Volume2 className="w-4 h-4" />
                                    <span>Replay Voice</span>
                                </button>
                                <button
                                    onClick={() => sendCallResponse('false_alarm')}
                                    className="cursor-pointer py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 text-amber-300"
                                >
                                    <AlertTriangle className="w-4 h-4" />
                                    <span>False Alarm</span>
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        )
    }

    // Idle / Setup UI
    return (
        <div className="min-h-screen bg-slate-50 text-slate-900 p-4 sm:p-6 flex flex-col items-center">
            <div className="w-full max-w-md space-y-5 pt-4">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-sm">
                        <ShieldAlert className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-lg font-bold text-slate-900">SafeNest Phone Call Receiver</h1>
                        <p className="text-xs text-slate-500">Zero-install browser alert ring &amp; AI voice caller</p>
                    </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Connection</span>
                        <span className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full ${
                            connected
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : armed
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : 'bg-slate-100 text-slate-600 border border-slate-200'
                        }`}>
                            {connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                            {connected ? 'Armed & Connected' : armed ? 'Connecting...' : 'Disarmed'}
                        </span>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Backend / Tunnel URL</label>
                        <input
                            type="url"
                            value={serverUrl}
                            disabled={armed}
                            onChange={e => setServerUrl(e.target.value)}
                            placeholder="https://xxxx.trycloudflare.com"
                            className="w-full text-sm border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:border-blue-500 disabled:bg-slate-50"
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Device Label</label>
                        <input
                            type="text"
                            value={deviceName}
                            disabled={armed}
                            onChange={e => setDeviceName(e.target.value)}
                            className="w-full text-sm border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:border-blue-500 disabled:bg-slate-50"
                        />
                    </div>

                    {!armed ? (
                        <button
                            onClick={armPhone}
                            className="cursor-pointer w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm shadow-xs transition-all active:scale-95"
                        >
                            Arm Phone &amp; Unlock Ringtone
                        </button>
                    ) : (
                        <button
                            onClick={disconnect}
                            className="cursor-pointer w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-semibold text-sm transition-all"
                        >
                            Disarm Device
                        </button>
                    )}

                    <button
                        onClick={triggerLocalTest}
                        className="cursor-pointer w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium text-xs transition-all"
                    >
                        Preview Incoming Call &amp; Voice
                    </button>

                    {armed && (
                        <p className="text-[11px] text-slate-500 text-center">
                            {wakeLocked
                                ? 'Screen Wake Lock active — keep this tab visible during demo.'
                                : 'Keep this browser tab open so incoming calls ring immediately.'}
                        </p>
                    )}
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
                    <p className="text-xs font-bold text-slate-700 mb-2">Activity Log</p>
                    {logs.length === 0 ? (
                        <p className="text-xs text-slate-400">Tap &ldquo;Arm Phone&rdquo; to connect to SafeNest.</p>
                    ) : (
                        <div className="space-y-1 font-mono text-[11px] text-slate-600 max-h-40 overflow-y-auto">
                            {logs.map((l, i) => <div key={i}>{l}</div>)}
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}
