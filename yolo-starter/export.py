"""Export a trained YOLOv8/YOLO11 detector and its ordered class names."""
import argparse
import json
from pathlib import Path
from ultralytics import YOLO

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('weights', help='Path to your trained best.pt')
    parser.add_argument('--imgsz', type=int, default=640, choices=[320,640,1280])
    args = parser.parse_args()
    model = YOLO(args.weights)
    if model.task != 'detect':
        raise ValueError('SortFlow needs a detection model, not a classification/segmentation model.')
    path = Path(model.export(format='onnx', imgsz=args.imgsz, batch=1,
                             dynamic=False, half=False, nms=False,
                             simplify=False, opset=17))
    import onnx
    exported = onnx.load(str(path))
    shape = [d.dim_value for d in exported.graph.output[0].type.tensor_type.shape.dim]
    names = [model.names[i] for i in range(len(model.names))]
    if len(shape) != 3 or (shape[1] != 4 + len(names) and shape[2] != 4 + len(names)):
        raise ValueError(f'Unexpected output {shape}. Use YOLOv8 or YOLO11 with raw detection output.')
    path.with_suffix('.classes.json').write_text(json.dumps(names, indent=2), encoding='utf-8')
    print(f'Upload {path} in SortFlow → Model setup.')
    print('Paste these class names, in this order:')
    print(', '.join(names))

if __name__ == '__main__':
    main()
