#!/usr/bin/env python3
"""Install the pinned MIRA detector locally without committing weights to Git."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import tempfile
import urllib.request

ROOT = Path(__file__).resolve().parents[1]


def install(source=None):
    spec = json.loads((ROOT / 'dist/models/mira.json').read_text())
    destination = ROOT / 'dist/models' / spec['name']
    destination.parent.mkdir(parents=True, exist_ok=True)
    staged = None
    try:
        with tempfile.NamedTemporaryFile(dir=destination.parent, delete=False) as handle:
            staged = Path(handle.name)
            if source:
                with Path(source).open('rb') as original:
                    shutil.copyfileobj(original, handle)
            else:
                with urllib.request.urlopen(spec['url'], timeout=90) as response:
                    shutil.copyfileobj(response, handle)
        data = staged.read_bytes()
        if len(data) != spec['bytes'] or hashlib.sha256(data).hexdigest() != spec['sha256']:
            raise ValueError('Model size/checksum mismatch; the installed copy was not changed.')
        staged.replace(destination)
        print(f'Installed {destination.name} ({len(data):,} bytes, checksum verified).')
        return destination
    finally:
        if staged and staged.exists():
            staged.unlink()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--from-file', type=Path, help='Use an existing unchanged MIRA ONNX file')
    install(parser.parse_args().from_file)
