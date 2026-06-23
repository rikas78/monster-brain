"""
BB-1 / Big Brain One — Client Python per Raspberry Pi 4 + PiCar-X
====================================================================
- Si connette via WebSocket al backend SIM IS REAL / Monster Brain
- Cattura frame dalla camera USB (UVC, default /dev/video0)
- Riconosce volti opzionalmente (face_recognition) e tracking
- Invia frame + sensori al backend (~ogni 500ms)
- Riceve comandi motori dal backend e li applica via il modulo PiCar-X
  GIA' presente nel progetto utente (importato dinamicamente)

USO:
  pip3 install websockets opencv-python numpy face_recognition  # face_recognition opzionale
  BB1_WS_URL=wss://<tuo-backend>/api/bb1/ws \
    BB1_CAMERA_INDEX=0 \
    PICARX_MODULE=picarx \
    python3 bb1_client.py
====================================================================
"""

import os
import json
import asyncio
import base64
import time
import importlib
import logging
import signal
from typing import Optional, Dict, Any

try:
    import websockets
except ImportError:
    raise SystemExit("Manca 'websockets'. Installa: pip3 install websockets")

try:
    import cv2
except ImportError:
    cv2 = None

try:
    import numpy as np
except ImportError:
    np = None

try:
    import face_recognition  # opzionale
    HAVE_FACE = True
except Exception:
    HAVE_FACE = False

logging.basicConfig(level=logging.INFO, format="%(asctime)s [bb1] %(message)s")
log = logging.getLogger("bb1")


# ============================================================
# Adapter PiCar-X (NON RISCRIVE il codice motori esistente!)
# ============================================================
class PiCarAdapter:
    """Carica dinamicamente il modulo PiCar-X gia' presente sul Raspberry.
    Cerca metodi noti (set_dir_servo_angle, forward, backward, stop, ecc.).
    Se non riesce a caricare, simula via log (modalità DRY-RUN)."""

    def __init__(self, module_name: Optional[str] = None):
        self.module_name = module_name or os.environ.get("PICARX_MODULE")
        self.px = None
        self.dry_run = False
        if self.module_name:
            try:
                mod = importlib.import_module(self.module_name)
                # Esistono due API tipiche di PiCar-X (sunfounder):
                # 1) classe Picarx → istanziabile
                # 2) modulo con funzioni globali forward/backward/...
                if hasattr(mod, "Picarx"):
                    self.px = mod.Picarx()
                    log.info("PiCar-X class instantiated from %s", self.module_name)
                else:
                    self.px = mod
                    log.info("PiCar-X module loaded as functions: %s", self.module_name)
            except Exception as e:
                log.warning("PICARX module load failed (%s); DRY-RUN attivo", e)
                self.dry_run = True
        else:
            log.warning("PICARX_MODULE non impostato; DRY-RUN attivo")
            self.dry_run = True

    def _call(self, name: str, *args, **kwargs):
        if self.dry_run:
            log.info("[DRY] %s%s", name, args)
            return None
        # prova metodi noti
        fn = getattr(self.px, name, None) or getattr(self.px, name.lower(), None)
        if fn:
            try:
                return fn(*args, **kwargs)
            except Exception as e:
                log.warning("call %s failed: %s", name, e)
        else:
            log.warning("method %s not found in PiCar-X module", name)
        return None

    def stop(self):
        self._call("stop")

    def forward(self, speed: int):
        self._call("forward", speed)

    def backward(self, speed: int):
        self._call("backward", abs(speed))

    def set_dir(self, angle: int):
        # Sunfounder API: set_dir_servo_angle
        ok = self._call("set_dir_servo_angle", angle)
        if ok is None:
            self._call("setDir", angle)

    def emergency_stop(self):
        self.stop()
        self.set_dir(0)

    def get_distance(self) -> Optional[float]:
        # Sunfounder PiCar-X ha ultrasonic.read()
        try:
            if hasattr(self.px, "get_distance"):
                return float(self.px.get_distance())
            us = getattr(self.px, "ultrasonic", None)
            if us and hasattr(us, "read"):
                return float(us.read())
        except Exception:
            pass
        return None


# ============================================================
# Camera + face detection
# ============================================================
class Camera:
    def __init__(self, index: int = 0, width: int = 320, height: int = 240, fps_target: int = 10):
        if cv2 is None:
            raise RuntimeError("OpenCV non installato (pip install opencv-python)")
        self.cap = cv2.VideoCapture(index)
        self.cap.set(cv2.CAP_PROP_FRAME_WIDTH, width)
        self.cap.set(cv2.CAP_PROP_FRAME_HEIGHT, height)
        self.cap.set(cv2.CAP_PROP_FPS, fps_target)
        if not self.cap.isOpened():
            raise RuntimeError(f"Camera index {index} non disponibile")

    def grab(self):
        ok, frame = self.cap.read()
        return frame if ok else None

    def release(self):
        try: self.cap.release()
        except: pass


