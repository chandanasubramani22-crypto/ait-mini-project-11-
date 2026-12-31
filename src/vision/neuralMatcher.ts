import type { LandmarkImageRecord, CampusLocation, VisionMatchCandidate, VisionRecognitionResult } from '../shared/types.ts';

/**
 * Client-side deep-learning visual landmark matcher powered by MobileNetV2.
 * Runs directly in the phone/desktop browser (WebGL) with ZERO server API key needed,
 * producing semantic CNN embeddings that recognize AIT campus buildings even from
 * new camera angles, distances, lighting, sky ratios, or partial occlusions.
 */

interface NeuralRefEntry {
  locationId: number;
  locationName: string;
  landmarkId: number;
  label: string;
  imageDataUrl: string;
  vec: number[];
}

interface MobileNetLike {
  infer: (img: HTMLImageElement | HTMLCanvasElement | HTMLVideoElement, embedding?: boolean) => {
    data: () => Promise<Float32Array | Int32Array | Uint8Array>;
    dispose: () => void;
  };
}

let modelPromise: Promise<MobileNetLike | null> | null = null;
let indexPromise: Promise<NeuralRefEntry[]> | null = null;
let cachedIndexKey = '';
let cachedEntries: NeuralRefEntry[] = [];

const CACHE_STORAGE_KEY = 'ait_mobilenet_embeddings_v1';

// Extra authentic exterior campus images matched by location slug so every building angle is covered
const EXTRA_SLUG_PHOTOS: Array<{ slug: string; label: string; imageDataUrl: string }> = [
  {
    slug: 'bgs-block-1',
    label: 'BGS Block I (Glass Facade & Steps)',
    imageDataUrl: '/assets/ait-official/keyframes/bgs_block_1_golden.jpg',
  },
  {
    slug: 'bgs-block-1',
    label: 'BGS Block I (Department of HRD & SBI)',
    imageDataUrl: '/assets/ait-official/keyframes/bgs_block_1_hrd_golden.jpg',
  },
  {
    slug: 'administrative-block',
    label: 'Administrative Block (Front Arch & Glass Atrium)',
    imageDataUrl: '/assets/ait-official/administrative-block/administrative_block_front.jpg',
  },
  {
    slug: 'd-block',
    label: 'D Block (Main Facade)',
    imageDataUrl: '/assets/ait-official/d-block/d_block_main_facade.jpg',
  },
  {
    slug: 'd-block',
    label: 'D Block (CSE/ECE/EEE Signboards)',
    imageDataUrl: '/assets/ait-official/d-block/d_block_dept_signboards.jpg',
  },
  {
    slug: 'canteen',
    label: 'AIT Canteen Walkway',
    imageDataUrl: '/assets/ait-official/canteen/canteen_walkway.jpg',
  },
  {
    slug: 'canteen',
    label: 'AIT Canteen Signage',
    imageDataUrl: '/assets/ait-official/canteen/canteen_signage.jpg',
  },
  {
    slug: 'ait-main-entrance',
    label: 'Main Entrance Approach',
    imageDataUrl: '/assets/ait-official/main-entrance/main_entrance_approach_real.jpg',
  },
];

const EXCLUDED_IMAGES = new Set<string>([
  '/assets/ait-official/keyframes/main_entrance_gate_clean.jpg',
  '/assets/ait-official/other-verified-facilities/campus_aerial_top.jpg',
  '/assets/ait-official/other-verified-facilities/campus_aerial_oblique.jpg',
  '/assets/ait-official/administrative-block/administrative_block_aerial.jpg',
  '/assets/ait-official/d-block/ece_lab_interior.jpg',
  '/assets/ait-official/central-library/central_library_stacks.jpg',
]);

function l2Normalize(raw: Float32Array | Int32Array | Uint8Array): number[] {
  let sumSq = 0;
  for (let i = 0; i < raw.length; i++) sumSq += raw[i] * raw[i];
  const inv = sumSq > 1e-8 ? 1 / Math.sqrt(sumSq) : 0;
  const out = new Array<number>(raw.length);
  for (let i = 0; i < raw.length; i++) {
    out[i] = Math.round(raw[i] * inv * 10000) / 10000;
  }
  return out;
}

