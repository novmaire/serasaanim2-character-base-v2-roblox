import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  type BodyProfileId,
  BODY_PROFILE_SPECS,
  DEFAULT_BODY_PROFILE,
  sanitizeBodyProfile,
} from './bodyProfile';
import {
  type R15SkeletonRig,
  attachSkinnedOutline,
  lerp,
  smoothstep,
} from './seamlessR15Body';

export type ClothingGarmentScope = 'full_outfit' | 'top' | 'bottom' | 'shoe';

export interface CustomClothingFitConfig {
  autoFitted: boolean;
  fittedBodyProfile: BodyProfileId;
  garmentScope: ClothingGarmentScope;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  clearance: number;
  preserveSilhouette: boolean;
}

export const DEFAULT_CUSTOM_CLOTHING_FIT: CustomClothingFitConfig = {
  autoFitted: false,
  fittedBodyProfile: DEFAULT_BODY_PROFILE,
  garmentScope: 'full_outfit',
  scaleX: 1,
  scaleY: 1,
  scaleZ: 1,
  offsetX: 0,
  offsetY: 0,
  offsetZ: 0,
  clearance: 0.016,
  preserveSilhouette: true,
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function sanitizeCustomClothingFit(
  raw?: Partial<CustomClothingFitConfig> | null
): CustomClothingFitConfig {
  const r = raw ?? {};
  const scope: ClothingGarmentScope =
    r.garmentScope === 'top' ||
    r.garmentScope === 'bottom' ||
    r.garmentScope === 'shoe' ||
    r.garmentScope === 'full_outfit'
      ? r.garmentScope
      : 'full_outfit';
  return {
    autoFitted: Boolean(r.autoFitted),
    fittedBodyProfile: sanitizeBodyProfile(r.fittedBodyProfile),
    garmentScope: scope,
    scaleX: clamp(typeof r.scaleX === 'number' && Number.isFinite(r.scaleX) ? r.scaleX : 1, 0.72, 1.45),
    scaleY: clamp(typeof r.scaleY === 'number' && Number.isFinite(r.scaleY) ? r.scaleY : 1, 0.72, 1.45),
    scaleZ: clamp(typeof r.scaleZ === 'number' && Number.isFinite(r.scaleZ) ? r.scaleZ : 1, 0.72, 1.45),
    offsetX: clamp(typeof r.offsetX === 'number' && Number.isFinite(r.offsetX) ? r.offsetX : 0, -0.3, 0.3),
    offsetY: clamp(typeof r.offsetY === 'number' && Number.isFinite(r.offsetY) ? r.offsetY : 0, -0.35, 0.35),
    offsetZ: clamp(typeof r.offsetZ === 'number' && Number.isFinite(r.offsetZ) ? r.offsetZ : 0, -0.25, 0.25),
    clearance: clamp(
      typeof r.clearance === 'number' && Number.isFinite(r.clearance) ? r.clearance : 0.016,
      0.006,
      0.045
    ),
    preserveSilhouette: typeof r.preserveSilhouette === 'boolean' ? r.preserveSilhouette : true,
  };
}

export function sanitizeCustomClothingFitMap(raw: unknown): Record<string, CustomClothingFitConfig> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, CustomClothingFitConfig> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!key || !val || typeof val !== 'object') continue;
    out[key] = sanitizeCustomClothingFit(val as Partial<CustomClothingFitConfig>);
  }
  return out;
}

export interface ClothingMeshEntry {
  mesh: THREE.Mesh;
  name: string;
  meshToModel: THREE.Matrix4;
}

export interface ClothingAnalysisSummary {
  boundsMin: THREE.Vector3;
  boundsMax: THREE.Vector3;
  boundsSize: THREE.Vector3;
  center: THREE.Vector3;
  detectedScope: ClothingGarmentScope;
  torsoHalfW: number;
  torsoHalfD: number;
  leftArmCenterX: number | null;
  rightArmCenterX: number | null;
  hasSleeves: boolean;
  armHalfW: number;
  legCenterOffsetX: number;
  legHalfW: number;
  hasSkirtOrWideBottom: boolean;
}

