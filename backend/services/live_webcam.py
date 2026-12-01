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
_UNSET = object()


def _parse_hazard_zone(hz: Any) -> Optional[Dict[str, float]]:
    """Validate and clamp a normalized {x1, y1, x2, y2} geofence box."""
    if not isinstance(hz, dict):
        return None
    try:
        x1 = max(0.0, min(1.0, float(hz.get("x1", 0.0))))
        y1 = max(0.0, min(1.0, float(hz.get("y1", 0.0))))
        x2 = max(0.0, min(1.0, float(hz.get("x2", 0.0))))
        y2 = max(0.0, min(1.0, float(hz.get("y2", 0.0))))
    except (TypeError, ValueError):
        return None
    if x2 < x1:
        x1, x2 = x2, x1
    if y2 < y1:
        y1, y2 = y2, y1
    if (x2 - x1) < 0.03 or (y2 - y1) < 0.03:
        return None
    return {"x1": round(x1, 4), "y1": round(y1, 4), "x2": round(x2, 4), "y2": round(y2, 4)}


def _boxes_intersect(box: Dict[str, Any], zone: Dict[str, float]) -> bool:
    """Return True when a normalized detection box overlaps a normalized hazard zone."""
    return (
        min(float(box.get("x2", 0.0)), zone["x2"]) > max(float(box.get("x1", 0.0)), zone["x1"])
        and min(float(box.get("y2", 0.0)), zone["y2"]) > max(float(box.get("y1", 0.0)), zone["y1"])
    )


