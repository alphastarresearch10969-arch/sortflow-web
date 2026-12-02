#!/usr/bin/env python3
"""Restore pinned browser assets; check every download before replacing files."""
import argparse
import hashlib
import json
from pathlib import Path
import sys
import tempfile
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parents[1]


def digest(data):
    return hashlib.sha256(data).hexdigest()


def prepare_asset(root, asset, check=False):
    target = root / asset['path']
    if target.is_file() and digest(target.read_bytes()) == asset['sha256']:
        return 'verified'
    if check:
        raise ValueError('Missing or changed asset: ' + asset['path'])
    with urllib.request.urlopen(asset['url'], timeout=90) as response:
        data = response.read(32 * 1024 * 1024 + 1)
    if len(data) > 32 * 1024 * 1024 or digest(data) != asset['sha256']:
        raise ValueError('Checksum mismatch: ' + asset['path'])
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as handle:
            temporary = Path(handle.name)
            handle.write(data)
        temporary.replace(target)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)
    return 'downloaded and verified'


STARTER_PATH = 'dist/downloads/sortflow-yolo-starter.zip'


def starter_members(root):
    return {'yolo-starter/' + path.name: path.read_bytes()
            for path in sorted((root / 'yolo-starter').iterdir())
            if path.is_file() and path.suffix in ('.py', '.txt', '.md', '.yaml')}


def check_starter(root):
    """Check both the member list and bytes, without changing or rebuilding anything."""
    expected = starter_members(root)
    try:
        with zipfile.ZipFile(root / STARTER_PATH) as archive:
            names = archive.namelist()
            if len(names) != len(expected) or set(names) != set(expected):
                raise ValueError('Starter file list differs from source')
            for name, data in expected.items():
                if archive.read(name) != data:
                    raise ValueError('Starter file differs from source: ' + name)
    except (OSError, ValueError, zipfile.BadZipFile, RuntimeError) as error:
        raise ValueError('Missing, changed or outdated starter download: ' + STARTER_PATH +
                         '. Run scripts/prepare_assets.py to rebuild it.') from error
    return 'verified against source'


def build_starter(root):
    target = root / STARTER_PATH
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as handle:
            temporary = Path(handle.name)
        with zipfile.ZipFile(temporary, 'w', zipfile.ZIP_DEFLATED) as archive:
            for name, data in starter_members(root).items():
                info = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0))
                info.compress_type = zipfile.ZIP_DEFLATED
                archive.writestr(info, data)
        temporary.replace(target)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Verify without network access or changes')
    args = parser.parse_args()
    manifest = json.loads((ROOT / 'scripts/vendor-manifest.json').read_text())
    try:
        for asset in manifest['assets']:
            print(asset['path'] + ': ' + prepare_asset(ROOT, asset, args.check))
        if args.check:
            print(STARTER_PATH + ': ' + check_starter(ROOT))
        else:
            build_starter(ROOT)
            print('YOLO starter download rebuilt from source.')
    except (OSError, ValueError) as error:
        print(str(error), file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