export interface LoadedExternalClothingAsset {
  fileName: string;
  meshCount: number;
  vertexCount: number;
  rootGroup: THREE.Group;
  meshEntries: ClothingMeshEntry[];
  analysis: ClothingAnalysisSummary;
  dispose: () => void;
}

function detectScopeFromNamesAndBounds(
  fileName: string,
  entries: ClothingMeshEntry[],
  size: THREE.Vector3
): ClothingGarmentScope {
  const joinedNames = `${fileName} ${entries.map((e) => e.name).join(' ')}`.toLowerCase();
  const hasTorsoKw = /(shirt|tee|tshirt|jacket|hoodie|blouse|coat|top|torso|vest|sweater|kemeja|baju|jaket)/.test(
    joinedNames
  );
  const hasBottomKw = /(pant|jean|trouser|short|skirt|rok|celana|legging|bottom)/.test(joinedNames);
  const hasShoeKw = /(shoe|boot|sneaker|sepatu|sandal)/.test(joinedNames);

  if (hasTorsoKw && hasBottomKw) return 'full_outfit';
  if (hasShoeKw && !hasTorsoKw && !hasBottomKw && size.y < Math.max(size.x, size.z) * 1.1) {
    return 'shoe';
  }
  if (hasBottomKw && !hasTorsoKw) return 'bottom';
  if (hasTorsoKw && !hasBottomKw) return 'top';

  const hwRatio = size.y / Math.max(0.0001, size.x);
  if (hwRatio < 0.72 && entries.length <= 4) {
    return 'top';
  }
  return 'full_outfit';
}

function medianOrFallback(values: number[], fallback: number): number {
  if (values.length === 0) return fallback;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length * 0.5)];
}

function percentile(values: number[], p: number, fallback: number): number {
  if (values.length === 0) return fallback;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = clamp(Math.floor((sorted.length - 1) * p), 0, sorted.length - 1);
  return sorted[idx];
}

