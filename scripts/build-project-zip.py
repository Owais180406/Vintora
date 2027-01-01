#!/usr/bin/env python3
"""
Builds a clean, secret-free, proxy-safe downloadable archive of VINTORA:
  public/downloads/VINTORA_COMPLETE_PROJECT.zip

- Preserves ALL original files on disk (never modifies src/assets/images/*).
- Excludes node_modules, dist, .git, .aistudio, .gmp_cache, logs, certs,
  real .env files (keeps .env.example and .env.template), public/downloads, and chat screenshots
  under public/assets/aistudio.
- Optimizes temporary copies of oversized JPEGs (>250 KB) via ImageMagick
  (strip metadata + quality 82 progressive) so the archive stays well below
  Cloud Run's 32 MiB HTTP/1.1 proxy response ceiling while preserving all 43
  images at crisp visual fidelity and full resolution.
- Runs full CRC, path, size, and secret-non-leak verification before finishing.
"""
import argparse
import hashlib
import os
import pathlib
import re
import shutil
import subprocess
import tempfile
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / 'public' / 'downloads'
DEFAULT_ZIP_NAME = 'VINTORA_COMPLETE_PROJECT.zip'

# Cloud Run non-streaming HTTP/1.1 proxy cap is 32 MiB (33,554,432 bytes).
# Keep strict headroom so downloads never trigger HTTP 500 through HTTPS proxies.
MAX_PROXY_SAFE_BYTES = 28 * 1024 * 1024

EXCLUDE_TOP_DIRS = {'node_modules', 'dist', '.git', '.gmp_cache', '.aistudio', '__pycache__'}
EXCLUDE_EXTS = {'.log', '.pem', '.key', '.p12', '.pfx'}
SECRET_ENV_NAMES = [
    'GEMINI_API_KEY', 'SQL_PASSWORD', 'SQL_ADMIN_PASSWORD', 'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET', 'PAYPAL_CLIENT_SECRET', 'RAZORPAY_KEY_SECRET',
    'CHECKOUT_SECRET_KEY', 'ADYEN_API_KEY', 'PAYMENT_WEBHOOK_SECRET',
    'COINBASE_COMMERCE_API_KEY', 'NOWPAYMENTS_API_KEY', 'BITPAY_API_TOKEN',
    'RESEND_API_KEY', 'DHL_API_KEY', 'TCS_API_KEY',
]
REQUIRED_FILES = [
    'VINTORA/README.md',
    'VINTORA/package.json',
    'VINTORA/bun.lock',
    'VINTORA/.env.example',
    'VINTORA/.env.template',
    'VINTORA/.gitignore',
    'VINTORA/server.ts',
    'VINTORA/api/index.ts',
    'VINTORA/vercel.json',
    'VINTORA/Dockerfile',
    'VINTORA/render.yaml',
    'VINTORA/railway.json',
    'VINTORA/tsconfig.json',
    'VINTORA/vite.config.ts',
    'VINTORA/index.html',
    'VINTORA/src/App.tsx',
    'VINTORA/src/components/VintoraLogo.tsx',
    'VINTORA/src/lib/env.ts',
    'VINTORA/src/lib/apiClient.ts',
    'VINTORA/src/db/index.ts',
    'VINTORA/src/db/schema.ts',
    'VINTORA/scripts/verify-env.ts',
    'VINTORA/.github/workflows/ci.yml',
]


def should_skip_dir(rel_dir: pathlib.Path, dirname: str) -> bool:
    if dirname in EXCLUDE_TOP_DIRS:
        return True
    candidate = (rel_dir / dirname).as_posix()
    if candidate in {'public/downloads', 'public/assets/aistudio'}:
        return True
    return False


