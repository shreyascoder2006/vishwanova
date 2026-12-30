"""Train the leaf model on this laptop's CPU and export it for the phone.

MobileNetV3-Large (ImageNet) with one linear layer after global pooling, so the class activation map
("where the model looked") falls out of the same forward pass: map = sum_k w_ck * feature_k (Zhou et al., 2016).

Splits that are never mixed, all of them made by ml/prepare.py and ml/prepare_field.py:
  lab_test       PlantVillage photos held out before training
  field_heldout  a quarter of the field photographs, held out whole: temperature and the "not sure"
                 threshold are chosen here

The model that ships was trained before prepare_field.py held photographs back, and its field score
comes from ml/score_field.py instead. Read that file before trusting any field number from this one.

    python ml/train.py <cache-dir> <out-dir> [epochs]
"""
import json, pathlib, random, sys, time
import numpy as np, torch
from torch import nn
from torch.utils.data import DataLoader, Dataset, WeightedRandomSampler
from torchvision import transforms as T
from torchvision.io import read_image, ImageReadMode
from torchvision.models import MobileNet_V3_Large_Weights, mobilenet_v3_large

CACHE, OUT = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
EPOCHS = int(sys.argv[3]) if len(sys.argv) > 3 else 6
random.seed(11); np.random.seed(11); torch.manual_seed(11); torch.set_num_threads(9)
CLASSES = sorted(p.name for p in (CACHE / "lab").iterdir()); IX = {c: i for i, c in enumerate(CLASSES)}
MEAN, STD = [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]

def listing(split):
    d = CACHE / split
    return [(p, IX[p.parent.name]) for p in sorted(d.glob("*/*.jpg"))] if d.exists() else []
def cut(items, frac):
    by, a, b = {}, [], []
    for it in items: by.setdefault(it[1], []).append(it)
    for v in by.values():
        random.shuffle(v); k = max(1, round(len(v) * frac)); b += v[:k]; a += v[k:]
    return a, b

lab_train, lab_test = cut(listing("lab"), 0.2)
field_train = listing("field_train")
field_val = listing("field_heldout")
if not field_val: field_train, field_val = cut(field_train, 0.2)
field_test = listing("field_test")   # empty unless an untouched test set is put there by hand
# Field photos arrive separately. Until they do, the field splits are empty and the run says so:
# the model is then lab-trained and lab-tested only, which is exactly the weakness to be honest about.
if not field_val and field_test: field_test, field_val = cut(field_test, 0.4)
HAVE_FIELD = bool(field_val)
if not HAVE_FIELD: lab_train, field_val = cut(lab_train, 0.12)
print({k: len(v) for k, v in dict(lab_train=lab_train, lab_test=lab_test, field_train=field_train, field_val=field_val, field_test=field_test).items()}, flush=True)

aug = T.Compose([T.RandomResizedCrop(224, scale=(0.3, 1.0), ratio=(0.7, 1.4), antialias=True), T.RandomHorizontalFlip(), T.RandomVerticalFlip(0.4),
                 T.RandomRotation(22), T.RandAugment(2, 7),
                 T.ColorJitter(0.5, 0.5, 0.45, 0.06), T.RandomApply([T.GaussianBlur(5, (0.3, 2.4))], 0.35),
                 T.ConvertImageDtype(torch.float32), T.Normalize(MEAN, STD), T.RandomErasing(0.35, (0.02, 0.2))])
plain = T.Compose([T.Resize(224, antialias=True), T.CenterCrop(224), T.ConvertImageDtype(torch.float32), T.Normalize(MEAN, STD)])

class DS(Dataset):
    def __init__(s, items, tf): s.items, s.tf = items, tf
    def __len__(s): return len(s.items)
    def __getitem__(s, i): p, y = s.items[i]; return s.tf(read_image(str(p), ImageReadMode.RGB)), y

class Leaf(nn.Module):
    def __init__(s, n):
        super().__init__(); s.features = mobilenet_v3_large(weights=MobileNet_V3_Large_Weights.IMAGENET1K_V2).features
        s.drop, s.head = nn.Dropout(0.25), nn.Linear(960, n)
    def forward(s, x): return s.head(s.drop(s.features(x).mean((2, 3))))

class Export(nn.Module):
    """logits plus one 7x7 activation map per class"""
    def __init__(s, m): super().__init__(); s.f, s.h = m.features, m.head
    def forward(s, x):
        f = s.f(x); return s.h(f.mean((2, 3))), torch.einsum("bkhw,ck->bchw", f, s.h.weight)

def logits(model, items):
    model.eval(); out, ys = [], []
    with torch.inference_mode():
        for x, y in DataLoader(DS(items, plain), 64, num_workers=0): out.append(model(x)); ys.append(y)
    return torch.cat(out), torch.cat(ys)

def ece(p, y, bins=10):
    c, k = p.max(1); e = 0.0
    for lo in np.linspace(0, 1, bins, endpoint=False):
        m = (c > lo) & (c <= lo + 1 / bins)
        if m.any(): e += m.float().mean().item() * abs((k[m] == y[m]).float().mean().item() - c[m].mean().item())
    return e