function analyzeClothingEntries(
  fileName: string,
  entries: ClothingMeshEntry[]
): ClothingAnalysisSummary {
  const boundsMin = new THREE.Vector3(Infinity, Infinity, Infinity);
  const boundsMax = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  const pts: Array<{ x: number; y: number; z: number; name: string }> = [];
  let totalVerts = 0;

  for (const e of entries) {
    const pos = e.mesh.geometry?.attributes?.position;
    if (pos) totalVerts += pos.count;
  }
  const stride = totalVerts > 24000 ? Math.ceil(totalVerts / 24000) : 1;
  const v = new THREE.Vector3();

  for (const e of entries) {
    const pos = e.mesh.geometry?.attributes?.position;
    if (!pos) continue;
    for (let i = 0; i < pos.count; i += stride) {
      v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(e.meshToModel);
      if (!Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.z)) continue;
      boundsMin.min(v);
      boundsMax.max(v);
      pts.push({ x: v.x, y: v.y, z: v.z, name: e.name });
    }
  }

  if (!Number.isFinite(boundsMin.x)) {
    boundsMin.set(-0.5, 0, -0.25);
    boundsMax.set(0.5, 2.2, 0.25);
  }

  const size = new THREE.Vector3().subVectors(boundsMax, boundsMin);
  size.x = Math.max(0.05, size.x);
  size.y = Math.max(0.05, size.y);
  size.z = Math.max(0.05, size.z);
  const center = new THREE.Vector3().addVectors(boundsMin, boundsMax).multiplyScalar(0.5);

  const detectedScope = detectScopeFromNamesAndBounds(fileName, entries, size);

  const explicitSleeveMesh = entries.some((e) =>
    /(sleeve|arm|elbow|forearm|wrist|cuff|lengan|bahu)/.test(e.name)
  );
  const chestPts = pts.filter((p) => {
    const uy = (p.y - boundsMin.y) / size.y;
    return detectedScope === 'top' ? uy >= 0.25 && uy <= 0.85 : uy >= 0.56 && uy <= 0.90;
  });
  const chestSamplePts = chestPts.length > 0 ? chestPts : pts;
  const maxChestHalfX = Math.max(0.18, percentile(chestSamplePts.map((p) => Math.abs(p.x - center.x)), 0.98, size.x * 0.5));

  // Distinguish sleeveless torso (all chest X near +/- halfX) vs torso + sleeves (bimodal / inner torso + outer arms)
  const midChestX = chestSamplePts
    .map((p) => Math.abs(p.x - center.x))
    .filter((ax) => ax >= 0.08 && ax <= maxChestHalfX * 0.68);
  const outerChestX = chestSamplePts
    .map((p) => Math.abs(p.x - center.x))
    .filter((ax) => ax > maxChestHalfX * 0.72);

  const aspectTorsoLike = detectedScope === 'top' ? size.x / size.y : size.x / (size.y * 0.48);
  const hasSleeves =
    explicitSleeveMesh ||
    (midChestX.length >= 6 && outerChestX.length >= 6 && aspectTorsoLike > 1.32);

  const torsoHalfW = hasSleeves
    ? Math.max(0.18, percentile(midChestX, 0.92, maxChestHalfX * 0.54))
    : maxChestHalfX;
  const torsoHalfD = Math.max(0.12, percentile(chestSamplePts.map((p) => Math.abs(p.z - center.z)), 0.94, size.z * 0.48));

  const leftArmPts = hasSleeves ? chestSamplePts.filter((p) => p.x - center.x > torsoHalfW * 1.02) : [];
  const rightArmPts = hasSleeves ? chestSamplePts.filter((p) => p.x - center.x < -torsoHalfW * 1.02) : [];
  const leftArmCenterX = leftArmPts.length > 4 ? medianOrFallback(leftArmPts.map((p) => p.x - center.x), torsoHalfW * 1.35) : null;
  const rightArmCenterX = rightArmPts.length > 4 ? medianOrFallback(rightArmPts.map((p) => p.x - center.x), -torsoHalfW * 1.35) : null;
  const armSpanXs = [...leftArmPts, ...rightArmPts].map((p) => Math.abs(p.x - center.x));
  const armHalfW =
    armSpanXs.length > 6
      ? Math.max(0.08, (percentile(armSpanXs, 0.95, torsoHalfW * 1.6) - torsoHalfW) * 0.5)
      : torsoHalfW * 0.36;

  const legPts = pts.filter((p) => {
    const uy = (p.y - boundsMin.y) / size.y;
    return detectedScope === 'bottom' ? uy <= 0.72 : uy <= 0.45;
  });
  const leftLegXs = legPts.filter((p) => p.x - center.x > 0.02).map((p) => p.x - center.x);
  const legCenterOffsetX = Math.max(torsoHalfW * 0.45, medianOrFallback(leftLegXs, torsoHalfW * 0.5));
  const legHalfW = Math.max(0.10, torsoHalfW * 0.46);

  const waistPts = pts.filter((p) => {
    const uy = (p.y - boundsMin.y) / size.y;
    return uy >= 0.38 && uy <= 0.55;
  });
  const waistMaxHalfW = percentile(waistPts.map((p) => Math.abs(p.x - center.x)), 0.94, torsoHalfW);
  const hasSkirtOrWideBottom =
    /skirt|dress|rok|gaun/.test(fileName.toLowerCase()) ||
    waistMaxHalfW > torsoHalfW * 1.15;

  return {
    boundsMin,
    boundsMax,
    boundsSize: size,
    center,
    detectedScope,
    torsoHalfW,
    torsoHalfD,
    leftArmCenterX,
    rightArmCenterX,
    hasSleeves,
    armHalfW,
    legCenterOffsetX,
    legHalfW,
    hasSkirtOrWideBottom,
  };
}

