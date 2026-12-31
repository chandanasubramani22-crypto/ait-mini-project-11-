import * as THREE from 'three';

/**
 * Shared high-detail campus assets replicating the user's attached reference style:
 * - Graceful dark-branched umbrella rain trees with alpha-cutout compound leaf sprays
 *   so bright blue sky and warm sunlight filter naturally right through the canopy
 * - Red-and-white painted campus tree trunk collars
 * - Warm peach-cream college buildings with 3D protruding sunshades, recessed windows,
 *   reflective blue curtain-wall glass, grey steps with steel rails & blue signboards
 * - Iconic yellow-and-blue college bus
 */

export interface RealisticTreeTextures {
  foliageGreen: THREE.CanvasTexture;
  foliageWarm: THREE.CanvasTexture;
  bark: THREE.CanvasTexture;
  dispose: () => void;
}

function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Paints delicate feathery compound rain-tree leaves with real transparent sky gaps */
function paintFoliageSprayTexture(
  palette: string[],
  twigColor: string,
  seed: number,
  maxAniso: number,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeRng(seed);
  ctx.clearRect(0, 0, size, size);

  // Fine dark woody twig network radiating from center-bottom
  ctx.strokeStyle = twigColor;
  ctx.lineCap = 'round';
  const branchTips: Array<{ x: number; y: number; ang: number }> = [];
  for (let b = 0; b < 7; b++) {
    const startX = size * (0.42 + rand() * 0.16);
    const startY = size * (0.72 + rand() * 0.16);
    const ang = -Math.PI / 2 + (b - 3) * 0.34 + (rand() - 0.5) * 0.18;
    const len = size * (0.28 + rand() * 0.24);
    const midX = startX + Math.cos(ang + (rand() - 0.5) * 0.25) * len * 0.52;
    const midY = startY + Math.sin(ang + (rand() - 0.5) * 0.25) * len * 0.52;
    const endX = startX + Math.cos(ang) * len;
    const endY = startY + Math.sin(ang) * len;

    ctx.lineWidth = 4 + rand() * 3;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(midX, midY, endX, endY);
    ctx.stroke();

    branchTips.push({ x: midX, y: midY, ang });
    branchTips.push({ x: endX, y: endY, ang });
    // Tiny secondary forks
    for (let f = -1; f <= 1; f += 2) {
      const fAng = ang + f * (0.42 + rand() * 0.25);
      const fLen = size * (0.12 + rand() * 0.12);
      const fx = midX + Math.cos(fAng) * fLen;
      const fy = midY + Math.sin(fAng) * fLen;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(midX, midY);
      ctx.lineTo(fx, fy);
      ctx.stroke();
      branchTips.push({ x: fx, y: fy, ang: fAng });
    }
  }

  // Paint delicate compound leaflet sprigs leaving airy gaps between fronds (like real rain trees!)
  for (const tip of branchTips) {
    const sprigs = 3 + Math.floor(rand() * 3);
    for (let s = 0; s < sprigs; s++) {
      const baseX = tip.x + (rand() - 0.5) * 34;
      const baseY = tip.y + (rand() - 0.5) * 28;
      const sAng = tip.ang + (rand() - 0.5) * 1.45;
      const pairs = 5 + Math.floor(rand() * 4);
      const step = 11 + rand() * 6;
      const color = palette[Math.floor(rand() * palette.length)];

      // Thin leaflet stem
      ctx.strokeStyle = '#3b4a26';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(baseX, baseY);
      ctx.lineTo(baseX + Math.cos(sAng) * pairs * step, baseY + Math.sin(sAng) * pairs * step);
      ctx.stroke();

      for (let p = 0; p < pairs; p++) {
        const px = baseX + Math.cos(sAng) * p * step;
        const py = baseY + Math.sin(sAng) * p * step;
        const leafScale = 1 - (p / (pairs + 2)) * 0.45;
        for (const side of [-1, 1]) {
          const lAng = sAng + side * (1.05 + rand() * 0.25);
          const rx = (11 + rand() * 5) * leafScale;
          const ry = (4.6 + rand() * 2.2) * leafScale;
          ctx.save();
          ctx.translate(px + Math.cos(lAng) * rx * 0.85, py + Math.sin(lAng) * rx * 0.85);
          ctx.rotate(lAng);
          ctx.fillStyle = palette[Math.floor(rand() * palette.length)] || color;
          ctx.beginPath();
          ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function paintBarkTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const rand = makeRng(9931);
  ctx.fillStyle = '#3e3228';
  ctx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 420; i++) {
    const x = rand() * 128;
    const y = rand() * 256;
    const h = 14 + rand() * 38;
    const shade = 40 + Math.floor(rand() * 36);
    ctx.fillStyle = `rgb(${shade + 8},${shade + 2},${shade - 6})`;
    ctx.fillRect(x, y, 2 + rand() * 4, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  return tex;
}

export function createRealisticTreeTextures(maxAniso: number): RealisticTreeTextures {
  const foliageGreen = paintFoliageSprayTexture(
    ['#2b4f1d', '#3a6624', '#4d7a2d', '#638e36', '#7ba040', '#244118'],
    '#2f241b',
    40123,
    maxAniso,
  );
  const foliageWarm = paintFoliageSprayTexture(
    ['#546e26', '#70842f', '#8d9b3b', '#aaad49', '#c1b85b', '#415a1f'],
    '#34271c',
    77191,
    maxAniso,
  );
  const bark = paintBarkTexture(maxAniso);
  return {
    foliageGreen,
    foliageWarm,
    bark,
    dispose: () => {
      foliageGreen.dispose();
      foliageWarm.dispose();
      bark.dispose();
    },
  };
}

/**
 * Builds an airy, wide-spreading umbrella rain tree matching Screenshot 2 & w4.jpg:
 * dark twisting TubeGeometry branches + alpha-cutout compound leaf cards letting sky shine through.
 */
export function buildRealisticRainTree(
  opts: {
    scale: number;
    rand: () => number;
    banded?: boolean;
    warmTint?: boolean;
    trunkMat: THREE.Material;
    bandWhiteMat?: THREE.Material;
    bandRedMat?: THREE.Material;
    foliageMatGreen: THREE.Material;
    foliageMatWarm: THREE.Material;
    geos: THREE.BufferGeometry[];
  },
): THREE.Group {
  const {
    scale,
    rand,
    banded = false,
    warmTint = false,
    trunkMat,
    bandWhiteMat,
    bandRedMat,
    foliageMatGreen,
    foliageMatWarm,
    geos,
  } = opts;

  const tree = new THREE.Group();
  const trunkH = (3.4 + rand() * 1.1) * scale;

  // Slightly curving dark main trunk
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3((rand() - 0.5) * 0.25 * scale, trunkH * 0.42, (rand() - 0.5) * 0.25 * scale),
    new THREE.Vector3((rand() - 0.5) * 0.35 * scale, trunkH, (rand() - 0.5) * 0.35 * scale),
  ]);
  const trunkGeo = new THREE.TubeGeometry(trunkCurve, 7, 0.24 * scale, 8, false);
  // Subtle flare at base
  const posAttr = trunkGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const y = posAttr.getY(i);
    const t = Math.max(0, Math.min(1, y / trunkH));
    const taper = 1.48 * (1 - t) + 0.72 * t;
    posAttr.setX(i, posAttr.getX(i) * taper);
    posAttr.setZ(i, posAttr.getZ(i) * taper);
  }
  trunkGeo.computeVertexNormals();
  geos.push(trunkGeo);

  const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  tree.add(trunkMesh);

  // Signature AIT terracotta-red & white painted safety collar on lower trunk (seen in w4.jpg!)
  if (banded && bandWhiteMat && bandRedMat) {
    const bLowGeo = new THREE.CylinderGeometry(0.32 * scale, 0.36 * scale, 0.62 * scale, 10);
    const bTopGeo = new THREE.CylinderGeometry(0.28 * scale, 0.32 * scale, 0.55 * scale, 10);
    geos.push(bLowGeo, bTopGeo);
    const bRed = new THREE.Mesh(bLowGeo, bandRedMat);
    bRed.position.y = 0.52 * scale;
    const bWhite = new THREE.Mesh(bTopGeo, bandWhiteMat);
    bWhite.position.y = 1.08 * scale;
    tree.add(bRed, bWhite);
  }

  // Crown group sways gently in breeze
  const crown = new THREE.Group();
  crown.userData['isCanopy'] = true;
  tree.add(crown);

  const cardGeo = new THREE.PlaneGeometry(3.2 * scale, 2.7 * scale);
  geos.push(cardGeo);

  const mainForks = 5;
  const topPt = trunkCurve.getPoint(1);
  for (let i = 0; i < mainForks; i++) {
    const yaw = (i / mainForks) * Math.PI * 2 + (rand() - 0.5) * 0.42;
    const reach = (2.8 + rand() * 1.45) * scale;
    const rise = (2.7 + rand() * 1.25) * scale;
    const midPt = new THREE.Vector3(
      topPt.x + Math.cos(yaw) * reach * 0.52,
      topPt.y + rise * 0.58,
      topPt.z + Math.sin(yaw) * reach * 0.52,
    );
    const endPt = new THREE.Vector3(
      topPt.x + Math.cos(yaw) * reach,
      topPt.y + rise,
      topPt.z + Math.sin(yaw) * reach,
    );
    const limbCurve = new THREE.CatmullRomCurve3([topPt, midPt, endPt]);
    const limbGeo = new THREE.TubeGeometry(limbCurve, 6, 0.1 * scale, 6, false);
    geos.push(limbGeo);
    const limbMesh = new THREE.Mesh(limbGeo, trunkMat);
    limbMesh.castShadow = true;
    crown.add(limbMesh);

    // Secondary slender arching sub-branches spreading outward like a real Samanea saman rain tree
    for (let s = 0; s < 2; s++) {
      const sYaw = yaw + (s === 0 ? -0.48 : 0.48) + (rand() - 0.5) * 0.25;
      const sReach = (1.6 + rand() * 1.2) * scale;
      const sEnd = new THREE.Vector3(
        midPt.x + Math.cos(sYaw) * sReach,
        endPt.y + (0.4 + rand() * 0.9) * scale,
        midPt.z + Math.sin(sYaw) * sReach,
      );
      const subCurve = new THREE.CatmullRomCurve3([
        midPt,
        new THREE.Vector3(
          (midPt.x + sEnd.x) * 0.5,
          (midPt.y + sEnd.y) * 0.5 + 0.45 * scale,
          (midPt.z + sEnd.z) * 0.5,
        ),
        sEnd,
      ]);
      const subGeo = new THREE.TubeGeometry(subCurve, 5, 0.048 * scale, 5, false);
      geos.push(subGeo);
      crown.add(new THREE.Mesh(subGeo, trunkMat));

      // Place crossed airy alpha-cutout leafy twig cards ONLY near outer branch tips
      const fMat = warmTint || rand() > 0.68 ? foliageMatWarm : foliageMatGreen;
      for (let c = 0; c < 2; c++) {
        const card = new THREE.Mesh(cardGeo, fMat);
        card.position.set(
          sEnd.x + (rand() - 0.5) * 0.65 * scale,
          sEnd.y + (0.25 + rand() * 0.45) * scale,
          sEnd.z + (rand() - 0.5) * 0.65 * scale,
        );
        card.rotation.set(
          -Math.PI * 0.32 + (rand() - 0.5) * 0.45,
          sYaw + c * Math.PI * 0.52 + (rand() - 0.5) * 0.3,
          (rand() - 0.5) * 0.3,
        );
        card.castShadow = true;
        crown.add(card);
      }
    }

    // Outer tip canopy spray cards
    const tipMat = warmTint || rand() > 0.65 ? foliageMatWarm : foliageMatGreen;
    for (let c = 0; c < 2; c++) {
      const card = new THREE.Mesh(cardGeo, tipMat);
      card.position.set(
        endPt.x + (rand() - 0.5) * 0.7 * scale,
        endPt.y + (0.55 + rand() * 0.45) * scale,
        endPt.z + (rand() - 0.5) * 0.7 * scale,
      );
      card.rotation.set(
        -Math.PI * 0.34 + (rand() - 0.5) * 0.42,
        yaw + c * 1.1 + (rand() - 0.5) * 0.3,
        (rand() - 0.5) * 0.25,
      );
      crown.add(card);
    }
  }

  // Airy crown-top umbrella cards letting sunlit sky peek between branches
  for (let t = 0; t < 4; t++) {
    const ang = (t / 4) * Math.PI * 2 + rand() * 0.5;
    const card = new THREE.Mesh(cardGeo, warmTint || t === 0 ? foliageMatWarm : foliageMatGreen);
    card.position.set(
      topPt.x + Math.cos(ang) * 1.2 * scale,
      topPt.y + (3.65 + rand() * 0.55) * scale,
      topPt.z + Math.sin(ang) * 1.2 * scale,
    );
    card.rotation.set(-Math.PI * 0.44 + (rand() - 0.5) * 0.25, ang, (rand() - 0.5) * 0.2);
    card.scale.setScalar(1.18);
    crown.add(card);
  }

  return tree;
}

/**
 * Builds an authentic AIT warm peach-cream college building matching w2.jpg & w4.jpg:
 * 3D vertical pilasters, recessed window bays, protruding concrete chajjas/sunshades,
 * sky-reflective blue curtain-wall glass bay, entrance steps, steel handrails, cantilevered canopy,
 * terracotta potted plants, and crisp blue signboard.
 */
export function buildRealisticCollegeBuilding(opts: {
  width: number;
  floors: number;
  signText: string;
  subSignText?: string;
  hasBlueAtrium?: boolean;
  maxAniso: number;
  geos: THREE.BufferGeometry[];
  mats: THREE.Material[];
  texs: THREE.Texture[];
}): THREE.Group {
  const { width, floors, signText, subSignText, hasBlueAtrium = true, maxAniso, geos, mats, texs } = opts;
  const g = new THREE.Group();
  const floorH = 3.55;
  const totalH = floors * floorH;
  const depth = 11.2;

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xecd3b2, roughness: 0.72, metalness: 0.02 });
  const pilasterMat = new THREE.MeshStandardMaterial({ color: 0xf6e6ce, roughness: 0.68, metalness: 0.02 });
  const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.62, metalness: 0.14 });
  const terraMat = new THREE.MeshStandardMaterial({ color: 0xb97553, roughness: 0.72 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1e6ea8,
    emissive: 0x0c3c63,
    emissiveIntensity: 0.18,
    roughness: 0.12,
    metalness: 0.76,
  });
  const winDarkMat = new THREE.MeshStandardMaterial({ color: 0x2a3f57, roughness: 0.24, metalness: 0.45 });
  const mullionMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, metalness: 0.55 });
  const stepMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.85 });
  const potMat = new THREE.MeshStandardMaterial({ color: 0xa64e2e, roughness: 0.8 });
  const plantMat = new THREE.MeshStandardMaterial({ color: 0x3b7a2a, roughness: 0.8 });
  mats.push(
    wallMat,
    pilasterMat,
    darkTrimMat,
    terraMat,
    glassMat,
    winDarkMat,
    mullionMat,
    stepMat,
    railMat,
    potMat,
    plantMat,
  );

  // Main sandstone mass
  const bodyGeo = new THREE.BoxGeometry(width, totalH, depth);
  const parapetGeo = new THREE.BoxGeometry(width + 0.6, 0.9, depth + 0.6);
  const dentilGeo = new THREE.BoxGeometry(width + 0.9, 0.26, depth + 0.9);
  geos.push(bodyGeo, parapetGeo, dentilGeo);
  const body = new THREE.Mesh(bodyGeo, wallMat);
  body.position.y = totalH / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  const parapet = new THREE.Mesh(parapetGeo, pilasterMat);
  parapet.position.y = totalH + 0.45;
  const cornice = new THREE.Mesh(dentilGeo, darkTrimMat);
  cornice.position.y = totalH + 0.98;
  g.add(body, parapet, cornice);

  // Real 3D floor sunshades (chajjas) + recessed window bays + vertical pilasters
  const bays = Math.max(4, Math.floor(width / 3.4));
  const bayW = (width - 1.2) / bays;
  const winGeo = new THREE.BoxGeometry(bayW * 0.64, 1.65, 0.14);
  const shadeGeo = new THREE.BoxGeometry(bayW * 0.82, 0.14, 0.72);
  const mullVGeo = new THREE.BoxGeometry(0.08, 1.68, 0.18);
  const pilGeo = new THREE.BoxGeometry(0.42, totalH, 0.36);
  geos.push(winGeo, shadeGeo, mullVGeo, pilGeo);

  for (let b = 0; b <= bays; b++) {
    const px = -width / 2 + 0.6 + b * bayW;
    const pil = new THREE.Mesh(pilGeo, b % 2 === 0 ? pilasterMat : terraMat);
    pil.position.set(px, totalH / 2, depth / 2 + 0.14);
    g.add(pil);
    if (b === bays) continue;
    const cx = px + bayW / 2;
    if (hasBlueAtrium && Math.abs(cx) < 3.6) continue;
    for (let f = 0; f < floors; f++) {
      const cy = f * floorH + 1.85;
      const win = new THREE.Mesh(winGeo, winDarkMat);
      win.position.set(cx, cy, depth / 2 + 0.05);
      const mull = new THREE.Mesh(mullVGeo, mullionMat);
      mull.position.set(cx, cy, depth / 2 + 0.08);
      const shade = new THREE.Mesh(shadeGeo, f === floors - 1 ? terraMat : darkTrimMat);
      shade.position.set(cx, cy + 0.94, depth / 2 + 0.34);
      shade.castShadow = true;
      g.add(win, mull, shade);
    }
  }

  // Central sky-blue reflective glass curtain-wall atrium with silver grid mullions (w2.jpg / w4.jpg!)
  if (hasBlueAtrium) {
    const atrW = Math.min(7.8, width * 0.36);
    const atrFrameGeo = new THREE.BoxGeometry(atrW + 1.1, totalH + 0.8, 0.95);
    const atrGlassGeo = new THREE.BoxGeometry(atrW, totalH - 0.6, 0.18);
    const mHGeo = new THREE.BoxGeometry(atrW + 0.1, 0.09, 0.24);
    const mVGeo = new THREE.BoxGeometry(0.09, totalH - 0.5, 0.24);
    geos.push(atrFrameGeo, atrGlassGeo, mHGeo, mVGeo);

    const frame = new THREE.Mesh(atrFrameGeo, darkTrimMat);
    frame.position.set(0, totalH / 2 + 0.2, depth / 2 + 0.25);
    const glass = new THREE.Mesh(atrGlassGeo, glassMat);
    glass.position.set(0, totalH / 2 - 0.1, depth / 2 + 0.68);
    g.add(frame, glass);

    for (let f = 1; f < floors; f++) {
      const mh = new THREE.Mesh(mHGeo, mullionMat);
      mh.position.set(0, f * floorH, depth / 2 + 0.72);
      g.add(mh);
    }
    for (let mv = -1; mv <= 1; mv++) {
      const m = new THREE.Mesh(mVGeo, mullionMat);
      m.position.set(mv * (atrW * 0.26), totalH / 2 - 0.1, depth / 2 + 0.72);
      g.add(m);
    }

    // Cantilevered grey-rimmed entrance canopy + dark granite steps + stainless steel rails
    const canopyGeo = new THREE.BoxGeometry(atrW + 0.4, 0.32, 3.6);
    const stepGeo = new THREE.BoxGeometry(atrW * 0.72, 0.22, 0.46);
    const railGeo = new THREE.CylinderGeometry(0.035, 0.035, 2.2, 6);
    geos.push(canopyGeo, stepGeo, railGeo);
    const canopy = new THREE.Mesh(canopyGeo, pilasterMat);
    canopy.position.set(0, 3.9, depth / 2 + 2.2);
    canopy.castShadow = true;
    g.add(canopy);
    for (let st = 0; st < 4; st++) {
      const step = new THREE.Mesh(stepGeo, stepMat);
      step.position.set(0, 0.11 + st * 0.22, depth / 2 + 2.6 - st * 0.42);
      g.add(step);
    }
    for (const side of [-1, 1]) {
      const r = new THREE.Mesh(railGeo, railMat);
      r.position.set(side * (atrW * 0.34), 1.15, depth / 2 + 2.0);
      r.rotation.x = 1.15;
      g.add(r);
    }
  }

  // Crisp blue/navy college signboard across facade (like "AIT / Department of HRD" or "ADMINISTRATIVE BLOCK")
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512;
  signCanvas.height = 128;
  const ctx = signCanvas.getContext('2d')!;
  ctx.fillStyle = '#0f3f7a';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = '#fef08a';
  ctx.textAlign = 'center';
  ctx.font = 'bold 26px sans-serif';
  if (subSignText) {
    ctx.fillText(subSignText, 256, 44);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(signText, 256, 92);
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText(signText, 256, 76);
  }
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  signTex.anisotropy = maxAniso;
  texs.push(signTex);
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.42 });
  mats.push(signMat);
  const signGeo = new THREE.PlaneGeometry(Math.min(7.6, width * 0.48), 1.65);
  geos.push(signGeo);
  const signMesh = new THREE.Mesh(signGeo, signMat);
  signMesh.position.set(0, totalH - 0.9, depth / 2 + 0.85);
  g.add(signMesh);

  // Terracotta potted plants flanking the entrance
  const potGeo = new THREE.CylinderGeometry(0.24, 0.18, 0.42, 8);
  const foliageGeo = new THREE.ConeGeometry(0.32, 0.65, 7);
  geos.push(potGeo, foliageGeo);
  for (let p = -1; p <= 1; p += 2) {
    const pot = new THREE.Mesh(potGeo, potMat);
    pot.position.set(p * 3.4, 0.21, depth / 2 + 3.2);
    const shrub = new THREE.Mesh(foliageGeo, plantMat);
    shrub.position.set(p * 3.4, 0.68, depth / 2 + 3.2);
    g.add(pot, shrub);
  }

  return g;
}

