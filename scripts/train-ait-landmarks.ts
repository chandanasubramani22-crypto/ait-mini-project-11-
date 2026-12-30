import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  DESCRIPTOR_HEIGHT,
  DESCRIPTOR_WIDTH,
  computeCoverCrop,
  computeDescriptorFromPixels,
} from '../src/shared/visionMatcher.ts';
import { AIT_OFFICIAL_PHOTO_LIBRARY } from '../src/shared/aitCampusSeed.ts';

interface VideoSegmentSpec {
  file: string;
  locationSlug: string;
  label: string;
  startFrac: number;
  endFrac: number;
  samples: number;
  sourceTag: 'real_video' | 'animated_video';
}

export interface TrainedPrototype {
  slug: string;
  label: string;
  source: 'official_photo' | 'real_video' | 'animated_video';
  d: number[];
}

const VIDEO_DIR = path.resolve(process.cwd(), 'public/assets/campus-movies');
const OUT_FILE = path.resolve(process.cwd(), 'src/server/data/aitTrainedIndex.json');

// Exclude non-matching AI-generated renders, drone aerial views (never seen from walking eye level), and indoor rooms
const EXCLUDED_PATHS = new Set<string>([
  '/assets/ait-official/keyframes/main_entrance_gate_clean.jpg',
  '/assets/ait-official/keyframes/admin_block_golden.jpg',
  '/assets/ait-official/keyframes/bgs_block_1_golden.jpg',
  '/assets/ait-official/keyframes/bgs_block_1_hrd_golden.jpg',
  '/assets/ait-official/other-verified-facilities/campus_aerial_top.jpg',
  '/assets/ait-official/other-verified-facilities/campus_aerial_oblique.jpg',
  '/assets/ait-official/administrative-block/administrative_block_aerial.jpg',
  '/assets/ait-official/d-block/ece_lab_interior.jpg',
  '/assets/ait-official/central-library/central_library_stacks.jpg',
  '/assets/ait-official/play-ground/sports_court.jpg',
  '/assets/ait-official/other-verified-facilities/girls_hostel.jpg',
]);

// Segments matching videos present on disk in public/assets/campus-movies/
const VIDEO_SEGMENTS: VideoSegmentSpec[] = [
  { file: 'entrance_to_2_wheelers_edit.mp4', locationSlug: 'ait-main-entrance', label: 'Main Entrance Road (walk start)', startFrac: 0.01, endFrac: 0.14, samples: 6, sourceTag: 'real_video' },
  { file: 'two_wheelers_to_entrance_edit.mp4', locationSlug: 'ait-main-entrance', label: 'Main Entrance Approach (exit view)', startFrac: 0.85, endFrac: 0.98, samples: 6, sourceTag: 'real_video' },
  { file: 'entrance_to_2_wheelers_edit.mp4', locationSlug: 'ncc-unit', label: 'NCC Signboard & Play Ground', startFrac: 0.04, endFrac: 0.16, samples: 4, sourceTag: 'real_video' },
  { file: 'entrance_to_2_wheelers_edit.mp4', locationSlug: 'two-wheeler-parking', label: 'Two Wheeler Parking Bay', startFrac: 0.65, endFrac: 0.97, samples: 7, sourceTag: 'real_video' },
  { file: 'two_wheelers_to_entrance_edit.mp4', locationSlug: 'two-wheeler-parking', label: 'Two Wheeler Parking Exit', startFrac: 0.02, endFrac: 0.28, samples: 5, sourceTag: 'real_video' },
  { file: 'path1_parking_turn_edit.mp4', locationSlug: 'two-wheeler-parking', label: 'Parking Turn Sign & Ramp', startFrac: 0.15, endFrac: 0.95, samples: 6, sourceTag: 'real_video' },
  { file: 'bgs1_to_library_animated.mp4', locationSlug: 'central-library', label: 'Central Library (animated)', startFrac: 0.64, endFrac: 0.96, samples: 4, sourceTag: 'animated_video' },
  { file: 'bgs1_to_amphitheater_animated.mp4', locationSlug: 'amphitheater', label: 'Amphitheatre (animated)', startFrac: 0.64, endFrac: 0.96, samples: 4, sourceTag: 'animated_video' },
  { file: 'junction1_to_staff_parking_animated.mp4', locationSlug: 'staff-four-wheeler-parking', label: 'Staff 4W Parking (animated)', startFrac: 0.64, endFrac: 0.96, samples: 4, sourceTag: 'animated_video' },
];

