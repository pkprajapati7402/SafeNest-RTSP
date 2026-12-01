"""
SafeNest — Unified Thread-Safe Model Manager
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Loads and shares neural models across upload processing and live webcam feeds:
  1. YOLO (yolo26m / yolo11m fallback) + ByteTrack tracking (FP16 on CUDA)
  2. CLIP ViT-L/14 zero-shot threat classification (reuses clip_search)
  3. Qwen2.5-VL-3B-Instruct (FP16 on CUDA >= 8 GB VRAM, local forensic VLM)

Designed specifically to fit comfortably inside a 15.8 GB NVIDIA T4 GPU (~8-9 GB total)
while falling back gracefully on CPU-only laptops.
"""

from __future__ import annotations

import json
import os
import threading
import time
from typing import Any, Dict, List, Optional, Tuple

from services.gemini_synthesis import _clean_json_string
from workers.pipeline import max_pairwise_iou

# ─── Configuration ────────────────────────────────────────────────────────────

YOLO_CANDIDATES = [
    os.environ.get("YOLO_MODEL", "").strip(),
    "yolo26m.pt",
    "yolo11m.pt",
    "yolo11s.pt",
    "yolo11n.pt",
]
YOLO_CANDIDATES = [m for m in YOLO_CANDIDATES if m]

YOLO_CONF = float(os.environ.get("YOLO_CONF", "0.25"))
MASK_CLIP_MARGIN = float(os.environ.get("MASK_CLIP_MARGIN", "0.008"))
QWEN_MODEL_ID = os.environ.get("QWEN_MODEL_ID", "Qwen/Qwen2.5-VL-3B-Instruct")
ENABLE_QWEN_ENV = os.environ.get("ENABLE_QWEN", "auto").strip().lower()

EXPANDED_OBJECTS = {
    "backpack", "handbag", "suitcase", "bottle", "chair",
    "cell phone", "laptop", "knife", "scissors", "fire hydrant",
}
HIGH_RISK_OBJECTS = {"knife", "scissors"}
VEHICLE_CLASSES = {"car", "truck", "bus", "motorcycle", "bicycle", "forklift"}

# Zero-shot CLIP threat prompts (encoded once on first use, ~1ms per window thereafter)
CLIP_THREAT_PROMPTS: Dict[str, str] = {
    "masked_intruder": "camera frame of a masked intruder wearing a ski mask, balaclava, bandana, or face covering",
    "climbing_hazard": "camera frame of a child or person climbing onto a balcony railing, window ledge, stool, or high furniture",
    "violence":   "camera frame of people fighting, punching, or physically attacking",
    "stealing":   "camera frame of a person stealing or concealing an item from a shelf or table",
    "fallen":     "camera frame of a person or child fallen unconscious or lying on the floor",
    "weapon":     "camera frame of a person or child holding or reaching for a sharp knife, scissors, or weapon",
    "intrusion":  "camera frame of a hooded or disguised intruder breaking in or prowling suspiciously",
    "fire_smoke": "camera frame showing fire, flames, stove burner flame, or heavy smoke",
    "normal":     "camera frame of an unmasked person or child sitting or walking safely indoors with bare face visible",
}

MASK_POSITIVE_PROMPTS: List[str] = [
    "a camera frame of a person wearing a ski mask, balaclava, face mask, cloth, or scarf covering their nose and mouth",
    "a camera frame of a masked or disguised intruder hiding their face with a mask, bandana, or hood",
]
MASK_NEGATIVE_PROMPTS: List[str] = [
    "a camera frame of a person with a completely bare uncovered face, visible nose, and visible mouth",
    "a camera frame of an unmasked person with bare skin on their chin, mouth, and nose",
]


