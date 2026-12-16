import * as THREE from 'three';
import type { CharacterRig, createStudioKit } from './engine';
import {
  type BodyProfileId,
  BODY_PROFILE_SPECS,
  DEFAULT_BODY_PROFILE,
  sanitizeBodyProfile,
} from './bodyProfile';
import {
  type LoftRingSpec,
  type R15SkeletonRig,
  attachSkinnedOutline,
  buildContinuousLimbGeometry,
  createR15SkeletonRig,
  lerp,
  smoothstep,
} from './seamlessR15Body';

export type BuiltinOutfitId = 'lumi_pastel_default' | 'vintage_plaid_streetwear';
export type OutfitId = BuiltinOutfitId | (string & {});

export interface OutfitFittingConfig {
  shirtOversize: number;
  shirtLength: number;
  sleeveSpread: number;
  jeansBaggy: number;
  hemStack: number;
  shoeScale: number;
}

export interface ClothingCollectionItem {
  id: OutfitId;
  name: string;
  subtitle: string;
  category: string;
  description: string;
  tags: string[];
  defaultFitting: OutfitFittingConfig;
}

export const DEFAULT_OUTFIT_ID: OutfitId = 'lumi_pastel_default';

export const DEFAULT_OUTFIT_FITTING: OutfitFittingConfig = {
  shirtOversize: 1.0,
  shirtLength: 1.0,
  sleeveSpread: 1.0,
  jeansBaggy: 1.0,
  hemStack: 0.0,
  shoeScale: 1.0,
};

export const CLOTHING_LIBRARY: ClothingCollectionItem[] = [
  {
    id: 'lumi_pastel_default',
    name: 'Lumi Pastel Original',
    subtitle: 'Setelan Overall Stroberi',
    category: 'Default Lumi',
    description:
      'Setelan karakter permanen Lumi: overall stroberi pastel polkadot, blus renda putih, rok lipit, kaus kaki tinggi, dan sepatu pink.',
    tags: ['Default', 'Pastel', 'R15'],
    defaultFitting: {
      shirtOversize: 1.0,
      shirtLength: 1.0,
      sleeveSpread: 1.0,
      jeansBaggy: 1.0,
      hemStack: 0.0,
      shoeScale: 1.0,
    },
  },
  {
    id: 'vintage_plaid_streetwear',
    name: 'Vintage Plaid Streetwear',
    subtitle: 'Kemeja Kotak-Kotak Oversized & Baggy Denim',
    category: 'Streetwear Oversized',
    description:
      'Kemeja oversized lengan pendek motif kotak-kotak cokelat gelap & abu-abu dengan kerah, kancing depan, grafis tulisan putih di dada, inner lengan panjang putih tulang, celana jeans baggy biru denim washed, serta sepatu hitam sol cokelat gelap.',
    tags: ['Oversized', 'Plaid', 'Baggy Jeans', 'R15'],
    defaultFitting: { ...DEFAULT_OUTFIT_FITTING },
  },
];

export function isCustomClothingId(raw: unknown): raw is string {
  return typeof raw === 'string' && raw.trim().startsWith('custom_clothing_') && raw.trim().length > 'custom_clothing_'.length;
}

export function sanitizeOutfitId(raw: unknown): OutfitId {
  if (raw === 'vintage_plaid_streetwear' || raw === 'lumi_pastel_default') {
    return raw;
  }
  if (isCustomClothingId(raw)) {
    return raw.trim();
  }
  return DEFAULT_OUTFIT_ID;
}

export function sanitizeOutfitFittingMap(raw: unknown): Record<string, OutfitFittingConfig> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, OutfitFittingConfig> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!key || !val || typeof val !== 'object') continue;
    out[key] = sanitizeOutfitFitting(val as Partial<OutfitFittingConfig>);
  }
  return out;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function sanitizeOutfitFitting(
  raw?: Partial<OutfitFittingConfig> | null
): OutfitFittingConfig {
  const r = raw ?? {};
  return {
    shirtOversize: clamp(
      typeof r.shirtOversize === 'number' && Number.isFinite(r.shirtOversize)
        ? r.shirtOversize
        : DEFAULT_OUTFIT_FITTING.shirtOversize,
      0.92,
      1.18
    ),
    shirtLength: clamp(
      typeof r.shirtLength === 'number' && Number.isFinite(r.shirtLength)
        ? r.shirtLength
        : DEFAULT_OUTFIT_FITTING.shirtLength,
      0.94,
      1.12
    ),
    sleeveSpread: clamp(
      typeof r.sleeveSpread === 'number' && Number.isFinite(r.sleeveSpread)
        ? r.sleeveSpread
        : DEFAULT_OUTFIT_FITTING.sleeveSpread,
      0.94,
      1.16
    ),
    jeansBaggy: clamp(
      typeof r.jeansBaggy === 'number' && Number.isFinite(r.jeansBaggy)
        ? r.jeansBaggy
        : DEFAULT_OUTFIT_FITTING.jeansBaggy,
      0.92,
      1.20
    ),
    hemStack: clamp(
      typeof r.hemStack === 'number' && Number.isFinite(r.hemStack)
        ? r.hemStack
        : DEFAULT_OUTFIT_FITTING.hemStack,
      -0.035,
      0.035
    ),
    shoeScale: clamp(
      typeof r.shoeScale === 'number' && Number.isFinite(r.shoeScale)
        ? r.shoeScale
        : DEFAULT_OUTFIT_FITTING.shoeScale,
      0.92,
      1.12
    ),
  };
}

export interface ClothingTextureSet {
  plaidBump: THREE.CanvasTexture;
  denimBump: THREE.CanvasTexture;
  jerseyBump: THREE.CanvasTexture;
  shirtFront: THREE.CanvasTexture;
  shirtBack: THREE.CanvasTexture;
  shirtSide: THREE.CanvasTexture;
  sleeveShort: THREE.CanvasTexture;
  collarWing: THREE.CanvasTexture;
  innerSleeve: THREE.CanvasTexture;
  denimWaist: THREE.CanvasTexture;
  denimThighFront: THREE.CanvasTexture;
  denimThighSide: THREE.CanvasTexture;
  denimThighBack: THREE.CanvasTexture;
  denimShin: THREE.CanvasTexture;
  denimShinBack: THREE.CanvasTexture;
  denimLegFront: THREE.CanvasTexture;
  denimLegSide: THREE.CanvasTexture;
  denimLegBack: THREE.CanvasTexture;
  shoeUpper: THREE.CanvasTexture;
  setSkinColor: (hex: string) => void;
  dispose: () => void;
}

function drawPlaidPattern(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  cellSize = 64,
  offsetX = 0,
  offsetY = 0
) {
  // Rich dark brown & warm smoky gray flannel plaid matching reference
  g.fillStyle = '#332724';
  g.fillRect(0, 0, w, h);

  const cols = Math.ceil(w / cellSize) + 2;
  const rows = Math.ceil(h / cellSize) + 2;

  // Vertical bands
  for (let i = -1; i < cols; i++) {
    const x = i * cellSize + (offsetX % cellSize);
    const isAlt = ((i % 2) + 2) % 2 === 0;
    // Wide smoky taupe/gray check band
    g.fillStyle = isAlt ? 'rgba(104, 94, 90, 0.56)' : 'rgba(67, 56, 53, 0.50)';
    g.fillRect(x, 0, cellSize * 0.52, h);

    // Deeper espresso shadow band
    g.fillStyle = 'rgba(34, 24, 21, 0.52)';
    g.fillRect(x + cellSize * 0.54, 0, cellSize * 0.34, h);

    // Muted warm slate inner stripe
    g.fillStyle = 'rgba(130, 120, 115, 0.36)';
    g.fillRect(x + cellSize * 0.14, 0, cellSize * 0.16, h);

    // Crisp fine dusty-cream overcheck line
    g.fillStyle = isAlt ? 'rgba(208, 198, 190, 0.58)' : 'rgba(176, 166, 158, 0.45)';
    g.fillRect(x + cellSize * 0.45, 0, 2.2, h);
    g.fillStyle = 'rgba(196, 187, 179, 0.34)';
    g.fillRect(x + cellSize * 0.90, 0, 1.5, h);
  }

  // Horizontal cross-bands (overlapping translucent plaid weave)
  for (let j = -1; j < rows; j++) {
    const y = j * cellSize + (offsetY % cellSize);
    const isAlt = ((j % 2) + 2) % 2 === 0;
    g.fillStyle = isAlt ? 'rgba(98, 89, 86, 0.46)' : 'rgba(58, 48, 45, 0.44)';
    g.fillRect(0, y, w, cellSize * 0.50);

    g.fillStyle = 'rgba(30, 21, 19, 0.46)';
    g.fillRect(0, y + cellSize * 0.53, w, cellSize * 0.35);

    g.fillStyle = 'rgba(128, 118, 114, 0.28)';
    g.fillRect(0, y + cellSize * 0.14, w, cellSize * 0.15);

    g.fillStyle = isAlt ? 'rgba(212, 203, 195, 0.56)' : 'rgba(178, 169, 162, 0.42)';
    g.fillRect(0, y + cellSize * 0.44, w, 2.2);
    g.fillStyle = 'rgba(194, 186, 178, 0.32)';
    g.fillRect(0, y + cellSize * 0.89, w, 1.5);
  }

  // Soft flannel twill micro-grain & subtle drapery shade
  g.fillStyle = 'rgba(255, 248, 240, 0.035)';
  for (let d = -h; d < w + h; d += 6) {
    g.fillRect(d, 0, 1, h);
  }
}