function getDuration(filePath: string): number {
  const out = execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', filePath],
    { encoding: 'utf8' },
  ).trim();
  const val = Number(out);
  return Number.isFinite(val) && val > 0 ? val : 0;
}

function getDimensions(filePath: string): { width: number; height: number } {
  try {
    const out = execFileSync(
      'ffprobe',
      [
        '-v', 'error',
        '-select_streams', 'v:0',
        '-show_entries', 'stream=width,height:stream_tags=rotate',
        '-of', 'json',
        filePath,
      ],
      { encoding: 'utf8' },
    );
    const parsed = JSON.parse(out) as {
      streams?: Array<{
        width?: number;
        height?: number;
        tags?: { rotate?: string };
      }>;
    };
    const s = parsed.streams?.[0];
    if (s?.width && s?.height) {
      const rot = Math.abs(Number(s.tags?.rotate || 0)) % 180;
      if (rot === 90) return { width: s.height, height: s.width };
      return { width: s.width, height: s.height };
    }
  } catch {
    // ignore
  }
  return { width: 0, height: 0 };
}

function roundVec(v: number[]): number[] {
  return v.map((n) => Math.round(n * 1000) / 1000);
}

interface ExtractedSample {
  tag: string;
  d: number[];
  sharpness: number;
  lowLight: boolean;
  overexposed: boolean;
}

function runFfmpegExtract(
  filePath: string,
  vf: string,
  tag: string,
  seekSec?: number,
): ExtractedSample | null {
  const args = ['-v', 'error'];
  if (typeof seekSec === 'number') {
    args.push('-ss', seekSec.toFixed(2));
  }
  args.push(
    '-i', filePath,
    '-vf', vf,
    '-frames:v', '1',
    '-f', 'rawvideo',
    '-pix_fmt', 'rgb24',
    'pipe:1',
  );
  try {
    const expected = DESCRIPTOR_WIDTH * DESCRIPTOR_HEIGHT * 3;
    const buf = execFileSync('ffmpeg', args, { maxBuffer: expected + 65536 });
    if (buf.length < expected) return null;
    const rgb = new Uint8Array(buf.buffer, buf.byteOffset, expected);
    const { descriptor, quality } = computeDescriptorFromPixels(
      rgb,
      DESCRIPTOR_WIDTH,
      DESCRIPTOR_HEIGHT,
      3,
    );
    return {
      tag,
      d: roundVec(descriptor),
      sharpness: quality.sharpnessScore,
      lowLight: quality.isLowLight,
      overexposed: quality.isOverexposed,
    };
  } catch {
    return null;
  }
}

/**
 * Generates realistic mobile-phone viewpoints (aspect-ratio-preserving portrait 9:16 crops,
 * upper/lower facade, left/right off-center wings, close-up center arch/signboard, mild tilts,
 * horizontal mirror, and bright/cloudy/evening white-balance shifts) for every verified photo.
 */
