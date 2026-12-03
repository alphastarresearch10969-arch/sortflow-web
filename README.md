# SortFlow

[Open SortFlow](https://alphastarresearch10969-arch.github.io/sortflow-web/)

A browser-based resource-sorting demo. Try the sample, review uncertain detections,
and explore routing rules, storage bins, and activity.

The sample works immediately and does not add to inventory. For your own objects,
choose **Camera → Allow camera → Start recognition**. The first use
loads the roughly 11 MB MIRA YOLO model automatically. Its five classes are glass,
metal, paper, plastic, and trash. Trash needs a routing rule or manual destination;
cardboard and electronics are not separate classes in this model.

Choose a camera or use **Flip camera** on a phone, then Start again. Select **Pause & review**
to keep one result and check its destinations before confirming. Live results never
change inventory. **Stop camera**, leaving the station, or hiding the page releases
the camera. Hold the camera steady; results update as each frame finishes.

For a photo, choose **Photo**, select an image, then choose **Scan photo**. The
detector loads automatically on first use. Model settings are hidden on the public
website; custom models and API connections remain available in the local developer
app. Existing public API preferences are ignored so photos stay on the device.

The opening scene is an AI-generated practice image with illustrative results.
Switch between Objects and Illustration to explore the review flow. Neither sample
is a recognition benchmark. Plus Jakarta Sans is self-hosted under the SIL Open
Font License; its license is included in `dist/assets/FONT-LICENSE.txt`.
Test recognition on your objects and inspect uncertain results.

Phone cameras require the HTTPS website. Computer cameras also work on localhost.
Allow camera access in your browser; microphone access is not requested. Each device
uses its own camera, not a remote phone-to-computer feed.

Images and browser models are processed on your device. Inventory and activity
stay in that browser; they are not shared between visitors. The public website uses
on-device inference. Custom model and API setup belongs to the private developer app.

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
The MIRA weights are not committed: the app downloads the pinned model from
[Jeremy341/MIRA-AI](https://huggingface.co/Jeremy341/MIRA-AI) and verifies its byte count
and SHA-256 before use. Model-card and embedded license metadata differ (MIT where
applicable versus AGPL-3.0); retain the publisher's terms when reusing the model.
For an ignored local copy, run `python3 scripts/install_model.py` before previewing.

SortFlow records routing decisions. It does not control sorting machinery.
