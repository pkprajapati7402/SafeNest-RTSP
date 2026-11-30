"""
SafeNest — 3-Tier Smart Escalation & Gemini Quota Guard
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Minimizes Gemini free-tier API consumption:
  Tier 0 (Free / Local): YOLO + ByteTrack + CLIP zero-shot + signal rules
  Tier 1 (Free / Local): Qwen2.5-VL-3B on GPU for elevated/periodic windows
  Tier 2 (Gemini Free Tier): Rate-limited ONLY for:
      - On-demand holistic incident reports / chat
      - Optional tie-breaker verification of borderline Stage-B/C threats
"""

from __future__ import annotations

import io
import json
import os
import threading
import time
from typing import Any, Dict, List, Optional, Tuple

from services.gemini_synthesis import GEMINI_MODELS, _clean_json_string

GEMINI_MAX_RPM = int(os.environ.get("GEMINI_MAX_RPM", "6"))
GEMINI_BORDERLINE_COOLDOWN_S = float(os.environ.get("GEMINI_BORDERLINE_COOLDOWN_S", "60"))
GEMINI_VERIFY_BORDERLINE = os.environ.get("GEMINI_VERIFY_BORDERLINE", "true").lower() == "true"

HIGH_RISK_CLASSES = {"knife", "scissors"}


class _GeminiRateLimiter:
    """Sliding-window RPM limiter + per-session cooldown so free-tier quota isn't exhausted."""

    def __init__(self, max_rpm: int = GEMINI_MAX_RPM) -> None:
        self._max_rpm = max(1, max_rpm)
        self._timestamps: List[float] = []
        self._session_last_call: Dict[str, float] = {}
        self._lock = threading.Lock()
        self.total_saved_calls: int = 0
        self.total_gemini_calls: int = 0

    def record_saved(self) -> None:
        with self._lock:
            self.total_saved_calls += 1

    def can_call(self, session_id: str, cooldown_s: float = GEMINI_BORDERLINE_COOLDOWN_S) -> bool:
        now = time.time()
        with self._lock:
            last_s = self._session_last_call.get(session_id, 0.0)
            if now - last_s < cooldown_s:
                return False
            self._timestamps = [t for t in self._timestamps if now - t < 60.0]
            if len(self._timestamps) >= self._max_rpm:
                return False
            self._timestamps.append(now)
            self._session_last_call[session_id] = now
            self.total_gemini_calls += 1
            return True

    def stats(self) -> Dict[str, int]:
        with self._lock:
            now = time.time()
            recent = [t for t in self._timestamps if now - t < 60.0]
            return {
                "gemini_calls_made": self.total_gemini_calls,
                "gemini_calls_saved": self.total_saved_calls,
                "calls_last_60s": len(recent),
                "max_rpm_budget": self._max_rpm,
            }


gemini_limiter = _GeminiRateLimiter()


def should_run_qwen(
    people_count: int,
    vehicle_count: int,
    contact_score: float,
    objects_seen: Dict[str, int],
    clip_threats: Dict[str, Any],
    alert_score: float,
    alert_stage: str,
    window_idx: int,
) -> Tuple[bool, str]:
    """
    Decide whether a window warrants running local Qwen2.5-VL forensic captioning.
    Routine empty or single-person calm scenes skip VLM to keep latency low.
    """
    if alert_stage != "none" or alert_score >= 0.30:
        return True, f"elevated_score({alert_score:.2f})"
    if people_count >= 2 and contact_score >= 0.08:
        return True, f"close_contact({contact_score:.2f})"
    if any(k in HIGH_RISK_CLASSES for k in objects_seen):
        return True, "high_risk_object"
    if clip_threats.get("threat_margin", 0.0) >= 0.015 and clip_threats.get("top_threat_score", 0.0) >= 0.18:
        return True, f"clip_threat({clip_threats.get('top_threat')})"
    # Periodic check every 4th active window when subjects are present
    if (people_count >= 1 or vehicle_count >= 1) and (window_idx % 4 == 0):
        return True, "periodic_audit"
    return False, "routine_local"


