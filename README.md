# SafeNest AI — Household Child Safety Monitoring & Alert System

**SafeNest AI** is a real-time AI household child safety and home monitoring platform. It watches live webcam / RTSP streams and uploaded room recordings to detect **danger-zone breaches** (balconies, kitchen stoves, staircases, exit doors), **child climbing hazards**, **sharp objects within reach**, **falls**, and **masked intruders** — and immediately rings a parent's phone with spoken voice alerts and live snapshots.

---

## Key Features

- **Live Room Monitoring (`WS /ws/webcam/{session_id}`)**
  - Real-time bounding boxes & track IDs powered by **YOLO + ByteTrack**.
  - Instant fast-watchdog path (~30–150 ms) that dispatches **Stage C** alerts without waiting for full 6-second sliding windows.
- **Interactive Hazard Zone Geofencing & Night Watch Mode**
  - Built-in room presets (**Balcony / Window**, **Kitchen Stove**, **Main Exit Door**, **Off**) plus **click-and-drag** custom hazard box drawing directly on the live camera feed.
  - Entering a restricted hazard zone or triggering motion during **Night Watch** mode immediately flashes **ZONE BREACH** in red and initiates a **Stage C** parent call alert.
- **Child-Safety & Home Threat Taxonomy**
  - Detects `danger_zone_breach`, `child_climbing_hazard`, `sharp_object_hazard` (`knife`, `scissors`), `masked_intruder`, `person_fallen`, `fire_smoke_detected`, and `physical_altercation`.
- **Zero-Install Parent Phone Call Receiver (`/phone-alert` & `/`)**
  - Works in any mobile browser (Android/iOS) over WebSocket (`WS /ws/device/alerts`) or alongside the Kotlin Android companion app in [`android-alert-app/`](./android-alert-app).
  - Synthesizes an incoming ringtone (Web Audio API), speaks the exact incident caption using Speech Synthesis TTS, shows the captured room snapshot (`/api/events/{clip_id}/frame`), and logs **Acknowledge / Escalate / Dismiss** responses back to the dashboard in real time.
- **Cross-Room Semantic Search & Incident Reports**
  - Search past room recordings with natural language (e.g., *"Did anyone enter the balcony danger zone?"*) via **CLIP ViT-L/14** embeddings and **Google Gemini** holistic summaries.
  - Export downloadable **TXT** and **PDF** (`fpdf2`) safety incident reports.

---

## 3-Tier Hybrid AI Pipeline

Heavy vision-language models cannot run on every raw video frame in real time. SafeNest cascades compute across three gated tiers (`backend/services/smart_gate.py`) to run smoothly on an NVIDIA Tesla T4 GPU while preserving free-tier Gemini API quota:

| Tier | Engine | Role & Trigger Condition |
| :--- | :--- | :--- |
| **Tier 0 (Fast Edge)** | OpenCV + YOLO (`yolo26m` / `yolo11m`) + ByteTrack + CLIP ViT-L/14 | Runs continuously on every frame & active motion window: motion gating, object/person tracking, Hazard Geofence intersection, sharp-object detection, and zero-shot CLIP threat scoring. |
| **Tier 1 (Local VLM)** | `Qwen/Qwen2.5-VL-3B-Instruct` (FP16 on GPU) | Triggered selectively when Tier 0 detects close contact, high-risk objects, elevated CLIP threat margin, or periodic audits. Outputs structured behavioral descriptions and hazard flags. |
| **Tier 2 (Cloud Tie-Breaker)** | Google Gemini (`google-genai`) | Rate-limited fallback used only for borderline verification and on-demand room summaries / conversational Q&A. |

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Vite 7, React Router DOM v7, `lucide-react`
- **Backend:** Python, FastAPI, Uvicorn, Pydantic v2, asyncio, WebSockets
- **Computer Vision & AI:** PyTorch, Torchvision, Ultralytics (YOLO + ByteTrack), Hugging Face Transformers (`Qwen2.5-VL-3B-Instruct`), OpenCLIP / CLIP ViT-L/14, OpenCV, Pillow, NumPy, Google Gemini API (`google-genai`), `fpdf2`
- **Database & Vector Storage:** SQLite (`backend/vigilant.db` for structured `videos`, `events`, `tracks`, `alert_devices`, `mobile_alert_responses`), Actian VectorAI DB (`localhost:50051`) with automatic embedded SQLite + NumPy cosine similarity fallback (`event_vectors` table), and optional Supermemory cross-video memory
- **Mobile & Notifications:** Browser WebSocket Call Receiver (`/phone-alert`), native Android Kotlin receiver ([`android-alert-app/`](./android-alert-app)), and optional Telegram Bot webhook dispatch
- **Deployment / Tunneling:** Google Colab T4 GPU + Cloudflare Tunnel (`trycloudflare.com`) + local Vite dev proxy (`vite.config.ts`)

---

## Project Structure