function drawShirtNaturalFolds(g: CanvasRenderingContext2D, w: number, h: number, isFront: boolean) {
  // Subtle organic vertical drape shadows near lower torso & underarms
  const topGrad = g.createLinearGradient(0, 0, 0, h * 0.18);
  topGrad.addColorStop(0, 'rgba(24, 18, 16, 0.18)');
  topGrad.addColorStop(1, 'rgba(24, 18, 16, 0)');
  g.fillStyle = topGrad;
  g.fillRect(0, 0, w, h * 0.18);

  const hemGrad = g.createLinearGradient(0, h * 0.82, 0, h);
  hemGrad.addColorStop(0, 'rgba(22, 16, 14, 0)');
  hemGrad.addColorStop(1, 'rgba(22, 16, 14, 0.26)');
  g.fillStyle = hemGrad;
  g.fillRect(0, h * 0.82, w, h * 0.18);

  // Vertical soft fold creases
  const folds = isFront
    ? [
        [105, 290, 22, 195, 0.14],
        [182, 260, 18, 220, -0.06],
        [338, 275, 20, 210, 0.08],
        [415, 285, 24, 200, -0.11],
      ]
    : [
        [118, 240, 24, 230, 0.08],
        [256, 220, 26, 240, 0.0],
        [394, 240, 24, 230, -0.08],
      ];

  for (const [fx, fy, rw, rh, rot] of folds) {
    g.save();
    g.translate(fx, fy);
    g.rotate(rot);
    const fg = g.createLinearGradient(-rw, 0, rw, 0);
    fg.addColorStop(0, 'rgba(20, 14, 12, 0)');
    fg.addColorStop(0.42, 'rgba(20, 14, 12, 0.22)');
    fg.addColorStop(0.58, 'rgba(245, 235, 226, 0.09)');
    fg.addColorStop(1, 'rgba(20, 14, 12, 0)');
    g.fillStyle = fg;
    g.fillRect(-rw, -rh * 0.5, rw * 2, rh);
    g.restore();
  }

  // Raw-ish stitched bottom hem detail
  g.strokeStyle = 'rgba(220, 210, 202, 0.22)';
  g.lineWidth = 2;
  g.setLineDash([5, 4]);
  g.beginPath();
  g.moveTo(0, h - 14);
  g.lineTo(w, h - 14);
  g.stroke();
  g.setLineDash([]);
}