def main():
    t0 = time.time(); model = Leaf(len(CLASSES))
    # every epoch: half lab, half field, classes balanced inside each half
    items = lab_train + field_train; w = []
    for part in (lab_train, field_train):
        n = np.bincount([y for _, y in part], minlength=len(CLASSES)); w += [1 / n[y] / (n > 0).sum() for _, y in part]
    sampler = WeightedRandomSampler(w, 3600, replacement=True)
    dl = DataLoader(DS(items, aug), 32, sampler=sampler, num_workers=2, persistent_workers=True, drop_last=True)
    opt = torch.optim.AdamW([{"params": model.features.parameters(), "lr": 6e-4}, {"params": model.head.parameters(), "lr": 3e-3}], weight_decay=0.02)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, [6e-4, 3e-3], total_steps=EPOCHS * len(dl), pct_start=0.2)
    lossf = nn.CrossEntropyLoss(label_smoothing=0.08); best = (-1, None); log = []
    for ep in range(EPOCHS):
        model.train(); run = 0
        for x, y in dl:
            opt.zero_grad(); l = lossf(model(x), y); l.backward(); nn.utils.clip_grad_norm_(model.parameters(), 2.0); opt.step(); sched.step(); run += l.item()
        fl, fy = logits(model, field_val); acc = (fl.argmax(1) == fy).float().mean().item()
        log.append(dict(epoch=ep + 1, loss=round(run / len(dl), 3), field_val=round(acc, 3))); print(log[-1], round(time.time() - t0), "s", flush=True)
        if acc >= best[0]: best = (acc, {k: v.clone() for k, v in model.state_dict().items()})
    model.load_state_dict(best[1])
    # temperature scaling on the field validation photos (Guo et al., 2017)
    fl, fy = logits(model, field_val); T_ = nn.Parameter(torch.ones(1)); o = torch.optim.LBFGS([T_], 0.05, 80)
    def close(): o.zero_grad(); l = nn.functional.cross_entropy(fl / T_.clamp(0.3), fy); l.backward(); return l
    o.step(close); temp = float(T_.detach().clamp(0.3))
    res = {}
    splits = dict(lab_test=lab_test, field_val=field_val)
    if field_test: splits["field_test"] = field_test
    for name, items_ in splits.items():
        lg, y = logits(model, items_); p = (lg / temp).softmax(1); raw = lg.softmax(1); c, k = p.max(1); ok = k == y
        top2 = (p.topk(2, 1).indices == y[:, None]).any(1).float().mean().item()
        curve = [dict(threshold=round(t, 2), answered=round((c >= t).float().mean().item(), 3), right_when_answered=round(ok[c >= t].float().mean().item(), 3) if (c >= t).any() else None) for t in np.arange(0, 0.95, 0.05)]
        conf = np.zeros((len(CLASSES),) * 2, int)
        for a, b in zip(y.tolist(), k.tolist()): conf[a][b] += 1
        res[name] = dict(n=len(y), accuracy=round(ok.float().mean().item(), 4), top2=round(top2, 4), ece_before=round(ece(raw, y), 4), ece_after=round(ece(p, y), 4), curve=curve, confusion=conf.tolist())
    # "not sure" below the lowest threshold that gives 80 % right on the field validation photos
    pick = next((r["threshold"] for r in res["field_val"]["curve"] if r["right_when_answered"] and r["right_when_answered"] >= 0.8), 0.6)
    for k in res: res[k]["at_threshold"] = next(r for r in res[k]["curve"] if r["threshold"] == pick)
    metrics = dict(model="MobileNetV3-Large + linear head", classes=CLASSES, temperature=round(temp, 3), threshold=pick,
                   field_photos_used=HAVE_FIELD, log=log, seconds=round(time.time() - t0),
                   sizes=dict(lab_train=len(lab_train), field_train=len(field_train), field_val=len(field_val), field_test=len(field_test)), **res)
    (OUT / "metrics.json").write_text(json.dumps(metrics, indent=1))
    torch.save(model.state_dict(), CACHE / "leaf.pt")
    ex = Export(model).eval(); x = torch.randn(1, 3, 224, 224)
    torch.onnx.export(ex, x, str(OUT / "leaf.onnx"), input_names=["image"], output_names=["logits", "maps"], opset_version=17, dynamo=False)
    import onnxruntime as ort
    a = ort.InferenceSession(str(OUT / "leaf.onnx")).run(None, {"image": x.numpy()})[0]
    print("onnx parity", float(np.abs(a - ex(x)[0].detach().numpy()).max()), (OUT / "leaf.onnx").stat().st_size / 1e6, "MB")
    print({k: (v["accuracy"], v["top2"], v["ece_before"], v["ece_after"]) for k, v in res.items()}, "T", temp, "thr", pick, flush=True)

if __name__ == "__main__": main()
