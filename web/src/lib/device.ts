/**
 * The leaf model, the sale-slip reader and the voice.
 *
 * The first two run on the phone itself: no photo ever leaves it. The model is downloaded with the
 * app, the slip reader fetches its language files the first time it is used, and after that neither
 * needs a signal. The voice is the browser's own; in Chrome, listening needs a connection, so every
 * question can also be typed.
 */

import * as ort from 'onnxruntime-web';
import { CLASS_LABELS } from '../../../shared/rules.ts';
import { asset } from './api.ts';

ort.env.wasm.numThreads = Math.min(4, navigator.hardwareConcurrency || 2);
ort.env.wasm.simd = true;

export type Metrics = {
  classes: string[];
  temperature: number;
  threshold: number;
  field_photos_used?: boolean;
  sizes?: Record<string, number>;
  lab_test?: Split;
  field_val?: Split;
  field_test?: Split;
};
type Split = { n: number; accuracy: number; top2: number; ece_before: number; ece_after: number; at_threshold?: { threshold: number; answered: number; right_when_answered: number } };

export type ScanResult = {
  readonly cls: string;
  readonly label: string;
  readonly labelMr: string;
  readonly p: number;
  /** Below the threshold, chosen on held-out lab photos, the app says it is not sure. */
  readonly answered: boolean;
  readonly alternatives: readonly { cls: string; label: string; p: number }[];
  readonly ms: number;
  /** 7×7 map of where in the photo the evidence was, for the overlay. */
  readonly map: readonly number[];
};

let session: ort.InferenceSession | undefined;
let metrics: Metrics | undefined;
let loading: Promise<void> | undefined;

export const modelReady = (): boolean => !!session;
export const modelMetrics = (): Metrics | undefined => metrics;

export async function loadModel(): Promise<void> {
  if (session) return;
  loading ??= (async () => {
    const [s, m] = await Promise.all([
      ort.InferenceSession.create(asset('model/leaf.onnx'), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }),
      fetch(asset('model/metrics.json')).then((r) => r.json() as Promise<Metrics>),
    ]);
    session = s;
    metrics = m;
  })();
  await loading;
}

const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

/** The whole photo, shrunk so its short side is 224, then the middle square: what the model was tested on. */
function preprocess(source: CanvasImageSource, w: number, h: number): Float32Array {
  const c = document.createElement('canvas');
  c.width = 224;
  c.height = 224;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const s = 224 / Math.min(w, h);
  g.imageSmoothingQuality = 'high'; // a phone photo is shrunk about fifteen times
  g.drawImage(source, (224 - w * s) / 2, (224 - h * s) / 2, w * s, h * s);
  const d = g.getImageData(0, 0, 224, 224).data;
  const out = new Float32Array(3 * 224 * 224);
  for (let i = 0; i < 224 * 224; i++) {
    out[i] = (d[i * 4] / 255 - MEAN[0]) / STD[0];
    out[224 * 224 + i] = (d[i * 4 + 1] / 255 - MEAN[1]) / STD[1];
    out[2 * 224 * 224 + i] = (d[i * 4 + 2] / 255 - MEAN[2]) / STD[2];
  }
  return out;
}

export async function scan(source: CanvasImageSource, w: number, h: number): Promise<ScanResult> {
  await loadModel();
  const t0 = performance.now();
  const input = new ort.Tensor('float32', preprocess(source, w, h), [1, 3, 224, 224]);
  const out = await session!.run({ image: input });
  const logits = Array.from(out.logits.data as Float32Array);
  const maps = out.maps?.data as Float32Array | undefined;
  const T = metrics?.temperature ?? 1;
  const max = Math.max(...logits.map((x) => x / T));
  const exp = logits.map((x) => Math.exp(x / T - max));
  const sum = exp.reduce((a, b) => a + b, 0);
  const probs = exp.map((x) => x / sum);
  const order = probs.map((p, i) => [p, i] as const).sort((a, b) => b[0] - a[0]);
  const classes = metrics?.classes ?? [];
  const [p, i] = order[0];
  const name = (k: number) => CLASS_LABELS[classes[k]] ?? { en: classes[k], mr: classes[k] };
  // The class activation map for the winning class, normalised for the overlay.
  const side = 7;
  let map: number[] = [];
  if (maps) {
    const n = side * side;
    const slice = Array.from(maps.slice(i * n, i * n + n));
    const lo = Math.min(...slice);
    const hi = Math.max(...slice);
    map = slice.map((v) => (hi > lo ? (v - lo) / (hi - lo) : 0));
  }
  return {
    cls: classes[i],
    label: name(i).en,
    labelMr: name(i).mr,
    p,
    answered: p >= (metrics?.threshold ?? 0.6),
    alternatives: order.slice(1, 4).map(([q, k]) => ({ cls: classes[k], label: name(k).en, p: q })),
    ms: Math.round(performance.now() - t0),
    map,
  };
}