def detect_face_offset(frame) -> Optional[Dict[str, Any]]:
    """Ritorna {x_offset_norm: -1..1, area_ratio: 0..1} se trova un volto."""
    if not HAVE_FACE or frame is None or np is None:
        return None
    try:
        small = cv2.resize(frame, (0, 0), fx=0.5, fy=0.5)
        rgb = cv2.cvtColor(small, cv2.COLOR_BGR2RGB)
        locations = face_recognition.face_locations(rgb, model="hog")
        if not locations:
            return None
        top, right, bottom, left = max(locations, key=lambda b: (b[2] - b[0]) * (b[1] - b[3]))
        cx = (left + right) / 2
        cy = (top + bottom) / 2
        h, w = small.shape[:2]
        x_off = (cx - w / 2) / (w / 2)
        area = ((right - left) * (bottom - top)) / (w * h)
        return {"x_offset_norm": round(x_off, 3), "area_ratio": round(area, 3)}
    except Exception as e:
        log.warning("face detect error: %s", e)
        return None


def encode_jpeg_b64(frame, quality: int = 60) -> Optional[str]:
    ok, buf = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, quality])
    if not ok: return None
    return base64.b64encode(buf.tobytes()).decode("ascii")


# ============================================================
# Main loop
# ============================================================
class BB1Client:
    def __init__(self):
        self.ws_url = os.environ.get("BB1_WS_URL")
        if not self.ws_url:
            raise SystemExit("BB1_WS_URL non impostato (es: wss://your.app/api/bb1/ws)")
        self.cam_index = int(os.environ.get("BB1_CAMERA_INDEX", "0"))
        self.frame_interval = float(os.environ.get("BB1_FRAME_INTERVAL", "0.7"))
        self.car = PiCarAdapter()
        self.cam = Camera(index=self.cam_index)
        self._stop = False

    def stop(self, *_):
        log.info("Stopping BB-1 client...")
        self._stop = True
        try: self.car.emergency_stop()
        except: pass

    async def run(self):
        signal.signal(signal.SIGINT, self.stop)
        signal.signal(signal.SIGTERM, self.stop)
        log.info("BB-1 connecting to %s", self.ws_url)
        while not self._stop:
            try:
                async with websockets.connect(self.ws_url, max_size=2_000_000) as ws:
                    log.info("connected")
                    sender = asyncio.create_task(self._send_loop(ws))
                    receiver = asyncio.create_task(self._recv_loop(ws))
                    done, pending = await asyncio.wait(
                        {sender, receiver}, return_when=asyncio.FIRST_COMPLETED
                    )
                    for t in pending: t.cancel()
            except Exception as e:
                log.warning("ws disconnected: %s — retry in 3s", e)
                await asyncio.sleep(3)
        self.car.emergency_stop()
        self.cam.release()
        log.info("BB-1 stopped.")

    async def _send_loop(self, ws):
        last_frame = 0.0
        while not self._stop:
            await asyncio.sleep(0.05)
            now = time.time()
            if now - last_frame < self.frame_interval:
                continue
            frame = self.cam.grab()
            if frame is None: continue
            last_frame = now
            b64 = encode_jpeg_b64(frame, quality=55)
            if b64:
                await ws.send(json.dumps({"type": "frame", "data": b64}))
            sensors = {}
            d = self.car.get_distance()
            if d is not None: sensors["obstacle_cm"] = d
            face = detect_face_offset(frame)
            if face: sensors["face"] = face
            sensors["have_face_lib"] = HAVE_FACE
            await ws.send(json.dumps({"type": "sensors", "data": sensors}))

    async def _recv_loop(self, ws):
        async for raw in ws:
            try:
                msg = json.loads(raw)
            except Exception:
                continue
            if msg.get("type") == "hello":
                log.info("hello from server, client_id=%s", msg.get("client_id"))
                continue
            if msg.get("type") != "command":
                continue
            action = msg.get("action")
            speed = int(msg.get("speed") or 0)
            angle = int(msg.get("angle") or 0)
            log.info("CMD %s speed=%s angle=%s (%s)", action, speed, angle, msg.get("reasoning",""))
            try:
                if action == "stop":
                    self.car.stop()
                    self.car.set_dir(0)
                elif action == "forward":
                    self.car.set_dir(0)
                    self.car.forward(max(0, speed))
                elif action == "backward":
                    self.car.set_dir(0)
                    self.car.backward(abs(speed))
                elif action == "left":
                    self.car.set_dir(angle if angle < 0 else -25)
                    self.car.forward(max(0, abs(speed)))
                elif action == "right":
                    self.car.set_dir(angle if angle > 0 else 25)
                    self.car.forward(max(0, abs(speed)))
                # auto-stop dopo duration_ms
                d = int(msg.get("duration_ms") or 0)
                if d > 0 and action != "stop":
                    await asyncio.sleep(d / 1000.0)
                    self.car.stop()
            except Exception as e:
                log.exception("apply cmd failed: %s", e)
            try:
                await ws.send(json.dumps({"type": "ack", "action": action}))
            except: pass


if __name__ == "__main__":
    asyncio.run(BB1Client().run())
