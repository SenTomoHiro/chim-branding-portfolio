"""Recover an image build from a successful Pages artifact or the published site."""
import hashlib
import json
import os
import re
import subprocess
import tarfile
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote
from urllib.request import urlopen

TARGET = Path("public/site-next/images")
PREFIX = "site-next/images/"
SITE = "https://sentomohiro.github.io/chim-branding-portfolio/"


def expected_files(manifest):
    if not isinstance(manifest, dict) or not manifest:
        raise ValueError("Empty image manifest")
    expected = {}
    for key, entry in manifest.items():
        if not key.startswith(("media/", "site-next/sources/")) or any(
            part in ("", ".", "..") for part in key.split("/")
        ):
            raise ValueError("Invalid source path")
        for variant in entry["variants"]:
            for fmt in ("avif", "webp"):
                path = variant[fmt].removeprefix("/")
                if not path.startswith(PREFIX + key + "/"):
                    raise ValueError("Invalid variant directory")
                relative = path[len(PREFIX):]
                if not re.fullmatch(r"[0-9a-f]{12}-[0-9]+\." + fmt, path[len(PREFIX + key + "/"):]):
                    raise ValueError("Invalid variant filename")
                expected[relative] = variant[fmt + "Bytes"]
    return expected


def store(directory, relative, data, size):
    name = Path(relative).name
    if len(data) != size or not hashlib.sha256(data).hexdigest().startswith(name.split("-")[0]):
        raise ValueError("Invalid image bytes: " + name)
    file = directory / relative
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_bytes(data)


def restore_tar(archive, directory):
    with tarfile.open(archive) as tar:
        members = {m.name.removeprefix("./"): m for m in tar if m.isfile()}
        published_prefix = "assets/images/" if "assets/images/manifest.json" in members else PREFIX
        manifest = json.load(tar.extractfile(members[published_prefix + "manifest.json"]))
        for path, size in expected_files(manifest).items():
            store(directory, path, tar.extractfile(members[published_prefix + path]).read(), size)
    return manifest


def github(*args):
    return subprocess.check_output(["gh", *args], text=True)


def from_artifacts(directory, temp):
    repo = os.environ["GITHUB_REPOSITORY"]
    runs = json.loads(github("run", "list", "-R", repo, "--workflow", "deploy-pages.yml",
                             "--branch", "main", "--status", "success", "--limit", "30", "--json", "databaseId"))
    for run in runs:
        rid = str(run["databaseId"])
        artifacts = json.loads(github("api", f"repos/{repo}/actions/runs/{rid}/artifacts"))["artifacts"]
        if not any(a["name"] == "github-pages" and not a["expired"] for a in artifacts):
            continue
        github("run", "download", rid, "-R", repo, "-n", "github-pages", "-D", str(temp))
        manifest = restore_tar(temp / "artifact.tar", directory)
        print("Restored Pages artifact from successful run", rid)
        return manifest
    raise FileNotFoundError("No retained Pages artifact")


def from_pages(directory):
    published_prefix = "assets/images/"

    def fetch(path):
        with urlopen(SITE + published_prefix + quote(path), timeout=60) as response:
            return response.read()
    try:
        manifest = json.loads(fetch("manifest.json"))
    except OSError:
        published_prefix = PREFIX
        manifest = json.loads(fetch("manifest.json"))
    def download(entry):
        path, size = entry
        try:
            store(directory, path, fetch(path), size)
        except (OSError, ValueError):
            # A missing variant is rebuilt by build-images, even for an unchanged source.
            return 0
        return 1
    with ThreadPoolExecutor(max_workers=12) as pool:
        restored = sum(pool.map(download, expected_files(manifest).items()))
    print("Restored", restored, "variants from published Pages")
    return manifest


def main():
    if (TARGET / "manifest.json").is_file():
        print("Using restored Actions image cache")
        return
    TARGET.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=TARGET.parent) as scratch:
        temp = Path(scratch)
        data = temp / "images"
        data.mkdir()
        try:
            manifest = from_artifacts(data, temp)
        except (OSError, ValueError, KeyError, tarfile.TarError, subprocess.SubprocessError) as error:
            print("Pages artifact unavailable:", type(error).__name__)
            try:
                manifest = from_pages(data)
            except (OSError, ValueError, KeyError) as site_error:
                print("Published manifest unavailable, starting a fresh build:", type(site_error).__name__)
                return
        # Promote only complete, validated files. Publish the manifest last.
        for file in data.rglob("*"):
            if file.is_file():
                target = TARGET / file.relative_to(data)
                target.parent.mkdir(parents=True, exist_ok=True)
                file.replace(target)
        (temp / "manifest.json").write_text(json.dumps(manifest))
        (temp / "manifest.json").replace(TARGET / "manifest.json")
        print("Recovered manifest with", len(manifest), "sources")


if __name__ == "__main__":
    main()
