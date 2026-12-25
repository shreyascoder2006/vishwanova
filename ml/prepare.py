"""Decode the open leaf-photo sets once into 256 px JPEGs, one folder per class.

PlantVillage (Hughes & Salathe 2015; CC0 mirror BrandonFors/Plant-Diseases-PlantVillage-Dataset): lab photos.
PlantDoc (Singh et al. 2020; CC BY 4.0 mirror agyaatcoder/PlantDoc): photos taken in real fields.

    python ml/prepare.py <raw-dir> <cache-dir>
"""
import io, json, sys, pathlib, concurrent.futures as cf
import pyarrow.parquet as pq
from PIL import Image

RAW, OUT = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
# One label space for both sets. Tomato mosaic and target spot have no field photos in PlantDoc.
PV = {
    "Tomato___Bacterial_spot": "tomato_bacterial_spot", "Tomato___Early_blight": "tomato_early_blight",
    "Tomato___Late_blight": "tomato_late_blight", "Tomato___Leaf_Mold": "tomato_leaf_mold",
    "Tomato___Septoria_leaf_spot": "tomato_septoria", "Tomato___Spider_mites Two-spotted_spider_mite": "tomato_spider_mites",
    "Tomato___Target_Spot": "tomato_target_spot", "Tomato___Tomato_Yellow_Leaf_Curl_Virus": "tomato_leaf_curl_virus",
    "Tomato___Tomato_mosaic_virus": "tomato_mosaic_virus", "Tomato___healthy": "tomato_healthy",
    "Grape___Black_rot": "grape_black_rot", "Grape___Esca_(Black_Measles)": "grape_esca",
    "Grape___Leaf_blight_(Isariopsis_Leaf_Spot)": "grape_leaf_blight", "Grape___healthy": "grape_healthy",
}
PD = {
    "Tomato leaf bacterial spot": "tomato_bacterial_spot", "Tomato Early blight leaf": "tomato_early_blight",
    "Tomato leaf late blight": "tomato_late_blight", "Tomato mold leaf": "tomato_leaf_mold",
    "Tomato Septoria leaf spot": "tomato_septoria", "Tomato two spotted spider mites leaf": "tomato_spider_mites",
    "Tomato leaf yellow virus": "tomato_leaf_curl_virus", "Tomato leaf mosaic virus": "tomato_mosaic_virus",
    "Tomato leaf": "tomato_healthy", "grape leaf black rot": "grape_black_rot", "grape leaf": "grape_healthy",
}

def names(f):
    feats = json.loads(f.schema_arrow.metadata[b"huggingface"])["info"]["features"]
    key = next(k for k, v in feats.items() if isinstance(v, dict) and v.get("names"))
    return key, feats[key]["names"]

def save(job):
    raw, path = job
    try:
        im = Image.open(io.BytesIO(raw)).convert("RGB")
        s = 256 / min(im.size)
        im = im.resize((max(256, round(im.width * s)), max(256, round(im.height * s))), Image.BILINEAR)
        path.parent.mkdir(parents=True, exist_ok=True)
        im.save(path, quality=90)
        return 1
    except Exception as e:  # a handful of files in PlantDoc are truncated
        print("skip", path.name, e); return 0

def run(files, split, table):
    n = 0
    for file in files:
        f = pq.ParquetFile(file); key, nm = names(f)
        low = {k.lower(): v for k, v in table.items()}
        for b, batch in enumerate(f.iter_batches(batch_size=128, columns=["image", key])):
            jobs = []
            for i, (img, y) in enumerate(zip(batch["image"].to_pylist(), batch[key].to_pylist())):
                cls = low.get(nm[y].lower())
                if cls: jobs.append((img["bytes"], OUT / split / cls / f"{file.stem}-{b}-{i}.jpg"))
            with cf.ThreadPoolExecutor(8) as ex: n += sum(ex.map(save, jobs))
    print(split, n, flush=True)

if __name__ == "__main__":
    which = sys.argv[3:] or ["lab", "field"]
    if "lab" in which: run(sorted((RAW / "pv").glob("*.parquet")), "lab", PV)
    if "field" in which:
        run(sorted((RAW / "pd").glob("train*.parquet")), "field_train", PD)
        run([RAW / "pd" / "test.parquet"], "field_test", PD)