class WebcamSession:
    """Manages one active laptop webcam stream and its sliding-window analysis."""

    def __init__(
        self,
        session_id: str,
        camera_name: str,
        loop: asyncio.AbstractEventLoop,
        send_json_cb: Callable[[Dict[str, Any]], Any],
        on_severe_alert_cb: Optional[Callable[[str, str, List[Dict[str, Any]]], None]] = None,
        hazard_zone: Any = None,
        zone_name: str = "Balcony / Danger Zone",
        night_mode: bool = False,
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

        self.hazard_zone: Optional[Dict[str, float]] = _parse_hazard_zone(hazard_zone)
        self.zone_name: str = (zone_name or "Restricted Zone").strip()[:60]
        self.night_mode: bool = bool(night_mode)
        self._config_lock = threading.Lock()

        self._prev_gray: Optional[np.ndarray] = None
        self._buffer: List[Tuple[float, np.ndarray, float]] = []
        self._buf_lock = threading.Lock()
        self._executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix=f"cam-{session_id[:8]}")
        self._fast_executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix=f"fast-{session_id[:8]}")
        self._window_busy = False
        self._fast_check_busy = False
        self._last_fast_check_t = 0.0
        self._last_instant_alert_t = 0.0
        self._mask_streak = 0
        self._live_masked_flag = False
        self._latest_track_state: Dict[str, Any] = {
            "boxes": [], "people_boxes_px": [], "people_count": 0, "vehicle_count": 0, "objects": {}, "contact_score": 0.0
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
        with self._config_lock:
            hz = dict(self.hazard_zone) if self.hazard_zone else None
            zone_name_snap = self.zone_name
            night_snap = self.night_mode

        zone_breach = False
        if hz:
            for box in det.get("boxes", []):
                if box.get("label") == "person" and _boxes_intersect(box, hz):
                    box["in_hazard_zone"] = True
                    box["high_risk"] = True
                    zone_breach = True

        self._latest_track_state = det
        people_boxes_px = det.pop("people_boxes_px", [])

        # Fast non-blocking masked-intruder / hazard-zone / sharp-object / night-mode watchdog
        now_t = time.time()
        has_weapon = any(k in ("knife", "scissors") for k in det.get("objects", {}))
        night_breach = bool(night_snap and (det["people_count"] >= 1 or motion_score >= 0.04))
        if (
            not self.stopped
            and not self._fast_check_busy
            and (
                has_weapon
                or zone_breach
                or night_breach
                or ((det["people_count"] >= 1 or motion_score >= 0.02) and (now_t - self._last_fast_check_t >= 0.8))
            )
        ):
            self._fast_check_busy = True
            self._last_fast_check_t = now_t
            self._fast_executor.submit(
                self._run_fast_intruder_check,
                frame_bgr.copy(),
                people_boxes_px,
                dict(det.get("objects", {})),
                elapsed,
                motion_score,
                zone_breach,
                zone_name_snap,
                night_breach,
            )

        if self._live_masked_flag:
            for b in det.get("boxes", []):
                if b.get("label") == "person":
                    b["masked_intruder"] = True
                    b["high_risk"] = True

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
            "masked_intruder": self._live_masked_flag,
            "hazard_zone": hz,
            "zone_name": zone_name_snap,
            "hazard_zone_breach": zone_breach,
            "night_mode": night_snap,
            "total_events": self.total_events,
            "total_alerts": self.total_alerts,
            "window_analyzing": self._window_busy,
        }

    def update_config(
        self,
        hazard_zone: Any = _UNSET,
        zone_name: Optional[str] = None,
        night_mode: Optional[bool] = None,
    ) -> Dict[str, Any]:
        """Dynamically update live hazard geofence or night-watch mode."""
        with self._config_lock:
            if hazard_zone is not _UNSET:
                self.hazard_zone = _parse_hazard_zone(hazard_zone)
            if zone_name is not None:
                cleaned = zone_name.strip()[:60]
                if cleaned:
                    self.zone_name = cleaned
            if night_mode is not None:
                self.night_mode = bool(night_mode)
            return {
                "hazard_zone": dict(self.hazard_zone) if self.hazard_zone else None,
                "zone_name": self.zone_name,
                "night_mode": self.night_mode,
            }

    def _run_fast_intruder_check(
        self,
        frame_bgr: np.ndarray,
        people_boxes_px: List[List[float]],
        objects_seen: Dict[str, int],
        elapsed: float,
        motion_score: float,
        zone_breach: bool = False,
        zone_name: str = "Restricted Zone",
        night_breach: bool = False,
    ) -> None:
        """
        Instant detector for child-safety hazard-zone breaches, sharp objects, masked intruders,
        and night-mode unattended movement. Emits Stage C + rings connected parent phones immediately.
        """
        try:
            weapon_found = any(k in ("knife", "scissors") for k in objects_seen)
            mask_res: Dict[str, Any] = {"detected": False, "margin": 0.0}
            clip_vec = [0.0] * 768
            clip_threats: Dict[str, Any] = {"top_threat": None, "threat_margin": 0.0, "top_threat_score": 0.0}

            if not zone_breach:
                mask_res = model_manager.check_masked_intruder_clip(
                    frame_bgr=frame_bgr,
                    person_boxes_px=people_boxes_px,
                )
                from PIL import Image
                from services.clip_search import encode_images
                try:
                    pil_img = Image.fromarray(cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2RGB))
                    clip_vec = encode_images([pil_img])
                    clip_threats = model_manager.classify_clip_threats(clip_vec)
                except Exception:
                    pass

            if mask_res.get("detected"):
                self._mask_streak += 1
            else:
                self._mask_streak = 0
                self._live_masked_flag = False

            top_threat = clip_threats.get("top_threat")
            threat_margin = float(clip_threats.get("threat_margin", 0.0) or 0.0)
            clip_intrusion = (
                top_threat in (
                    "masked_intruder", "climbing_hazard", "violence",
                    "weapon", "intrusion", "stealing", "fire_smoke", "fallen",
                )
                and threat_margin >= 0.018
            )

            mask_confirmed = bool(
                (mask_res.get("detected") and (mask_res.get("margin", 0.0) >= 0.015 or self._mask_streak >= 2))
                or (top_threat == "masked_intruder" and threat_margin >= 0.018)
            )
            if mask_confirmed:
                self._live_masked_flag = True

            print(
                f"[FastWatchdog] people={len(people_boxes_px)} motion={motion_score:.3f} "
                f"zone_breach={zone_breach} night={night_breach} sharp={weapon_found} "
                f"mask={mask_res.get('detected')} streak={self._mask_streak} threat={top_threat}({threat_margin:.3f})"
            )

            if not (zone_breach or weapon_found or mask_confirmed or night_breach or clip_intrusion):
                return

            now_t = time.time()
            # Throttle instant event DB writes/calls to once every 10s (mobile_hub also enforces 45s call cooldown)
            if now_t - self._last_instant_alert_t < 10.0:
                return
            self._last_instant_alert_t = now_t

            if zone_breach:
                label = "danger_zone_breach"
                score = 0.94
                caption = (
                    f"CRITICAL CHILD SAFETY ALERT: Person or child entered restricted '{zone_name}' "
                    f"on {self.camera_name}. Immediate parent verification required."
                )
            elif weapon_found or top_threat == "weapon":
                sharp_items = ", ".join(k for k in objects_seen if k in ("knife", "scissors")) or "sharp object"
                label = "sharp_object_hazard"
                score = 0.92
                caption = (
                    f"CRITICAL HOUSEHOLD HAZARD: {sharp_items.title()} detected within reach on "
                    f"{self.camera_name}. Keep out of children's reach."
                )
            elif mask_confirmed:
                label = "masked_intruder"
                score = min(0.95, round(0.86 + max(0.0, mask_res.get("margin", 0.0)), 2))
                caption = (
                    f"Critical alert: masked or disguised intruder detected on {self.camera_name}. "
                    "Immediate verification required."
                )
            elif night_breach:
                label = "danger_zone_breach"
                score = 0.89
                caption = (
                    f"NIGHT WATCH ALERT: Child or movement detected during unattended night mode on "
                    f"{self.camera_name}. Check room immediately."
                )
            else:
                threat_to_label = {
                    "climbing_hazard": "child_climbing_hazard",
                    "violence": "physical_altercation",
                    "stealing": "theft_detected",
                    "fallen": "person_fallen",
                    "fire_smoke": "fire_smoke_detected",
                    "intrusion": "perimeter_breach",
                }
                label = threat_to_label.get(str(top_threat), "danger_zone_breach")
                score = min(0.91, round(0.82 + max(0.0, threat_margin), 2))
                caption = (
                    f"Critical alert: {label.replace('_', ' ')} detected on {self.camera_name}. "
                    "Immediate verification required."
                )

            w_idx = self.window_index
            self.window_index += 1
            clip_id = f"{self.session_id}_w{w_idx:04d}"

            try:
                cv2.imwrite(str(FRAMES_DIR / f"{clip_id}.jpg"), frame_bgr)
                cv2.imwrite(str(FRAMES_DIR / f"{self.session_id}.jpg"), frame_bgr)
            except Exception:
                pass

            event = {
                "clip_id": clip_id,
                "video_source": self.camera_name,
                "chunk_index": 0,
                "window_index": w_idx,
                "time": {
                    "start_ms": round(elapsed * 1000.0, 1),
                    "end_ms": round((elapsed + 1.0) * 1000.0, 1),
                    "duration_ms": 1000.0,
                    "first_detection_ms": round(elapsed * 1000.0, 1),
                    "last_detection_ms": round(elapsed * 1000.0, 1),
                },
                "start": round(elapsed, 2),
                "end": round(elapsed + 1.0, 2),
                "duration": 1.0,
                "quality_score": 0.9,
                "detections": {
                    "people_count": max(1, len(people_boxes_px)),
                    "vehicle_count": 0,
                    "peak_motion": round(motion_score, 4),
                    "mean_motion": round(motion_score, 4),
                    "contact_score": 0.0,
                    "objects": objects_seen if objects_seen else None,
                },
                "tracks": [],
                "track_count": len(people_boxes_px),
                "event": {"label": label, "confidence": score},
                "hypotheses": [{"label": label, "confidence": score, "severity": "critical"}],
                "events_detected": [{"label": label, "confidence": score, "severity": "critical"}],
                "evidence": {
                    "motion": round(motion_score, 3),
                    "people_count": float(max(1, len(people_boxes_px))),
                    "mask_check": mask_res,
                    "vlm_source": "instant-clip-watchdog",
                },
                "caption": caption,
                "tags": [label, "instant_alert", "stage_c"],
                "alert": {"score": score, "stage": "C", "reason": f"Instant Trigger: {label}"},
                "_clip_embedding": clip_vec,
                "_track_trajectories": [],
                "processed_at": datetime.utcnow().isoformat() + "Z",
                "processing_gpu": model_manager.get_device_info()["gpu_name"],
            }

            insert_events(self.session_id, [event])
            try:
                from services.vectordb import ensure_collection, ingest_events
                ensure_collection()
                ingest_events([event])
            except Exception:
                pass

            self.total_events += 1
            self.total_alerts += 1
            update_video_stats(
                video_id=self.session_id,
                duration_s=round(elapsed, 1),
                total_events=self.total_events,
                total_alerts=self.total_alerts,
            )

            clean_event = {k: v for k, v in event.items() if not k.startswith("_")}
            if self.loop.is_running():
                asyncio.run_coroutine_threadsafe(
                    self.send_json_cb({
                        "type": "window_event",
                        "instant": True,
                        "event": clean_event,
                        "total_events": self.total_events,
                        "total_alerts": self.total_alerts,
                    }),
                    self.loop,
                )

            if self.on_severe_alert_cb:
                self.on_severe_alert_cb(self.session_id, self.camera_name, [clean_event])
        except Exception as e:
            print(f"[LiveWebcam] Fast intruder watchdog error: {e}")
        finally:
            self._fast_check_busy = False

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

            with self._config_lock:
                night_snap = self.night_mode
            after_hours = night_snap or is_after_hours(datetime.now().hour)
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

            # Severe alert dispatch (Stage C, high-risk label, score >= 0.65, or sustained 2+ consecutive Stage B)
            top_lbl = str(clean_event.get("event", {}).get("label", ""))
            is_severe = (
                stage == "C"
                or score >= 0.65
                or self.consecutive_stage_b >= 2
                or top_lbl in (
                    "masked_intruder", "weapon_detected", "physical_altercation",
                    "theft_detected", "shoplifting_detected", "perimeter_breach",
                    "person_fallen", "fire_smoke_detected",
                    "danger_zone_breach", "child_climbing_hazard", "sharp_object_hazard",
                )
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
        self._fast_executor.shutdown(wait=False)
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
