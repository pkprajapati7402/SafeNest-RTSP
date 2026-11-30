import { useEffect, useRef, useState, useCallback } from 'react'
import { X, Video, Square, PhoneCall, ShieldAlert, Cpu, Sparkles, Loader2, CheckCircle2 } from 'lucide-react'
import { api, type EventData, type MobileDeviceInfo, type SystemModelsStatus } from '../api'

interface LiveBox {
    x1: number
    y1: number
    x2: number
    y2: number
    label: string
    conf: number
    track_id: number | null
    high_risk?: boolean
    masked_intruder?: boolean
}

interface LiveWebcamModalProps {
    onClose: () => void
    onSessionDone: (sessionId?: string) => void
}

export default function LiveWebcamModal({ onClose, onSessionDone }: LiveWebcamModalProps) {
    const videoRef = useRef<HTMLVideoElement>(null)
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const captureCanvasRef = useRef<HTMLCanvasElement>(null)
    const wsRef = useRef<WebSocket | null>(null)
    const streamRef = useRef<MediaStream | null>(null)
    const intervalRef = useRef<number | null>(null)

    const [sessionId, setSessionId] = useState(() => `webcam_${Date.now()}`)
    const sessionIdRef = useRef(sessionId)
    const [cameraName, setCameraName] = useState('Laptop Webcam')
    const [running, setRunning] = useState(false)
    const [stopping, setStopping] = useState(false)
    const [error, setError] = useState('')
    const [confThreshold, setConfThreshold] = useState(0.25)

    const [peopleCount, setPeopleCount] = useState(0)
    const [vehicleCount, setVehicleCount] = useState(0)
    const [contactScore, setContactScore] = useState(0)
    const [motionScore, setMotionScore] = useState(0)
    const [elapsedS, setElapsedS] = useState(0)
    const [totalEvents, setTotalEvents] = useState(0)
    const [totalAlerts, setTotalAlerts] = useState(0)
    const [windowBusy, setWindowBusy] = useState(false)
    const [maskedIntruderLive, setMaskedIntruderLive] = useState(false)
    const [instantAlertBanner, setInstantAlertBanner] = useState<string | null>(null)

    const [liveEvents, setLiveEvents] = useState<EventData[]>([])
    const [mobileDevices, setMobileDevices] = useState<MobileDeviceInfo[]>([])
    const [sysStatus, setSysStatus] = useState<SystemModelsStatus | null>(null)
    const [testCallMsg, setTestCallMsg] = useState('')
    const [callNotification, setCallNotification] = useState<string | null>(null)

    const refreshStatus = useCallback(() => {
        api.mobileDevices().then(d => setMobileDevices(d.connected || [])).catch(() => {})
        api.systemModels().then(setSysStatus).catch(() => {})
    }, [])

    useEffect(() => {
        refreshStatus()
        const t = window.setInterval(refreshStatus, 5000)

        const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
        const dashWs = new WebSocket(`${wsProto}//${window.location.host}/ws/dashboard/alerts`)
        dashWs.onmessage = (e) => {
            try {
                const msg = JSON.parse(e.data)
                if (msg.type === 'mobile_device_status') {
                    setMobileDevices(msg.devices || [])
                } else if (msg.type === 'mobile_call_response') {
                    setCallNotification(`Phone responded: ${String(msg.action).toUpperCase()} (${msg.clip_id})`)
                    setTimeout(() => setCallNotification(null), 6000)
                } else if (msg.type === 'call_dispatch_status') {
                    setTestCallMsg(msg.message || '')
                    if (msg.delivered) {
                        setCallNotification(msg.message)
                        setTimeout(() => setCallNotification(null), 6000)
                    }
                }
            } catch { /* ignore */ }
        }

        return () => {
            window.clearInterval(t)
            dashWs.close()
        }
    }, [refreshStatus])

    const drawBoxes = useCallback((boxes: LiveBox[]) => {
        const overlay = canvasRef.current
        const video = videoRef.current
        if (!overlay || !video) return

        const w = video.clientWidth || 640
        const h = video.clientHeight || 480
        if (overlay.width !== w || overlay.height !== h) {
            overlay.width = w
            overlay.height = h
        }
        const ctx = overlay.getContext('2d')
        if (!ctx) return
        ctx.clearRect(0, 0, w, h)

        for (const b of boxes) {
            const x = b.x1 * w
            const y = b.y1 * h
            const bw = (b.x2 - b.x1) * w
            const bh = (b.y2 - b.y1) * h
            const isThreat = Boolean(b.high_risk || b.masked_intruder)
            const color = isThreat ? '#EF4444' : b.label === 'person' ? '#2563EB' : '#10B981'

            ctx.strokeStyle = color
            ctx.lineWidth = isThreat ? 3.5 : 2.5
            ctx.strokeRect(x, y, bw, bh)

            const displayLabel = b.masked_intruder ? 'MASKED INTRUDER' : b.label
            const tag = `${displayLabel}${b.track_id != null ? ` #${b.track_id}` : ''} ${Math.round(b.conf * 100)}%`
            ctx.font = 'bold 11px ui-monospace, monospace'
            const tw = ctx.measureText(tag).width + 10
            ctx.fillStyle = color
            ctx.fillRect(x, Math.max(0, y - 20), tw, 20)
            ctx.fillStyle = '#FFFFFF'
            ctx.fillText(tag, x + 5, Math.max(14, y - 6))
        }
    }, [])

    const cleanupMedia = useCallback(() => {
        if (intervalRef.current != null) {
            window.clearInterval(intervalRef.current)
            intervalRef.current = null
        }
        if (wsRef.current) {
            try {
                if (wsRef.current.readyState === WebSocket.OPEN) {
                    wsRef.current.send(JSON.stringify({ type: 'stop' }))
                }
                wsRef.current.close()
            } catch { /* ignore */ }
            wsRef.current = null
        }
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(t => t.stop())
            streamRef.current = null
        }
    }, [])

    useEffect(() => {
        return () => cleanupMedia()
    }, [cleanupMedia])

    const startStream = async () => {
        setError('')
        cleanupMedia()
        const sid = `webcam_${Date.now()}`
        sessionIdRef.current = sid
        setSessionId(sid)
        try {
            const media = await navigator.mediaDevices.getUserMedia({
                video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
                audio: false,
            })
            streamRef.current = media
            if (videoRef.current) {
                videoRef.current.srcObject = media
                await videoRef.current.play()
            }

            const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
            const url = `${wsProto}//${window.location.host}/ws/webcam/${sid}?camera_name=${encodeURIComponent(cameraName)}&conf=${confThreshold}`
            const ws = new WebSocket(url)
            wsRef.current = ws

            ws.onopen = () => {
                setRunning(true)
                const cap = captureCanvasRef.current || document.createElement('canvas')
                captureCanvasRef.current = cap
                cap.width = 640
                cap.height = 480
                const ctx = cap.getContext('2d')

                intervalRef.current = window.setInterval(() => {
                    if (!videoRef.current || !ctx || ws.readyState !== WebSocket.OPEN) return
                    if (videoRef.current.readyState < 2) return
                    ctx.drawImage(videoRef.current, 0, 0, cap.width, cap.height)
                    cap.toBlob((blob) => {
                        if (blob && ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 512_000) {
                            ws.send(blob)
                        }
                    }, 'image/jpeg', 0.72)
                }, 170) // ~6 FPS
            }

            ws.onmessage = (ev) => {
                try {
                    const data = JSON.parse(ev.data)
                    if (data.type === 'detections') {
                        setPeopleCount(data.people_count ?? 0)
                        setVehicleCount(data.vehicle_count ?? 0)
                        setContactScore(data.contact_score ?? 0)
                        setMotionScore(data.motion ?? 0)
                        setElapsedS(data.elapsed_s ?? 0)
                        setTotalEvents(data.total_events ?? 0)
                        setTotalAlerts(data.total_alerts ?? 0)
                        setWindowBusy(Boolean(data.window_analyzing))
                        setMaskedIntruderLive(Boolean(data.masked_intruder))
                        drawBoxes(data.boxes || [])
                    } else if (data.type === 'window_event' && data.event) {
                        setLiveEvents(prev => [data.event, ...prev].slice(0, 25))
                        setTotalEvents(data.total_events ?? 0)
                        setTotalAlerts(data.total_alerts ?? 0)
                        if (data.instant || data.event?.alert?.stage === 'C') {
                            setInstantAlertBanner(`CRITICAL: ${data.event.event?.label || 'Threat'} detected — Auto-calling phone!`)
                            setTimeout(() => setInstantAlertBanner(null), 8000)
                        }
                        refreshStatus()
                    }
                } catch { /* ignore */ }
            }

            ws.onerror = () => {
                setError('WebSocket connection to backend failed. Ensure FastAPI is running.')
            }
            ws.onclose = () => {
                setRunning(false)
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to access laptop webcam')
            cleanupMedia()
        }
    }

    const stopStream = async (summarize: boolean) => {
        setStopping(true)
        cleanupMedia()
        setRunning(false)
        const sid = sessionIdRef.current
        try {
            await api.stopWebcamSession(sid, summarize)
        } catch { /* ignore */ }
        setStopping(false)
        onSessionDone(totalEvents > 0 ? sid : undefined)
    }

    const handleTestCall = async () => {
        setTestCallMsg('Dispatching alert call to connected phone(s)...')
        const latestAlert = liveEvents.find(e => e.alert?.stage && e.alert.stage !== 'none') || liveEvents[0]
        try {
            const res = await api.mobileTestCall({
                camera_name: cameraName,
                stage: latestAlert?.alert?.stage && latestAlert.alert.stage !== 'none'
                    ? `Stage ${latestAlert.alert.stage}`
                    : 'Stage C',
                score: latestAlert?.alert?.score || 0.92,
                caption: latestAlert?.caption
                    || `Critical security alert: unauthorized masked individual detected on ${cameraName}. Immediate verification required.`,
                video_id: latestAlert ? sessionIdRef.current : undefined,
                clip_id: latestAlert?.clip_id,
            })
            setTestCallMsg(res.message)
        } catch (e) {
            setTestCallMsg(e instanceof Error ? e.message : 'Call dispatch failed')
        }
    }

    const phoneWebUrl = `${window.location.origin}/phone-alert`

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 animate-fade-in">
            <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs" onClick={() => !running && onClose()} />
            <div className="relative bg-white rounded-2xl w-full max-w-5xl max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200 flex flex-col">
                {/* Header */}
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 sticky top-0 bg-white z-10">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
                            <Video className="w-5 h-5" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h3 className="text-base font-bold text-slate-900">Live Laptop Webcam Surveillance</h3>
                                {running && (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-red-100 text-red-700">
                                        <span className="w-1.5 h-1.5 rounded-full bg-red-600 animate-pulse" />
                                        LIVE · {elapsedS.toFixed(0)}s
                                    </span>
                                )}
                            </div>
                            <p className="text-xs text-slate-500">
                                Real-time YOLO + ByteTrack + Local Qwen2.5-VL (Gemini reserved for on-demand reports & borderline verification)
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={() => { cleanupMedia(); onClose() }}
                        className="cursor-pointer p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Body */}
                <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-3 gap-5">
                    {/* Left: Video Feed + Controls */}
                    <div className="lg:col-span-2 space-y-4">
                        <div className="relative bg-slate-950 rounded-2xl overflow-hidden aspect-video border border-slate-800 flex items-center justify-center">
                            <video ref={videoRef} muted playsInline className="w-full h-full object-contain" />
                            <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />
                            {!running && (
                                <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-slate-950/80">
                                    <Video className="w-10 h-10 text-blue-400 mb-3" />
                                    <p className="text-sm font-semibold text-white">Ready to stream Laptop Webcam</p>
                                    <p className="text-xs text-slate-400 max-w-sm mt-1">
                                        Runs YOLO + ByteTrack locally on every frame and triggers Qwen/alerts only on active motion windows.
                                    </p>
                                </div>
                            )}
                            {(maskedIntruderLive || instantAlertBanner) && (
                                <div className="absolute top-3 right-3 bg-red-600/95 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-2 shadow-lg animate-pulse">
                                    <ShieldAlert className="w-4 h-4 shrink-0" />
                                    <span>{instantAlertBanner || 'MASKED INTRUDER DETECTED — STAGE C'}</span>
                                </div>
                            )}
                            {windowBusy && (
                                <div className="absolute top-3 left-3 bg-slate-900/80 text-white text-[11px] px-2.5 py-1 rounded-lg flex items-center gap-1.5 border border-slate-700">
                                    <Loader2 className="w-3 h-3 animate-spin text-blue-400" />
                                    <span>Analyzing active window...</span>
                                </div>
                            )}
                        </div>

                        {/* Live Telemetry Strip */}
                        <div className="grid grid-cols-4 gap-2.5">
                            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                                <p className="text-[10px] font-bold uppercase text-slate-400">People / Veh</p>
                                <p className="text-lg font-bold text-slate-900">{peopleCount} / {vehicleCount}</p>
                            </div>
                            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                                <p className="text-[10px] font-bold uppercase text-slate-400">Contact IoU</p>
                                <p className="text-lg font-bold text-slate-900">{contactScore.toFixed(2)}</p>
                            </div>
                            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                                <p className="text-[10px] font-bold uppercase text-slate-400">Motion</p>
                                <p className="text-lg font-bold text-slate-900">{(motionScore * 100).toFixed(1)}%</p>
                            </div>
                            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                                <p className="text-[10px] font-bold uppercase text-slate-400">Alerts / Events</p>
                                <p className="text-lg font-bold text-slate-900">
                                    <span className={totalAlerts > 0 ? 'text-red-600' : ''}>{totalAlerts}</span> / {totalEvents}
                                </p>
                            </div>
                        </div>

                        {/* Stream Controls */}
                        <div className="flex flex-wrap items-center gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                            <input
                                type="text"
                                value={cameraName}
                                disabled={running}
                                onChange={e => setCameraName(e.target.value)}
                                className="flex-1 min-w-[160px] text-xs font-medium bg-white border border-slate-200 rounded-lg px-3 py-2 outline-none focus:border-blue-500 disabled:opacity-60"
                                placeholder="Camera label"
                            />
                            <div className="flex items-center gap-2 text-xs text-slate-600">
                                <span>Conf: {confThreshold}</span>
                                <input
                                    type="range"
                                    min="0.15"
                                    max="0.75"
                                    step="0.05"
                                    disabled={running}
                                    value={confThreshold}
                                    onChange={e => setConfThreshold(parseFloat(e.target.value))}
                                    className="w-20 accent-blue-600"
                                />
                            </div>
                            {!running ? (
                                <button
                                    onClick={startStream}
                                    className="cursor-pointer flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-all"
                                >
                                    <Video className="w-3.5 h-3.5" />
                                    <span>Start Webcam Feed</span>
                                </button>
                            ) : (
                                <div className="flex items-center gap-2">
                                    <button
                                        onClick={() => stopStream(false)}
                                        disabled={stopping}
                                        className="cursor-pointer flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-xl transition-all"
                                    >
                                        <Square className="w-3 h-3" />
                                        <span>Stop</span>
                                    </button>
                                    <button
                                        onClick={() => stopStream(true)}
                                        disabled={stopping || totalEvents === 0}
                                        className="cursor-pointer flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl transition-all"
                                        title="Uses 1 Gemini call to generate final holistic report"
                                    >
                                        <Sparkles className="w-3.5 h-3.5" />
                                        <span>Stop & Summarize</span>
                                    </button>
                                </div>
                            )}
                        </div>

                        {error && (
                            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
                                {error}
                            </div>
                        )}
                    </div>

                    {/* Right: Model Quota + Android Call Receiver + Live Event Feed */}
                    <div className="space-y-4">
                        {/* Model & Gemini Savings Card */}
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                    <Cpu className="w-3.5 h-3.5 text-blue-600" />
                                    Local AI Stack
                                </span>
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-700">
                                    {sysStatus?.models.device.toUpperCase() || 'READY'}
                                </span>
                            </div>
                            <div className="text-[11px] text-slate-600 space-y-1">
                                <p>Detector: <span className="font-mono font-semibold">{sysStatus?.models.yolo_model || 'yolo26m/11m'}</span></p>
                                <p>Local VLM: <span className="font-mono font-semibold">{sysStatus?.models.qwen_status || 'auto'}</span></p>
                                <p>
                                    Gemini Calls Saved:{' '}
                                    <span className="font-bold text-emerald-700">{sysStatus?.gemini_quota.gemini_calls_saved ?? 0}</span>
                                    {' '}· Used: <span className="font-mono">{sysStatus?.gemini_quota.gemini_calls_made ?? 0}</span>
                                </p>
                            </div>
                        </div>

                        {/* Android / Mobile Call Receiver Card */}
                        <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-4 space-y-2.5">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                    <PhoneCall className="w-3.5 h-3.5 text-blue-600" />
                                    Phone Call-Alert Receiver
                                </span>
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                    mobileDevices.length > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'
                                }`}>
                                    {mobileDevices.length} online
                                </span>
                            </div>
                            <p className="text-[11px] text-slate-600 leading-relaxed">
                                Open <span className="font-semibold">/phone-alert</span> on your phone&apos;s browser (or use your Colab <code className="font-mono">trycloudflare.com/phone-alert</code> URL):
                            </p>
                            <code className="block text-[10px] bg-white border border-blue-200 rounded-lg px-2.5 py-1.5 text-slate-700 break-all select-all">
                                {phoneWebUrl}
                            </code>
                            <button
                                onClick={handleTestCall}
                                className="cursor-pointer w-full flex items-center justify-center gap-1.5 px-3 py-2 bg-white hover:bg-blue-50 text-blue-700 border border-blue-300 text-xs font-semibold rounded-lg transition-all"
                            >
                                <PhoneCall className="w-3.5 h-3.5" />
                                <span>Dispatch Security Call</span>
                            </button>
                            {testCallMsg && <p className="text-[11px] text-slate-600">{testCallMsg}</p>}
                            {callNotification && (
                                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                    <span>{callNotification}</span>
                                </div>
                            )}
                        </div>

                        {/* Live Analyzed Windows */}
                        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                            <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
                                Live Window Timeline ({liveEvents.length})
                            </h4>
                            {liveEvents.length === 0 ? (
                                <p className="text-[11px] text-slate-400 py-4 text-center">
                                    Active windows (6s) will appear here as motion/people are detected.
                                </p>
                            ) : (
                                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                                    {liveEvents.map((ev) => {
                                        const st = ev.alert?.stage || 'none'
                                        const isAlert = st !== 'none'
                                        return (
                                            <div
                                                key={ev.clip_id}
                                                className={`p-2.5 rounded-lg border text-xs ${
                                                    st === 'C'
                                                        ? 'bg-red-50 border-red-200'
                                                        : isAlert
                                                        ? 'bg-amber-50 border-amber-200'
                                                        : 'bg-slate-50 border-slate-200'
                                                }`}
                                            >
                                                <div className="flex items-center justify-between font-semibold">
                                                    <span className="text-slate-900 truncate">{ev.event?.label}</span>
                                                    <span className="text-[10px] font-mono text-slate-500">
                                                        {ev.start}s–{ev.end}s {isAlert ? `· ${st}` : ''}
                                                    </span>
                                                </div>
                                                <p className="text-[11px] text-slate-600 mt-1 line-clamp-2">{ev.caption}</p>
                                            </div>
                                        )
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}