function dotCosine(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n === 0) return 0;
  let dot = 0;
  for (let i = 0; i < n; i++) dot += a[i] * b[i];
  return Math.max(0, Math.min(1, dot));
}

async function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 6000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function drawCropToCanvas(
  source: HTMLImageElement | HTMLVideoElement,
  srcW: number,
  srcH: number,
  fx: number,
  fy: number,
  fw: number,
  fh: number,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 224;
  canvas.height = 224;
  const ctx = canvas.getContext('2d')!;
  const sx = Math.max(0, Math.round(srcW * fx));
  const sy = Math.max(0, Math.round(srcH * fy));
  const sw = Math.max(16, Math.min(srcW - sx, Math.round(srcW * fw)));
  const sh = Math.max(16, Math.min(srcH - sy, Math.round(srcH * fh)));
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, 224, 224);
  return canvas;
}

async function embedSource(
  model: MobileNetLike,
  source: HTMLImageElement | HTMLVideoElement,
  srcW: number,
  srcH: number,
  fx = 0,
  fy = 0,
  fw = 1,
  fh = 1,
): Promise<number[]> {
  const canvas = drawCropToCanvas(source, srcW, srcH, fx, fy, fw, fh);
  const tensor = model.infer(canvas, true);
  try {
    const data = await tensor.data();
    return l2Normalize(data);
  } finally {
    tensor.dispose();
  }
}

export async function ensureNeuralModel(): Promise<MobileNetLike | null> {
  if (modelPromise) return modelPromise;
  modelPromise = (async () => {
    try {
      const tf = await import('@tensorflow/tfjs');
      await tf.ready();
      const mobilenet = await import('@tensorflow-models/mobilenet');
      // MobileNetV2 alpha 0.50: fast (~4MB), strong semantic building features on mobile WebGL
      const loaded = await mobilenet.load({ version: 2, alpha: 0.5 });
      return loaded as unknown as MobileNetLike;
    } catch {
      modelPromise = null;
      return null;
    }
  })();
  return modelPromise;
}

export async function ensureNeuralReferenceIndex(
  landmarks: LandmarkImageRecord[],
  locations: CampusLocation[],
  onProgress?: (label: string) => void,
): Promise<NeuralRefEntry[]> {
  const locById = new Map(locations.map((l) => [l.id, l]));
  const locBySlug = new Map(locations.map((l) => [l.slug, l]));

  const refItems: Array<{
    locationId: number;
    locationName: string;
    landmarkId: number;
    label: string;
    imageDataUrl: string;
  }> = [];
  const seenUrls = new Set<string>();

  for (const lm of landmarks) {
    if (!lm.verified || !lm.imageDataUrl || EXCLUDED_IMAGES.has(lm.imageDataUrl)) continue;
    if (seenUrls.has(lm.imageDataUrl)) continue;
    seenUrls.add(lm.imageDataUrl);
    const loc = locById.get(lm.locationId);
    if (!loc) continue;
    refItems.push({
      locationId: loc.id,
      locationName: loc.name,
      landmarkId: lm.id,
      label: lm.label,
      imageDataUrl: lm.imageDataUrl,
    });
  }

  for (const extra of EXTRA_SLUG_PHOTOS) {
    if (seenUrls.has(extra.imageDataUrl)) continue;
    const loc = locBySlug.get(extra.slug);
    if (!loc) continue;
    seenUrls.add(extra.imageDataUrl);
    refItems.push({
      locationId: loc.id,
      locationName: loc.name,
      landmarkId: -loc.id - seenUrls.size,
      label: extra.label,
      imageDataUrl: extra.imageDataUrl,
    });
  }

  const indexKey = refItems.map((r) => `${r.locationId}:${r.imageDataUrl}`).join('|');
  if (cachedEntries.length > 0 && cachedIndexKey === indexKey) {
    return cachedEntries;
  }

  if (indexPromise && cachedIndexKey === indexKey) {
    return indexPromise;
  }

  cachedIndexKey = indexKey;
  indexPromise = (async () => {
    // Check localStorage cache first for instant repeat loads
    try {
      const saved = localStorage.getItem(CACHE_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { key: string; entries: NeuralRefEntry[] };
        if (parsed.key === indexKey && Array.isArray(parsed.entries) && parsed.entries.length >= 10) {
          cachedEntries = parsed.entries;
          return cachedEntries;
        }
      }
    } catch {
      // ignore cache errors
    }

    onProgress?.('Loading smart visual model...');
    const model = await ensureNeuralModel();
    if (!model) {
      indexPromise = null;
      return [];
    }

    const built: NeuralRefEntry[] = [];
    for (let i = 0; i < refItems.length; i++) {
      const item = refItems[i];
      onProgress?.(`Indexing AIT building photos (${i + 1}/${refItems.length})...`);
      const img = await loadImageElement(item.imageDataUrl);
      if (!img || img.naturalWidth < 16 || img.naturalHeight < 16) continue;
      // Compute full-frame + center-crop semantic embeddings per real campus photo
      const fullVec = await embedSource(model, img, img.naturalWidth, img.naturalHeight, 0, 0, 1, 1);
      built.push({ ...item, vec: fullVec });
      const centerVec = await embedSource(model, img, img.naturalWidth, img.naturalHeight, 0.14, 0.1, 0.72, 0.76);
      built.push({ ...item, label: `${item.label} (close-up)`, vec: centerVec });
    }

    if (built.length > 0) {
      cachedEntries = built;
      try {
        localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify({ key: indexKey, entries: built }));
      } catch {
        // localStorage quota exceeded on older phones — keep in memory only
      }
    }
    return cachedEntries;
  })();

  return indexPromise;
}