/** Builds the iconic yellow-and-blue AIT college campus bus seen in w4.jpg / bgs_block_1_hrd_golden.jpg */
export function buildYellowCollegeBus(
  geos: THREE.BufferGeometry[],
  mats: THREE.Material[],
): THREE.Group {
  const bus = new THREE.Group();
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xf0b91f, roughness: 0.36, metalness: 0.18 });
  const blueMat = new THREE.MeshStandardMaterial({ color: 0x0c82d6, roughness: 0.4, metalness: 0.15 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.12, metalness: 0.72 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.92 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.8 });
  mats.push(yellowMat, blueMat, glassMat, tireMat, rimMat);

  const bodyGeo = new THREE.BoxGeometry(2.55, 2.55, 9.6);
  const stripeGeo = new THREE.BoxGeometry(2.6, 0.48, 9.64);
  const frontBumperGeo = new THREE.BoxGeometry(2.62, 0.62, 0.45);
  const winBandGeo = new THREE.BoxGeometry(2.61, 0.95, 7.6);
  const windGeo = new THREE.BoxGeometry(2.26, 1.05, 0.12);
  const wheelGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.32, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.34, 12);
  rimGeo.rotateZ(Math.PI / 2);
  geos.push(bodyGeo, stripeGeo, frontBumperGeo, winBandGeo, windGeo, wheelGeo, rimGeo);

  const body = new THREE.Mesh(bodyGeo, yellowMat);
  body.position.y = 1.78;
  body.castShadow = true;
  body.receiveShadow = true;
  const blueStripe = new THREE.Mesh(stripeGeo, blueMat);
  blueStripe.position.y = 1.08;
  const bumper = new THREE.Mesh(frontBumperGeo, blueMat);
  bumper.position.set(0, 0.72, 4.78);
  const windows = new THREE.Mesh(winBandGeo, glassMat);
  windows.position.set(0, 2.25, -0.3);
  const windshield = new THREE.Mesh(windGeo, glassMat);
  windshield.position.set(0, 2.22, 4.79);
  bus.add(body, blueStripe, bumper, windows, windshield);

  for (const wx of [-1.22, 1.22]) {
    for (const wz of [-2.85, 2.95]) {
      const wheel = new THREE.Mesh(wheelGeo, tireMat);
      wheel.position.set(wx, 0.48, wz);
      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.position.set(wx, 0.48, wz);
      bus.add(wheel, rim);
    }
  }
  return bus;
}