function drawChestGraphicText(g: CanvasRenderingContext2D) {
  // Positioned on viewer's right / character's left chest (matching reference photo)
  const cx = 365;
  const topY = 122;

  g.save();
  g.strokeStyle = 'rgba(244, 240, 235, 0.88)';
  g.fillStyle = 'rgba(246, 242, 237, 0.93)';
  g.lineCap = 'round';
  g.lineJoin = 'round';

  // Hand-scrawled loose looping white line passing beside & below the typography
  g.lineWidth = 2.6;
  g.beginPath();
  g.moveTo(cx + 38, topY - 12);
  g.bezierCurveTo(cx + 58, topY + 26, cx + 66, topY + 84, cx + 48, topY + 132);
  g.bezierCurveTo(cx + 36, topY + 165, cx + 42, topY + 194, cx + 32, topY + 216);
  g.stroke();

  g.lineWidth = 1.9;
  g.beginPath();
  g.moveTo(cx - 56, topY + 34);
  g.bezierCurveTo(cx - 70, topY + 86, cx - 64, topY + 136, cx - 50, topY + 178);
  g.stroke();

  // Horizontal scrawled accent scratch lines
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(cx - 52, topY + 14);
  g.lineTo(cx + 62, topY + 18);
  g.moveTo(cx - 60, topY + 72);
  g.lineTo(cx + 56, topY + 76);
  g.stroke();

  // Hand-drawn distressed white lettering matching reference wording & layout:
  // "THE / MINUTE / YOU HAVE A / MINUTE YOU / DON'T / HAVE IT / ANYMORE"
  const lines: Array<{ text: string; x: number; y: number; size: number; tilt: number }> = [
    { text: 'THE', x: cx - 8, y: topY + 8, size: 17, tilt: -0.04 },
    { text: 'MINUTE', x: cx - 12, y: topY + 31, size: 17, tilt: 0.03 },
    { text: 'YOU HAVE A', x: cx - 22, y: topY + 54, size: 16, tilt: -0.02 },
    { text: 'MINUTE YOU', x: cx - 24, y: topY + 78, size: 16, tilt: 0.03 },
    { text: "DON'T", x: cx + 8, y: topY + 101, size: 17, tilt: -0.05 },
    { text: 'HAVE IT', x: cx - 12, y: topY + 124, size: 16, tilt: 0.02 },
    { text: 'ANYMORE', x: cx + 10, y: topY + 150, size: 16, tilt: -0.03 },
  ];

  for (const line of lines) {
    g.save();
    g.translate(line.x, line.y);
    g.rotate(line.tilt);
    g.font = `700 ${line.size}px "Plus Jakarta Sans", "Inter", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // Slight double-pass sketchy ink effect
    g.fillText(line.text, 0, 0);
    g.globalAlpha = 0.45;
    g.fillText(line.text, 1.1, 0.7);
    g.restore();
  }

  g.restore();
}

function drawDenimGrainAndWash(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  washStrength = 0.72,
  centerWashY = 0.48
) {
  // Deep vintage indigo denim base
  g.fillStyle = '#253949';
  g.fillRect(0, 0, w, h);

  // Vertical denim panel variation
  const baseGrad = g.createLinearGradient(0, 0, w, 0);
  baseGrad.addColorStop(0, '#1e2f3d');
  baseGrad.addColorStop(0.18, '#2b4355');
  baseGrad.addColorStop(0.5, '#355064');
  baseGrad.addColorStop(0.82, '#2b4355');
  baseGrad.addColorStop(1, '#1e2f3d');
  g.fillStyle = baseGrad;
  g.fillRect(0, 0, w, h);

  // Authentic washed thigh/knee highlight fade matching photo
  if (washStrength > 0) {
    const rad = g.createRadialGradient(
      w * 0.5,
      h * centerWashY,
      w * 0.06,
      w * 0.5,
      h * centerWashY,
      Math.max(w, h) * 0.55
    );
    rad.addColorStop(0, `rgba(116, 144, 162, ${0.72 * washStrength})`);
    rad.addColorStop(0.45, `rgba(82, 108, 126, ${0.46 * washStrength})`);
    rad.addColorStop(1, 'rgba(35, 54, 68, 0)');
    g.fillStyle = rad;
    g.fillRect(0, 0, w, h);
  }

  // Diagonal denim twill weave & vintage slub yarns
  g.fillStyle = 'rgba(210, 224, 236, 0.045)';
  for (let y = 0; y < h; y += 3) {
    g.fillRect(0, y, w, 1);
  }
  for (let x = 0; x < w; x += 4) {
    g.fillStyle = x % 8 === 0 ? 'rgba(210, 225, 238, 0.04)' : 'rgba(18, 28, 36, 0.06)';
    g.fillRect(x, 0, 1.5, h);
  }
}

export function createVintagePlaidTextureSet(kit: ReturnType<typeof createStudioKit>): ClothingTextureSet {
  const created: THREE.CanvasTexture[] = [];
  const trackTex = (tex: THREE.CanvasTexture) => {
    created.push(tex);
    return tex;
  };

  // Linear fabric bump maps
  const plaidBump = trackTex(
    kit.canvasTex(
      128,
      128,
      (g, w, h) => {
        g.fillStyle = '#808080';
        g.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 3) {
          g.fillStyle = y % 6 === 0 ? '#939393' : '#737373';
          g.fillRect(0, y, w, 1.5);
        }
        for (let x = 0; x < w; x += 3) {
          g.fillStyle = x % 6 === 0 ? 'rgba(155,155,155,0.45)' : 'rgba(105,105,105,0.45)';
          g.fillRect(x, 0, 1.5, h);
        }
      },
      true
    )
  );

  const denimBump = trackTex(
    kit.canvasTex(
      128,
      128,
      (g, w, h) => {
        g.fillStyle = '#808080';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#9b9b9b';
        g.lineWidth = 1.4;
        for (let i = -h; i < w + h; i += 4) {
          g.beginPath();
          g.moveTo(i, 0);
          g.lineTo(i + h * 0.65, h);
          g.stroke();
        }
        g.fillStyle = 'rgba(98, 98, 98, 0.32)';
        for (let y = 0; y < h; y += 5) {
          g.fillRect(0, y, w, 1.2);
        }
      },
      true
    )
  );

  const jerseyBump = trackTex(
    kit.canvasTex(
      128,
      128,
      (g, w, h) => {
        g.fillStyle = '#808080';
        g.fillRect(0, 0, w, h);
        for (let x = 0; x < w; x += 4) {
          g.fillStyle = x % 8 === 0 ? '#8c8c8c' : '#777777';
          g.fillRect(x, 0, 1.6, h);
        }
      },
      true
    )
  );

  let currentThroatSkinHex = '#f4cab1';

  const drawShirtFront = (g: CanvasRenderingContext2D, w: number, h: number, skinHex: string) => {
    drawPlaidPattern(g, w, h, 72, 0, 12);
    drawShirtNaturalFolds(g, w, h, true);

    // Center button placket strip
    g.fillStyle = 'rgba(26, 18, 16, 0.24)';
    g.fillRect(241, 78, 30, h - 86);
    drawPlaidPattern(g, 24, h - 86, 72, 16, 12);
    g.save();
    g.beginPath();
    g.rect(244, 78, 24, h - 86);
    g.clip();
    drawPlaidPattern(g, w, h, 72, 18, 12);
    g.restore();

    g.strokeStyle = 'rgba(220, 212, 204, 0.26)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(245, 78);
    g.lineTo(245, h - 10);
    g.moveTo(267, 78);
    g.lineTo(267, h - 10);
    g.stroke();

    // Open V-collar neckline revealing inner off-white tee + warm skin throat base
    g.fillStyle = '#e7e1d7';
    g.beginPath();
    g.moveTo(192, 0);
    g.lineTo(320, 0);
    g.lineTo(256, 86);
    g.closePath();
    g.fill();

    // Subtle inner tee rib seam
    g.strokeStyle = '#cfc7bb';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(212, 0);
    g.quadraticCurveTo(256, 56, 300, 0);
    g.stroke();

    // Small skin throat triangle inside crew tee synced to active character skinColor
    g.fillStyle = skinHex;
    g.beginPath();
    g.moveTo(218, 0);
    g.quadraticCurveTo(256, 44, 294, 0);
    g.closePath();
    g.fill();

    // White chest graphic typography (visitor's right / character's left chest)
    drawChestGraphicText(g);
  };

  // Shirt front texture (plaid + open V-neck off-white inner + center button placket + chest graphic)
  const shirtFront = trackTex(
    kit.canvasTex(512, 512, (g, w, h) => {
      drawShirtFront(g, w, h, currentThroatSkinHex);
    })
  );

  // Shirt back texture (plaid + upper back yoke seam + gentle back folds)
  const shirtBack = trackTex(
    kit.canvasTex(512, 512, (g, w, h) => {
      drawPlaidPattern(g, w, h, 72, 0, 12);
      // Upper back shoulder yoke seam
      g.fillStyle = 'rgba(20, 14, 12, 0.16)';
      g.fillRect(0, 86, w, 4);
      g.strokeStyle = 'rgba(205, 195, 188, 0.24)';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(0, 84);
      g.lineTo(w, 84);
      g.stroke();

      drawShirtNaturalFolds(g, w, h, false);
    })
  );

  const shirtSide = trackTex(
    kit.canvasTex(256, 512, (g, w, h) => {
      drawPlaidPattern(g, w, h, 72, 18, 12);
      drawShirtNaturalFolds(g, w, h, false);
    })
  );

  const sleeveShort = trackTex(
    kit.canvasTex(256, 256, (g, w, h) => {
      drawPlaidPattern(g, w, h, 56, 12, 8);
      // Soft shoulder & bottom cuff shadow
      const sh = g.createLinearGradient(0, 0, 0, h);
      sh.addColorStop(0, 'rgba(28, 20, 18, 0.14)');
      sh.addColorStop(0.5, 'rgba(255, 248, 240, 0.04)');
      sh.addColorStop(1, 'rgba(22, 16, 14, 0.28)');
      g.fillStyle = sh;
      g.fillRect(0, 0, w, h);

      // Sleeve hem stitch line
      g.strokeStyle = 'rgba(210, 200, 192, 0.24)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, h - 14);
      g.lineTo(w, h - 14);
      g.stroke();
    })
  );

  const collarWing = trackTex(
    kit.canvasTex(256, 128, (g, w, h) => {
      drawPlaidPattern(g, w, h, 48, 8, 6);
      g.strokeStyle = 'rgba(218, 209, 201, 0.30)';
      g.lineWidth = 2.5;
      g.strokeRect(4, 4, w - 8, h - 8);
    })
  );

  // Off-white long-sleeve inner shirt texture (diagonal cotton folds + wrist rib cuff)
  const innerSleeve = trackTex(
    kit.canvasTex(256, 256, (g, w, h) => {
      const bg = g.createLinearGradient(0, 0, w, 0);
      bg.addColorStop(0, '#ded7cb');
      bg.addColorStop(0.28, '#ede8df');
      bg.addColorStop(0.65, '#f2ede4');
      bg.addColorStop(1, '#dbd4c7');
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);

      // Diagonal sleeve compression folds near forearm & wrist
      const foldYs = [38, 76, 122, 164, 198];
      for (let i = 0; i < foldYs.length; i++) {
        const fy = foldYs[i];
        g.save();
        g.translate(w * 0.5, fy);
        g.rotate((i % 2 === 0 ? 1 : -1) * 0.09);
        const fg = g.createLinearGradient(0, -14, 0, 14);
        fg.addColorStop(0, 'rgba(160, 148, 134, 0)');
        fg.addColorStop(0.45, 'rgba(150, 138, 124, 0.30)');
        fg.addColorStop(0.68, 'rgba(255, 253, 248, 0.36)');
        fg.addColorStop(1, 'rgba(160, 148, 134, 0)');
        g.fillStyle = fg;
        g.fillRect(-w * 0.6, -14, w * 1.2, 28);
        g.restore();
      }

      // Soft stitched wrist cuff band at bottom
      g.fillStyle = '#e3ddd1';
      g.fillRect(0, h - 30, w, 30);
      g.strokeStyle = 'rgba(165, 155, 142, 0.35)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, h - 30);
      g.lineTo(w, h - 30);
      g.stroke();
    })
  );

  // Jeans waist & pelvis texture
  const denimWaist = trackTex(
    kit.canvasTex(512, 256, (g, w, h) => {
      drawDenimGrainAndWash(g, w, h, 0.42, 0.72);

      // Waistband & belt loops
      g.fillStyle = '#243746';
      g.fillRect(0, 0, w, 56);
      g.strokeStyle = 'rgba(176, 162, 136, 0.58)';
      g.lineWidth = 2.5;
      g.setLineDash([7, 4]);
      g.strokeRect(4, 10, w - 8, 38);
      g.setLineDash([]);

      // Belt loops
      for (const lx of [76, 180, 326, 430]) {
        g.fillStyle = '#2c4355';
        g.fillRect(lx, 6, 18, 52);
        g.strokeStyle = 'rgba(176, 162, 136, 0.5)';
        g.lineWidth = 1.6;
        g.strokeRect(lx, 6, 18, 52);
      }

      // Front J-fly stitching & metal denim button
      g.strokeStyle = 'rgba(176, 162, 136, 0.65)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(256, 56);
      g.lineTo(256, 178);
      g.quadraticCurveTo(256, 208, 224, 214);
      g.stroke();

      g.fillStyle = '#9aa1a8';
      g.strokeStyle = '#4e565e';
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(256, 30, 12, 0, Math.PI * 2);
      g.fill();
      g.stroke();

      // Curved front pocket scoops & vintage whiskering creases
      g.strokeStyle = 'rgba(176, 162, 136, 0.55)';
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(46, 56);
      g.quadraticCurveTo(88, 128, 150, 148);
      g.moveTo(466, 56);
      g.quadraticCurveTo(424, 128, 362, 148);
      g.stroke();
    })
  );

  // Jeans upper thigh front texture (whiskering + washed thigh highlight + pocket curve + knee panel seam)
  const denimThighFront = trackTex(
    kit.canvasTex(512, 512, (g, w, h) => {
      drawDenimGrainAndWash(g, w, h, 0.84, 0.54);

      // Subtle hip whiskering lines
      g.strokeStyle = 'rgba(130, 155, 172, 0.28)';
      g.lineWidth = 6;
      for (const wy of [44, 72, 102]) {
        g.beginPath();
        g.moveTo(44, wy);
        g.quadraticCurveTo(w * 0.5, wy + 18, w - 44, wy + 4);
        g.stroke();
      }

      // Outer & inner side double seams
      g.strokeStyle = 'rgba(176, 162, 136, 0.45)';
      g.lineWidth = 3;
      g.setLineDash([7, 4]);
      g.beginPath();
      g.moveTo(16, 0);
      g.lineTo(16, h);
      g.moveTo(w - 16, 0);
      g.lineTo(w - 16, h);
      g.stroke();
      g.setLineDash([]);

      // Soft natural fabric fold near lower thigh / knee
      g.strokeStyle = 'rgba(20, 32, 42, 0.35)';
      g.lineWidth = 10;
      g.beginPath();
      g.moveTo(42, h * 0.84);
      g.quadraticCurveTo(w * 0.5, h * 0.90, w - 42, h * 0.82);
      g.stroke();
    })
  );

  const denimThighSide = trackTex(
    kit.canvasTex(256, 512, (g, w, h) => {
      drawDenimGrainAndWash(g, w, h, 0.35, 0.52);

      // Heavy double-stitched outseam along center of side face
      g.fillStyle = 'rgba(18, 28, 38, 0.32)';
      g.fillRect(w * 0.5 - 12, 0, 24, h);
      g.strokeStyle = 'rgba(176, 162, 136, 0.55)';
      g.lineWidth = 2.4;
      g.setLineDash([7, 4]);
      g.beginPath();
      g.moveTo(w * 0.5 - 8, 0);
      g.lineTo(w * 0.5 - 8, h);
      g.moveTo(w * 0.5 + 8, 0);
      g.lineTo(w * 0.5 + 8, h);
      g.stroke();
      g.setLineDash([]);
    })
  );

  const denimThighBack = trackTex(
    kit.canvasTex(512, 512, (g, w, h) => {
      drawDenimGrainAndWash(g, w, h, 0.58, 0.48);

      // Patched rear denim pocket
      g.fillStyle = '#2d465a';
      g.beginPath();
      g.moveTo(118, 42);
      g.lineTo(394, 42);
      g.lineTo(380, 214);
      g.lineTo(256, 254);
      g.lineTo(132, 214);
      g.closePath();
      g.fill();

      g.strokeStyle = 'rgba(176, 162, 136, 0.60)';
      g.lineWidth = 3;
      g.setLineDash([7, 4]);
      g.stroke();
      g.setLineDash([]);

      // Back knee crease fade lines
      g.strokeStyle = 'rgba(18, 28, 38, 0.28)';
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(64, h - 42);
      g.quadraticCurveTo(w * 0.5, h - 18, w - 64, h - 42);
      g.stroke();
    })
  );

  // Baggy lower shin texture (knee panel seam + drape folds + heavy stitched bottom cuff hem)
  const denimShin = trackTex(
    kit.canvasTex(512, 512, (g, w, h) => {
      drawDenimGrainAndWash(g, w, h, 0.72, 0.28);

      // Characteristic arched knee panel seam (matches knee seam in reference photo!)
      g.strokeStyle = 'rgba(20, 32, 42, 0.42)';
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(0, 74);
      g.quadraticCurveTo(w * 0.5, 114, w, 74);
      g.stroke();
      g.strokeStyle = 'rgba(178, 165, 140, 0.56)';
      g.lineWidth = 2.6;
      g.setLineDash([7, 4]);
      g.beginPath();
      g.moveTo(0, 70);
      g.quadraticCurveTo(w * 0.5, 110, w, 70);
      g.stroke();
      g.setLineDash([]);

      // Natural baggy ankle stacking folds
      for (const [fy, alpha] of [
        [258, 0.26],
        [338, 0.30],
        [406, 0.34],
      ] as const) {
        const fg = g.createLinearGradient(0, fy - 18, 0, fy + 18);
        fg.addColorStop(0, 'rgba(18, 28, 38, 0)');
        fg.addColorStop(0.45, `rgba(18, 28, 38, ${alpha})`);
        fg.addColorStop(0.7, 'rgba(130, 155, 174, 0.20)');
        fg.addColorStop(1, 'rgba(18, 28, 38, 0)');
        g.fillStyle = fg;
        g.fillRect(0, fy - 18, w, 36);
      }

      // Double-needle stitched bottom cuff hem with slight roping highlights
      g.fillStyle = '#223443';
      g.fillRect(0, h - 44, w, 44);
      g.strokeStyle = 'rgba(128, 152, 168, 0.45)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(0, h - 44);
      g.lineTo(w, h - 44);
      g.stroke();
      g.strokeStyle = 'rgba(178, 165, 140, 0.65)';
      g.lineWidth = 2.5;
      g.setLineDash([7, 4]);
      g.beginPath();
      g.moveTo(0, h - 34);
      g.lineTo(w, h - 34);
      g.stroke();
      g.setLineDash([]);
    })
  );

  const denimShinBack = trackTex(
    kit.canvasTex(512, 512, (g, w, h) => {
      drawDenimGrainAndWash(g, w, h, 0.42, 0.34);

      g.fillStyle = '#213342';
      g.fillRect(0, h - 44, w, 44);
      g.strokeStyle = 'rgba(178, 165, 140, 0.60)';
      g.lineWidth = 2.5;
      g.setLineDash([7, 4]);
      g.beginPath();
      g.moveTo(0, h - 34);
      g.lineTo(w, h - 34);
      g.stroke();
      g.setLineDash([]);
    })
  );

  const shoeUpper = trackTex(
    kit.canvasTex(256, 256, (g, w, h) => {
      // Matte black suede/leather grain
      g.fillStyle = '#191b20';
      g.fillRect(0, 0, w, h);
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, 'rgba(255,255,255,0.06)');
      gr.addColorStop(1, 'rgba(0,0,0,0.22)');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);

      // Subtle dark welt seam
      g.strokeStyle = '#2f323a';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(0, h - 18);
      g.lineTo(w, h - 18);
      g.stroke();
    })
  );

  // Unified continuous denim leg textures (hip -> thigh -> knee -> ankle hem, zero middle seam)
  const denimLegFront = trackTex(
    kit.canvasTex(512, 1024, (g, w, h) => {
      drawDenimGrainAndWash(g, w, h, 0.78, 0.34);

      // Subtle hip whiskering lines
      g.strokeStyle = 'rgba(130, 155, 172, 0.28)';
      g.lineWidth = 6;
      for (const wy of [44, 72, 102]) {
        g.beginPath();
        g.moveTo(44, wy);
        g.quadraticCurveTo(w * 0.5, wy + 18, w - 44, wy + 4);
        g.stroke();
      }

      // Unbroken outer & inner side double seams from top to hem
      g.strokeStyle = 'rgba(176, 162, 136, 0.45)';
      g.lineWidth = 3;
      g.setLineDash([7, 4]);
      g.beginPath();
      g.moveTo(16, 0);
      g.lineTo(16, h);
      g.moveTo(w - 16, 0);
      g.lineTo(w - 16, h);
      g.stroke();
      g.setLineDash([]);

      // Soft arched stitched knee panel detail (replaces blocky knee geometry ridge)
      g.strokeStyle = 'rgba(20, 32, 42, 0.36)';
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(22, 588);
      g.quadraticCurveTo(w * 0.5, 624, w - 22, 588);
      g.stroke();
      g.strokeStyle = 'rgba(178, 165, 140, 0.52)';
      g.lineWidth = 2.4;
      g.setLineDash([7, 4]);
      g.beginPath();
      g.moveTo(22, 584);
      g.quadraticCurveTo(w * 0.5, 620, w - 22, 584);
      g.stroke();
      g.setLineDash([]);

      // Natural baggy ankle stacking folds
      for (const [fy, alpha] of [
        [770, 0.24],
        [850, 0.28],
        [918, 0.32],
      ] as const) {
        const fg = g.createLinearGradient(0, fy - 18, 0, fy + 18);
        fg.addColorStop(0, 'rgba(18, 28, 38, 0)');
        fg.addColorStop(0.45, `rgba(18, 28, 38, ${alpha})`);
        fg.addColorStop(0.7, 'rgba(130, 155, 174, 0.18)');
        fg.addColorStop(1, 'rgba(18, 28, 38, 0)');
        g.fillStyle = fg;
        g.fillRect(0, fy - 18, w, 36);
      }

      // Double-needle stitched bottom cuff hem
      g.fillStyle = '#223443';
      g.fillRect(0, h - 46, w, 46);
      g.strokeStyle = 'rgba(128, 152, 168, 0.45)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(0, h - 46);
      g.lineTo(w, h - 46);
      g.stroke();
      g.strokeStyle = 'rgba(178, 165, 140, 0.65)';
      g.lineWidth = 2.5;
      g.setLineDash([7, 4]);
      g.beginPath();
      g.moveTo(0, h - 35);
      g.lineTo(w, h - 35);
      g.stroke();
      g.setLineDash([]);
    })
  );

  const denimLegSide = trackTex(
    kit.canvasTex(256, 1024, (g, w, h) => {
      drawDenimGrainAndWash(g, w, h, 0.34, 0.48);

      // Continuous double-stitched outseam all the way from hip to hem
      g.fillStyle = 'rgba(18, 28, 38, 0.30)';
      g.fillRect(w * 0.5 - 12, 0, 24, h);
      g.strokeStyle = 'rgba(176, 162, 136, 0.55)';
      g.lineWidth = 2.4;
      g.setLineDash([7, 4]);
      g.beginPath();
      g.moveTo(w * 0.5 - 8, 0);
      g.lineTo(w * 0.5 - 8, h);
      g.moveTo(w * 0.5 + 8, 0);
      g.lineTo(w * 0.5 + 8, h);
      g.stroke();
      g.setLineDash([]);

      g.fillStyle = '#213342';
      g.fillRect(0, h - 46, w, 46);
      g.strokeStyle = 'rgba(178, 165, 140, 0.60)';
      g.lineWidth = 2.5;
      g.setLineDash([7, 4]);
      g.beginPath();
      g.moveTo(0, h - 35);
      g.lineTo(w, h - 35);
      g.stroke();
      g.setLineDash([]);
    })
  );

  const denimLegBack = trackTex(
    kit.canvasTex(512, 1024, (g, w, h) => {
      drawDenimGrainAndWash(g, w, h, 0.50, 0.36);

      // Patched rear denim pocket
      g.fillStyle = '#2d465a';
      g.beginPath();
      g.moveTo(118, 42);
      g.lineTo(394, 42);
      g.lineTo(380, 214);
      g.lineTo(256, 254);
      g.lineTo(132, 214);
      g.closePath();
      g.fill();

      g.strokeStyle = 'rgba(176, 162, 136, 0.60)';
      g.lineWidth = 3;
      g.setLineDash([7, 4]);
      g.stroke();
      g.setLineDash([]);

      // Soft back knee crease fade
      g.strokeStyle = 'rgba(18, 28, 38, 0.24)';
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(64, 530);
      g.quadraticCurveTo(w * 0.5, 554, w - 64, 530);
      g.stroke();

      g.fillStyle = '#213342';
      g.fillRect(0, h - 46, w, 46);
      g.strokeStyle = 'rgba(178, 165, 140, 0.60)';
      g.lineWidth = 2.5;
      g.setLineDash([7, 4]);
      g.beginPath();
      g.moveTo(0, h - 35);
      g.lineTo(w, h - 35);
      g.stroke();
      g.setLineDash([]);
    })
  );

  plaidBump.name = 'plaid-weave-bump';
  denimBump.name = 'denim-weave-bump';
  jerseyBump.name = 'jersey-weave-bump';
  shirtFront.name = 'plaid-shirt-front';
  shirtBack.name = 'plaid-shirt-back';
  shirtSide.name = 'plaid-shirt-side';
  sleeveShort.name = 'plaid-sleeve-short';
  collarWing.name = 'plaid-collar-wing';
  innerSleeve.name = 'inner-sleeve-offwhite';
  denimWaist.name = 'denim-waist';
  denimThighFront.name = 'denim-thigh-front';
  denimThighSide.name = 'denim-thigh-side';
  denimThighBack.name = 'denim-thigh-back';
  denimShin.name = 'denim-shin-front';
  denimShinBack.name = 'denim-shin-back';
  denimLegFront.name = 'denim-leg-front';
  denimLegSide.name = 'denim-leg-side';
  denimLegBack.name = 'denim-leg-back';
  shoeUpper.name = 'shoe-upper';

  return {
    plaidBump,
    denimBump,
    jerseyBump,
    shirtFront,
    shirtBack,
    shirtSide,
    sleeveShort,
    collarWing,
    innerSleeve,
    denimWaist,
    denimThighFront,
    denimThighSide,
    denimThighBack,
    denimShin,
    denimShinBack,
    denimLegFront,
    denimLegSide,
    denimLegBack,
    shoeUpper,
    setSkinColor: (hex: string) => {
      const safeHex =
        typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.toLowerCase() : '#f4cab1';
      if (safeHex === currentThroatSkinHex) return;
      currentThroatSkinHex = safeHex;
      const canvas = shirtFront.image as HTMLCanvasElement | undefined;
      const ctx2d = canvas?.getContext?.('2d');
      if (ctx2d && canvas) {
        drawShirtFront(ctx2d, canvas.width, canvas.height, safeHex);
        shirtFront.needsUpdate = true;
      }
    },
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}

export interface MountedClothingHandle {
  dispose: () => void;
}

/**
 * Builds and attaches the 3D Vintage Plaid Streetwear meshes onto an R15 rig's bone groups
 * (hips, torso, arms, elbows, legs, knees, feet) without altering the underlying R15 rig proportions.
 */
export function mountVintagePlaidStreetwearOnBones(
  kit: ReturnType<typeof createStudioKit>,
  tex: ClothingTextureSet,
  bones: {
    hips: THREE.Group;
    torso: THREE.Group;
    arms: [THREE.Group, THREE.Group];
    elbows: [THREE.Group, THREE.Group];
    hands?: [THREE.Group, THREE.Group];
    legs: [THREE.Group, THREE.Group];
    knees: [THREE.Group, THREE.Group];
    feet: [THREE.Group, THREE.Group];
  },
  fittingInput?: Partial<OutfitFittingConfig> | null,
  enableOutline = true,
  bodyProfile: BodyProfileId = DEFAULT_BODY_PROFILE,
  r15Skeleton?: R15SkeletonRig,
  skinRoot?: THREE.Group
): MountedClothingHandle {
  const fitting = sanitizeOutfitFitting(fittingInput);
  const safeProfile = sanitizeBodyProfile(bodyProfile);
  const bodySpec = BODY_PROFILE_SPECS[safeProfile];
  const mountedNodes: Array<{ parent: THREE.Group; node: THREE.Object3D }> = [];
  const geometries: THREE.BufferGeometry[] = [];
  const localMaterials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    localMaterials.push(m);
    return m;
  };
  const attach = (parent: THREE.Group, node: THREE.Object3D) => {
    node.userData.exportRole = 'clothing';
    parent.add(node);
    mountedNodes.push({ parent, node });
  };
  const outlineArg = enableOutline ? 0.004 : 0;

  const dummyHand = new THREE.Group();
  const syncSkeletonGroups = {
    hips: bones.hips,
    torso: bones.torso,
    arms: bones.arms,
    elbows: bones.elbows,
    hands: bones.hands ?? ([dummyHand, dummyHand] as [THREE.Group, THREE.Group]),
    legs: bones.legs,
    knees: bones.knees,
    feet: bones.feet,
  };

  // ---------------------------------------------------------------------------
  // 1. FLUSH PLAID SHORT-SLEEVE SHIRT + COLLAR + BUTTONS (torso bone)
  // ---------------------------------------------------------------------------
  const shirtGroup = new THREE.Group();
  shirtGroup.name = 'VintagePlaidShirtTorso';

  const shirtW = (bodySpec.torso.w + 0.022) * fitting.shirtOversize;
  const shirtH = (bodySpec.torso.h + 0.018) * fitting.shirtLength;
  const shirtD = (bodySpec.torso.d + 0.022) * fitting.shirtOversize;
  const shirtBevel = Math.min(bodySpec.torso.r + 0.006, 0.032);
  const shirtCenterY = 0.53 - (shirtH - bodySpec.torso.h) * 0.34;

  const mShirtSide = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.shirtSide,
      bumpMap: tex.plaidBump,
      bumpScale: 0.011,
      roughness: 0.84,
      metalness: 0.02,
    })
  );
  const mShirtFront = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.shirtFront,
      bumpMap: tex.plaidBump,
      bumpScale: 0.011,
      roughness: 0.84,
      metalness: 0.02,
    })
  );
  const mShirtBack = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.shirtBack,
      bumpMap: tex.plaidBump,
      bumpScale: 0.011,
      roughness: 0.84,
      metalness: 0.02,
    })
  );
  const mShirtTop = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.collarWing,
      bumpMap: tex.plaidBump,
      bumpScale: 0.01,
      roughness: 0.84,
      metalness: 0.02,
    })
  );

  const torsoShellGeo = trackGeo(kit.RB(shirtW, shirtH, shirtD, shirtBevel, 3));
  const torsoShell = new THREE.Mesh(torsoShellGeo, [
    mShirtSide,
    mShirtSide,
    mShirtTop,
    mShirtSide,
    mShirtFront,
    mShirtBack,
  ]);
  torsoShell.position.y = shirtCenterY;
  torsoShell.castShadow = true;
  torsoShell.receiveShadow = true;
  shirtGroup.add(torsoShell);

  // 3D Open Spread Collar + Back Collar Stand (proportioned flush to torso surface)
  const topY = shirtCenterY + shirtH * 0.5;
  const collarStand = kit.M(
    trackGeo(
      kit.RB(
        shirtW * 0.52,
        0.085,
        shirtD * 0.72,
        0.028,
        2
      )
    ),
    0xffffff,
    {
      map: tex.collarWing,
      bumpMap: tex.plaidBump,
      bumpScale: 0.009,
      roughness: 0.84,
      outline: outlineArg * 0.65,
    }
  );
  collarStand.position.set(0, topY - 0.028, -0.016);
  shirtGroup.add(collarStand);

  // Inner crew-neck off-white undershirt collar rim inside torso neck opening
  const innerCollarRim = kit.M(
    trackGeo(new THREE.TorusGeometry(0.16, 0.026, 10, 22)),
    0xebe5db,
    {
      roughness: 0.86,
      bumpMap: tex.jerseyBump,
      bumpScale: 0.004,
    }
  );
  innerCollarRim.rotation.x = Math.PI * 0.5;
  innerCollarRim.scale.set(1.18, 0.9, 1);
  innerCollarRim.position.set(0, topY - 0.016, 0.025);
  shirtGroup.add(innerCollarRim);

  for (const s of [-1, 1] as const) {
    const collarFlap = kit.M(
      trackGeo(kit.RB(shirtW * 0.22, 0.036, 0.19, 0.012, 2)),
      0xffffff,
      {
        map: tex.collarWing,
        bumpMap: tex.plaidBump,
        bumpScale: 0.009,
        roughness: 0.82,
        outline: outlineArg * 0.6,
      }
    );
    collarFlap.position.set(
      shirtW * 0.15 * s,
      topY - 0.032,
      shirtD * 0.255
    );
    collarFlap.rotation.set(0.54, -0.32 * s, -0.36 * s);
    shirtGroup.add(collarFlap);
  }

  // Front shallow button placket + 4 low-profile charcoal-brown buttons hugging chest surface
  const placketH = shirtH * 0.80;
  const placketMesh = kit.M(
    trackGeo(kit.RB(0.064, placketH, 0.012, 0.004, 2)),
    0xffffff,
    {
      map: tex.shirtSide,
      bumpMap: tex.plaidBump,
      bumpScale: 0.007,
      roughness: 0.84,
    }
  );
  placketMesh.position.set(0, shirtCenterY - shirtH * 0.06, shirtD * 0.5 + 0.004);
  shirtGroup.add(placketMesh);

  for (let b = 0; b < 4; b++) {
    const by = topY - 0.23 - b * (shirtH * 0.205);
    const btn = kit.M(
      trackGeo(new THREE.CylinderGeometry(0.020, 0.020, 0.010, 14)),
      0x27201e,
      { roughness: 0.42, metalness: 0.14 }
    );
    btn.rotation.x = Math.PI * 0.5;
    btn.position.set(0, by, shirtD * 0.5 + 0.011);
    shirtGroup.add(btn);
  }

  attach(bones.torso, shirtGroup);

  // ---------------------------------------------------------------------------
  // 2. FLUSH PLAID SHORT SLEEVES + OFF-WHITE LONG INNER SLEEVES (arms & elbows)
  // ---------------------------------------------------------------------------
  for (const idx of [0, 1] as const) {
    const s = idx === 0 ? 1 : -1;

    // Arm upper group: flush plaid short sleeve following upper arm surface
    const armCloth = new THREE.Group();
    armCloth.name = `VintagePlaidArm_${idx}`;

    const slW = (bodySpec.upperArm.w + 0.022) * fitting.sleeveSpread;
    const slH = 0.35;
    const slD = (bodySpec.upperArm.d + 0.022) * fitting.sleeveSpread;
    const slX = 0.002 * s;
    const slBevel = Math.min(bodySpec.upperArm.r + 0.006, 0.032);
    const slGeo = trackGeo(kit.RB(slW, slH, slD, slBevel, 2));
    const slMesh = kit.M(slGeo, 0xffffff, {
      map: tex.sleeveShort,
      bumpMap: tex.plaidBump,
      bumpScale: 0.01,
      roughness: 0.84,
      outline: outlineArg,
    });
    slMesh.position.set(slX, -0.155, 0);
    slMesh.rotation.z = -0.012 * s;
    armCloth.add(slMesh);

    if (r15Skeleton && skinRoot) {
      // Continuous seamless skinned off-white long inner sleeve across upper arm & elbow to wrist cuff
      const bUpper = idx === 0 ? r15Skeleton.boneIndex.leftUpperArm : r15Skeleton.boneIndex.rightUpperArm;
      const bLower = idx === 0 ? r15Skeleton.boneIndex.leftLowerArm : r15Skeleton.boneIndex.rightLowerArm;
      const bHand = idx === 0 ? r15Skeleton.boneIndex.leftHand : r15Skeleton.boneIndex.rightHand;
      const shoulderY = bodySpec.hipsY + 1.03;
      const cx = bodySpec.armPivotX * s;
      const upW = bodySpec.upperArm.w + 0.014;
      const upD = bodySpec.upperArm.d + 0.014;
      const fwW = bodySpec.forearm.w + 0.014;
      const fwD = bodySpec.forearm.d + 0.014;
      const slR = Math.min(bodySpec.upperArm.r + 0.004, 0.028);
      const topLy = -0.18;
      const botLy = -0.935;
      const span = topLy - botLy;

      const sleeveRings: LoftRingSpec[] = [
        topLy, -0.34, -0.40, -0.45, -0.51, -0.57, -0.63, -0.84, -0.90, botLy,
      ].map((ly) => {
        const elbowT = smoothstep(-0.39, -0.63, ly);
        const wristT = smoothstep(-0.88, -1.01, ly);
        return {
          y: shoulderY + ly,
          cx,
          cz: 0,
          w: lerp(upW, fwW, elbowT),
          d: lerp(upD, fwD, elbowT),
          r: slR,
          v: Math.max(0, Math.min(1, (ly - botLy) / span)),
          weights: [
            { bone: bUpper, weight: 1 - elbowT },
            { bone: bLower, weight: Math.max(0, elbowT - wristT) },
            { bone: bHand, weight: wristT },
          ],
        };
      });

      const innerSleeveMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: tex.innerSleeve,
          bumpMap: tex.jerseyBump,
          bumpScale: 0.007,
          roughness: 0.85,
          metalness: 0.02,
        })
      );
      const innerSleeveGeo = trackGeo(
        buildContinuousLimbGeometry(sleeveRings, {
          cornerHalfSegs: 2,
          topCapBevel: 0.008,
          bottomCapBevel: 0.01,
        })
      );
      const innerSleeveSkinned = new THREE.SkinnedMesh(innerSleeveGeo, innerSleeveMat);
      innerSleeveSkinned.name = `VintageInnerSleeve_${idx}`;
      innerSleeveSkinned.castShadow = true;
      innerSleeveSkinned.receiveShadow = true;
      innerSleeveSkinned.frustumCulled = false;
      innerSleeveSkinned.bind(r15Skeleton.skeleton, new THREE.Matrix4());
      if (outlineArg > 0) {
        attachSkinnedOutline(innerSleeveSkinned, kit.olMat(outlineArg));
      }
      innerSleeveSkinned.onBeforeRender = () => {
        r15Skeleton.syncFromGroups(syncSkeletonGroups);
      };
      attach(skinRoot, innerSleeveSkinned);
    } else {
      const innerUpper = kit.M(
        trackGeo(
          kit.RB(
            bodySpec.upperArm.w + 0.014,
            0.24,
            bodySpec.upperArm.d + 0.014,
            Math.min(bodySpec.upperArm.r + 0.004, 0.028),
            2
          )
        ),
        0xffffff,
        {
          map: tex.innerSleeve,
          bumpMap: tex.jerseyBump,
          bumpScale: 0.007,
          roughness: 0.86,
          outline: outlineArg,
        }
      );
      innerUpper.position.set(0, -0.40, 0);
      armCloth.add(innerUpper);
    }

    attach(bones.arms[idx], armCloth);

    // Elbow forearm flush cuff
    const elbowCloth = new THREE.Group();
    elbowCloth.name = `VintageInnerForearm_${idx}`;

    if (!r15Skeleton || !skinRoot) {
      const forearmSleeve = kit.M(
        trackGeo(
          kit.RB(
            bodySpec.forearm.w + 0.014,
            0.43,
            bodySpec.forearm.d + 0.014,
            Math.min(bodySpec.forearm.r + 0.004, 0.028),
            2
          )
        ),
        0xffffff,
        {
          map: tex.innerSleeve,
          bumpMap: tex.jerseyBump,
          bumpScale: 0.007,
          roughness: 0.85,
          outline: outlineArg,
        }
      );
      forearmSleeve.position.set(0, -0.21, 0);
      elbowCloth.add(forearmSleeve);
    }

    // Slim flush off-white wrist cuff band right above R15 hand
    const wristCuff = kit.M(
      trackGeo(
        kit.RB(
          bodySpec.forearm.w + 0.018,
          0.036,
          bodySpec.forearm.d + 0.018,
          Math.min(bodySpec.forearm.r + 0.005, 0.024),
          2
        )
      ),
      0xe4ddd2,
      { roughness: 0.84, outline: outlineArg * 0.65 }
    );
    wristCuff.position.set(0, -0.405, 0);
    elbowCloth.add(wristCuff);

    attach(bones.elbows[idx], elbowCloth);
  }

  // ---------------------------------------------------------------------------
  // 3. FLUSH WASHED DARK-BLUE DENIM JEANS (hips + legs + knees)
  // ---------------------------------------------------------------------------
  const jeansPelvis = new THREE.Group();
  jeansPelvis.name = 'VintageDenimPelvis';

  const thighOutAbs = 0.002 * fitting.jeansBaggy;
  const thighW = (bodySpec.thigh.w + 0.020) * fitting.jeansBaggy;
  const thighD = (bodySpec.thigh.d + 0.020) * fitting.jeansBaggy;
  const flushPelvisW = bodySpec.legPivotX * 2 + thighW + thighOutAbs * 2;
  const pelvisD = Math.max(bodySpec.torso.d + 0.018, thighD);
  const denimR = Math.min(bodySpec.thigh.r + 0.006, 0.032);
  const pelvisGeo = trackGeo(
    kit.RB(
      flushPelvisW,
      0.21,
      pelvisD,
      Math.min(bodySpec.torso.r + 0.005, 0.030),
      2
    )
  );
  const pelvisMesh = kit.M(pelvisGeo, 0xffffff, {
    map: tex.denimWaist,
    bumpMap: tex.denimBump,
    bumpScale: 0.012,
    roughness: 0.85,
    outline: outlineArg,
  });
  pelvisMesh.position.set(0, -0.012, 0);
  jeansPelvis.add(pelvisMesh);
  attach(bones.hips, jeansPelvis);

  const mDenimLegFront = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.denimLegFront,
      bumpMap: tex.denimBump,
      bumpScale: 0.012,
      roughness: 0.86,
      metalness: 0.02,
    })
  );
  const mDenimLegSide = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.denimLegSide,
      bumpMap: tex.denimBump,
      bumpScale: 0.012,
      roughness: 0.87,
      metalness: 0.02,
    })
  );
  const mDenimLegBack = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.denimLegBack,
      bumpMap: tex.denimBump,
      bumpScale: 0.012,
      roughness: 0.87,
      metalness: 0.02,
    })
  );
  const mDenimFront = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.denimThighFront,
      bumpMap: tex.denimBump,
      bumpScale: 0.012,
      roughness: 0.86,
      metalness: 0.02,
    })
  );
  const mDenimSide = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.denimThighSide,
      bumpMap: tex.denimBump,
      bumpScale: 0.012,
      roughness: 0.87,
      metalness: 0.02,
    })
  );
  const mDenimBack = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.denimThighBack,
      bumpMap: tex.denimBump,
      bumpScale: 0.012,
      roughness: 0.87,
      metalness: 0.02,
    })
  );

  const mShinFront = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.denimShin,
      bumpMap: tex.denimBump,
      bumpScale: 0.012,
      roughness: 0.86,
      metalness: 0.02,
    })
  );
  const mShinBack = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.denimShinBack,
      bumpMap: tex.denimBump,
      bumpScale: 0.012,
      roughness: 0.87,
      metalness: 0.02,
    })
  );
  const mDenimDark = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d2b37,
      roughness: 0.92,
    })
  );

  for (const idx of [0, 1] as const) {
    const s = idx === 0 ? 1 : -1;
    const thighOutX = 0.002 * s * fitting.jeansBaggy;
    const shinW = (bodySpec.shin.w + 0.022) * fitting.jeansBaggy;
    const shinD = (bodySpec.shin.d + 0.022) * fitting.jeansBaggy;
    const shinOutX = 0.002 * s * fitting.jeansBaggy;

    if (r15Skeleton && skinRoot) {
      // Continuous seamless flush denim leg from waist/pelvis through knee down to clean stitched hem
      const bUpperLeg = idx === 0 ? r15Skeleton.boneIndex.leftUpperLeg : r15Skeleton.boneIndex.rightUpperLeg;
      const bLowerLeg = idx === 0 ? r15Skeleton.boneIndex.leftLowerLeg : r15Skeleton.boneIndex.rightLowerLeg;
      const bFoot = idx === 0 ? r15Skeleton.boneIndex.leftFoot : r15Skeleton.boneIndex.rightFoot;
      const hipY = bodySpec.hipsY;
      const topLy = 0.05;
      const botLy = -1.015 - fitting.hemStack;
      const legSpan = topLy - botLy;

      const legRings: LoftRingSpec[] = [
        topLy, -0.08, -0.24, -0.44, -0.49, -0.53, -0.57, -0.61, -0.65, -0.70, -0.90, -0.96, botLy,
      ].map((ly) => {
        const hipBlend = smoothstep(-0.08, topLy, ly) * 0.35;
        const kneeT = smoothstep(-0.44, -0.70, ly);
        const ankleT = smoothstep(-0.96, -1.02 - fitting.hemStack, ly) * 0.32;
        return {
          y: hipY + ly,
          cx: bodySpec.legPivotX * s + lerp(thighOutX, shinOutX, kneeT),
          cz: 0,
          w: lerp(thighW, shinW, kneeT),
          d: lerp(thighD, shinD, kneeT),
          r: denimR,
          v: Math.max(0, Math.min(1, (ly - botLy) / legSpan)),
          weights: [
            { bone: r15Skeleton.boneIndex.hips, weight: hipBlend },
            { bone: bUpperLeg, weight: Math.max(0, 1 - hipBlend - kneeT) },
            { bone: bLowerLeg, weight: Math.max(0, kneeT - ankleT) },
            { bone: bFoot, weight: ankleT },
          ],
        };
      });

      const denimGeo = trackGeo(
        buildContinuousLimbGeometry(legRings, {
          cornerHalfSegs: 2,
          topCapBevel: 0.008,
          bottomCapBevel: 0.012,
        })
      );
      const denimMesh = new THREE.SkinnedMesh(denimGeo, [
        mDenimLegSide,
        mDenimLegSide,
        mDenimDark,
        mDenimDark,
        mDenimLegFront,
        mDenimLegBack,
      ]);
      denimMesh.name = `VintageDenimLeg_${idx}`;
      denimMesh.castShadow = true;
      denimMesh.receiveShadow = true;
      denimMesh.frustumCulled = false;
      denimMesh.bind(r15Skeleton.skeleton, new THREE.Matrix4());
      if (outlineArg > 0) {
        attachSkinnedOutline(denimMesh, kit.olMat(outlineArg));
      }
      denimMesh.onBeforeRender = () => {
        r15Skeleton.syncFromGroups(syncSkeletonGroups);
      };
      attach(skinRoot, denimMesh);
    } else {
      const thighCloth = new THREE.Group();
      thighCloth.name = `VintageDenimThigh_${idx}`;
      const thighMesh = new THREE.Mesh(
        trackGeo(kit.RB(thighW, 0.58, thighD, denimR, 2)),
        [mDenimSide, mDenimSide, mDenimDark, mDenimDark, mDenimFront, mDenimBack]
      );
      thighMesh.position.set(thighOutX, -0.285, 0);
      thighMesh.castShadow = true;
      thighMesh.receiveShadow = true;
      thighCloth.add(thighMesh);
      attach(bones.legs[idx], thighCloth);

      const shinCloth = new THREE.Group();
      shinCloth.name = `VintageDenimShin_${idx}`;
      const shinH = 0.46 + fitting.hemStack;
      const shinCenterY = -0.215 - fitting.hemStack * 0.5;
      const shinMesh = new THREE.Mesh(
        trackGeo(kit.RB(shinW, shinH, shinD, denimR, 2)),
        [mDenimSide, mDenimSide, mDenimDark, mDenimDark, mShinFront, mShinBack]
      );
      shinMesh.position.set(shinOutX, shinCenterY, 0);
      shinMesh.castShadow = true;
      shinMesh.receiveShadow = true;
      shinCloth.add(shinMesh);
      attach(bones.knees[idx], shinCloth);
    }

    // -------------------------------------------------------------------------
    // 4. BLACK SHOES WITH DARK BROWN SOLES (fitted dynamically to active bodySpec)
    // -------------------------------------------------------------------------
    const shoeGroup = new THREE.Group();
    shoeGroup.name = `VintageBlackShoe_${idx}`;

    const ds = bodySpec.defaultShoe;
    const sc = fitting.shoeScale;
    const soleH = ds.soleH * sc;
    const upperH = ds.upperH * sc;
    const shoeX = 0;
    const soleCenterY = bodySpec.footSoleBottomY + soleH * 0.5;
    const upperCenterY = soleCenterY + soleH * 0.5 + upperH * 0.44;

    // Dark brown rubber sole
    const darkBrownSole = kit.M(
      trackGeo(kit.RB(ds.soleW * sc, soleH, ds.soleD * sc, ds.soleR * sc, 2)),
      0x4a3123,
      {
        roughness: 0.78,
        metalness: 0.02,
        outline: outlineArg,
      }
    );
    darkBrownSole.position.set(shoeX, soleCenterY, 0.016);
    shoeGroup.add(darkBrownSole);

    // Thin darker espresso welt strip between sole & black upper
    const welt = kit.M(
      trackGeo(kit.RB(ds.soleW * 0.975 * sc, 0.016 * sc, ds.soleD * 0.975 * sc, 0.006 * sc, 2)),
      0x2f1e15,
      { roughness: 0.72 }
    );
    welt.position.set(shoeX, soleCenterY + soleH * 0.48, 0.016);
    shoeGroup.add(welt);

    // Matte black shoe upper
    const blackUpper = kit.M(
      trackGeo(kit.RB(ds.upperW * sc, upperH, ds.upperD * sc, ds.upperR * sc, 2)),
      0xffffff,
      {
        map: tex.shoeUpper,
        roughness: 0.76,
        metalness: 0.04,
        outline: outlineArg,
      }
    );
    blackUpper.position.set(shoeX, upperCenterY, 0.01);
    shoeGroup.add(blackUpper);

    // Rounded black toe box extending cleanly under jeans hem
    const blackToe = kit.M(
      trackGeo(kit.RB(ds.upperW * 0.85 * sc, upperH * 0.74, ds.upperD * 0.50 * sc, ds.upperR * 0.96 * sc, 3)),
      0x17181d,
      {
        roughness: 0.74,
        outline: outlineArg * 0.75,
      }
    );
    blackToe.position.set(shoeX, upperCenterY - 0.008 * sc, ds.upperD * 0.275 * sc);
    shoeGroup.add(blackToe);

    // Subtle black lace bars across upper vamp
    for (const lz of [ds.upperD * 0.12 * sc, ds.upperD * 0.22 * sc]) {
      const lace = kit.M(
        trackGeo(kit.RB(ds.upperW * 0.46 * sc, 0.015 * sc, 0.024 * sc, 0.006 * sc, 2)),
        0x0d0e11,
        { roughness: 0.62 }
      );
      lace.position.set(shoeX, upperCenterY + upperH * 0.42, lz);
      shoeGroup.add(lace);
    }

    attach(bones.feet[idx], shoeGroup);
  }

  return {
    dispose: () => {
      for (const { parent, node } of mountedNodes) {
        parent.remove(node);
      }
      geometries.forEach((g) => g.dispose());
      localMaterials.forEach((m) => m.dispose());
    },
  };
}

/**
 * Helper to create a clean headless R15 mannequin group (no face/hair/accessories)
 * specifically for rendering 3D Clothing Library thumbnails.
 */
export function createClothingMannequinForThumbnail(
  kit: ReturnType<typeof createStudioKit>,
  tex: ClothingTextureSet,
  outfitId: OutfitId,
  fitting: OutfitFittingConfig,
  bodyProfile: BodyProfileId = DEFAULT_BODY_PROFILE
): { root: THREE.Group; dispose: () => void } {
  const safeProfile = sanitizeBodyProfile(bodyProfile);
  const spec = BODY_PROFILE_SPECS[safeProfile];
  const root = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };

  const hips = new THREE.Group();
  hips.position.y = spec.hipsY;
  root.add(hips);

  const torso = new THREE.Group();
  hips.add(torso);

  const arms: [THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group()];
  const elbows: [THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group()];
  const hands: [THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group()];
  const legs: [THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group()];
  const knees: [THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group()];
  const feet: [THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group()];

  for (const idx of [0, 1] as const) {
    const s = idx === 0 ? 1 : -1;
    arms[idx].position.set(spec.armPivotX * s, 1.03, 0);
    arms[idx].rotation.z = spec.restArmZ * s;
    torso.add(arms[idx]);

    elbows[idx].position.set(0, -0.51, 0);
    arms[idx].add(elbows[idx]);

    hands[idx].position.set(0, -0.435, 0);
    elbows[idx].add(hands[idx]);

    // Neutral mannequin hands matching selected R15 hand dimensions
    const hand = kit.M(
      trackGeo(kit.RB(spec.hand.w, spec.hand.h, spec.hand.d, spec.hand.r, 2)),
      0xf4cab1,
      { roughness: 0.72 }
    );
    hand.position.set(0, spec.hand.y, 0);
    hands[idx].add(hand);

    legs[idx].position.set(spec.legPivotX * s, 0, 0);
    hips.add(legs[idx]);

    knees[idx].position.set(0, -0.57, 0);
    legs[idx].add(knees[idx]);

    feet[idx].position.set(0, -0.43, 0);
    knees[idx].add(feet[idx]);
  }

  let customHandle: MountedClothingHandle | null = null;
  if (outfitId === 'vintage_plaid_streetwear') {
    const thumbSkel = createR15SkeletonRig(root, spec);
    thumbSkel.syncFromGroups({ hips, torso, arms, elbows, hands, legs, knees, feet });
    customHandle = mountVintagePlaidStreetwearOnBones(
      kit,
      tex,
      { hips, torso, arms, elbows, hands, legs, knees, feet },
      fitting,
      false,
      safeProfile,
      thumbSkel,
      root
    );
  } else {
    // Simplified Lumi pastel showcase scaled to active body profile
    const torsoMesh = kit.M(
      trackGeo(kit.RB(spec.torso.w, spec.torso.h, spec.torso.d, spec.torso.r, 2)),
      0xf2b2ca,
      { roughness: 0.75 }
    );
    torsoMesh.position.y = 0.53;
    torso.add(torsoMesh);

    const skirt = kit.M(
      trackGeo(
        new THREE.CylinderGeometry(
          spec.torso.w * 0.47,
          spec.torso.w * 0.58,
          0.27,
          20
        )
      ),
      0xf6c4d8,
      { roughness: 0.76 }
    );
    skirt.scale.set(1.1, 1, 0.66);
    skirt.position.y = 0.01;
    hips.add(skirt);

    for (const idx of [0, 1] as const) {
      const cap = kit.M(
        trackGeo(
          kit.RB(
            spec.upperArm.w + 0.018,
            0.25,
            spec.upperArm.d + 0.018,
            Math.min(spec.upperArm.r + 0.006, 0.028),
            2
          )
        ),
        0xfdfcfe,
        { roughness: 0.76 }
      );
      cap.position.set(0, -0.118, 0);
      arms[idx].add(cap);

      const armSkin = kit.M(
        trackGeo(kit.RB(spec.upperArm.w - 0.01, 0.74, spec.upperArm.d - 0.01, spec.upperArm.r, 2)),
        0xf4cab1,
        { roughness: 0.72 }
      );
      armSkin.position.set(0, -0.54, 0);
      arms[idx].add(armSkin);

      const sock = kit.M(
        trackGeo(kit.RB(spec.thigh.w, 0.98, spec.thigh.d, spec.thigh.r, 2)),
        0xfaf7f9,
        { roughness: 0.78 }
      );
      sock.position.set(0, -0.49, 0);
      legs[idx].add(sock);

      const shoe = kit.M(
        trackGeo(
          kit.RB(
            spec.defaultShoe.upperW + 0.01,
            0.17,
            spec.defaultShoe.upperD + 0.015,
            spec.defaultShoe.upperR,
            2
          )
        ),
        0xf2b5cb,
        { roughness: 0.64 }
      );
      shoe.position.set(0, -0.075, 0.015);
      feet[idx].add(shoe);
    }
  }

  return {
    root,
    dispose: () => {
      customHandle?.dispose();
      geos.forEach((g) => g.dispose());
    },
  };
}

export type { CharacterRig };
