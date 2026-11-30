"""
Standalone zero-install Mobile Web Call-Alert Receiver served directly by FastAPI at / and /phone-alert.
Allows opening https://<colab-tunnel>.trycloudflare.com directly on any phone
without needing Android Studio, APK builds, or a separate frontend tunnel.
"""

PHONE_ALERT_HTML = """<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>SafeNest Security Dispatch</title>
  <style>
    * { box-sizing: border-box; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; }
    body { margin: 0; background: #f8fafc; color: #0f172a; }
    .wrap { max-width: 440px; margin: 0 auto; padding: 20px 16px; }
    .hdr { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
    .logo { width: 44px; height: 44px; border-radius: 14px; background: #2563eb; color: #fff;
            display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 18px; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 16px; margin-bottom: 14px; }
    .row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
    .badge { font-size: 12px; font-weight: 700; padding: 4px 10px; border-radius: 999px; background: #f1f5f9; color: #475569; }
    .badge.ok { background: #dcfce7; color: #15803d; }
    .badge.warn { background: #fef3c7; color: #b45309; }
    label { display: block; font-size: 12px; font-weight: 700; color: #334155; margin-bottom: 4px; }
    input { width: 100%; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 10px; font-size: 14px; margin-bottom: 12px; }
    button { width: 100%; border: 0; border-radius: 12px; padding: 13px; font-size: 14px; font-weight: 700; cursor: pointer; }
    .btn-primary { background: #2563eb; color: #fff; }
    .btn-dark { background: #0f172a; color: #fff; }
    .btn-soft { background: #f1f5f9; color: #1e293b; margin-top: 8px; }
    .log { font-family: ui-monospace, monospace; font-size: 11px; color: #475569; max-height: 150px; overflow-y: auto; line-height: 1.5; }
    /* Fullscreen incoming call overlay */
    .call-screen { position: fixed; inset: 0; background: #020617; color: #fff; display: none;
                   flex-direction: column; justify-content: space-between; padding: 32px 22px; z-index: 99; }
    .call-screen.active { display: flex; }
    .pill { display: inline-block; padding: 5px 12px; border-radius: 999px; font-size: 11px; font-weight: 800;
            letter-spacing: .1em; text-transform: uppercase; background: rgba(239,68,68,.2); color: #fca5a5; border: 1px solid rgba(239,68,68,.4); }
    .caption-box { background: #0f172a; border: 1px solid #1e293b; border-radius: 14px; padding: 16px; font-size: 15px; line-height: 1.5; color: #e2e8f0; }
    .snap { width: 100%; max-height: 210px; object-fit: cover; border-radius: 14px; border: 1px solid #1e293b; margin-bottom: 12px; display: none; }
    .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .btn-red { background: #dc2626; color: #fff; padding: 16px; font-size: 16px; }
    .btn-green { background: #16a34a; color: #fff; padding: 16px; font-size: 16px; }
    .btn-amber { background: #334155; color: #fde68a; margin-top: 8px; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="hdr">
      <div class="logo">SN</div>
      <div>
        <div style="font-weight:800;font-size:17px;">SafeNest Security Receiver</div>
        <div style="font-size:12px;color:#64748b;">Live perimeter call dispatch &amp; AI voice briefing</div>
      </div>
    </div>

    <div class="card">
      <div class="row">
        <span style="font-size:12px;font-weight:700;color:#64748b;text-transform:uppercase;">Status</span>
        <span id="statusBadge" class="badge">Standby</span>
      </div>
      <label>Operator Device Name</label>
      <input id="devName" value="Security Mobile Unit" />
      <button id="armBtn" class="btn-primary">Arm Phone &amp; Enable Voice Alerts</button>
      <button id="testBtn" class="btn-soft">Preview Incoming Call &amp; Voice</button>
      <div id="wakeInfo" style="font-size:11px;color:#64748b;text-align:center;margin-top:8px;"></div>
    </div>

    <div class="card">
      <div style="font-size:12px;font-weight:700;color:#334155;margin-bottom:6px;">Dispatch Log</div>
      <div id="logBox" class="log">Tap "Arm Phone" to connect to SafeNest Dispatch.</div>
    </div>
  </div>

  <div id="callScreen" class="call-screen">
    <div style="text-align:center;padding-top:16px;">
      <span id="callPill" class="pill">Incoming Security Call</span>
      <h1 style="margin:14px 0 6px;font-size:28px;">SafeNest AI Dispatch</h1>
      <div id="callSub" style="color:#93c5fd;font-weight:700;font-size:14px;">Main Entrance Camera · Stage C</div>
    </div>
    <div>
      <img id="snapImg" class="snap" alt="Snapshot" />
      <div id="callCaption" class="caption-box">Critical security alert detected.</div>
    </div>
    <div>
      <div id="ringBtns" class="grid2">
        <button id="declineBtn" class="btn-red">Decline</button>
        <button id="answerBtn" class="btn-green">Answer</button>
      </div>
      <div id="connectedBtns" style="display:none;">
        <button id="ackBtn" class="btn-primary">Acknowledge &amp; End Call</button>
        <button id="replayBtn" class="btn-soft" style="background:#1e293b;color:#fff;">Replay Voice Message</button>
        <button id="falseBtn" class="btn-amber">Mark False Alarm</button>
      </div>
    </div>
  </div>

  <script>
    const devId = localStorage.getItem('sn_web_id') || ('web_' + Math.random().toString(36).slice(2, 10));
    localStorage.setItem('sn_web_id', devId);
    const devNameInput = document.getElementById('devName');
    devNameInput.value = localStorage.getItem('sn_web_name') || 'Security Mobile Unit';

    let ws = null, armed = false, audioCtx = null, ringTimer = null, pingTimer = null, wakeLock = null, activeCall = null;
    const statusBadge = document.getElementById('statusBadge');
    const armBtn = document.getElementById('armBtn');
    const logBox = document.getElementById('logBox');
    const callScreen = document.getElementById('callScreen');
    const snapImg = document.getElementById('snapImg');

    function log(m) {
      const line = '[' + new Date().toLocaleTimeString() + '] ' + m;
      logBox.innerHTML = line + '<br/>' + (logBox.innerHTML.startsWith('Tap ') ? '' : logBox.innerHTML);
    }
    function setBadge(txt, cls) {
      statusBadge.textContent = txt;
      statusBadge.className = 'badge ' + (cls || '');
    }
    async function ensureAudioAndSpeech() {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!audioCtx) audioCtx = new AC();
        if (audioCtx.state === 'suspended') await audioCtx.resume();
      } catch {}
      try {
        if (window.speechSynthesis) {
          window.speechSynthesis.getVoices();
          const u = new SpeechSynthesisUtterance(' ');
          u.volume = 0;
          window.speechSynthesis.speak(u);
        }
      } catch {}
    }
    function ringBurst() {
      if (!audioCtx) return;
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(()=>{});
      const now = audioCtx.currentTime;
      const g = audioCtx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(0.38, now + 0.05);
      g.gain.setValueAtTime(0.38, now + 1.0);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
      g.connect(audioCtx.destination);
      [440, 480].forEach(f => {
        const o = audioCtx.createOscillator();
        o.frequency.setValueAtTime(f, now);
        o.connect(g);
        o.start(now);
        o.stop(now + 1.2);
      });
      if (navigator.vibrate) navigator.vibrate([500, 250, 500]);
    }
    function stopRing() {
      if (ringTimer) { clearInterval(ringTimer); ringTimer = null; }
      if (navigator.vibrate) navigator.vibrate(0);
    }
    function cleanSpeechCaption(raw) {
      return String(raw || 'Critical security alert detected.')
        .replace(/\\[\\d+(?:\\.\\d+)?s\\s*[–-]\\s*\\d+(?:\\.\\d+)?s\\]\\s*/gi, '')
        .replace(/\\(margin=[^)]+\\)/gi, '')
        .replace(/Classification:\\s*/gi, '')
        .replace(/_/g, ' ')
        .trim();
    }
    function speak(call) {
      if (!window.speechSynthesis) return;
      try {
        window.speechSynthesis.cancel();
        const msg = cleanSpeechCaption(call.caption);
        const cam = call.camera_name || 'monitored camera';
        const stg = call.stage || 'Stage C';
        const speech = `SafeNest security alert on ${cam}. ${stg} priority. ${msg}`;
        // Delay 150ms after cancel() so Android Chrome does not drop the newly queued utterance
        setTimeout(() => {
          try {
            const u = new SpeechSynthesisUtterance(speech);
            u.rate = 0.98;
            u.pitch = 1.0;
            u.volume = 1.0;
            const voices = window.speechSynthesis.getVoices();
            const eng = voices.find(v => /en/i.test(v.lang));
            if (eng) u.voice = eng;
            window.speechSynthesis.speak(u);
          } catch {}
        }, 150);
      } catch {}
    }
    function showCall(call) {
      stopRing();
      activeCall = call;
      document.getElementById('callPill').textContent = 'Incoming Security Call';
      document.getElementById('callSub').textContent = `${call.camera_name} · ${call.stage} (${Math.round((call.score || 0.9)*100)}%)`;
      document.getElementById('callCaption').textContent = call.caption || 'Critical incident detected.';
      document.getElementById('ringBtns').style.display = 'grid';
      document.getElementById('connectedBtns').style.display = 'none';
      if (call.snapshot_path) {
        snapImg.src = call.snapshot_path;
        snapImg.style.display = 'block';
        snapImg.onerror = () => { snapImg.style.display = 'none'; };
      } else {
        snapImg.style.display = 'none';
      }
      callScreen.classList.add('active');
      log(`INCOMING CALL: ${call.camera_name} [${call.stage}]`);
      ringBurst();
      ringTimer = setInterval(ringBurst, 2600);
    }
    async function respond(action) {
      stopRing();
      if (window.speechSynthesis) window.speechSynthesis.cancel();
      callScreen.classList.remove('active');
      if (!activeCall) return;
      const payload = {
        type: 'response', clip_id: activeCall.clip_id, video_id: activeCall.video_id,
        action, device_id: devId, caption: activeCall.caption, stage: activeCall.stage, score: activeCall.score
      };
      if (ws && ws.readyState === 1) ws.send(JSON.stringify(payload));
      else fetch(`/api/alerts/${encodeURIComponent(activeCall.clip_id)}/respond`, {
        method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(payload)
      }).catch(() => {});
      log(`Responded '${action}' for ${activeCall.clip_id}`);
      activeCall = null;
    }
    function connectWs() {
      if (!armed) return;
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const name = devNameInput.value.trim() || 'Security Mobile Unit';
      localStorage.setItem('sn_web_name', name);
      ws = new WebSocket(`${proto}//${location.host}/ws/device/alerts?device_id=${encodeURIComponent(devId)}&device_name=${encodeURIComponent(name)}&platform=mobile-web`);
      ws.onopen = () => {
        setBadge('Armed & Connected', 'ok');
        log('Connected to SafeNest Dispatch');
        pingTimer = setInterval(() => { if (ws && ws.readyState === 1) ws.send('{"type":"ping"}'); }, 20000);
      };
      ws.onmessage = (e) => {
        try {
          const d = JSON.parse(e.data);
          if (d.type === 'incoming_call') showCall(d);
        } catch {}
      };
      ws.onclose = () => {
        clearInterval(pingTimer);
        if (armed) { setBadge('Reconnecting...', 'warn'); setTimeout(connectWs, 3500); }
        else setBadge('Standby', '');
      };
    }

    armBtn.onclick = async () => {
      if (!armed) {
        await ensureAudioAndSpeech();
        try { if (navigator.wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); document.getElementById('wakeInfo').textContent = 'Screen Wake Lock active — keep tab visible.'; } } catch {}
        armed = true;
        armBtn.textContent = 'Disarm Device';
        armBtn.className = 'btn-dark';
        setBadge('Connecting...', 'warn');
        connectWs();
      } else {
        armed = false;
        stopRing();
        clearInterval(pingTimer);
        if (ws) ws.close();
        if (wakeLock) { wakeLock.release().catch(()=>{}); wakeLock = null; }
        armBtn.textContent = 'Arm Phone & Enable Voice Alerts';
        armBtn.className = 'btn-primary';
        setBadge('Standby', '');
        document.getElementById('wakeInfo').textContent = '';
        log('Disarmed');
      }
    };
    document.getElementById('testBtn').onclick = async () => {
      await ensureAudioAndSpeech();
      showCall({
        clip_id: 'alert_preview_' + Date.now(),
        video_id: 'live_feed',
        camera_name: 'Main Entrance Camera',
        stage: 'Stage C',
        score: 0.94,
        snapshot_path: '/api/videos/live_feed/frame',
        caption: 'Unauthorized masked individual detected near the monitored entrance. Immediate verification required.'
      });
    };
    document.getElementById('answerBtn').onclick = () => {
      stopRing();
      document.getElementById('callPill').textContent = 'Connected · AI Voice Briefing';
      document.getElementById('ringBtns').style.display = 'none';
      document.getElementById('connectedBtns').style.display = 'block';
      if (activeCall) speak(activeCall);
    };
    document.getElementById('declineBtn').onclick = () => respond('declined');
    document.getElementById('ackBtn').onclick = () => respond('accepted');
    document.getElementById('falseBtn').onclick = () => respond('false_alarm');
    document.getElementById('replayBtn').onclick = () => { if (activeCall) speak(activeCall); };
  </script>
</body>
</html>
"""
