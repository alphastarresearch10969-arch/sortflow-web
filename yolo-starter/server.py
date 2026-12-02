"""Optional YOLO API. Load YOUR trusted weights on the server; never from requests.

YOLO_WEIGHTS=/path/to/best.pt SORTFLOW_API_KEY=... SORTFLOW_ORIGINS=https://your-site \
  uvicorn server:app --host 127.0.0.1 --port 8000
Place an HTTPS reverse proxy in front of this service for hosted-site access.
"""
import asyncio
import io
import os
import secrets
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, File, Header, HTTPException, UploadFile, Depends
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, ImageOps, UnidentifiedImageError
from starlette.concurrency import run_in_threadpool
from ultralytics import YOLO

MAX_BYTES = 10 * 1024 * 1024
Image.MAX_IMAGE_PIXELS = 40_000_000
api_key = os.environ.get('SORTFLOW_API_KEY', '')
weights = Path(os.environ.get('YOLO_WEIGHTS', 'best.pt'))
origins = [s.strip() for s in os.environ.get('SORTFLOW_ORIGINS', 'http://localhost:4173,http://127.0.0.1:4173').split(',') if s.strip()]
model = None
lock = asyncio.Lock()

@asynccontextmanager
async def lifespan(app):
    global model
    if not api_key:
        raise RuntimeError('Set SORTFLOW_API_KEY before starting this inference service.')
    if not weights.is_file():
        raise RuntimeError('Set YOLO_WEIGHTS to your trusted, trained detection checkpoint.')
    model = YOLO(str(weights))
    if model.task != 'detect':
        raise RuntimeError('A YOLO detection model is required.')
    yield

app = FastAPI(title='SortFlow YOLO Inference', lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=False,
                   allow_methods=['GET','POST'], allow_headers=['X-API-Key','Content-Type'])

async def authenticate(x_api_key: str | None = Header(default=None)):
    if not api_key or not secrets.compare_digest(x_api_key or '', api_key):
        raise HTTPException(status_code=401, detail='Invalid API key')

@app.get('/health', dependencies=[Depends(authenticate)])
def health():
    return {'ready': model is not None, 'classes': model.names if model else {}}

def run_model(image):
    result = model.predict(image, conf=0.15, iou=0.45, max_det=100, verbose=False)[0]
    detections = []
    if result.boxes is None:
        return detections
    for xyxy, confidence, cls in zip(result.boxes.xyxyn.cpu().tolist(),
                                     result.boxes.conf.cpu().tolist(),
                                     result.boxes.cls.cpu().tolist()):
        x1,y1,x2,y2 = [min(1.0,max(0.0,float(v))) for v in xyxy]
        if x2 <= x1 or y2 <= y1:
            continue
        detections.append({'label':result.names[int(cls)], 'confidence':float(confidence),
                           'box':[x1,y1,x2-x1,y2-y1]})
    return detections

@app.post('/predict', dependencies=[Depends(authenticate)])
async def predict(file: UploadFile = File(...)):
    try:
        if file.content_type not in {'image/jpeg','image/png','image/webp'}:
            raise HTTPException(status_code=415, detail='Upload JPG, PNG, or WebP.')
        data = await file.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            raise HTTPException(status_code=413, detail='Maximum image size is 10 MB.')
        try:
            with Image.open(io.BytesIO(data)) as source:
                if source.width * source.height > 40_000_000:
                    raise HTTPException(status_code=413, detail='Image exceeds 40 million pixels.')
                image = ImageOps.exif_transpose(source).convert('RGB')
                image.load()
        except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
            raise HTTPException(status_code=400, detail='Could not decode this image.')
        # One model instance, one inference at a time. Do not block the event loop.
        async with lock:
            detections = await run_in_threadpool(run_model, image)
        return {'detections': detections}
    finally:
        await file.close()
