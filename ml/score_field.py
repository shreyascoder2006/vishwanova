"""Score the leaf model that ships in the app on field photographs it has never seen.

    python ml/score_field.py <raw-dir> web/public/model

Our first field score was not a field score. PlantDoc is mirrored more than once, and we trained on
one mirror (pd/val, pd/val2) and tested on another (pd/test). They turned out to hold the same
photographs: 235 of the 236 test photographs were in the training copy. The training copy also had
seven of our ten disease names swapped - healthy leaves called bacterial spot, leaf curl called healthy -
which is what gave it away, because each wrong answer fell almost entirely on one other name.
The photographers' own file names show which mirror is right, and it is the one used here.

So this script takes the 2,342 photographs of PlantDoc's training half (pd/train0, pd/train1), whose
names are right, leaves out every one that any training crop came from, and scores the rest. It
trains nothing. The result replaces "field_test" in metrics.json, which the app, the deck and the
report all read.
"""
from __future__ import annotations

import io
import json
import pathlib
import random
import sys
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import onnxruntime as ort
import pyarrow.parquet as pq
from PIL import Image

RAW, MODEL = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
TRAINED_ON = ["pd/val.parquet", "pd/val2.parquet"]
UNSEEN = ["pd/train0.parquet", "pd/train1.parquet"]
# Copies of one photograph differ by a few bits out of 256; different photographs by about a hundred.
SAME = 40
MEAN, STD = np.array([0.485, 0.456, 0.406], np.float32), np.array([0.229, 0.224, 0.225], np.float32)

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


def fingerprint(blob: bytes) -> int:
    im = Image.open(io.BytesIO(blob))
    im.draft("L", (128, 128))
    g = np.asarray(im.convert("L").resize((17, 16), Image.BILINEAR), dtype=np.int16)
    return int.from_bytes(np.packbits(g[:, 1:] > g[:, :-1]).tobytes(), "big")


def prints(file: str) -> list[int]:
    return [fingerprint(img["bytes"]) for b in pq.ParquetFile(RAW / file).iter_batches(batch_size=24, columns=["image"]) for img in b.column("image").to_pylist()]


def score(job: tuple[str, int, list[int], list[str]]):
    """One block of photographs: (file, block, fingerprints of the training photographs, class names)."""
    file, block, seen, classes = job
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    net = ort.InferenceSession(str(MODEL / "leaf.onnx"), options)
    rows, dropped, total = [], 0, 0
    table = pq.ParquetFile(RAW / file).read_row_group(block, columns=["image_id", "image", "objects"])
    for pid, img, obj in zip(table["image_id"].to_pylist(), table["image"].to_pylist(), table["objects"].to_pylist()):
        total += 1
        leaves = [(CLASS[n.strip().lower()], b) for n, b in zip(obj["category"], obj["bbox"]) if n.strip().lower() in CLASS]
        if not leaves:
            continue
        mark = fingerprint(img["bytes"])
        if min((mark ^ s).bit_count() for s in seen) <= SAME:
            dropped += 1
            continue
        im = Image.open(io.BytesIO(img["bytes"])).convert("RGB")
        for k, (name, (x, y, w, h)) in enumerate(leaves):
            # the same cut as prepare_field.py, then the same resize as train.py
            m = 0.12 * max(w, h)
            cut = im.crop((max(0, x - m), max(0, y - m), min(im.width, x + w + m), min(im.height, y + h + m)))
            if w < 24 or h < 24 or min(cut.size) < 32:
                continue
            f = 224 / min(cut.size)
            cut = cut.resize((max(224, round(cut.width * f)), max(224, round(cut.height * f))), Image.BILINEAR)
            left, top = (cut.width - 224) // 2, (cut.height - 224) // 2
            a = (np.asarray(cut.crop((left, top, left + 224, top + 224)), np.float32) / 255 - MEAN) / STD
            z = net.run(None, {"image": a.transpose(2, 0, 1)[None]})[0][0]
            rows.append((f"{file}:{block}:{pid}", k, classes.index(name), z.tolist()))
    return rows, dropped, total


def ece(p: np.ndarray, y: np.ndarray) -> float:
    c, k, e = p.max(1), p.argmax(1), 0.0
    for lo in np.linspace(0, 1, 10, endpoint=False):
        m = (c > lo) & (c <= lo + 0.1)
        if m.any():
            e += m.mean() * abs((k[m] == y[m]).mean() - c[m].mean())
    return float(e)