export async function loadExternalClothingFromBuffer(
  buffer: ArrayBuffer,
  fileName: string
): Promise<LoadedExternalClothingAsset> {
  const loader = new GLTFLoader();
  const gltf = await loader.parseAsync(buffer.slice(0), '');
  const rootGroup = new THREE.Group();
  rootGroup.name = `CustomClothingRoot_${fileName}`;

  const modelNode = gltf.scene || gltf.scenes[0] || new THREE.Group();
  rootGroup.add(modelNode);
  rootGroup.updateMatrixWorld(true);

  const rootInverse = new THREE.Matrix4().copy(rootGroup.matrixWorld).invert();
  const meshEntries: ClothingMeshEntry[] = [];
  const geometriesToDispose = new Set<THREE.BufferGeometry>();
  const materialsToDispose = new Set<THREE.Material>();
  let vertexCount = 0;

  modelNode.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry) {
      const geo = obj.geometry;
      const pos = geo.attributes?.position;
      if (!pos || pos.count === 0) return;
      vertexCount += pos.count;
      const meshToModel = new THREE.Matrix4().multiplyMatrices(rootInverse, obj.matrixWorld);
      meshEntries.push({
        mesh: obj,
        name: (obj.name || obj.parent?.name || '').toLowerCase(),
        meshToModel,
      });
      geometriesToDispose.add(geo);
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => materialsToDispose.add(m));
      } else if (obj.material) {
        materialsToDispose.add(obj.material);
      }
    }
  });

  if (meshEntries.length === 0) {
    throw new Error('File 3D pakaian (.glb/.gltf) tidak memiliki geometri mesh yang valid.');
  }

  const analysis = analyzeClothingEntries(fileName, meshEntries);

  return {
    fileName,
    meshCount: meshEntries.length,
    vertexCount,
    rootGroup,
    meshEntries,
    analysis,
    dispose: () => {
      geometriesToDispose.forEach((g) => g.dispose());
      materialsToDispose.forEach((m) => m.dispose());
    },
  };
}

/**
 * Computes Smart Auto Outfit Fit parameters ONCE when a clothing asset is first
 * equipped on a character (never changing body proportions).
 */
export function computeSmartAutoClothingFit(
  asset: LoadedExternalClothingAsset,
  bodyProfile: BodyProfileId
): CustomClothingFitConfig {
  const safeProfile = sanitizeBodyProfile(bodyProfile);
  return {
    autoFitted: true,
    fittedBodyProfile: safeProfile,
    garmentScope: asset.analysis.detectedScope,
    scaleX: 1,
    scaleY: 1,
    scaleZ: 1,
    offsetX: 0,
    offsetY: 0,
    offsetZ: 0,
    clearance: 0.016,
    preserveSilhouette: true,
  };
}

function getZoneHintFromName(name: string): 'left_arm' | 'right_arm' | 'torso' | 'left_leg' | 'right_leg' | 'left_shoe' | 'right_shoe' | null {
  const n = name.toLowerCase();
  const isLeft = /(left|_l\b|\.l\b|l_|kiri)/.test(n);
  const isRight = /(right|_r\b|\.r\b|r_|kanan)/.test(n);
  if (/(shoe|boot|sneaker|foot|sepatu)/.test(n)) {
    return isRight ? 'right_shoe' : isLeft ? 'left_shoe' : null;
  }
  if (/(sleeve|arm|elbow|forearm|wrist|cuff|lengan|bahu)/.test(n)) {
    return isRight ? 'right_arm' : isLeft ? 'left_arm' : null;
  }
  if (/(leg|thigh|shin|calf|pant|jean|trouser|kaki|celana)/.test(n)) {
    return isRight ? 'right_leg' : isLeft ? 'left_leg' : null;
  }
  if (/(torso|shirt|chest|collar|bow|jacket|bodice|waist|skirt|rok|baju|badan)/.test(n)) {
    return 'torso';
  }
  return null;
}

export interface MountedExternalClothingHandle {
  group: THREE.Group;
  dispose: () => void;
}

/**
 * Performs non-uniform anatomical surface fitting per vertex (preserving UVs and intentional
 * silhouette volume like skirts/collars) and binds skin weights directly onto the active R15 skeleton
 * so imported outfits deform cleanly during walk/run/jump/elbow/knee bends without gaps.
 */
