"""Make a field-photo set out of PlantDoc's annotated leaves.

PlantDoc (Singh, Jain, Jain, Kayal, Kumawat & Batra, "PlantDoc: A Dataset for Visual Plant Disease
Detection", CoDS-COMAD 2020, doi:10.1145/3371158.3371196) is photographs taken in real fields, not in
a lab: hands, soil, several leaves in frame, ordinary phone cameras. It is the right thing to test a
leaf model on, and the wrong thing to skip, because a model trained only on PlantVillage's single
leaves on a plain background does far worse in a field than its lab accuracy suggests
(Barbedo 2018, Biosystems Engineering 172, 84-91).

The mirrors carry bounding boxes, so each annotated leaf is cropped out with a margin, which gives
several thousand field crops instead of a few hundred whole scenes.

    python ml/prepare_field.py <raw-dir> <cache-dir>

Writes <cache-dir>/field_train only. Scoring is a separate script, ml/score_field.py, because of a
mistake worth not repeating: the model that ships was trained from pd/val and pd/val2, a mirror in
which seven of the ten names are swapped, and scored on pd/test, which holds the same photographs
under the right names. Both faults are fixed here — training now reads the correctly named
pd/train0 and pd/train1, and score_field.py scores on photographs no training crop came from,
matching them by content and not by file.
"""
from __future__ import annotations

import io
import pathlib
import random
import sys

import pyarrow.parquet as pq
from PIL import Image

RAW, OUT = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])

CLASS = {
    "tomato leaf": "tomato_healthy",
    "tomato early blight leaf": "tomato_early_blight",
    "tomato leaf late blight": "tomato_late_blight",
    "tomato septoria leaf spot": "tomato_septoria",
    "tomato leaf bacterial spot": "tomato_bacterial_spot",
    "tomato mold leaf": "tomato_leaf_mold",
    "tomato leaf yellow virus": "tomato_leaf_curl_virus",
    "tomato leaf mosaic virus": "tomato_mosaic_virus",
    "tomato two spotted spider mites leaf": "tomato_spider_mites",
    "grape leaf": "grape_healthy",
    "grape leaf black rot": "grape_black_rot",
}

# The correctly named half. Hold photographs back here, never crops: two crops of one photograph are
# near-copies, so splitting by crop scores the model on leaves it has already seen.
SOURCES = ["pd/train0.parquet", "pd/train1.parquet"]
HOLD_OUT = 0.25


def crops(file: pathlib.Path):
    table = pq.ParquetFile(file).read(columns=["image_id", "image", "objects"])
    for pid, img, obj in zip(table["image_id"].to_pylist(), table["image"].to_pylist(), table["objects"].to_pylist()):
        names = obj.get("category_name") or obj.get("category") or []
        boxes = obj.get("bbox") or []
        if not names or len(names) != len(boxes):
            continue
        try:
            im = Image.open(io.BytesIO(img["bytes"])).convert("RGB")
        except Exception:
            continue
        for name, box in zip(names, boxes):
            cls = CLASS.get(str(name).strip().lower())
            if not cls or len(box) != 4:
                continue
            x, y, w, h = box
            if w < 24 or h < 24:
                continue
            m = 0.12 * max(w, h)  # a little context around the leaf, as a phone photo would have
            crop = im.crop((max(0, x - m), max(0, y - m), min(im.width, x + w + m), min(im.height, y + h + m)))
            if min(crop.size) < 32:
                continue
            s = 256 / min(crop.size)
            if s > 1:
                crop = crop.resize((max(256, round(crop.width * s)), max(256, round(crop.height * s))), Image.BICUBIC)
            yield str(pid), cls, crop


def main() -> None:
    rng = random.Random(11)
    kept: dict[str, str] = {}
    counts: dict[str, int] = {"field_train": 0, "field_heldout": 0}
    for file in SOURCES:
        path = RAW / file
        if not path.exists():
            print("missing", path)
            continue
        for pid, cls, crop in crops(path):
            # Every crop of one photograph goes to the same side of the split.
            split = kept.setdefault(pid, "field_heldout" if rng.random() < HOLD_OUT else "field_train")
            d = OUT / split / cls
            d.mkdir(parents=True, exist_ok=True)
            crop.save(d / f"{path.stem}-{pid}-{counts[split]}.jpg", quality=90)
            counts[split] += 1
    print(counts, len(kept), "photographs", flush=True)


if __name__ == "__main__":
    main()
