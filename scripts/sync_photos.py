#!/usr/bin/env python3
"""Copy party photos from the public Google Drive folder onto the page.

What it does, each time it runs:
  1. Reads the list of files in the public Drive folder (no login, no key).
  2. Takes the first MAX_PHOTOS pictures, in file-name order.
  3. Saves a small web copy of each one in assets/img/party/.
  4. Rewrites the photo block in index.html between the PHOTOS:START and
     PHOTOS:END markers.

If Google cannot be reached, nothing on the page is changed.
Only pictures placed directly in the folder are used (not sub-folders, not videos).
"""
import html
import io
import os
import re
import sys
import time
import urllib.request

from PIL import Image, ImageOps

FOLDER_ID = os.environ.get("DRIVE_FOLDER_ID", "1rAf9c-27Ga-d-6yE2nGNk2Wu8jtiNqZy")
MAX_PHOTOS = int(os.environ.get("MAX_PHOTOS", "8"))
ALLOW_ANY_FILE = os.environ.get("ALLOW_ANY_FILE") == "1"  # test use only
PHOTO_WIDTH = 640  # pixels; the boxes on the page are small

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGE = os.path.join(ROOT, "index.html")
PHOTO_DIR = os.path.join(ROOT, "assets", "img", "party")
PHOTO_URL_DIR = "assets/img/party"

START = "<!-- PHOTOS:START -->"
END = "<!-- PHOTOS:END -->"
IMAGE_TYPES = (".jpg", ".jpeg", ".png", ".heic", ".heif", ".webp", ".gif", ".tif", ".tiff", ".bmp")
AGENT = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"


def fetch(url, tries=3):
    last = None
    for attempt in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": AGENT})
            with urllib.request.urlopen(req, timeout=40) as res:
                return res.read()
        except Exception as err:  # network hiccup: wait and try again
            last = err
            time.sleep(3 * (attempt + 1))
    raise RuntimeError(f"could not fetch {url}: {last}")


def natural_key(name):
    return [int(p) if p.isdigit() else p.lower() for p in re.split(r"(\d+)", name)]


def list_folder():
    page = fetch(f"https://drive.google.com/embeddedfolderview?id={FOLDER_ID}#list").decode("utf-8", "replace")
    if 'class="flip-entries"' not in page:
        raise RuntimeError("the Drive folder did not open. Is it still shared as 'Anyone with the link'?")
    files = []
    for block in page.split('<div class="flip-entry" id="entry-')[1:]:
        file_id = block.split('"', 1)[0]
        title = re.search(r'<div class="flip-entry-title">(.*?)</div>', block, re.S)
        if not title or "/folders/" in block.split("</a>", 1)[0]:
            continue  # skip sub-folders
        name = html.unescape(title.group(1)).strip()
        if ALLOW_ANY_FILE or name.lower().endswith(IMAGE_TYPES):
            files.append((file_id, name))
    files.sort(key=lambda f: natural_key(f[1]))
    return files


def save_photo(file_id, dest):
    data = fetch(f"https://drive.google.com/thumbnail?id={file_id}&sz=w1200")
    img = Image.open(io.BytesIO(data))
    img = ImageOps.exif_transpose(img).convert("RGB")
    if img.width > PHOTO_WIDTH:
        img = img.resize((PHOTO_WIDTH, round(img.height * PHOTO_WIDTH / img.width)), Image.LANCZOS)
    img.save(dest, "WEBP", quality=78, method=6)
    return img.size


def main():
    with open(PAGE, encoding="utf-8") as f:
        page = f.read()
    if START not in page or END not in page:
        sys.exit("index.html is missing the PHOTOS:START / PHOTOS:END markers")

    files = list_folder()
    print(f"Pictures found in the Drive folder: {len(files)}")

    os.makedirs(PHOTO_DIR, exist_ok=True)
    shown = []
    for file_id, name in files:
        if len(shown) >= MAX_PHOTOS:
            break
        dest = os.path.join(PHOTO_DIR, f"{file_id}.webp")
        try:
            if os.path.exists(dest):
                with Image.open(dest) as img:
                    size = img.size
            else:
                size = save_photo(file_id, dest)
                print(f"  added   {name}")
            shown.append((file_id, size))
        except Exception as err:
            print(f"  skipped {name}: {err}")
            if os.path.exists(dest):
                os.remove(dest)

    keep = {f"{file_id}.webp" for file_id, _ in shown}
    for old in sorted(os.listdir(PHOTO_DIR)):
        if old.endswith(".webp") and old not in keep:
            os.remove(os.path.join(PHOTO_DIR, old))
            print(f"  removed {old}")

    lines = [START]
    if shown:
        lines.append('        <div class="photo-grid">')
        for n, (file_id, (w, h)) in enumerate(shown, 1):
            lines.append(
                f'          <a class="photo-slot photo-slot--filled" href="https://drive.google.com/file/d/{file_id}/view" target="_blank" rel="noopener noreferrer">'
                f'<img src="{PHOTO_URL_DIR}/{file_id}.webp" alt="Photo {n} from the night at Akara Hanuman (opens in a new tab)" width="{w}" height="{h}" loading="lazy" decoding="async" /></a>'
            )
        lines.append("        </div>")
    lines.append("        " + END)
    block = "\n".join(lines)

    before, rest = page.split(START, 1)
    _, after = rest.split(END, 1)
    new_page = before + block + after

    # The whole photo section (skyline, caption, folder link) stays off the page
    # while the folder has no pictures, and comes back as soon as it has some.
    opening = re.search(r'<section class="photo-section"[^>]*>', new_page)
    if opening:
        tag = re.sub(r"\s+hidden(?=[\s>])", "", opening.group(0))
        if not shown:
            tag = tag[:-1] + " hidden>"
        new_page = new_page[:opening.start()] + tag + new_page[opening.end():]
    if new_page != page:
        with open(PAGE, "w", encoding="utf-8") as f:
            f.write(new_page)
        print("index.html updated")
    print(f"Pictures now on the page: {len(shown)}")


if __name__ == "__main__":
    main()