export interface NeuralMatchSummary {
  candidates: VisionMatchCandidate[];
  top: VisionMatchCandidate | null;
  margin: number;
  usedNeural: boolean;
}

export async function matchSourceWithNeuralNet(
  source: HTMLImageElement | HTMLVideoElement | string,
  landmarks: LandmarkImageRecord[],
  locations: CampusLocation[],
  onProgress?: (label: string) => void,
): Promise<NeuralMatchSummary> {
  const model = await ensureNeuralModel();
  if (!model) return { candidates: [], top: null, margin: 0, usedNeural: false };

  const refEntries = await ensureNeuralReferenceIndex(landmarks, locations, onProgress);
  if (refEntries.length === 0) return { candidates: [], top: null, margin: 0, usedNeural: false };

  let el: HTMLImageElement | HTMLVideoElement | null = null;
  let w = 0;
  let h = 0;
  if (typeof source === 'string') {
    const img = await loadImageElement(source);
    if (!img) return { candidates: [], top: null, margin: 0, usedNeural: false };
    el = img;
    w = img.naturalWidth || img.width;
    h = img.naturalHeight || img.height;
  } else if (source instanceof HTMLVideoElement) {
    el = source;
    w = source.videoWidth;
    h = source.videoHeight;
  } else {
    el = source;
    w = source.naturalWidth || source.width;
    h = source.naturalHeight || source.height;
  }
  if (!el || w < 16 || h < 16) return { candidates: [], top: null, margin: 0, usedNeural: false };

  // Multi-crop query embeddings so zoomed/upright/partial phone photos match robustly
  const probeVecs = [
    await embedSource(model, el, w, h, 0, 0, 1, 1),
    await embedSource(model, el, w, h, 0.14, 0.12, 0.72, 0.72),
    await embedSource(model, el, w, h, 0.08, 0.0, 0.84, 0.72),
  ];

  const scoresByLoc = new Map<number, { meta: NeuralRefEntry; scores: number[] }>();
  for (const ref of refEntries) {
    let best = 0;
    for (const pv of probeVecs) {
      const s = dotCosine(pv, ref.vec);
      if (s > best) best = s;
    }
    const cur = scoresByLoc.get(ref.locationId);
    if (cur) {
      cur.scores.push(best);
      if (best > Math.max(...cur.scores.slice(0, -1), 0)) {
        cur.meta = ref;
      }
    } else {
      scoresByLoc.set(ref.locationId, { meta: ref, scores: [best] });
    }
  }

  const ranked: VisionMatchCandidate[] = [];
  for (const [locationId, entry] of scoresByLoc.entries()) {
    entry.scores.sort((a, b) => b - a);
    const best = entry.scores[0];
    const top2Mean =
      entry.scores.length >= 2 ? (entry.scores[0] + entry.scores[1]) / 2 : best;
    const score = Math.round((0.78 * best + 0.22 * top2Mean) * 1000) / 1000;
    ranked.push({
      landmarkId: entry.meta.landmarkId,
      locationId,
      locationName: entry.meta.locationName,
      label: entry.meta.label,
      similarity: score,
      imageDataUrl: entry.meta.imageDataUrl,
    });
  }

  ranked.sort((a, b) => b.similarity - a.similarity);
  const top = ranked[0] ?? null;
  const second = ranked[1] ?? null;
  const margin = top && second ? Math.round((top.similarity - second.similarity) * 1000) / 1000 : top ? 1 : 0;
  return { candidates: ranked.slice(0, 4), top, margin, usedNeural: true };
}