function extractAugmentedPhotoDescriptors(filePath: string): ExtractedSample[] {
  const { width, height } = getDimensions(filePath);
  const c =
    width > 0 && height > 0
      ? computeCoverCrop(width, height)
      : { sx: 0, sy: 0, sw: 0, sh: 0 };

  const baseCrop =
    c.sw > 0
      ? `crop=${c.sw}:${c.sh}:${c.sx}:${c.sy}`
      : `crop=iw:iw*3/4:(iw-ow)/2:(ih-oh)/2`;

  const scaleTail = `scale=${DESCRIPTOR_WIDTH}:${DESCRIPTOR_HEIGHT}:flags=bilinear`;

  // Exact aspect-ratio-preserving portrait mobile camera crops (9:16 vertical phone held at building)
  const portW = Math.max(64, Math.round(height * (9 / 16)));
  const portCoverH = Math.max(48, Math.round(portW * (3 / 4)));
  const pxCenter = Math.max(0, Math.round((width - portW) / 2));

  const specs: Array<{ tag: string; vf: string }> = [
    // 1. Canonical centered 4:3 cover crop (exact browser match)
    { tag: 'center', vf: `${baseCrop},${scaleTail}` },
    // 2. Full frame mildly resized (covers wide-angle uploads)
    { tag: 'wide', vf: `${scaleTail}` },
    // 3. Tighter zoom (walking closer to building facade)
    { tag: 'zoom82', vf: `${baseCrop},crop=iw*0.82:ih*0.82:iw*0.09:ih*0.09,${scaleTail}` },
    // 4. Close-up on central portico / glass atrium / signboard
    { tag: 'zoom64', vf: `${baseCrop},crop=iw*0.64:ih*0.64:iw*0.18:ih*0.18,${scaleTail}` },
    // 5. Tight center arch / entrance detail
    { tag: 'center_tight', vf: `${baseCrop},crop=iw*0.50:ih*0.50:iw*0.25:ih*0.24,${scaleTail}` },
    // 6. Upper focus (rooftop signs, turrets, archways)
    { tag: 'upper', vf: `${baseCrop},crop=iw*0.84:ih*0.72:iw*0.08:0,${scaleTail}` },
    // 7. Lower entrance focus (stairs, doors, ground signs)
    { tag: 'lower', vf: `${baseCrop},crop=iw*0.84:ih*0.72:iw*0.08:ih*0.28,${scaleTail}` },
    // 8. Left-shifted angle (approaching from left wing)
    { tag: 'left', vf: `${baseCrop},crop=iw*0.72:ih*0.82:0:ih*0.09,${scaleTail}` },
    // 9. Right-shifted angle (approaching from right wing)
    { tag: 'right', vf: `${baseCrop},crop=iw*0.72:ih*0.82:iw*0.28:ih*0.09,${scaleTail}` },
    // 10. Far left wing
    { tag: 'wing_l', vf: `crop=iw*0.56:ih*0.76:0:ih*0.14,${scaleTail}` },
    // 11. Far right wing
    { tag: 'wing_r', vf: `crop=iw*0.56:ih*0.76:iw*0.44:ih*0.14,${scaleTail}` },
    // 12–14. REAL 9:16 portrait mobile camera slices (center / upper / lower)
    ...(width > height && portW <= width && portCoverH <= height
      ? [
          {
            tag: 'phone_portrait_mid',
            vf: `crop=${portW}:${portCoverH}:${pxCenter}:${Math.max(0, Math.round((height - portCoverH) * 0.45))},${scaleTail}`,
          },
          {
            tag: 'phone_portrait_top',
            vf: `crop=${portW}:${portCoverH}:${pxCenter}:${Math.max(0, Math.round((height - portCoverH) * 0.14))},${scaleTail}`,
          },
          {
            tag: 'phone_portrait_low',
            vf: `crop=${portW}:${portCoverH}:${pxCenter}:${Math.max(0, Math.round((height - portCoverH) * 0.78))},${scaleTail}`,
          },
        ]
      : []),
    // 15. Bright midday sunlight / overcast sky shift
    { tag: 'bright', vf: `${baseCrop},eq=brightness=0.12:contrast=1.10:saturation=0.82,${scaleTail}` },
    // 16. Cloudy / low-saturation overcast
    { tag: 'cloudy', vf: `${baseCrop},eq=brightness=0.06:saturation=0.52,${scaleTail}` },
    // 17. Shade / golden evening variant
    { tag: 'shade', vf: `${baseCrop},eq=brightness=-0.12:contrast=0.95,${scaleTail}` },
    // 18–19. Slight handheld camera tilt (±8 deg)
    { tag: 'tilt_l', vf: `rotate=0.14:fillcolor=none,crop=iw*0.78:ih*0.78,${scaleTail}` },
    { tag: 'tilt_r', vf: `rotate=-0.14:fillcolor=none,crop=iw*0.78:ih*0.78,${scaleTail}` },
    // 20. Horizontal mirror (handles selfie/front-cam or symmetrical opposite wing angles)
    { tag: 'hflip', vf: `hflip,${baseCrop},${scaleTail}` },
  ];

  const out: ExtractedSample[] = [];
  for (const s of specs) {
    const sample = runFfmpegExtract(filePath, s.vf, s.tag);
    if (sample && !sample.lowLight && !sample.overexposed) {
      out.push(sample);
    }
  }
  return out;
}

