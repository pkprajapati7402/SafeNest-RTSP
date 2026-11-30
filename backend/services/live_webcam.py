"""
SafeNest — Live Laptop Webcam Session Manager
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Handles real-time webcam frame ingestion over WebSocket:
  1. Fast frame-level YOLO + ByteTrack overlay returned immediately to browser
  2. CPU pixel-diff motion scoring + bounded sliding window buffer (6s window)
  3. Background Tier 0 -> Tier 1 (Qwen) -> Tier 2 (Gemini tie-breaker) processing
  4. Incremental SQLite + VectorAI persistence
  5. Severe alert auto-dispatch to Telegram + Android Call-Alert App
"""

from __future__ import annotations

import asyncio
import base64
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

import cv2
import numpy as np

from services.db import init_db, insert_events, insert_video, update_video_stats
from services.model_manager import model_manager
from services.window_processor import process_window_frames
from workers.pipeline import is_after_hours

FRAMES_DIR = Path(__file__).resolve().parent.parent / "frames"
FRAMES_DIR.mkdir(parents=True, exist_ok=True)

WINDOW_DURATION_S = 6.0
WINDOW_OVERLAP_S = 1.5
MIN_WINDOW_FRAMES = 8
MIN_MOTION_TO_ANALYZE = 0.012