export function mountAutoFittedClothingOnRig(
  asset: LoadedExternalClothingAsset,
  fitInput: Partial<CustomClothingFitConfig> | null | undefined,
  bodyProfile: BodyProfileId,
  r15Skeleton: R15SkeletonRig,
  rootContainer: THREE.Group,
  syncSkeletonGroups: Parameters<R15SkeletonRig['syncFromGroups']>[0],
  enableOutline = true,
  outlineMat?: THREE.Material
): MountedExternalClothingHandle {
  const fit = sanitizeCustomClothingFit(fitInput);
  const spec = BODY_PROFILE_SPECS[sanitizeBodyProfile(bodyProfile)];
  const a = asset.analysis;
  const scope = fit.garmentScope;

  const targetYRange: [number, number] =
    scope === 'top'
      ? [spec.hipsY - 0.04, spec.hipsY + spec.torso.h + 0.015]
      : scope === 'bottom'
      ? [0.04, spec.hipsY + 0.14]
      : scope === 'shoe'
      ? [0.0, 0.24]
      : [0.03, spec.hipsY + spec.torso.h + 0.015];

  const group = new THREE.Group();
  group.name = `FittedClothing_${asset.fileName}`;
  group.userData.exportRole = 'clothing';

  const clonedGeos: THREE.BufferGeometry[] = [];
  const clonedMats: THREE.Material[] = [];

  const v = new THREE.Vector3();
  const clear = fit.clearance;
  const srcTorsoHW = Math.max(0.12, a.torsoHalfW);
  const srcTorsoHD = Math.max(0.08, a.torsoHalfD);

  const srcArmCenterPos = a.leftArmCenterX ?? srcTorsoHW * 1.38;
  const srcArmCenterNeg = a.rightArmCenterX ?? -srcTorsoHW * 1.38;
  const srcArmHW = Math.max(0.06, a.armHalfW);
  const srcLegCenterOff = Math.max(0.08, a.legCenterOffsetX);
  const srcLegHW = Math.max(0.07, a.legHalfW);

  const targetTorsoHW = spec.torso.w * 0.5 + clear;
  const targetTorsoHD = spec.torso.d * 0.5 + clear;
  const hipPivotY = spec.hipsY;
  const shoulderY = spec.hipsY + 1.03;

  const cloneMatSafe = (mat: THREE.Material): THREE.Material => {
    const c = mat.clone();
    c.side = THREE.DoubleSide;
    clonedMats.push(c);
    return c;
  };

  for (const entry of asset.meshEntries) {
    const geo = entry.mesh.geometry.clone();
    // Preserve UV & tangent/color attributes cleanly; drop existing unrelated skinning if present
    geo.deleteAttribute('skinIndex');
    geo.deleteAttribute('skinWeight');

    const posAttr = geo.attributes?.position;
    if (!posAttr) {
      geo.dispose();
      continue;
    }

    const vertCount = posAttr.count;
    const skinIndices = new Uint16Array(vertCount * 4);
    const skinWeights = new Float32Array(vertCount * 4);
    const zoneHint = getZoneHintFromName(entry.name);

    for (let i = 0; i < vertCount; i++) {
      v.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(entry.meshToModel);

      const uY = clamp((v.y - a.boundsMin.y) / a.boundsSize.y, 0, 1);
      const sx = v.x - a.center.x;
      const sz = v.z - a.center.z;

      let ty = lerp(targetYRange[0], targetYRange[1], uY);
      let tx = 0;
      let tz = 0;

      // Classify vertex zone
      let zone:
        | 'left_arm'
        | 'right_arm'
        | 'torso'
        | 'left_leg'
        | 'right_leg'
        | 'left_shoe'
        | 'right_shoe';

      if (zoneHint) {
        zone = zoneHint;
      } else if (scope === 'shoe') {
        zone = sx >= 0 ? 'left_shoe' : 'right_shoe';
      } else if (
        a.hasSleeves &&
        ty >= hipPivotY + 0.04 &&
        Math.abs(sx) > srcTorsoHW * 1.01
      ) {
        zone = sx >= 0 ? 'left_arm' : 'right_arm';
      } else if (
        (scope === 'full_outfit' || scope === 'bottom') &&
        ty < hipPivotY + 0.02 &&
        (!a.hasSkirtOrWideBottom || ty < hipPivotY - 0.20)
      ) {
        zone = sx >= 0 ? 'left_leg' : 'right_leg';
      } else {
        zone = 'torso';
      }

      let b0 = r15Skeleton.boneIndex.torso;
      let w0 = 1;
      let b1 = 0;
      let w1 = 0;
      let b2 = 0;
      let w2 = 0;

      if (zone === 'left_arm' || zone === 'right_arm') {
        const s = zone === 'left_arm' ? 1 : -1;
        const srcCenterX = s === 1 ? srcArmCenterPos : srcArmCenterNeg;
        const relArmX = sx - srcCenterX;
        const elbowY = shoulderY - 0.51;
        const elbowT = smoothstep(elbowY + 0.10, elbowY - 0.10, ty);
        const wristT = smoothstep(elbowY - 0.36, elbowY - 0.48, ty);

        const targetArmHW = lerp(spec.upperArm.w, spec.forearm.w, elbowT) * 0.5 + clear;
        const targetArmHD = lerp(spec.upperArm.d, spec.forearm.d, elbowT) * 0.5 + clear;

        const normAx = clamp(relArmX / srcArmHW, -1.6, 1.6);
        const normAz = sz / srcTorsoHD;

        tx = spec.armPivotX * s + normAx * targetArmHW;
        tz = normAz * targetArmHD;

        b0 = s === 1 ? r15Skeleton.boneIndex.leftUpperArm : r15Skeleton.boneIndex.rightUpperArm;
        b1 = s === 1 ? r15Skeleton.boneIndex.leftLowerArm : r15Skeleton.boneIndex.rightLowerArm;
        b2 = s === 1 ? r15Skeleton.boneIndex.leftHand : r15Skeleton.boneIndex.rightHand;
        w0 = Math.max(0, 1 - elbowT);
        w1 = Math.max(0, elbowT - wristT);
        w2 = wristT;
      } else if (zone === 'left_shoe' || zone === 'right_shoe') {
        const s = zone === 'left_shoe' ? 1 : -1;
        const srcCenterX = s * srcLegCenterOff;
        const relFx = sx - srcCenterX;
        const targetShoeHW = spec.defaultShoe.upperW * 0.5 + clear * 0.5;
        const targetShoeHD = spec.defaultShoe.upperD * 0.5 + clear * 0.5;
        tx = spec.legPivotX * s + (relFx / srcLegHW) * targetShoeHW;
        tz = (sz / srcTorsoHD) * targetShoeHD + 0.012;
        b0 = s === 1 ? r15Skeleton.boneIndex.leftFoot : r15Skeleton.boneIndex.rightFoot;
        w0 = 1;
      } else if (zone === 'left_leg' || zone === 'right_leg') {
        const s = zone === 'left_leg' ? 1 : -1;
        const srcCenterX = s * srcLegCenterOff;
        const relLx = sx - srcCenterX;
        const kneeY = hipPivotY - 0.57;
        const hipBlend = smoothstep(hipPivotY - 0.14, hipPivotY + 0.04, ty) * 0.35;
        const kneeT = smoothstep(kneeY + 0.13, kneeY - 0.13, ty);
        const ankleT = smoothstep(0.22, 0.12, ty) * 0.35;

        const targetLegHW = lerp(spec.thigh.w, spec.shin.w, kneeT) * 0.5 + clear;
        const targetLegHD = lerp(spec.thigh.d, spec.shin.d, kneeT) * 0.5 + clear;

        tx = spec.legPivotX * s + (relLx / srcLegHW) * targetLegHW;
        tz = (sz / srcTorsoHD) * targetLegHD;

        b0 = r15Skeleton.boneIndex.hips;
        b1 = s === 1 ? r15Skeleton.boneIndex.leftUpperLeg : r15Skeleton.boneIndex.rightUpperLeg;
        b2 = s === 1 ? r15Skeleton.boneIndex.leftLowerLeg : r15Skeleton.boneIndex.rightLowerLeg;
        const b3 = s === 1 ? r15Skeleton.boneIndex.leftFoot : r15Skeleton.boneIndex.rightFoot;
        w0 = hipBlend;
        w1 = Math.max(0, 1 - hipBlend - kneeT);
        w2 = Math.max(0, kneeT - ankleT);
        const w3 = ankleT;
        const wSum4 = w0 + w1 + w2 + w3 || 1;
        skinIndices[i * 4] = b0;
        skinIndices[i * 4 + 1] = b1;
        skinIndices[i * 4 + 2] = b2;
        skinIndices[i * 4 + 3] = b3;
        skinWeights[i * 4] = w0 / wSum4;
        skinWeights[i * 4 + 1] = w1 / wSum4;
        skinWeights[i * 4 + 2] = w2 / wSum4;
        skinWeights[i * 4 + 3] = w3 / wSum4;

        // Apply manual scale & offset around character torso center before writing vertex
        tx = tx * fit.scaleX + fit.offsetX;
        ty = lerp(hipPivotY, ty, fit.scaleY) + fit.offsetY;
        tz = tz * fit.scaleZ + fit.offsetZ;
        posAttr.setXYZ(i, tx, ty, tz);
        continue;
      } else {
        // Torso / waist / skirt
        const normX = sx / srcTorsoHW;
        const normZ = sz / srcTorsoHD;
        const skirtFlareBoost =
          fit.preserveSilhouette && a.hasSkirtOrWideBottom && ty < hipPivotY + 0.18
            ? 1.08
            : 1.0;

        tx = normX * targetTorsoHW * skirtFlareBoost;
        tz = normZ * targetTorsoHD * skirtFlareBoost;

        const hipBlend = smoothstep(hipPivotY + 0.16, hipPivotY - 0.04, ty) * 0.55;
        b0 = r15Skeleton.boneIndex.hips;
        b1 = r15Skeleton.boneIndex.torso;
        w0 = hipBlend;
        w1 = 1 - hipBlend;
      }

      tx = tx * fit.scaleX + fit.offsetX;
      ty = lerp(hipPivotY, ty, fit.scaleY) + fit.offsetY;
      tz = tz * fit.scaleZ + fit.offsetZ;
      posAttr.setXYZ(i, tx, ty, tz);

      const wSum = w0 + w1 + w2 || 1;
      skinIndices[i * 4] = b0;
      skinIndices[i * 4 + 1] = b1;
      skinIndices[i * 4 + 2] = b2;
      skinIndices[i * 4 + 3] = 0;
      skinWeights[i * 4] = w0 / wSum;
      skinWeights[i * 4 + 1] = w1 / wSum;
      skinWeights[i * 4 + 2] = w2 / wSum;
      skinWeights[i * 4 + 3] = 0;
    }

    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    clonedGeos.push(geo);

    const meshMat = Array.isArray(entry.mesh.material)
      ? entry.mesh.material.map(cloneMatSafe)
      : cloneMatSafe(entry.mesh.material);

    const skinnedMesh = new THREE.SkinnedMesh(geo, meshMat);
    skinnedMesh.name = entry.name || 'CustomFittedOutfitMesh';
    skinnedMesh.castShadow = true;
    skinnedMesh.receiveShadow = true;
    skinnedMesh.frustumCulled = false;
    skinnedMesh.userData.exportRole = 'clothing';
    skinnedMesh.bind(r15Skeleton.skeleton, new THREE.Matrix4());
    if (enableOutline && outlineMat) {
      attachSkinnedOutline(skinnedMesh, outlineMat);
    }
    skinnedMesh.onBeforeRender = () => {
      r15Skeleton.syncFromGroups(syncSkeletonGroups);
    };
    group.add(skinnedMesh);
  }

  rootContainer.add(group);

  return {
    group,
    dispose: () => {
      rootContainer.remove(group);
      clonedGeos.forEach((g) => g.dispose());
      clonedMats.forEach((m) => m.dispose());
    },
  };
}
