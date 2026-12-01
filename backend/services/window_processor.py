"""
SafeNest — Shared 3-Tier Window Processor
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Processes a time window of BGR frames through:
  Tier 0: YOLO + ByteTrack + CLIP ViT-L/14 + signal scoring (local GPU/CPU)
  Tier 1: Qwen2.5-VL-3B forensic captioning (local GPU, gated by SmartGate)
  Tier 2: Gemini rate-limited verification (ONLY on borderline high-risk alerts)

Used identically by both video upload (_process_video_direct) and live webcam streaming.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

from services.model_manager import model_manager
from services.smart_gate import (
    build_local_caption,
    gemini_limiter,
    should_run_qwen,
    verify_borderline_with_gemini,
)
from workers.pipeline import compute_alert_score, extract_caption_threats, label_from_signals


def _select_keyframes_pil(timestamped_frames: List[Tuple[float, Any]], max_frames: int = 6) -> List[Any]:
    """Select action-biased keyframes (denser near the end) and convert to RGB PIL images."""
    import cv2
    from PIL import Image

    n = len(timestamped_frames)
    if n == 0:
        return []
    if n <= max_frames:
        indices = list(range(n))
    else:
        raw_idx = [
            0,
            n // 4,
            n // 2,
            int(n * 0.70),
            int(n * 0.85),
            n - 1,
        ]
        indices = sorted(set(min(i, n - 1) for i in raw_idx))

    return [
        Image.fromarray(cv2.cvtColor(timestamped_frames[i][1], cv2.COLOR_BGR2RGB))
        for i in indices
    ]


def process_window_frames(
    clip_id: str,
    video_id: str,
    video_source: str,
    timestamped_frames: List[Tuple[float, Any]],
    start_sec: float,
    end_sec: float,
    chunk_index: int = 0,
    window_index: int = 0,
    peak_motion: float = 0.25,
    mean_motion: float = 0.15,
    quality_score: float = 0.8,
    after_hours: bool = False,
    yolo_conf: float = 0.25,
) -> Dict[str, Any]:
    """
    Execute Tier 0 -> Tier 1 -> Tier 2 analysis on a single window of frames.
    Returns an EventJSON-compatible dictionary ready for DB + VectorDB ingest.
    """
    # ── Tier 0A: YOLO + ByteTrack ─────────────────────────────────────────────
    track_data = model_manager.analyze_window_frames(timestamped_frames, conf=yolo_conf, persist=True)
    people_max: int = track_data["people_max"]
    vehicle_max: int = track_data["vehicle_max"]
    contact_score: float = track_data["contact_score"]
    objects_seen: Dict[str, int] = track_data["objects_seen"]
    max_dwell: float = track_data["max_dwell"]

    # ── Tier 0B: Keyframes + CLIP Embedding + Zero-Shot Threat Scoring ────────
    kf_pil = _select_keyframes_pil(timestamped_frames, max_frames=6)
    clip_embedding = [0.0] * 768
    if kf_pil:
        try:
            from services.clip_search import encode_images
            clip_embedding = encode_images(kf_pil)
        except Exception as e:
            print(f"[WindowProcessor] CLIP encode warning: {e}")

    clip_threats = model_manager.classify_clip_threats(clip_embedding)
    mask_clip = model_manager.check_masked_intruder_clip(
        person_crops_bgr=track_data.get("person_crops_bgr")
    )

    # Initial signal scoring (before VLM caption) to gate Qwen & Gemini
    prelim_hyps, prelim_tags = label_from_signals(
        people_count=people_max,
        vehicle_count=vehicle_max,
        contact_score=contact_score,
        peak_motion=peak_motion,
        dwell_seconds=max_dwell,
        after_hours_flag=after_hours,
        caption="",
    )
    prelim_evidence = {
        "motion": round(peak_motion, 3),
        "overlap": round(contact_score, 4),
        "dwell_seconds": round(max_dwell, 1),
        "people_count": float(people_max),
        "vehicle_count": float(vehicle_max),
    }
    prelim_score, prelim_stage = compute_alert_score(
        evidence=prelim_evidence,
        after_hours_flag=after_hours,
        events_list=prelim_hyps,
        caption_threats=[],
    )

    # Boost prelim score if CLIP zero-shot detects masked intruder, strong threat semantics, or weapon object
    if mask_clip.get("detected") or (
        clip_threats.get("top_threat") == "masked_intruder"
        and clip_threats.get("threat_margin", 0.0) >= 0.015
    ):
        prelim_score = max(prelim_score, 0.85)
        prelim_stage = "C"
    elif any(k in ("knife", "scissors") for k in objects_seen):
        prelim_score = max(prelim_score, 0.72)
        prelim_stage = "C"
    elif clip_threats.get("threat_margin", 0.0) >= 0.018 and clip_threats.get("top_threat_score", 0.0) >= 0.18:
        prelim_score = max(prelim_score, 0.68)
        if prelim_stage == "none":
            prelim_stage = "B"

    # ── Tier 1: Local Qwen2.5-VL (gated) ──────────────────────────────────────
    vlm_flags = {
        "is_masked_intruder": False,
        "is_climbing_hazard": False,
        "is_fighting": False,
        "is_stealing": False,
        "is_erratic": False,
    }
    caption_text = ""
    vlm_source = "local-cv"
    qwen_ms = 0

    run_qwen, gate_reason = should_run_qwen(
        people_count=people_max,
        vehicle_count=vehicle_max,
        contact_score=contact_score,
        objects_seen=objects_seen,
        clip_threats=clip_threats,
        alert_score=prelim_score,
        alert_stage=prelim_stage,
        window_idx=window_index,
    )

    if run_qwen and kf_pil:
        qwen_res = model_manager.analyze_keyframes_qwen(kf_pil)
        if qwen_res and qwen_res.get("description"):
            caption_text = qwen_res["description"]
            vlm_flags["is_masked_intruder"] = qwen_res.get("is_masked_intruder", False)
            vlm_flags["is_climbing_hazard"] = qwen_res.get("is_climbing_hazard", False)
            vlm_flags["is_fighting"] = qwen_res.get("is_fighting", False)
            vlm_flags["is_stealing"] = qwen_res.get("is_stealing", False)
            vlm_flags["is_erratic"] = qwen_res.get("is_erratic", False)
            qwen_ms = qwen_res.get("inference_ms", 0)
            vlm_source = "qwen2.5-vl"

    # Count saved Gemini call whenever we avoided calling Gemini
    gemini_limiter.record_saved()

    # Determine masked intruder confirmation (Qwen flag OR strong CLIP head-crop match)
    qwen_explicitly_cleared_mask = (
        vlm_source == "qwen2.5-vl"
        and not vlm_flags["is_masked_intruder"]
        and not any(w in caption_text.lower() for w in ("mask", "balaclava", "bandana", "disguis", "face covering"))
        and mask_clip.get("margin", 0.0) < 0.025
    )
    masked_confirmed = bool(
        vlm_flags["is_masked_intruder"]
        or (mask_clip.get("detected") and not qwen_explicitly_cleared_mask)
        or (
            clip_threats.get("top_threat") == "masked_intruder"
            and clip_threats.get("threat_margin", 0.0) >= 0.018
            and not qwen_explicitly_cleared_mask
        )
    )

    if not caption_text:
        top_prelim_label = "masked_intruder" if masked_confirmed else (
            prelim_hyps[0]["label"] if prelim_hyps else "activity_detected"
        )
        caption_text = build_local_caption(
            people_count=people_max,
            vehicle_count=vehicle_max,
            objects_seen=objects_seen,
            dwell_seconds=max_dwell,
            top_label=top_prelim_label,
            start_sec=start_sec,
            end_sec=end_sec,
            clip_threats=clip_threats,
        )
        if masked_confirmed:
            caption_text = f"CRITICAL ALERT: Masked or disguised intruder detected. {caption_text}"

    # ── Final Signal Labeling + Alert Scoring ─────────────────────────────────
    hypotheses, tags = label_from_signals(
        people_count=people_max,
        vehicle_count=vehicle_max,
        contact_score=contact_score,
        peak_motion=peak_motion,
        dwell_seconds=max_dwell,
        after_hours_flag=after_hours,
        caption=caption_text,
    )

    if masked_confirmed and not any(h["label"] == "masked_intruder" for h in hypotheses):
        hypotheses.insert(0, {"label": "masked_intruder", "confidence": 0.92, "severity": "critical"})
    if vlm_flags["is_climbing_hazard"] and not any(h["label"] == "child_climbing_hazard" for h in hypotheses):
        hypotheses.insert(0, {"label": "child_climbing_hazard", "confidence": 0.88, "severity": "high"})
    if vlm_flags["is_fighting"] and not any(h["label"] == "physical_altercation" for h in hypotheses):
        hypotheses.insert(0, {"label": "physical_altercation", "confidence": 0.85, "severity": "high"})
    if vlm_flags["is_stealing"] and not any(h["label"] == "theft_detected" for h in hypotheses):
        hypotheses.insert(0, {"label": "theft_detected", "confidence": 0.85, "severity": "high"})
    if any(k in ("knife", "scissors") for k in objects_seen) and not any(h["label"] == "sharp_object_hazard" for h in hypotheses):
        hypotheses.insert(0, {"label": "sharp_object_hazard", "confidence": 0.90, "severity": "critical"})

    caption_threats = extract_caption_threats(caption_text)
    evidence = {
        "motion": round(peak_motion, 3),
        "overlap": round(contact_score, 4),
        "dwell_seconds": round(max_dwell, 1),
        "people_count": float(people_max),
        "vehicle_count": float(vehicle_max),
        "vlm_flags": {
            "masked_intruder": masked_confirmed,
            "climbing_hazard": vlm_flags["is_climbing_hazard"],
            "fighting": vlm_flags["is_fighting"],
            "stealing": vlm_flags["is_stealing"],
            "erratic": vlm_flags["is_erratic"],
        },
        "mask_check": mask_clip,
        "vlm_source": vlm_source,
        "gate_reason": gate_reason,
    }

    alert_score, alert_stage = compute_alert_score(
        evidence=evidence,
        after_hours_flag=after_hours,
        events_list=hypotheses,
        caption_threats=caption_threats,
    )

    if masked_confirmed:
        alert_score = max(alert_score, 0.88)
        alert_stage = "C"
        if "masked_intruder" not in tags:
            tags.insert(0, "masked_intruder")
    elif vlm_flags["is_climbing_hazard"]:
        alert_score = max(alert_score, 0.84)
        alert_stage = "C"
        if "child_safety" not in tags:
            tags.insert(0, "child_safety")
    elif vlm_flags["is_fighting"] or vlm_flags["is_stealing"] or (
        vlm_flags["is_erratic"] and (people_max >= 1 or peak_motion >= 0.15)
    ):
        alert_score = max(alert_score, 0.78)
        alert_stage = "C"
    elif clip_threats.get("threat_margin", 0.0) >= 0.025 and clip_threats.get("top_threat") in (
        "climbing_hazard", "violence", "weapon", "intrusion", "stealing", "fire_smoke", "fallen"
    ):
        alert_score = max(alert_score, 0.76)
        alert_stage = "C"

    # ── Tier 2: Optional Rate-Limited Gemini Borderline Tie-Breaker ───────────
    gem_verify = verify_borderline_with_gemini(
        session_id=video_id,
        keyframes_pil=kf_pil,
        local_caption=caption_text,
        alert_score=alert_score,
    )
    if gem_verify:
        vlm_source = f"{vlm_source}+gemini-verify"
        evidence["vlm_source"] = vlm_source
        if gem_verify.get("description"):
            caption_text = gem_verify["description"]
        if gem_verify.get("confirm_emergency") or gem_verify.get("is_fighting") or gem_verify.get("is_stealing"):
            alert_score = max(alert_score, 0.78)
            alert_stage = "C"
            if gem_verify.get("is_fighting"):
                hypotheses.insert(0, {"label": "physical_altercation", "confidence": 0.90, "severity": "high"})
            elif gem_verify.get("is_stealing"):
                hypotheses.insert(0, {"label": "theft_detected", "confidence": 0.88, "severity": "high"})

    top_event = hypotheses[0] if hypotheses else {"label": "activity_detected", "confidence": 0.4}
    info = model_manager.get_device_info()

    start_ms = round(start_sec * 1000.0, 1)
    end_ms = round(end_sec * 1000.0, 1)

    return {
        "clip_id": clip_id,
        "video_source": video_source,
        "chunk_index": chunk_index,
        "window_index": window_index,
        "time": {
            "start_ms": start_ms,
            "end_ms": end_ms,
            "duration_ms": round(end_ms - start_ms, 1),
            "first_detection_ms": track_data["first_detection_ms"],
            "last_detection_ms": track_data["last_detection_ms"],
        },
        "start": round(start_sec, 2),
        "end": round(end_sec, 2),
        "duration": round(end_sec - start_sec, 2),
        "quality_score": round(quality_score, 3),
        "detections": {
            "people_count": people_max,
            "vehicle_count": vehicle_max,
            "peak_motion": round(peak_motion, 4),
            "mean_motion": round(mean_motion, 4),
            "contact_score": round(contact_score, 4),
            "objects": objects_seen if objects_seen else None,
        },
        "tracks": track_data["track_summaries"],
        "track_count": len(track_data["track_summaries"]),
        "event": {
            "label": top_event["label"],
            "confidence": round(float(top_event.get("confidence", 0.5)), 3),
        },
        "hypotheses": hypotheses,
        "events_detected": hypotheses,
        "evidence": evidence,
        "caption": caption_text,
        "tags": list(dict.fromkeys(tags + [top_event["label"]])),
        "alert": {
            "score": round(float(alert_score), 3),
            "stage": alert_stage,
            "reason": f"Activity: {top_event['label']}",
        },
        "_clip_embedding": clip_embedding,
        "_track_trajectories": track_data["track_trajectories"],
        "_benchmark": {
            "qwen_inference_ms": qwen_ms,
            "vlm_source": vlm_source,
            "yolo_model": info["yolo_model"],
        },
        "processed_at": datetime.utcnow().isoformat() + "Z",
        "processing_gpu": f"{info['gpu_name']} ({info['yolo_model']})",
    }
