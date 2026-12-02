"""Train a material detector on YOUR annotated dataset, then evaluate it."""
import argparse
from ultralytics import YOLO

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--data', default='data.yaml')
    parser.add_argument('--model', default='yolo11n.pt')
    parser.add_argument('--epochs', type=int, default=100)
    parser.add_argument('--batch', type=int, default=16)
    parser.add_argument('--device', default='cpu', help='0 for NVIDIA GPU, mps for Apple Silicon, cpu otherwise')
    parser.add_argument('--imgsz', type=int, default=640)
    args = parser.parse_args()
    model = YOLO(args.model)
    model.train(data=args.data, epochs=args.epochs, imgsz=args.imgsz,
                batch=args.batch, device=args.device, project='runs/resource',
                name='detector', seed=42, deterministic=True)
    print('Training finished. Inspect the validation confusion matrix and per-class precision/recall.')
    print('Evaluate the saved best.pt on a separate test split before using it for routing.')

if __name__ == '__main__':
    main()