function extractVideoFrameDescriptors(filePath: string, seekSec: number, isAnimated: boolean): ExtractedSample[] {
  const { width, height } = getDimensions(filePath);
  const c =
    width > 0 && height > 0
      ? computeCoverCrop(width, height)
      : { sx: 0, sy: 0, sw: 0, sh: 0 };

  const baseCrop =
    c.sw > 0
      ? `crop=${c.sw}:${c.sh}:${c.sx}:${c.sy}`
      : `crop=iw:iw*3/4:(iw-ow)/2:(ih-oh)/2`;

  const scaleTail = `scale=${DESCRIPTOR_WIDTH}:${DESCRIPTOR_HEIGHT}:flags=bilinear`;
  const specs = isAnimated
    ? [{ tag: 'center', vf: `${baseCrop},${scaleTail}` }]
    : [
        { tag: 'center', vf: `${baseCrop},${scaleTail}` },
        { tag: 'zoom78', vf: `${baseCrop},crop=iw*0.78:ih*0.78:iw*0.11:ih*0.11,${scaleTail}` },
      ];

  const out: ExtractedSample[] = [];
  for (const s of specs) {
    const sample = runFfmpegExtract(filePath, s.vf, s.tag, seekSec);
    if (sample && !sample.lowLight && !sample.overexposed && sample.sharpness >= 4.5) {
      out.push(sample);
    }
  }
  return out;
}

function main() {
  const prototypes: TrainedPrototype[] = [];
  const counts = new Map<string, number>();

  for (const item of AIT_OFFICIAL_PHOTO_LIBRARY) {
    if (item.verificationStatus !== 'VERIFIED' || !item.isExteriorLandmark) continue;
    if (EXCLUDED_PATHS.has(item.localPath)) continue;
    const fullPath = path.resolve(process.cwd(), 'public', item.localPath.replace(/^\/+/, ''));
    if (!fs.existsSync(fullPath)) continue;
    const extracted = extractAugmentedPhotoDescriptors(fullPath);
    for (const e of extracted) {
      prototypes.push({
        slug: item.locationSlug,
        label: e.tag === 'center' ? item.label : `${item.label} (${e.tag})`,
        source: 'official_photo',
        d: e.d,
      });
      counts.set(item.locationSlug, (counts.get(item.locationSlug) ?? 0) + 1);
    }
  }

  const durCache = new Map<string, number>();
  for (const seg of VIDEO_SEGMENTS) {
    const fullPath = path.join(VIDEO_DIR, seg.file);
    if (!fs.existsSync(fullPath)) continue;
    let dur = durCache.get(seg.file);
    if (dur === undefined) {
      dur = getDuration(fullPath);
      durCache.set(seg.file, dur);
    }
    if (dur <= 2) continue;

    for (let s = 0; s < seg.samples; s++) {
      const frac =
        seg.samples === 1
          ? (seg.startFrac + seg.endFrac) / 2
          : seg.startFrac + ((seg.endFrac - seg.startFrac) * s) / (seg.samples - 1);
      const sec = Math.max(0.4, Math.min(dur - 0.6, dur * frac));
      const extracted = extractVideoFrameDescriptors(fullPath, sec, seg.sourceTag === 'animated_video');
      for (const e of extracted) {
        prototypes.push({
          slug: seg.locationSlug,
          label: `${seg.label} @${sec.toFixed(0)}s${e.tag !== 'center' ? ` (${e.tag})` : ''}`,
          source: seg.sourceTag,
          d: e.d,
        });
        counts.set(seg.locationSlug, (counts.get(seg.locationSlug) ?? 0) + 1);
      }
    }
  }

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  const payload = {
    version: 4,
    trainedAt: new Date().toISOString(),
    totalPrototypes: prototypes.length,
    locationCount: counts.size,
    prototypes,
  };
  fs.writeFileSync(OUT_FILE, JSON.stringify(payload));
  const stat = fs.statSync(OUT_FILE);
  console.log(
    `Trained ${prototypes.length} multi-view prototypes across ${counts.size} AIT locations (${(stat.size / 1024).toFixed(1)} KB)`,
  );
  for (const [slug, cnt] of Array.from(counts.entries()).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${slug.padEnd(28)} ${cnt}`);
  }
}

main();
