"""Prevent accidental publication of credentials, private exports or unreviewed imagery."""
from pathlib import Path
import hashlib
import json
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]
APPROVALS = "docs/public-images.json"
FORBIDDEN_EXTENSIONS = {
    ".sqlite3", ".sqlite", ".db", ".xlsx", ".xls", ".xlsm",
    ".pdf", ".zip", ".pem", ".key", ".pfx", ".p12",
    ".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".tiff",
}
PATTERNS = {
    "bot_access_token": re.compile(r"\b[0-9]{7,15}:[A-Za-z0-9_-]{30,}\b"),
    "service_credential": re.compile(r"(?i)\b(?:github_pat_|ghp_|gho_|sk-proj-)[A-Za-z0-9_-]{12,}"),
    "local_profile_path": re.compile(r"(?i)(?:[A-Z]:[\\/](?:Users|Documents)[\\/][^\\/\s]+|/(?:home|Users)/[^/\s]+/)"),
    "ipv4_address": re.compile(r"\b(?!127\.0\.0\.1\b)(?:\d{1,3}\.){3}\d{1,3}\b"),
    "private_key": re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----"),
}

def require(condition, message):
    if not condition:
        raise SystemExit(message)

def image_format(data):
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "PNG"
    if data.startswith(b"\xff\xd8\xff"):
        return "JPEG"
    if data.startswith(b"RIFF") and data[8:12] == b"WEBP":
        return "WEBP"
    return None

def main():
    # The Git index defines the content that will be published, not ignored
    # local build products, virtual environments or private working data.
    raw = subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT)
    tracked = {name.decode("utf-8") for name in raw.split(b"\0") if name}
    require(APPROVALS in tracked, "Missing tracked image approvals")
    require(subprocess.run(["git", "diff", "--quiet", "--"], cwd=ROOT).returncode == 0,
            "Tracked working tree differs from the publication index")
    images = json.loads((ROOT / APPROVALS).read_text(encoding="utf-8"))["images"]
    require(set(images) <= tracked, "Image approvals refer to untracked files")
    count = 0
    for name in sorted(tracked):
        file = ROOT / name
        require(file.is_file() and not file.is_symlink() and file.resolve().is_relative_to(ROOT),
                f"Unexpected path: {name}")
        require(not (file.name.startswith(".env") and file.name != ".env.example"),
                f"Private environment file: {name}")
        if name in images:
            item = images[name]
            require(name.startswith(("assets/screenshots/", "miniapp/assets/", "docs/rhythm-v")),
                    f"Image outside approved locations: {name}")
            require(file.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"},
                    f"Unexpected approved file extension: {name}")
            require(0 < file.stat().st_size == item["bytes"] < 3_000_000,
                    f"Unexpected image size: {name}")
            data = file.read_bytes()
            require(image_format(data) == item["format"],
                    f"Unexpected image format: {name}")
            require(hashlib.sha256(data).hexdigest() == item["sha256"],
                    f"Image hash changed; review before publication: {name}")
            count += 1
            continue
        require(file.suffix.lower() not in FORBIDDEN_EXTENSIONS,
                f"Unexpected binary export or unreviewed image: {name}")
        if name == "scripts/check_public.py":
            continue
        try:
            contents = file.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            raise SystemExit(f"Unrecognized non-text content: {name}")
        for label, regex in PATTERNS.items():
            require(not regex.search(contents), f"Privacy check failed ({label}): {name}")
    require(count == len(images), "Unverified approved image")
    print(f"Release privacy check passed: {len(tracked)} tracked files, {count} approved images")

if __name__ == "__main__":
    main()
