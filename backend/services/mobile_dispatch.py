"""
SafeNest — Free Mobile Call-Alert Dispatch Hub (Zero-Twilio / Zero-Firebase)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Maintains persistent WebSocket connections to the mini Android Call-Alert app.
When a Stage-C or sustained critical incident occurs, sends an `incoming_call`
event so the Android app rings loudly like a phone call, shows the snapshot,
speaks the summary via TTS when answered, and posts back operator acknowledgment.
"""

from __future__ import annotations

import asyncio
import os
import threading
import time
from datetime import datetime
from typing import Any, Dict, List, Optional

from fastapi import WebSocket

CALL_COOLDOWN_S = float(os.environ.get("MOBILE_CALL_COOLDOWN_S", "45"))


class MobileDispatchHub:
    """Thread-safe hub bridging sync worker threads and async Android WebSockets."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._loop: Optional[asyncio.AbstractEventLoop] = None
        self._devices: Dict[str, Dict[str, Any]] = {}
        self._dashboard_listeners: List[WebSocket] = []
        self._last_call_by_video: Dict[str, float] = {}

    def set_event_loop(self, loop: asyncio.AbstractEventLoop) -> None:
        self._loop = loop

    async def register_device(self, device_id: str, device_name: str, ws: WebSocket, platform: str = "android") -> None:
        from services.db import upsert_alert_device
        try:
            self._loop = asyncio.get_running_loop()
        except RuntimeError:
            pass

        upsert_alert_device(device_id, device_name, platform)
        with self._lock:
            self._devices[device_id] = {
                "device_id": device_id,
                "device_name": device_name,
                "platform": platform,
                "ws": ws,
                "connected_at": datetime.utcnow().isoformat() + "Z",
                "last_seen": datetime.utcnow().isoformat() + "Z",
            }
        print(f"[MobileDispatch] Device connected: {device_name} ({device_id})")
        await self._broadcast_dashboard({
            "type": "mobile_device_status",
            "connected_count": len(self._devices),
            "devices": self.list_connected_devices(),
        })

    async def unregister_device(self, device_id: str) -> None:
        with self._lock:
            removed = self._devices.pop(device_id, None)
        if removed:
            print(f"[MobileDispatch] Device disconnected: {removed.get('device_name')} ({device_id})")
            await self._broadcast_dashboard({
                "type": "mobile_device_status",
                "connected_count": len(self._devices),
                "devices": self.list_connected_devices(),
            })

    def touch_device(self, device_id: str) -> None:
        with self._lock:
            if device_id in self._devices:
                self._devices[device_id]["last_seen"] = datetime.utcnow().isoformat() + "Z"

    def list_connected_devices(self) -> List[Dict[str, Any]]:
        with self._lock:
            return [
                {
                    "device_id": d["device_id"],
                    "device_name": d["device_name"],
                    "platform": d["platform"],
                    "connected_at": d["connected_at"],
                    "last_seen": d["last_seen"],
                    "online": True,
                }
                for d in self._devices.values()
            ]

    async def register_dashboard_ws(self, ws: WebSocket) -> None:
        with self._lock:
            self._dashboard_listeners.append(ws)

    def unregister_dashboard_ws(self, ws: WebSocket) -> None:
        with self._lock:
            if ws in self._dashboard_listeners:
                self._dashboard_listeners.remove(ws)

    async def _send_to_devices(self, payload: Dict[str, Any]) -> int:
        with self._lock:
            targets = list(self._devices.items())
        sent = 0
        dead: List[str] = []
        for dev_id, info in targets:
            ws: WebSocket = info["ws"]
            try:
                await ws.send_json(payload)
                sent += 1
            except Exception:
                dead.append(dev_id)
        for dev_id in dead:
            await self.unregister_device(dev_id)
        return sent

    async def _broadcast_dashboard(self, payload: Dict[str, Any]) -> None:
        with self._lock:
            listeners = list(self._dashboard_listeners)
        dead: List[WebSocket] = []
        for ws in listeners:
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.unregister_dashboard_ws(ws)

    def trigger_incoming_call(
        self,
        clip_id: str,
        video_id: str,
        video_name: str,
        stage: str,
        score: float,
        caption: str,
        snapshot_path: Optional[str] = None,
        force: bool = False,
    ) -> Dict[str, Any]:
        """
        Dispatch an incoming-call alert to all connected Android devices.
        Safe to call from synchronous background threads.
        """
        now = time.time()
        with self._lock:
            last_call = self._last_call_by_video.get(video_id, 0.0)
            if not force and (now - last_call < CALL_COOLDOWN_S):
                remaining = round(CALL_COOLDOWN_S - (now - last_call), 1)
                return {
                    "status": "cooldown",
                    "delivered": False,
                    "connected_devices": len(self._devices),
                    "message": f"Call alert cooldown active ({remaining}s remaining)",
                }
            device_count = len(self._devices)
            if device_count > 0:
                self._last_call_by_video[video_id] = now

        payload = {
            "type": "incoming_call",
            "clip_id": clip_id,
            "video_id": video_id,
            "camera_name": video_name,
            "stage": stage,
            "score": round(float(score), 2),
            "caption": caption,
            "snapshot_path": snapshot_path or f"/api/videos/{video_id}/frame",
            "timestamp": datetime.utcnow().isoformat() + "Z",
        }

        if device_count == 0:
            res = {
                "status": "no_devices",
                "delivered": False,
                "connected_devices": 0,
                "message": "Critical alert triggered, but no phone is connected to /phone-alert.",
            }
            if self._loop and self._loop.is_running():
                asyncio.run_coroutine_threadsafe(
                    self._broadcast_dashboard({"type": "call_dispatch_status", **res}),
                    self._loop,
                )
            return res

        if self._loop and self._loop.is_running():
            fut = asyncio.run_coroutine_threadsafe(self._send_to_devices(payload), self._loop)
            try:
                sent = fut.result(timeout=5)
            except Exception as e:
                return {
                    "status": "error",
                    "delivered": False,
                    "connected_devices": device_count,
                    "message": str(e),
                }
            res = {
                "status": "ringing" if sent > 0 else "no_devices",
                "delivered": sent > 0,
                "connected_devices": sent,
                "clip_id": clip_id,
                "message": f"Incoming call alert ringing on {sent} mobile device(s).",
            }
            asyncio.run_coroutine_threadsafe(
                self._broadcast_dashboard({"type": "call_dispatch_status", **res}),
                self._loop,
            )
            return res

        return {
            "status": "loop_unavailable",
            "delivered": False,
            "connected_devices": device_count,
            "message": "Server event loop not ready",
        }

    def record_response(
        self,
        clip_id: str,
        video_id: str,
        action: str,
        device_id: Optional[str] = None,
        caption: Optional[str] = None,
        stage: Optional[str] = None,
        score: Optional[float] = None,
    ) -> Dict[str, Any]:
        """Record an operator's call action (accepted / declined / false_alarm) and notify UI."""
        from services.db import save_mobile_alert_response
        row_id = save_mobile_alert_response(
            clip_id=clip_id,
            video_id=video_id,
            action=action,
            device_id=device_id,
            caption=caption,
            stage=stage,
            score=score,
        )
        event_msg = {
            "type": "mobile_call_response",
            "id": row_id,
            "clip_id": clip_id,
            "video_id": video_id,
            "device_id": device_id,
            "action": action,
            "timestamp": datetime.utcnow().isoformat() + "Z",
        }
        if self._loop and self._loop.is_running():
            asyncio.run_coroutine_threadsafe(self._broadcast_dashboard(event_msg), self._loop)
        return event_msg


mobile_hub = MobileDispatchHub()