class WebcamSession:
    """Manages one active laptop webcam stream and its sliding-window analysis."""

    def __init__(
        self,
        session_id: str,
        camera_name: str,
        loop: asyncio.AbstractEventLoop,
        send_json_cb: Callable[[Dict[str, Any]], Any],
        on_severe_alert_cb: Optional[Callable[[str, str, List[Dict[str, Any]]], None]] = None,
    ) -> None:
        self.session_id = session_id
        self.camera_name = camera_name
        self.loop = loop
        self.send_json_cb = send_json_cb
        self.on_severe_alert_cb = on_severe_alert_cb

        self.started_at = time.time()
        self.last_flush_elapsed = 0.0
        self.window_index = 0
        self.total_events = 0
        self.total_alerts = 0
        self.consecutive_stage_b = 0
        self.stopped = False

        self._prev_gray: Optional[np.ndarray] = None
        self._buffer: List[Tuple[float, np.ndarray, float]] = []
        self._buf_lock = threading.Lock()
        self._executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix=f"cam-{session_id[:8]}")
        self._window_busy = False
        self._latest_track_state: Dict[str, Any] = {
            "boxes": [], "people_count": 0, "vehicle_count": 0, "objects": {}, "contact_score": 0.0
        }

        init_db()
        model_manager.reset_live_tracker()
        info = model_manager.get_device_info()
        insert_video(
            video_id=self.session_id,
            name=self.camera_name,
            duration_s=0.0,
            total_events=0,
            total_alerts=0,
            processing_time_s=0.0,
            gpu=f"Live-{info['gpu_name']}",
            chunks=0,
            subclips=0,
        )

    def decode_frame(self, payload_bytes: Optional[bytes] = None, b64_str: Optional[str] = None) -> Optional[np.ndarray]:
        try:
            if payload_bytes is not None:
                raw = payload_bytes
            elif b64_str:
                if "," in b64_str:
                    b64_str = b64_str.split(",", 1)[1]
                raw = base64.b64decode(b64_str)
            else:
                return None

            arr = np.frombuffer(raw, dtype=np.uint8)
            frame = cv2.imdecode(arr, cv2.IMREAD_COLOR)
            if frame is None:
                return None

            h, w = frame.shape[:2]
            if w > 640:
                scale = 640.0 / w
                frame = cv2.resize(frame, (640, int(h * scale)))
            return frame
        except Exception:
            return None

    def process_incoming_frame(self, frame_bgr: np.ndarray, yolo_conf: float = 0.25) -> Dict[str, Any]:
        """
        Process one live webcam frame synchronously for fast bounding-box feedback,
        append to the rolling window buffer, and trigger background window analysis
        when enough active frames have accumulated.
        """
        elapsed = round(time.time() - self.started_at, 3)

        # Save latest frame as live thumbnail (throttled every ~1s)
        thumb_path = FRAMES_DIR / f"{self.session_id}.jpg"
        if not thumb_path.exists() or int(elapsed) % 2 == 0:
            try:
                cv2.imwrite(str(thumb_path), frame_bgr)
            except Exception:
                pass

        # Fast CPU pixel-diff motion score
        gray = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2GRAY)
        gray = cv2.GaussianBlur(gray, (5, 5), 0)
        motion_score = 0.0
        if self._prev_gray is not None and self._prev_gray.shape == gray.shape:
            diff = cv2.absdiff(self._prev_gray, gray)
            motion_score = float(np.sum(diff > 25) / diff.size)
        self._prev_gray = gray

        # Fast live YOLO + ByteTrack overlay
        det = model_manager.track_live_frame(frame_bgr, conf=yolo_conf)
        self._latest_track_state = det

        should_flush = False
        window_slice: List[Tuple[float, np.ndarray, float]] = []

        with self._buf_lock:
            self._buffer.append((elapsed, frame_bgr, motion_score))
            # Bound buffer to max ~12 seconds of frames to prevent memory growth
            if len(self._buffer) > 80:
                self._buffer = self._buffer[-80:]

            win_span = elapsed - self.last_flush_elapsed
            if (
                not self._window_busy
                and not self.stopped
                and win_span >= WINDOW_DURATION_S
                and len(self._buffer) >= MIN_WINDOW_FRAMES
            ):
                peak_m = max(m for _, _, m in self._buffer)
                has_entities = det["people_count"] > 0 or det["vehicle_count"] > 0 or bool(det["objects"])
                if peak_m >= MIN_MOTION_TO_ANALYZE or has_entities:
                    window_slice = list(self._buffer)
                    # Keep last 1.5s for overlap continuity
                    cutoff = elapsed - WINDOW_OVERLAP_S
                    self._buffer = [item for item in self._buffer if item[0] >= cutoff]
                    self.last_flush_elapsed = elapsed
                    self._window_busy = True
                    should_flush = True
                else:
                    # Quiet scene — advance window without running heavy VLM/CLIP
                    self.last_flush_elapsed = elapsed
                    cutoff = elapsed - WINDOW_OVERLAP_S
                    self._buffer = [item for item in self._buffer if item[0] >= cutoff]

        if should_flush and window_slice:
            self._executor.submit(self._run_window_worker, window_slice, yolo_conf)

        return {
            "type": "detections",
            "session_id": self.session_id,
            "elapsed_s": round(elapsed, 1),
            "motion": round(motion_score, 4),
            **det,
            "total_events": self.total_events,
            "total_alerts": self.total_alerts,
            "window_analyzing": self._window_busy,
        }

    def _run_window_worker(self, window_slice: List[Tuple[float, np.ndarray, float]], yolo_conf: float) -> None:
        try:
            t0 = time.time()
            start_sec = window_slice[0][0]
            end_sec = max(window_slice[-1][0], start_sec + 0.5)
            motions = [m for _, _, m in window_slice]
            peak_motion = max(motions) if motions else 0.0
            mean_motion = float(sum(motions) / len(motions)) if motions else 0.0

            # Sample up to 24 frames evenly for window YOLO+ByteTrack
            step = max(1, len(window_slice) // 24)
            ts_frames = [(t, f) for t, f, _ in window_slice[::step]]

            # Quality check on middle frame
            mid_frame = ts_frames[len(ts_frames) // 2][1]
            gray = cv2.cvtColor(mid_frame, cv2.COLOR_BGR2GRAY)
            brightness = float(np.mean(gray)) / 255.0
            blur = float(cv2.Laplacian(gray, cv2.CV_64F).var())
            quality = 0.5 * min(brightness / 0.15, 1.0) + 0.5 * min(blur / 150.0, 1.0)

            w_idx = self.window_index
            self.window_index += 1
            clip_id = f"{self.session_id}_w{w_idx:04d}"

            after_hours = is_after_hours(datetime.now().hour)
            event = process_window_frames(
                clip_id=clip_id,
                video_id=self.session_id,
                video_source=self.camera_name,
                timestamped_frames=ts_frames,
                start_sec=start_sec,
                end_sec=end_sec,
                chunk_index=0,
                window_index=w_idx,
                peak_motion=peak_motion,
                mean_motion=mean_motion,
                quality_score=quality,
                after_hours=after_hours,
                yolo_conf=yolo_conf,
            )

            # Save snapshot evidence for this window (used by mobile call screen & UI)
            try:
                cv2.imwrite(str(FRAMES_DIR / f"{clip_id}.jpg"), mid_frame)
                cv2.imwrite(str(FRAMES_DIR / f"{self.session_id}.jpg"), mid_frame)
            except Exception:
                pass

            # Persist event to SQLite & VectorAI
            insert_events(self.session_id, [event])
            try:
                from services.vectordb import ensure_collection, ingest_events
                ensure_collection()
                ingest_events([event])
            except Exception as ve:
                print(f"[LiveWebcam] VectorAI skip: {ve}")

            self.total_events += 1
            stage = event.get("alert", {}).get("stage", "none")
            score = float(event.get("alert", {}).get("score", 0.0) or 0.0)
            if stage != "none":
                self.total_alerts += 1

            if stage == "B":
                self.consecutive_stage_b += 1
            elif stage == "C":
                self.consecutive_stage_b += 1
            else:
                self.consecutive_stage_b = 0

            proc_time = round(time.time() - t0, 2)
            update_video_stats(
                video_id=self.session_id,
                duration_s=round(end_sec, 1),
                total_events=self.total_events,
                total_alerts=self.total_alerts,
                processing_time_s=proc_time,
            )

            clean_event = {k: v for k, v in event.items() if not k.startswith("_")}
            if self.loop.is_running():
                asyncio.run_coroutine_threadsafe(
                    self.send_json_cb({
                        "type": "window_event",
                        "event": clean_event,
                        "total_events": self.total_events,
                        "total_alerts": self.total_alerts,
                    }),
                    self.loop,
                )

            # Severe alert dispatch (Stage C, score >= 0.72, or sustained 2+ consecutive Stage B)
            is_severe = (
                stage == "C"
                or score >= 0.72
                or self.consecutive_stage_b >= 2
            )
            if is_severe and self.on_severe_alert_cb:
                self.on_severe_alert_cb(self.session_id, self.camera_name, [clean_event])

        except Exception as e:
            print(f"[LiveWebcam] Window processing error: {e}")
        finally:
            self._window_busy = False

    def stop(self) -> Dict[str, Any]:
        self.stopped = True
        elapsed = round(time.time() - self.started_at, 1)
        update_video_stats(
            video_id=self.session_id,
            duration_s=elapsed,
            total_events=self.total_events,
            total_alerts=self.total_alerts,
        )
        self._executor.shutdown(wait=False)
        return {
            "session_id": self.session_id,
            "camera_name": self.camera_name,
            "duration_s": elapsed,
            "total_events": self.total_events,
            "total_alerts": self.total_alerts,
        }


class LiveWebcamManager:
    """Registry of active webcam sessions."""

    def __init__(self) -> None:
        self._sessions: Dict[str, WebcamSession] = {}
        self._lock = threading.Lock()

    def create_session(
        self,
        session_id: str,
        camera_name: str,
        loop: asyncio.AbstractEventLoop,
        send_json_cb: Callable[[Dict[str, Any]], Any],
        on_severe_alert_cb: Optional[Callable[[str, str, List[Dict[str, Any]]], None]] = None,
    ) -> WebcamSession:
        sess = WebcamSession(session_id, camera_name, loop, send_json_cb, on_severe_alert_cb)
        with self._lock:
            self._sessions[session_id] = sess
        return sess

    def get_session(self, session_id: str) -> Optional[WebcamSession]:
        with self._lock:
            return self._sessions.get(session_id)

    def remove_session(self, session_id: str) -> Optional[Dict[str, Any]]:
        with self._lock:
            sess = self._sessions.pop(session_id, None)
        if sess:
            return sess.stop()
        return None

    def list_sessions(self) -> List[Dict[str, Any]]:
        with self._lock:
            return [
                {
                    "session_id": s.session_id,
                    "camera_name": s.camera_name,
                    "elapsed_s": round(time.time() - s.started_at, 1),
                    "total_events": s.total_events,
                    "total_alerts": s.total_alerts,
                }
                for s in self._sessions.values()
            ]


webcam_manager = LiveWebcamManager()
