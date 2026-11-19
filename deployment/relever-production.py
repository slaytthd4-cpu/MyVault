"""Relever les fichiers applicatifs par SFTP pour comparer les versions."""

import hashlib
import importlib.util
import json
import os
from pathlib import Path, PurePosixPath
import stat
import subprocess

spec = importlib.util.spec_from_file_location("sftp_release", "deployment/sftp-release.py")
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)

PUBLIC_EXTENSIONS = {
    ".css", ".html", ".js", ".mjs", ".json", ".webmanifest",
    ".svg", ".png", ".jpeg", ".jpg", ".webp", ".ico", ".woff", ".woff2", ".txt",
}
IGNORED_DIRS = {"upload", "uploads", "exports", "backups", "node_modules"}

def snapshot(sftp, out):
    manifest = {}
    public_data = {
        path for path in subprocess.check_output(
            ["git", "ls-files", "-z", "--", "dist/data"]
        ).decode().split("\0") if path
    }

    def save(path, info):
        local = out / path
        local.parent.mkdir(exist_ok=True, parents=True)
        with sftp.open(str(path), "rb") as source, local.open("xb") as target:
            digest = hashlib.sha256()
            size = 0
            while data := source.read(256 * 1024):
                target.write(data)
                digest.update(data)
                size += len(data)
        after = sftp.lstat(str(path))
        if size != info.st_size or (after.st_size, after.st_mtime) != (info.st_size, info.st_mtime):
            raise RuntimeError(f"Fichier modifié pendant le relevé : {path}")
        manifest[str(path)] = {"sha256": digest.hexdigest(), "mode": stat.S_IMODE(info.st_mode)}

    def walk(directory, public):
        for item in sftp.listdir_attr(str(directory)):
            name = item.filename
            if name.startswith(".") or "/" in name or "\\" in name:
                continue
            path = directory / name
            if stat.S_ISDIR(item.st_mode):
                if name.casefold() not in IGNORED_DIRS:
                    walk(path, public)
                continue
            if not stat.S_ISREG(item.st_mode):
                continue
            if public:
                allowed = path.suffix.lower() in PUBLIC_EXTENSIONS
                if path.is_relative_to("dist/data"):
                    allowed = str(path) in public_data
            else:
                allowed = path.suffix.lower() in {".cjs", ".js", ".mjs", ".html"}
            if allowed:
                save(path, item)

    walk(PurePosixPath("dist"), public=True)
    walk(PurePosixPath("server"), public=False)
    for name in ("package.json", "package-lock.json"):
        item = sftp.lstat(name)
        if not stat.S_ISREG(item.st_mode):
            raise RuntimeError(f"Fichier applicatif inattendu : {name}")
        save(PurePosixPath(name), item)
    return manifest

if __name__ == "__main__":
    root = Path(os.environ["RUNNER_TEMP"]) / "myvault-source"
    (root / "live").mkdir(parents=True)
    with release.connect() as client:
        manifest = snapshot(client, root / "live")
    (root / "files.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"{len(manifest)} fichiers applicatifs relevés pour la comparaison.")