def main() -> None:
    metrics = json.loads((MODEL / "metrics.json").read_text(encoding="utf-8"))
    classes = metrics["classes"]
    with ProcessPoolExecutor(5) as pool:
        seen = [s for part in pool.map(prints, TRAINED_ON) for s in part]
        jobs = [(f, b, seen, classes) for f in UNSEEN for b in range(pq.ParquetFile(RAW / f).num_row_groups)]
        parts = list(pool.map(score, jobs))
    rows = [r for p in parts for r in p[0]]
    y = np.array([r[2] for r in rows])
    z = np.array([r[3] for r in rows], np.float64)
    soft = lambda v: np.exp(v - v.max(1, keepdims=True)) / np.exp(v - v.max(1, keepdims=True)).sum(1, keepdims=True)
    raw, p = soft(z), soft(z / metrics["temperature"])
    c, k = p.max(1), p.argmax(1)
    ok = k == y

    # leaves on one photograph are alike, so the range is found by drawing whole photographs
    by_photo = defaultdict(list)
    for r, right in zip(rows, ok):
        by_photo[r[0]].append(bool(right))
    photos, rng = list(by_photo.values()), random.Random(3)
    draws = sorted((lambda s: sum(map(sum, s)) / sum(map(len, s)))([rng.choice(photos) for _ in photos]) for _ in range(1000))

    confusion = np.zeros((len(classes),) * 2, int)
    np.add.at(confusion, (y, k), 1)
    curve = [dict(threshold=round(float(t), 2), answered=round(float((c >= t).mean()), 3), right_when_answered=round(float(ok[c >= t].mean()), 3)) for t in np.arange(0, 0.95, 0.05) if (c >= t).any()]
    gate = lambda cv: next(r for r in cv if r["threshold"] == metrics["threshold"])
    metrics["field_test"] = dict(
        n=len(y), photos=len(photos), accuracy=round(float(ok.mean()), 4), range95=[round(draws[25], 4), round(draws[974], 4)],
        top2=round(float((np.argsort(-p, 1)[:, :2] == y[:, None]).any(1).mean()), 4), ece_before=round(ece(raw, y), 4), ece_after=round(ece(p, y), 4),
        curve=curve, confusion=confusion.tolist(), at_threshold=gate(curve),
        by_class={classes[i]: dict(n=int((y == i).sum()), right=round(float(ok[y == i].mean()), 3)) for i in sorted(set(y.tolist()))})
    metrics["lab_test"]["at_threshold"] = gate(metrics["lab_test"]["curve"])
    for old in ("field_val", "leakage_note"):  # scored against the swapped names, so they mean nothing
        metrics.pop(old, None)
    metrics["sizes"].pop("field_val", None)
    metrics["sizes"]["field_train"] = 823
    metrics["sizes"]["field_test"] = len(y)
    metrics["log"] = [{q: e[q] for q in ("epoch", "loss")} for e in metrics["log"]]
    metrics["label_note"] = ("The 823 field crops used in training came from a mirror of PlantDoc in which seven of ten names were swapped, so the "
                             "model learned wrong names for field photographs. field_test is scored on photographs from the correctly named mirror, "
                             "with every training photograph left out. See ml/score_field.py.")
    metrics["threshold_note"] = "Chosen on the lab test split. It does not help on field photographs: there the model is about as often wrong when it is sure as when it is not."
    (MODEL / "metrics.json").write_text(json.dumps(metrics), encoding="utf-8")
    t = metrics["field_test"]
    print(f"{t['n']} leaves on {t['photos']} photographs; {sum(q[1] for q in parts)} photographs left out because the model had seen them")
    print(f"right {t['accuracy']:.1%} (95% range {t['range95'][0]:.1%} to {t['range95'][1]:.1%}); first two guesses {t['top2']:.1%}")
    print(f"at {metrics['threshold']:.0%} sure it answers {t['at_threshold']['answered']:.1%} and is right {t['at_threshold']['right_when_answered']:.1%} of those")
    for n, v in t["by_class"].items():
        print(f"  {n:24s} {v['n']:4d} {v['right']:.0%}")


if __name__ == "__main__":
    main()
