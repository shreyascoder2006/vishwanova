"""Make a field-photo set out of PlantDoc's annotated leaves.

PlantDoc (Singh, Jain, Jain, Kayal, Kumawat & Batra, "PlantDoc: A Dataset for Visual Plant Disease
Detection", CoDS-COMAD 2020, doi:10.1145/3371158.3371196) is photographs taken in real fields, not in
a lab: hands, soil, several leaves in frame, ordinary phone cameras. It is the right thing to test a
leaf model on, and the wrong thing to skip, because a model trained only on PlantVillage's single
leaves on a plain background does far worse in a field than its lab accuracy suggests
(Barbedo 2018, Biosystems Engineering 172, 84-91).

The mirrors used here carry bounding boxes, so each annotated leaf is cropped out with a margin,
which gives several hundred field crops instead of a few hundred whole scenes.

    python ml/prepare_field.py <raw-dir> <cache-dir>

Writes <cache-dir>/field_train and <cache-dir>/field_test. The two come from different source files,
so no photograph contributes a crop to both.
"""
from __future__ import annotations

import io
import pathlib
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

# train and test come from separate files so a photograph never lands in both
SPLITS = {"field_train": ["pd/val.parquet", "pd/val2.parquet"], "field_test": ["pd/test.parquet"]}


def crops(file: pathlib.Path):
    table = pq.ParquetFile(file).read(columns=["image", "objects"])
    for img, obj in zip(table["image"].to_pylist(), table["objects"].to_pylist()):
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
            yield cls, crop


def main() -> None:
    for split, files in SPLITS.items():
        n = 0
        for file in files:
            path = RAW / file
            if not path.exists():
                print("missing", path)
                continue
            for cls, crop in crops(path):
                d = OUT / split / cls
                d.mkdir(parents=True, exist_ok=True)
                crop.save(d / f"{path.stem}-{n}.jpg", quality=90)
                n += 1
        print(split, n, flush=True)


if __name__ == "__main__":
    main()
