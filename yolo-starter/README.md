# SortFlow YOLO Starter

The website supports two real inference paths: a YOLOv8/YOLO11 ONNX detector in the browser, or a custom YOLO API running on your own machine/server. No trained material detector or labeled dataset is included. The sample scene on the website is an illustration with predefined detections.

## 1. Prepare detection data

Choose your actual resource taxonomy first. The initial website rules are `plastic, metal, paper, cardboard, glass, e_waste`. Change them to match your use case. Object names and materials are different: a generic `bottle` detection does not establish whether it is plastic or glass.

Capture realistic sorting scenes with multiple objects, varied lighting/backgrounds, occlusion, and damaged or crushed materials. Annotate one bounding box and class per resource. A folder of whole-image classification labels alone is insufficient for a detection model.

Organize the dataset with these folders (train/val/test should contain different physical objects or capture sessions):

- `images/train`, `images/val`, `images/test`
- `labels/train`, `labels/val`, `labels/test`

Each image has a same-stem `.txt` annotation. Each line is `class_id center_x center_y width height`, normalized to the original image width/height. IDs start at 0. For example `0 0.5 0.5 0.2 0.4` describes class 0 centered in the image, occupying 20% of its width and 40% of its height. Empty annotation files represent background-only images. Update `data.yaml` with the absolute dataset root and ordered classes. Remove its `test` field if that split is not prepared yet.

## 2. Install and train

Python 3.10 or later:

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python train.py --data data.yaml --device 0 --epochs 100 --batch 16
```

Use `--device cpu` if no NVIDIA GPU is available, or `--device mps` on supported Apple Silicon. These are starting parameters, not a validated training recipe. Set the batch size to fit your device. The first training run may download the official pretrained YOLO11n checkpoint. The script does not train anything until your own dataset is supplied. For repeatable work, save a dependency lockfile after verifying your environment.

Inspect per-class precision, recall, confusion matrix, and bounding-box mAP. Choose the confidence review threshold using held-out validation data, emphasizing harmful misroutes; a raw confidence score is not a calibrated probability. Keep a separate test set for final reporting. Nearby video frames or repeated photos of one object must not be split across training and test sets.

## 3. Use browser inference

```bash
python export.py runs/resource/detector/weights/best.pt --imgsz 640
```

In **Model setup → In this browser**, upload the exported `.onnx` file, paste the ordered class names printed by the script, and select the exported image size. The site runs a validation inference when loading the model. It supports raw YOLOv8/YOLO11 detection outputs with shape `[1, 4 + classes, predictions]` or its transpose, not segmentation, pose, YOLOv5 objectness outputs, or end-to-end `[1, N, 6]` exports. Matching class count cannot verify label semantics; you must supply the correct order.

The model file is saved in IndexedDB when space is available. Images remain in your browser in this mode. Execution uses float32 RGB inputs, centered gray letterboxing, a 0.15 detection floor, class-aware NMS at IoU 0.45, and a maximum of 100 final detections. The separately configured review threshold defaults to 0.75. Performance depends on your device; this initial version processes still images, including camera snapshots, not continuous live inference.

The website repeats validation when restoring a cached model. A failed replacement leaves the current model active. Storage warnings distinguish a model available for this visit from a saved model; keep the original ONNX file so you can reload it. The main project's `docs/MODEL_SETUP.md` describes supported shapes and recovery steps.

## 4. Optional Python inference API

```bash
export YOLO_WEIGHTS=/absolute/path/to/best.pt
export SORTFLOW_ORIGINS=http://localhost:4173,http://127.0.0.1:4173
export SORTFLOW_API_KEY='replace-with-your-own-long-random-key'
uvicorn server:app --host 127.0.0.1 --port 8000
```

Set an actual secret key; the value above is a placeholder. The server refuses to start without one. For the local edition, use http://127.0.0.1:8000/predict on the same computer. For remote browser access, configure an HTTPS reverse proxy, use an explicit CORS origin, and apply request size/rate limits at the proxy before sharing access. The API serializes calls to its single model instance and never accepts arbitrary model files or file paths from visitors. This is a small inference starter, not a multi-tenant production service. Configure appropriate GPU workers, operational logging, queue limits, monitoring, and authentication for your deployment.

In **Model setup → YOLO API**, enter `http://127.0.0.1:8000/predict` for local inference, or your HTTPS `/predict` endpoint for a remote server and the API key. The key stays in the tab's memory and must be re-entered after reload. The website sends the selected image directly to this endpoint as multipart form data under `file`; the server returns:

```json
{"detections":[{"label":"plastic","confidence":0.97,"box":[0.10,0.20,0.30,0.40]}]}
```

Unlike YOLO annotation files, API boxes use **left, top, width, height**, normalized to the original, EXIF-oriented image. The site validates the response and routes unknown labels to manual review. The API applies EXIF orientation before inference.

## 5. Routing and storage

Edit the **Routing rules** to map every model class to a storage code. Enable mandatory human review for classes that need it. Unknown classes, low confidence, and full bins are not confirmed automatically. Capacity is a count of objects, not mass or volume. For heterogeneous objects, replace this with a calibrated volume/weight workflow before relying on it operationally.

Review each detection, correct its class or destination if needed, and then confirm the batch. The website adds real detections to inventory once per batch and records the decision. Sample batches are recorded separately and never increment inventory. Clearing or reconciling a bin is a manual edit after physically moving its contents.

The website stores routing rules, inventory, and activity in this browser's localStorage. There is no shared team database, account-level synchronization, or backup. Export activity CSV before clearing browser data. Model files live separately in IndexedDB. The website records sorting instructions; it does not control conveyors, motors, robot arms, or PLCs.

## References

- Detection dataset format: https://docs.ultralytics.com/datasets/detect/
- Export: https://docs.ultralytics.com/modes/export/
- ONNX Runtime Web: https://onnxruntime.ai/docs/get-started/with-javascript/web.html
- FastAPI uploads: https://fastapi.tiangolo.com/tutorial/request-files/
- FastAPI CORS: https://fastapi.tiangolo.com/tutorial/cors/

The included launchers listen only on your own computer. Consult the included dependencies' licenses before distributing a derived commercial product.