/** Is this photograph worth reading? Told to the farmer before the shutter, not after. */
export function photoQuality(source: CanvasImageSource, w: number, h: number): { sharp: number; light: number; ok: boolean; say: string; sayMr: string } {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(source, 0, 0, w, h, 0, 0, 96, 96);
  const d = g.getImageData(0, 0, 96, 96).data;
  const grey = new Float64Array(96 * 96);
  let mean = 0;
  for (let i = 0; i < 96 * 96; i++) {
    grey[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    mean += grey[i];
  }
  mean /= 96 * 96;
  // Variance of a Laplacian: the usual quick stand-in for focus.
  let v = 0;
  for (let y = 1; y < 95; y++) {
    for (let x = 1; x < 95; x++) {
      const k = y * 96 + x;
      const lap = 4 * grey[k] - grey[k - 1] - grey[k + 1] - grey[k - 96] - grey[k + 96];
      v += lap * lap;
    }
  }
  const sharp = Math.min(1, Math.sqrt(v / (94 * 94)) / 18);
  const light = Math.min(1, Math.max(0, (mean - 25) / 120));
  const ok = sharp > 0.38 && light > 0.3 && mean < 232;
  const say = sharp <= 0.38 ? 'Hold still — the leaf is blurred' : light <= 0.3 ? 'Too dark — step into the light' : mean >= 232 ? 'Too bright — shade the leaf' : 'Good — hold it there';
  const sayMr = sharp <= 0.38 ? 'स्थिर धरा — पान अस्पष्ट आहे' : light <= 0.3 ? 'अंधार आहे — उजेडात या' : mean >= 232 ? 'खूप प्रकाश — सावली करा' : 'छान — असेच धरा';
  return { sharp: +sharp.toFixed(2), light: +light.toFixed(2), ok, say, sayMr };
}

/* ------------------------------------------------------------------ the slip */

let worker: unknown;

/** Read the patti on the phone. Nothing is uploaded; the photograph never leaves the device. */
export async function readSlip(image: Blob | string, onProgress?: (s: string) => void): Promise<{ text: string; ms: number; confidence: number }> {
  const t0 = performance.now();
  const { createWorker } = await import('tesseract.js');
  if (!worker) {
    onProgress?.('Loading the reader');
    worker = await createWorker(['eng', 'mar'], 1, { logger: (m: { status: string; progress: number }) => onProgress?.(`${m.status} ${Math.round(m.progress * 100)}%`) });
  }
  const w = worker as { recognize: (i: Blob | string) => Promise<{ data: { text: string; confidence: number } }> };
  const { data } = await w.recognize(image);
  return { text: data.text, ms: Math.round(performance.now() - t0), confidence: Math.round(data.confidence) / 100 };
}

/* ------------------------------------------------------------------ voice */

type SR = { lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; onresult: ((e: { results: { 0: { transcript: string } }[] }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

export const voiceAvailable = (): boolean =>
  typeof window !== 'undefined' && !!((window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition || (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition);

export function listen(lang: 'mr-IN' | 'en-IN', onText: (t: string, final: boolean) => void): () => void {
  const Ctor = (window as unknown as { webkitSpeechRecognition?: new () => SR; SpeechRecognition?: new () => SR }).webkitSpeechRecognition
    ?? (window as unknown as { SpeechRecognition?: new () => SR }).SpeechRecognition;
  if (!Ctor) return () => {};
  const r = new Ctor();
  r.lang = lang;
  r.continuous = false;
  r.interimResults = true;
  r.onresult = (e) => {
    const parts = Array.from(e.results as unknown as ArrayLike<{ 0: { transcript: string }; isFinal?: boolean }>);
    const text = parts.map((p) => p[0].transcript).join(' ');
    onText(text, !!parts.at(-1)?.isFinal);
  };
  r.start();
  return () => r.stop();
}

/** Read an answer aloud, because a farmer who reads slowly should not have to read it. */
export function say(text: string, lang: 'mr-IN' | 'en-IN'): void {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  u.rate = 0.95;
  const v = speechSynthesis.getVoices().find((x) => x.lang === lang) ?? speechSynthesis.getVoices().find((x) => x.lang.startsWith(lang.slice(0, 2)));
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}