def optimize_jpeg_copy(src: pathlib.Path, tmp_dir: pathlib.Path, has_convert: bool) -> pathlib.Path:
    if not has_convert or src.suffix.lower() not in {'.jpg', '.jpeg'} or src.stat().st_size < 200_000:
        return src
    dst = tmp_dir / f'{hashlib.md5(str(src).encode()).hexdigest()}_{src.name}'
    try:
        res = subprocess.run(
            [
                'convert', str(src),
                '-strip',
                '-sampling-factor', '4:2:0',
                '-interlace', 'Plane',
                '-quality', '82',
                str(dst),
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=15,
            check=False,
        )
        if res.returncode == 0 and dst.exists() and 0 < dst.stat().st_size < src.stat().st_size:
            return dst
    except Exception:
        pass
    return src


def build_zip(zip_name: str = DEFAULT_ZIP_NAME) -> None:
    if not re.fullmatch(r'[A-Za-z0-9._-]+\.zip', zip_name):
        raise ValueError(f'Unsafe zip filename: {zip_name}')
    zip_path = OUT_DIR / zip_name
    tmp_zip_path = OUT_DIR / f'.{zip_name}.tmp'
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    has_convert = shutil.which('convert') is not None
    active_secrets = [
        os.environ[k].strip()
        for k in SECRET_ENV_NAMES
        if k in os.environ and len(os.environ[k].strip()) >= 6
    ]

    orig_img_bytes = 0
    packed_img_bytes = 0
    file_count = 0

    with tempfile.TemporaryDirectory(prefix='vintora_zip_stage_') as tmp_str:
        tmp_dir = pathlib.Path(tmp_str)
        with zipfile.ZipFile(tmp_zip_path, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
            for dirpath, dirnames, filenames in os.walk(ROOT):
                rel_dir = pathlib.Path(dirpath).relative_to(ROOT)
                dirnames[:] = sorted(d for d in dirnames if not should_skip_dir(rel_dir, d))
                for fname in sorted(filenames):
                    if fname == '.DS_Store':
                        continue
                    if fname.startswith('.env') and fname not in {'.env.example', '.env.template'}:
                        continue
                    if pathlib.Path(fname).suffix.lower() in EXCLUDE_EXTS:
                        continue
                    if rel_dir == pathlib.Path('public/downloads'):
                        continue
                    full_path = pathlib.Path(dirpath) / fname
                    rel_path = full_path.relative_to(ROOT)
                    src_to_pack = full_path
                    if rel_path.parts[:3] == ('src', 'assets', 'images'):
                        orig_img_bytes += full_path.stat().st_size
                        src_to_pack = optimize_jpeg_copy(full_path, tmp_dir, has_convert)
                        packed_img_bytes += src_to_pack.stat().st_size
                    arcname = f'VINTORA/{rel_path.as_posix()}'
                    zf.write(src_to_pack, arcname)
                    file_count += 1

    # Verify archive integrity, exclusions, size ceiling, and zero secret leaks
    with zipfile.ZipFile(tmp_zip_path, 'r') as zf:
        bad = zf.testzip()
        if bad is not None:
            raise RuntimeError(f'Corrupt zip entry detected: {bad}')
        names = zf.namelist()
        excluded_hits = [
            n for n in names
            if (
                '/node_modules/' in n
                or '/dist/' in n
                or '/.git/' in n
                or '/.aistudio/' in n
                or '/.gmp_cache/' in n
                or '/public/downloads/' in n
                or '/public/assets/aistudio/' in n
                or (os.path.basename(n).startswith('.env') and os.path.basename(n) not in {'.env.example', '.env.template'})
                or n.lower().endswith(('.pem', '.key', '.log', '.p12', '.pfx'))
            )
        ]
        if excluded_hits:
            raise RuntimeError(f'Excluded files found in zip: {excluded_hits}')

        missing = [r for r in REQUIRED_FILES if r not in names]
        if missing:
            raise RuntimeError(f'Missing required files in zip: {missing}')

        leaked = []
        if active_secrets:
            for info in zf.infolist():
                if info.file_size > 2_000_000:
                    continue
                if info.filename.lower().endswith(('.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.ico', '.woff2')):
                    continue
                text = zf.read(info.filename).decode('utf-8', errors='ignore')
                for s in active_secrets:
                    if s in text:
                        leaked.append(info.filename)
                        break
        if leaked:
            raise RuntimeError(f'Secret value leak detected in zip entries: {leaked}')

        bank_logos = [n for n in names if n.startswith('VINTORA/public/assets/bank-logos/')]
        app_images = [n for n in names if n.startswith('VINTORA/src/assets/images/')]

    final_size = tmp_zip_path.stat().st_size
    if final_size > MAX_PROXY_SAFE_BYTES:
        raise RuntimeError(
            f'Archive size {final_size} bytes exceeds safe proxy limit {MAX_PROXY_SAFE_BYTES} bytes!'
        )

    # Atomic replace + readable permissions (0644)
    os.chmod(tmp_zip_path, 0o644)
    os.replace(tmp_zip_path, zip_path)

    sha256 = hashlib.sha256(zip_path.read_bytes()).hexdigest()
    print(f'ZIP_OK path={zip_path.relative_to(ROOT)}')
    print(f'FILES={file_count} APP_IMAGES={len(app_images)} BANK_LOGOS={len(bank_logos)}')
    print(f'IMAGES_BEFORE_MB={orig_img_bytes/1048576:.2f} IMAGES_AFTER_MB={packed_img_bytes/1048576:.2f}')
    print(f'SIZE_BYTES={final_size} SIZE_MIB={final_size/1048576:.2f} LIMIT_MIB={MAX_PROXY_SAFE_BYTES/1048576:.2f}')
    print(f'SHA256={sha256}')
    print(f'TESTZIP=OK EXCLUDED_HITS=0 SECRETS_CHECKED={len(active_secrets)} LEAKS=0 REQUIRED_OK={len(REQUIRED_FILES)}/{len(REQUIRED_FILES)}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Build VINTORA downloadable project ZIP.')
    parser.add_argument('--name', default=DEFAULT_ZIP_NAME, help='Output zip filename inside public/downloads/')
    args = parser.parse_args()
    build_zip(args.name)