/**
 * Fuses server multi-view HOG recognition with browser MobileNetV2 semantic CNN matching.
 * Gives much higher accuracy across new camera angles, distances, and lighting conditions.
 */
export function fuseVisionResults(
  serverRes: VisionRecognitionResult,
  neural: NeuralMatchSummary,
): VisionRecognitionResult {
  if (!neural.usedNeural || !neural.top) return serverRes;

  // If Gemini Vision returned a confident AI signboard/architecture match, trust it first
  if (serverRes.aiSignboardHint && /Signboard:/i.test(serverRes.aiSignboardHint) && serverRes.status === 'verified') {
    return serverRes;
  }

  const fusedByLoc = new Map<number, VisionMatchCandidate & { fused: number }>();
  for (const c of neural.candidates) {
    fusedByLoc.set(c.locationId, { ...c, fused: c.similarity * 0.72 });
  }
  for (const s of serverRes.candidates) {
    const existing = fusedByLoc.get(s.locationId);
    if (existing) {
      existing.fused = Math.min(1, existing.fused + s.similarity * 0.28);
      if (!existing.imageDataUrl && s.imageDataUrl) existing.imageDataUrl = s.imageDataUrl;
    } else {
      fusedByLoc.set(s.locationId, { ...s, fused: s.similarity * 0.28 });
    }
  }

  const merged = Array.from(fusedByLoc.values())
    .sort((a, b) => b.fused - a.fused)
    .slice(0, 4)
    .map(({ fused, ...rest }) => ({
      ...rest,
      similarity: Math.round(Math.min(1, fused) * 1000) / 1000,
    }));

  const top = merged[0];
  const second = merged[1];
  if (!top) return serverRes;

  // Also check pure neural strength (handles completely new angles where HOG score is near 0)
  const neuralTopScore = neural.top.similarity;
  const displayConf = Math.max(top.similarity, Math.round(neuralTopScore * 1000) / 1000);
  const fusedMargin = second ? Math.round((top.similarity - second.similarity) * 1000) / 1000 : 1;

  if (
    (neuralTopScore >= 0.62 && neural.margin >= 0.035) ||
    (top.similarity >= 0.56 && fusedMargin >= 0.05) ||
    serverRes.status === 'verified' && serverRes.detectedLocationId === top.locationId
  ) {
    return {
      ...serverRes,
      status: 'verified',
      detectedLocationId: top.locationId,
      detectedLocationName: top.locationName,
      confidence: Math.min(0.99, displayConf),
      message: `Strong match: ${top.locationName} — please confirm below.`,
      candidates: merged.map((m) =>
        m.locationId === neural.top!.locationId
          ? { ...m, similarity: Math.max(m.similarity, neural.top!.similarity) }
          : m,
      ),
      aiSignboardHint: 'Matched with on-device MobileNetV2 visual neural network + multi-view dataset.',
    };
  }

  if (neuralTopScore >= 0.45 || top.similarity >= 0.42) {
    return {
      ...serverRes,
      status: 'uncertain',
      detectedLocationId: top.locationId,
      detectedLocationName: top.locationName,
      confidence: Math.min(0.95, displayConf),
      message: `Closest match: ${top.locationName}. Please confirm or select manually.`,
      candidates: merged,
      aiSignboardHint: 'Combined on-device MobileNetV2 neural match + campus dataset.',
    };
  }

  return {
    ...serverRes,
    candidates: merged.length > 0 ? merged : serverRes.candidates,
    aiSignboardHint: 'Neural visual model checked — move closer or frame the building facade clearly.',
  };
}
