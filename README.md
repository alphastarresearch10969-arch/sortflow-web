# SortFlow

[Open SortFlow](https://alphastarresearch10969-arch.github.io/sortflow-web/)

A browser-based resource-sorting demo. Try the sample, review uncertain detections,
and explore routing rules, storage bins, and activity.

The sample works immediately. To recognize your own images, open **Model setup**
and supply a compatible trained YOLOv8/YOLO11 ONNX detector with its class labels.
No trained model is bundled. Sample detections are illustrative and do not add to
inventory.

Images and browser models are processed on your device. Inventory and activity
stay in that browser; they are not shared between visitors. If you choose an
external inference API, images are sent to the endpoint you configure. A hosted
website requires an HTTPS API with this site's origin allowed.

## Publishing

In this repository's **Settings → Pages**, select **GitHub Actions**.
The included workflow prepares checksum-verified browser dependencies and publishes
only `dist/`. It runs when `main` changes or when launched manually from Actions.
The deployment result supplies the public website address.

For a local preview, run `python3 scripts/prepare_assets.py`, then
`python3 -m http.server 4173 --bind 127.0.0.1 --directory dist`.
Open the address printed by the server.

This repository contains the website and its build inputs. Runtime dependencies
are restored during deployment, and their license notices are included under
`dist/vendor/`. The optional YOLO starter is built from `yolo-starter/`.

SortFlow records routing decisions. It does not control sorting machinery.