def build_local_caption(
    people_count: int,
    vehicle_count: int,
    objects_seen: Dict[str, int],
    dwell_seconds: float,
    top_label: str,
    start_sec: float,
    end_sec: float,
    clip_threats: Optional[Dict[str, Any]] = None,
) -> str:
    """Deterministic zero-API-cost description built from YOLO + ByteTrack + CLIP signals."""
    parts: List[str] = []
    if people_count > 0:
        parts.append(f"{people_count} person(s) tracked for {dwell_seconds:.1f}s")
    if vehicle_count > 0:
        parts.append(f"{vehicle_count} vehicle(s) observed")
    if objects_seen:
        obj_str = ", ".join(f"{cnt} {name}" for name, cnt in list(objects_seen.items())[:4])
        parts.append(f"objects detected: {obj_str}")
    if not parts:
        parts.append("Motion detected in monitored zone")

    threat_hint = ""
    if clip_threats and clip_threats.get("threat_margin", 0.0) > 0.03:
        threat_hint = f" Visual similarity flagged '{clip_threats.get('top_threat')}'."

    label_readable = top_label.replace("_", " ")
    return (
        f"[{start_sec:.1f}s–{end_sec:.1f}s] {'; '.join(parts)}. "
        f"Classification: {label_readable}.{threat_hint}"
    )


def verify_borderline_with_gemini(
    session_id: str,
    keyframes_pil: List[Any],
    local_caption: str,
    alert_score: float,
) -> Optional[Dict[str, Any]]:
    """
    Tier-2 specialized Gemini call:
    Fires ONLY when GEMINI_VERIFY_BORDERLINE=true, local score is borderline (0.50..0.78),
    and the rate limiter/cooldown permits. Keeps free-tier calls strictly bounded.
    """
    if not GEMINI_VERIFY_BORDERLINE:
        return None
    if not (0.50 <= alert_score < 0.78):
        return None

    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key or not keyframes_pil:
        return None

    if not gemini_limiter.can_call(session_id):
        print(f"[SmartGate] Gemini borderline check skipped (cooldown/RPM guard) for {session_id}")
        return None

    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=api_key)
        prompt = (
            "You are verifying a borderline CCTV alert before dispatching a security phone call.\n"
            f"Local CV/VLM observation: {local_caption}\n"
            "Inspect these sequential frames and respond ONLY with raw JSON:\n"
            '{"description": "1-2 sentence forensic summary", "is_fighting": false, '
            '"is_stealing": false, "is_erratic": false, "confirm_emergency": false}'
        )

        parts = []
        for kf in keyframes_pil[:4]:
            buf = io.BytesIO()
            kf.save(buf, format="JPEG", quality=80)
            parts.append(types.Part.from_bytes(data=buf.getvalue(), mime_type="image/jpeg"))
        parts.append(types.Part.from_text(text=prompt))

        for model_id in GEMINI_MODELS[:3]:
            try:
                resp = client.models.generate_content(
                    model=model_id,
                    contents=parts,
                    config=types.GenerateContentConfig(temperature=0.1, max_output_tokens=512),
                )
                raw = (resp.text or "").strip()
                if not raw:
                    continue
                if raw.startswith("```"):
                    raw = raw.split("\n", 1)[-1].rsplit("```", 1)[0].strip()
                if raw.startswith("json"):
                    raw = raw[4:].strip()
                bs, be = raw.find("{"), raw.rfind("}")
                if bs >= 0 and be > bs:
                    raw = raw[bs:be + 1]
                parsed = json.loads(_clean_json_string(raw))
                return {
                    "description": str(parsed.get("description", "")).strip(),
                    "is_fighting": bool(parsed.get("is_fighting", False)),
                    "is_stealing": bool(parsed.get("is_stealing", False)),
                    "is_erratic": bool(parsed.get("is_erratic", False)),
                    "confirm_emergency": bool(parsed.get("confirm_emergency", False)),
                    "model": model_id,
                }
            except Exception as e:
                print(f"[SmartGate] Gemini {model_id} verify error: {e}")
                continue
    except Exception as e:
        print(f"[SmartGate] Gemini client error: {e}")
    return None