class ModelManager:
    """Thread-safe singleton managing YOLO, CLIP threat vectors, and Qwen2.5-VL."""

    def __init__(self) -> None:
        self._init_lock = threading.Lock()
        self._yolo_lock = threading.Lock()
        self._live_yolo_lock = threading.Lock()
        self._qwen_lock = threading.Lock()

        self._yolo_model = None
        self._yolo_name: str = "unloaded"
        self._live_yolo_model = None  # separate instance so live ByteTrack state stays clean

        self._qwen_model = None
        self._qwen_processor = None
        self._qwen_status: str = "uninitialized"  # uninitialized | ready | disabled | error
        self._qwen_reason: str = ""

        self._clip_prompt_vecs: Optional[Dict[str, List[float]]] = None
        self._mask_pos_vecs: Optional[List[List[float]]] = None
        self._mask_neg_vecs: Optional[List[List[float]]] = None
        self._device: Optional[str] = None
        self._vram_gb: float = 0.0

    def get_device_info(self) -> Dict[str, Any]:
        """Inspect CUDA availability and GPU VRAM once."""
        if self._device is None:
            try:
                import torch
                if torch.cuda.is_available():
                    self._device = "cuda"
                    props = torch.cuda.get_device_properties(0)
                    self._vram_gb = round(props.total_memory / (1024 ** 3), 2)
                    gpu_name = props.name
                else:
                    self._device = "cpu"
                    self._vram_gb = 0.0
                    gpu_name = "CPU"
            except Exception:
                self._device = "cpu"
                self._vram_gb = 0.0
                gpu_name = "CPU"
        else:
            gpu_name = "CUDA" if self._device == "cuda" else "CPU"
            if self._device == "cuda":
                try:
                    import torch
                    gpu_name = torch.cuda.get_device_properties(0).name
                except Exception:
                    pass

        return {
            "device": self._device,
            "gpu_name": gpu_name,
            "vram_gb": self._vram_gb,
            "yolo_model": self._yolo_name,
            "qwen_model": QWEN_MODEL_ID,
            "qwen_status": self._qwen_status,
            "qwen_reason": self._qwen_reason,
        }

    # ─── YOLO ─────────────────────────────────────────────────────────────────

    def _load_yolo_instance(self):
        from ultralytics import YOLO
        info = self.get_device_info()
        # On CPU-only laptops, prefer smaller models if user didn't force one
        candidates = list(YOLO_CANDIDATES)
        if info["device"] == "cpu" and not os.environ.get("YOLO_MODEL"):
            candidates = ["yolo26s.pt", "yolo11s.pt", "yolo11n.pt"]

        last_err = None
        for model_name in candidates:
            try:
                m = YOLO(model_name)
                if info["device"] == "cuda":
                    m.to("cuda")
                self._yolo_name = model_name
                print(f"[ModelManager] Loaded YOLO: {model_name} on {info['device'].upper()}")
                return m
            except Exception as e:
                last_err = e
                print(f"[ModelManager] YOLO candidate '{model_name}' failed: {e}")
        raise RuntimeError(f"Failed to load any YOLO model: {last_err}")

    def get_yolo(self):
        if self._yolo_model is None:
            with self._init_lock:
                if self._yolo_model is None:
                    self._yolo_model = self._load_yolo_instance()
        return self._yolo_model

    def get_live_yolo(self):
        if self._live_yolo_model is None:
            with self._init_lock:
                if self._live_yolo_model is None:
                    self._live_yolo_model = self._load_yolo_instance()
        return self._live_yolo_model

    def reset_live_tracker(self) -> None:
        """Reset ByteTrack state when a new webcam session starts."""
        with self._live_yolo_lock:
            if self._live_yolo_model is not None:
                try:
                    self._live_yolo_model.predictor = None
                except Exception:
                    pass

    def track_live_frame(self, frame_bgr: Any, conf: float = YOLO_CONF) -> Dict[str, Any]:
        """
        Run fast single-frame YOLO + ByteTrack for live webcam overlay.
        Returns normalized bounding boxes [0..1] + counts so React canvas draws smoothly.
        """
        yolo = self.get_live_yolo()
        info = self.get_device_info()
        use_cuda = info["device"] == "cuda"
        h, w = frame_bgr.shape[:2]

        with self._live_yolo_lock:
            ctx = None
            if use_cuda:
                import torch
                ctx = torch.amp.autocast("cuda", dtype=torch.float16)
            try:
                if ctx is not None:
                    with ctx:
                        results = yolo.track(
                            source=frame_bgr,
                            conf=conf,
                            iou=0.5,
                            tracker="bytetrack.yaml",
                            persist=True,
                            verbose=False,
                        )
                else:
                    results = yolo.track(
                        source=frame_bgr,
                        conf=conf,
                        iou=0.5,
                        tracker="bytetrack.yaml",
                        persist=True,
                        verbose=False,
                    )
            except Exception:
                results = yolo(frame_bgr, conf=conf, verbose=False)

        boxes_out: List[Dict[str, Any]] = []
        people_boxes_px: List[List[float]] = []
        people_count = 0
        vehicle_count = 0
        objects_seen: Dict[str, int] = {}

        if results and results[0].boxes is not None:
            res = results[0]
            for box in res.boxes:
                cid = int(box.cls[0])
                cname = res.names[cid]
                xyxy = box.xyxy[0].tolist()
                bconf = float(box.conf[0])
                tid = int(box.id[0]) if box.id is not None else None

                if cname == "person":
                    people_count += 1
                    people_boxes_px.append(xyxy)
                elif cname in VEHICLE_CLASSES:
                    vehicle_count += 1
                elif cname in EXPANDED_OBJECTS:
                    objects_seen[cname] = objects_seen.get(cname, 0) + 1
                else:
                    continue  # keep overlay focused on relevant surveillance classes

                boxes_out.append({
                    "x1": round(xyxy[0] / max(w, 1), 4),
                    "y1": round(xyxy[1] / max(h, 1), 4),
                    "x2": round(xyxy[2] / max(w, 1), 4),
                    "y2": round(xyxy[3] / max(h, 1), 4),
                    "label": cname,
                    "conf": round(bconf, 2),
                    "track_id": tid,
                    "high_risk": cname in HIGH_RISK_OBJECTS,
                })

        contact_score = max_pairwise_iou(people_boxes_px) if len(people_boxes_px) >= 2 else 0.0
        return {
            "boxes": boxes_out,
            "people_boxes_px": people_boxes_px,
            "people_count": people_count,
            "vehicle_count": vehicle_count,
            "objects": objects_seen,
            "contact_score": round(contact_score, 4),
        }

    def analyze_window_frames(
        self,
        timestamped_frames: List[Tuple[float, Any]],
        conf: float = YOLO_CONF,
        persist: bool = True,
    ) -> Dict[str, Any]:
        """
        Run batch YOLO + ByteTrack across sampled frames of an active window.
        Computes real person tracks, dwell_seconds, contact_score (max pairwise IoU),
        and expanded object detections.
        """
        if not timestamped_frames:
            return {
                "people_max": 0, "vehicle_max": 0, "contact_score": 0.0,
                "objects_seen": {}, "track_summaries": [], "track_trajectories": [],
                "max_dwell": 0.0, "first_detection_ms": None, "last_detection_ms": None,
            }

        yolo = self.get_yolo()
        info = self.get_device_info()
        use_cuda = info["device"] == "cuda"
        bgr_only = [f for _, f in timestamped_frames]

        with self._yolo_lock:
            # Reset predictor between independent clips so IDs don't leak across videos
            try:
                yolo.predictor = None
            except Exception:
                pass
            try:
                if use_cuda:
                    import torch
                    with torch.amp.autocast("cuda", dtype=torch.float16):
                        results = yolo.track(
                            source=bgr_only,
                            conf=conf,
                            iou=0.5,
                            tracker="bytetrack.yaml",
                            persist=persist,
                            verbose=False,
                        )
                else:
                    results = yolo.track(
                        source=bgr_only,
                        conf=conf,
                        iou=0.5,
                        tracker="bytetrack.yaml",
                        persist=persist,
                        verbose=False,
                    )
            except Exception as e:
                print(f"[ModelManager] Tracking fallback ({e})")
                results = yolo(bgr_only, conf=conf, verbose=False)

        people_max = 0
        vehicle_max = 0
        contact_score = 0.0
        person_tracks: Dict[int, List[Tuple[float, List[float]]]] = {}
        person_crops_bgr: List[Any] = []
        objects_seen: Dict[str, int] = {}
        first_det_ms: Optional[float] = None
        last_det_ms: Optional[float] = None

        for (ts, frame_bgr), res in zip(timestamped_frames, results):
            if res.boxes is None or len(res.boxes) == 0:
                continue
            person_boxes_frame: List[List[float]] = []
            np_, nv_ = 0, 0

            for box in res.boxes:
                cid = int(box.cls[0])
                cname = res.names[cid]
                xyxy = box.xyxy[0].tolist()

                if cname == "person":
                    np_ += 1
                    person_boxes_frame.append(xyxy)
                    if len(person_crops_bgr) < 6:
                        crop = self._extract_head_crop(frame_bgr, xyxy)
                        if crop is not None:
                            person_crops_bgr.append(crop)
                    if first_det_ms is None:
                        first_det_ms = ts * 1000.0
                    last_det_ms = ts * 1000.0
                    if box.id is not None:
                        tid = int(box.id[0])
                        person_tracks.setdefault(tid, []).append((ts, xyxy))
                elif cname in VEHICLE_CLASSES:
                    nv_ += 1
                    if first_det_ms is None:
                        first_det_ms = ts * 1000.0
                    last_det_ms = ts * 1000.0
                elif cname in EXPANDED_OBJECTS:
                    objects_seen[cname] = objects_seen.get(cname, 0) + 1

            people_max = max(people_max, np_)
            vehicle_max = max(vehicle_max, nv_)
            if len(person_boxes_frame) >= 2:
                contact_score = max(contact_score, max_pairwise_iou(person_boxes_frame))

        track_summaries: List[Dict[str, Any]] = []
        track_trajectories: List[Dict[str, Any]] = []
        for tid, tdata in person_tracks.items():
            if len(tdata) >= 2:
                dwell = max(0.0, tdata[-1][0] - tdata[0][0])
                track_summaries.append({
                    "id": f"p{tid}",
                    "dwell_seconds": round(dwell, 2),
                    "entry_ms": round(tdata[0][0] * 1000.0, 1),
                    "exit_ms": round(tdata[-1][0] * 1000.0, 1),
                })
                track_trajectories.append({
                    "id": f"p{tid}",
                    "points": [
                        [round(t * 1000.0, 1), round(b[0], 1), round(b[1], 1)]
                        for t, b in tdata
                    ],
                })

        max_dwell = max((t["dwell_seconds"] for t in track_summaries), default=0.0)
        # Fallback dwell estimate if a single person appeared on 1 frame or without track ID
        if max_dwell == 0.0 and people_max > 0 and len(timestamped_frames) >= 2:
            max_dwell = round(timestamped_frames[-1][0] - timestamped_frames[0][0], 2)

        return {
            "people_max": people_max,
            "vehicle_max": vehicle_max,
            "contact_score": round(contact_score, 4),
            "objects_seen": objects_seen,
            "track_summaries": track_summaries,
            "track_trajectories": track_trajectories,
            "person_crops_bgr": person_crops_bgr,
            "max_dwell": max_dwell,
            "first_detection_ms": round(first_det_ms, 1) if first_det_ms is not None else None,
            "last_detection_ms": round(last_det_ms, 1) if last_det_ms is not None else None,
        }

    def _extract_head_crop(self, frame_bgr: Any, xyxy: List[float]) -> Optional[Any]:
        """Crop the upper 55% of a person box (head/face/mask region) with a slight margin."""
        if frame_bgr is None:
            return None
        h, w = frame_bgr.shape[:2]
        x1, y1, x2, y2 = xyxy
        bw = max(1.0, x2 - x1)
        bh = max(1.0, y2 - y1)
        cx1 = max(0, int(x1 - bw * 0.08))
        cx2 = min(w, int(x2 + bw * 0.08))
        cy1 = max(0, int(y1 - bh * 0.05))
        cy2 = min(h, int(y1 + bh * 0.58))
        if cx2 - cx1 < 24 or cy2 - cy1 < 24:
            return None
        return frame_bgr[cy1:cy2, cx1:cx2]

    def check_masked_intruder_clip(
        self,
        frame_bgr: Any = None,
        person_boxes_px: Optional[List[List[float]]] = None,
        person_crops_bgr: Optional[List[Any]] = None,
    ) -> Dict[str, Any]:
        """
        Zero-shot CLIP face/upper-body classifier for masked / disguised intruders.
        Compares positive mask prompts vs negative bare-face prompts on person head crops.
        """
        import cv2
        import numpy as np
        from PIL import Image
        from services.clip_search import encode_images, encode_text

        crops: List[Any] = list(person_crops_bgr or [])
        if not crops and frame_bgr is not None:
            if person_boxes_px:
                for b in person_boxes_px[:4]:
                    c = self._extract_head_crop(frame_bgr, b)
                    if c is not None:
                        crops.append(c)
            if not crops:
                # Fallback when masked close-up face causes YOLO to miss 'person': inspect upper-center frame
                h, w = frame_bgr.shape[:2]
                center_crop = frame_bgr[int(h * 0.05):int(h * 0.85), int(w * 0.15):int(w * 0.85)]
                if center_crop.size > 0:
                    crops.append(center_crop)

        if not crops:
            return {"detected": False, "margin": 0.0, "pos_score": 0.0, "neg_score": 0.0}

        try:
            if self._mask_pos_vecs is None or self._mask_neg_vecs is None:
                with self._init_lock:
                    if self._mask_pos_vecs is None:
                        self._mask_pos_vecs = [encode_text(p) for p in MASK_POSITIVE_PROMPTS]
                        self._mask_neg_vecs = [encode_text(p) for p in MASK_NEGATIVE_PROMPTS]

            pil_crops = [
                Image.fromarray(cv2.cvtColor(c, cv2.COLOR_BGR2RGB))
                for c in crops[:4]
            ]
            # Evaluate each crop individually so 1 masked intruder among multiple people triggers immediately
            best_margin = -1.0
            best_pos = 0.0
            best_neg = 0.0
            for p_img in pil_crops:
                vec = np.asarray(encode_images([p_img]), dtype=np.float32)
                pos = max(float(np.dot(vec, np.asarray(tv, dtype=np.float32))) for tv in self._mask_pos_vecs)
                neg = max(float(np.dot(vec, np.asarray(tv, dtype=np.float32))) for tv in self._mask_neg_vecs)
                margin = pos - neg
                if margin > best_margin:
                    best_margin = margin
                    best_pos = pos
                    best_neg = neg

            detected = best_margin >= MASK_CLIP_MARGIN and best_pos >= 0.15
            return {
                "detected": bool(detected),
                "margin": round(best_margin, 4),
                "pos_score": round(best_pos, 4),
                "neg_score": round(best_neg, 4),
            }
        except Exception as e:
            print(f"[ModelManager] Masked-intruder CLIP check skipped: {e}")
            return {"detected": False, "margin": 0.0, "pos_score": 0.0, "neg_score": 0.0}

    # ─── CLIP Zero-Shot Threat Scoring ────────────────────────────────────────

    def classify_clip_threats(self, clip_vec: List[float]) -> Dict[str, Any]:
        """
        Compare a 768-dim L2-normalized CLIP image vector against pre-encoded threat prompts.
        Costs ~1ms and 0 API calls.
        """
        if not clip_vec or len(clip_vec) != 768 or all(v == 0.0 for v in clip_vec):
            return {"scores": {}, "top_threat": None, "top_threat_score": 0.0, "threat_margin": 0.0}

        try:
            import numpy as np
            from services.clip_search import encode_text

            if self._clip_prompt_vecs is None:
                with self._init_lock:
                    if self._clip_prompt_vecs is None:
                        self._clip_prompt_vecs = {
                            k: encode_text(prompt)
                            for k, prompt in CLIP_THREAT_PROMPTS.items()
                        }

            img_v = np.asarray(clip_vec, dtype=np.float32)
            scores: Dict[str, float] = {}
            for k, tvec in self._clip_prompt_vecs.items():
                scores[k] = round(float(np.dot(img_v, np.asarray(tvec, dtype=np.float32))), 4)

            normal_score = scores.get("normal", 0.0)
            threat_items = [(k, v) for k, v in scores.items() if k != "normal"]
            top_threat, top_score = max(threat_items, key=lambda kv: kv[1])
            return {
                "scores": scores,
                "top_threat": top_threat,
                "top_threat_score": top_score,
                "threat_margin": round(top_score - normal_score, 4),
            }
        except Exception as e:
            print(f"[ModelManager] CLIP threat classification skipped: {e}")
            return {"scores": {}, "top_threat": None, "top_threat_score": 0.0, "threat_margin": 0.0}

    # ─── Local Qwen2.5-VL Forensic VLM ────────────────────────────────────────

    def _ensure_qwen_loaded(self) -> bool:
        if self._qwen_status == "ready":
            return True
        if self._qwen_status in ("disabled", "error"):
            return False

        with self._init_lock:
            if self._qwen_status == "ready":
                return True
            if self._qwen_status in ("disabled", "error"):
                return False

            info = self.get_device_info()
            if ENABLE_QWEN_ENV == "false":
                self._qwen_status = "disabled"
                self._qwen_reason = "Disabled via ENABLE_QWEN=false"
                return False

            if ENABLE_QWEN_ENV == "auto":
                if info["device"] != "cuda":
                    self._qwen_status = "disabled"
                    self._qwen_reason = "CUDA GPU not detected (running CPU fallback)"
                    print(f"[ModelManager] Qwen skipped: {self._qwen_reason}")
                    return False
                if info["vram_gb"] < 8.5:
                    self._qwen_status = "disabled"
                    self._qwen_reason = f"VRAM {info['vram_gb']} GB < 8.5 GB threshold"
                    print(f"[ModelManager] Qwen skipped: {self._qwen_reason}")
                    return False

            try:
                import torch
                from transformers import Qwen2_5_VLForConditionalGeneration, AutoProcessor

                cache_dir = os.environ.get(
                    "HF_HOME",
                    os.path.join(os.path.dirname(__file__), "..", ".hf_cache"),
                )
                os.makedirs(cache_dir, exist_ok=True)
                dtype = torch.float16 if info["device"] == "cuda" else torch.float32

                print(f"[ModelManager] Loading {QWEN_MODEL_ID} ({dtype}, sdpa)...")
                self._qwen_model = Qwen2_5_VLForConditionalGeneration.from_pretrained(
                    QWEN_MODEL_ID,
                    torch_dtype=dtype,
                    attn_implementation="sdpa",
                    device_map="auto" if info["device"] == "cuda" else None,
                    cache_dir=cache_dir,
                )
                if info["device"] == "cpu":
                    self._qwen_model.to("cpu")
                self._qwen_model.eval()

                self._qwen_processor = AutoProcessor.from_pretrained(
                    QWEN_MODEL_ID,
                    min_pixels=256 * 28 * 28,
                    max_pixels=448 * 28 * 28,
                    cache_dir=cache_dir,
                )
                self._qwen_status = "ready"
                self._qwen_reason = f"Loaded {QWEN_MODEL_ID}"
                print(f"[ModelManager] ✅ {QWEN_MODEL_ID} ready on {info['device'].upper()}")
                return True
            except Exception as e:
                self._qwen_status = "error"
                self._qwen_reason = str(e)
                print(f"[ModelManager] ⚠️ Qwen2.5-VL load failed (using YOLO+CLIP fallback): {e}")
                return False

    def analyze_keyframes_qwen(self, keyframes_pil: List[Any]) -> Optional[Dict[str, Any]]:
        """
        Run local Qwen2.5-VL forensic captioning on 4-6 keyframes.
        Returns None if Qwen is unavailable/disabled so SmartGate can decide fallback.
        """
        if not keyframes_pil or not self._ensure_qwen_loaded():
            return None

        import torch
        try:
            from qwen_vl_utils import process_vision_info
        except ImportError as e:
            print(f"[ModelManager] qwen-vl-utils missing ({e}); skipping Qwen")
            return None

        prompt_text = (
            f"You are a SafeNest household child-safety & home security analyst reviewing {len(keyframes_pil)} sequential frames.\n"
            "Output ONLY raw JSON with no markdown.\n"
            "Describe what people or children are doing, focusing on faces (masked/disguised or bare), climbing on railings/windows/furniture, "
            "reaching near stoves or sharp objects (knives/scissors), physical contact, fallen persons, or unsafe behavior.\n"
            "Set is_masked_intruder=true if ANY person is wearing a ski mask, balaclava, bandana, cloth mask, "
            "or disguise covering their nose/mouth/face.\n"
            "Set is_climbing_hazard=true if a child or person is climbing onto a railing, window ledge, balcony, stool, or high furniture.\n"
            "Set is_stealing=true ONLY if an item is concealed or taken suspiciously.\n"
            "Set is_fighting=true if anyone strikes, punches, kicks, or grapples another person.\n"
            "Set is_erratic=true if movement is sudden, panicked, or unsafe.\n"
            'Format: {"description": "...", "is_masked_intruder": false, "is_climbing_hazard": false, "is_fighting": false, "is_stealing": false, "is_erratic": false}'
        )

        messages = [{
            "role": "user",
            "content": [
                *[{"type": "image", "image": kf} for kf in keyframes_pil],
                {"type": "text", "text": prompt_text},
            ],
        }]

        t0 = time.time()
        with self._qwen_lock:
            try:
                text_input = self._qwen_processor.apply_chat_template(
                    messages, tokenize=False, add_generation_prompt=True
                )
                image_inputs, video_inputs = process_vision_info(messages)
                device = "cuda" if self.get_device_info()["device"] == "cuda" else "cpu"
                inputs = self._qwen_processor(
                    text=[text_input],
                    images=image_inputs,
                    videos=video_inputs,
                    padding=True,
                    return_tensors="pt",
                ).to(device)

                with torch.no_grad():
                    output_ids = self._qwen_model.generate(
                        **inputs,
                        max_new_tokens=200,
                        do_sample=False,
                    )

                generated_ids = [
                    out[len(inp):]
                    for inp, out in zip(inputs.input_ids, output_ids)
                ]
                raw = self._qwen_processor.batch_decode(
                    generated_ids,
                    skip_special_tokens=True,
                    clean_up_tokenization_spaces=False,
                )[0].strip()

                elapsed_ms = round((time.time() - t0) * 1000)
                bs, be = raw.find("{"), raw.rfind("}")
                if bs >= 0 and be > bs:
                    raw = raw[bs:be + 1]

                parsed = json.loads(_clean_json_string(raw))
                return {
                    "description": str(parsed.get("description", "")).strip(),
                    "is_masked_intruder": bool(parsed.get("is_masked_intruder", False)),
                    "is_climbing_hazard": bool(parsed.get("is_climbing_hazard", False)),
                    "is_fighting": bool(parsed.get("is_fighting", False)),
                    "is_stealing": bool(parsed.get("is_stealing", False)),
                    "is_erratic": bool(parsed.get("is_erratic", False)),
                    "inference_ms": elapsed_ms,
                    "model": QWEN_MODEL_ID,
                }
            except Exception as e:
                print(f"[ModelManager] Qwen inference error: {e}")
                return None


model_manager = ModelManager()