```text
SafeNest-RTSP/
├── backend/
│   ├── api/
│   │   └── main.py                 # FastAPI app, REST routes & WebSocket hubs
│   ├── services/
│   │   ├── live_webcam.py          # WebcamSession, Hazard Geofence & Night Watch watchdog
│   │   ├── window_processor.py     # Shared 6s sliding-window Tier 0->1->2 pipeline
│   │   ├── model_manager.py        # Thread-safe YOLO, CLIP & Qwen2.5-VL loader
│   │   ├── smart_gate.py           # 3-tier escalation & Gemini RPM quota guard
│   │   ├── mobile_dispatch.py      # Real-time WebSocket phone call hub & cooldown manager
│   │   ├── phone_alert_html.py     # Standalone zero-install mobile receiver UI
│   │   ├── db.py                   # SQLite persistence layer
│   │   ├── vectordb.py             # Actian VectorAI client + SQLite NumPy cosine fallback
│   │   ├── clip_search.py          # Multi-strategy CLIP + keyword semantic search
│   │   ├── gemini_synthesis.py     # Holistic video synthesis & conversational Q&A
│   │   ├── incident_report.py      # TXT & PDF (fpdf2) incident report generator
│   │   └── ingest.py               # Pipeline ingestion & CV-to-synthesis guardrails
│   ├── workers/
│   │   └── pipeline.py             # Child-safety taxonomy, keywords & Stage A/B/C scoring
│   └── requirements.txt
├── src/
│   ├── pages/
│   │   ├── LandingPage.tsx         # SafeNest overview & interactive demo queries
│   │   ├── DashboardPage.tsx       # Live SQLite Alerts, Events, Compute & Audit Log console
│   │   ├── VideoPage.tsx           # Video playback, timeline, report export & AI chat
│   │   ├── BenchmarkPage.tsx       # GPU & vector retrieval telemetry
│   │   └── PhoneAlertPage.tsx      # Mobile incoming-call alert receiver page
│   ├── components/
│   │   ├── LiveWebcamModal.tsx     # Live webcam canvas, Hazard Zone presets & drag-to-draw
│   │   └── LensQLLogo.tsx          # SafeNest brand mark
│   └── api.ts                      # Typed REST API client & shared TypeScript interfaces
├── android-alert-app/              # Native Android (Kotlin) emergency call-alert app
├── index.html
├── package.json
└── vite.config.ts                  # Dev server proxy (/api & /ws -> backend / Colab tunnel)
```

---

## Getting Started

### 1. Backend Setup (Local or Google Colab GPU)

```bash
cd backend
pip install -r requirements.txt
```

Set optional environment variables in `backend/.env` (or Colab secrets):

- `GEMINI_API_KEY` — Enables Gemini holistic summaries, Q&A, and Tier 2 verification
- `ENABLE_QWEN` — `auto` (default on GPU >= 8 GB VRAM), `true`, or `false`
- `TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID` — Optional Telegram incident dispatch

Start the FastAPI server on port `8000`:

```bash
uvicorn api.main:app --host 0.0.0.0 --port 8000
```

> If running on **Google Colab**, expose port `8000` with `cloudflared tunnel --url http://localhost:8000` and point `VITE_BACKEND_URL` (or `vite.config.ts`) to your `https://<subdomain>.trycloudflare.com` URL.

### 2. Frontend Setup

```bash
npm install
npm run dev
```

Build production assets and type-check:

```bash
npm run build
```

### 3. Connecting the Parent Phone Call Receiver

1. Open your backend tunnel root URL (e.g., `https://<your-tunnel>.trycloudflare.com/`) or `<frontend-origin>/phone-alert` on your mobile browser and tap **Activate Receiver**.
2. Open the **Dashboard** → **Live Webcam**, select a **Hazard Zone** (e.g., *Balcony / Window*) or toggle **Night Watch**, and start streaming.
3. Entering the Hazard Zone, showing a sharp object, or triggering a masked-intruder detection emits a **Stage C** event, displays the captured frame, and rings the phone with spoken incident details.

---

## Key API & WebSocket Endpoints

- `GET /api/videos`, `POST /api/upload`, `GET /api/upload/status/{video_id}` — Clip ingestion & status
- `GET /api/events`, `GET /api/alerts`, `GET /api/events/{clip_id}/frame` — Logged events, alerts & frame snapshots
- `POST /api/chat`, `POST /api/chat/stream`, `POST /api/memory/query` — Natural-language video & cross-room Q&A
- `GET /api/system/models` — Active GPU device, YOLO/Qwen status & Gemini quota savings
- `GET /api/integrations/mobile/devices`, `POST /api/integrations/mobile/test-call` — Connected phone receivers & call response logs
- `WS /ws/webcam/{session_id}` — Real-time video frame streaming, YOLO detections & live `{type: "config", hazard_zone, zone_name, night_mode}` updates
- `WS /ws/device/alerts` — Full-duplex parent call alert & acknowledgment WebSocket
- `WS /ws/dashboard/alerts` — Live dashboard push notifications

---

> **Security Note:** Colab notebooks containing private credentials (`LensQL_AI.ipynb`, `LensQL_AI_RTSP.ipynb`) are intentionally excluded via `.gitignore` and never committed to source control.
