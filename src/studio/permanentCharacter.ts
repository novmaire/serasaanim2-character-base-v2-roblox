import { type HeadConfig, sanitizeHeadConfig } from './headEngine';
import { type AccessoryConfig, sanitizeAccessoryConfig } from './accessoriesEngine';
import { type MotionTestMode } from './engine';
import {
  type ExternalHairConfig,
  DEFAULT_EXTERNAL_HAIR_CONFIG,
  sanitizeExternalHairConfig,
} from './gltfHairLoader';
import {
  type ExpressionKey,
  type EyeCustomConfig,
  type FaceStyleId,
  EXPRESSION_PRESETS,
  sanitizeEyeCustomConfig,
  sanitizeFaceStyle,
} from './faceEngine';
import { type StoredGlbHairRecord, cleanGlbDisplayName } from './externalHairStorage';
import permanentCharacterConfigRaw from './permanentCharacterConfig.json';
import permanentCharactersRegistryRaw from './permanentCharacters.json';
import {
  type BodyProfileId,
  type CharacterTypeId,
  inferCharacterType,
  sanitizeBodyProfile,
  sanitizeBodyScale,
  sanitizeSkinColor,
} from './bodyProfile';
import {
  type OutfitFittingConfig,
  sanitizeOutfitFitting,
  sanitizeOutfitFittingMap,
  sanitizeOutfitId,
} from './clothingEngine';
import {
  type CustomClothingFitConfig,
  sanitizeCustomClothingFitMap,
} from './gltfClothingLoader';
import { sanitizeHeadConfig as sanitizeHead } from './headEngine';
import { sanitizeAccessoryConfig as sanitizeAcc } from './accessoriesEngine';
import type { CharacterLockedSnapshot } from '../components/HairCustomizerPanel';

export interface PermanentCharacterBaseConfig {
  id: string;
  name: string;
  schemaVersion: number;
  head: HeadConfig;
  faceStyle: FaceStyleId;
  eyeConfig: EyeCustomConfig;
  gaze: { x: number; y: number };
  autoBlink: boolean;
  expression: ExpressionKey;
  skinColor: string;
  outfitStyle: string;
  bodyScale: { x: number; y: number; z: number };
  accessories: AccessoryConfig;
  externalConfig: ExternalHairConfig;
  motionMode: MotionTestMode;
  outlineOn: boolean;
  showReference: boolean;
  camera: {
    pos: [number, number, number];
    target: [number, number, number];
    activeView: 'depan' | 'samping_kiri' | 'belakang' | 'samping_kanan' | 'closeup_wajah' | 'closeup_outfit' | null;
  };
}

export interface BundledGlbHairEntry {
  id: string;
  name?: string;
  fileName: string;
  assetUrl: string;
  mimeType?: string;
  thumbnail?: string;
  config?: Partial<ExternalHairConfig>;
}

export interface BundledGlbHairManifest {
  defaultHairId: string | null;
  hairs: BundledGlbHairEntry[];
}

export const BUNDLED_HAIR_MANIFEST_URL = '/assets/hair/manifest.json';
export const BUNDLED_LUMI_PROFILE_FALLBACK_URL = '/assets/hair/lumi-character-profile.json';
export const STANDARD_MAIN_PRESET_ID =
  permanentCharacterConfigRaw.id || 'builtin-lumi-standar-utama';
export const STANDARD_MAIN_PRESET_NAME =
  permanentCharacterConfigRaw.name || 'Lumi - Standar Utama';
export const STANDARD_PRESET_SCHEMA_VERSION =
  typeof permanentCharacterConfigRaw.schemaVersion === 'number'
    ? permanentCharacterConfigRaw.schemaVersion
    : 5;
export const LEGACY_BUNDLED_HAIR_ID = 'bundled-permanent-hair';
export const LEGACY_KIBO_CHARACTER_ID = 'char-kibo-permanent';

const rawHairAsset = (
  permanentCharacterConfigRaw as {
    hairAsset?: {
      id?: string;
      name?: string;
      fileName?: string;
      assetUrl?: string;
      mimeType?: string;
      headBoneBinding?: string;
    };
  }
).hairAsset;

export const LUMI_DEFAULT_HAIR_ASSET = {
  id:
    rawHairAsset?.id ||
    permanentCharacterConfigRaw.externalConfig?.activeId ||
    'glb-1797205760610-y9qq4',
  name: rawHairAsset?.name || 'ponytail pink',
  fileName:
    rawHairAsset?.fileName ||
    permanentCharacterConfigRaw.externalConfig?.fileName ||
    'ponytail_pink.glb',
  assetUrl: rawHairAsset?.assetUrl || '/assets/hair/permanent-hair.glb',
  mimeType: rawHairAsset?.mimeType || 'model/gltf-binary',
  headBoneBinding: rawHairAsset?.headBoneBinding || 'head',
} as const;

const rawCam = permanentCharacterConfigRaw.camera;
export const BUNDLED_CAMERA_SESSION = {
  pos: (Array.isArray(rawCam?.pos) && rawCam.pos.length === 3
    ? [Number(rawCam.pos[0]), Number(rawCam.pos[1]), Number(rawCam.pos[2])]
    : [0, 1.64, 5.85]) as [number, number, number],
  target: (Array.isArray(rawCam?.target) && rawCam.target.length === 3
    ? [Number(rawCam.target[0]), Number(rawCam.target[1]), Number(rawCam.target[2])]
    : [0, 1.56, 0]) as [number, number, number],
  activeView: (rawCam && 'activeView' in rawCam ? rawCam.activeView : 'depan') as PermanentCharacterBaseConfig['camera']['activeView'],
};

const validExpressions = new Set<string>(EXPRESSION_PRESETS.map((e) => e.key));
const validMotions = new Set<MotionTestMode>(['idle', 'turn_head', 'walk', 'run', 'jump']);

export const BUNDLED_PERMANENT_CHARACTER: PermanentCharacterBaseConfig = {
  id: STANDARD_MAIN_PRESET_ID,
  name: STANDARD_MAIN_PRESET_NAME,
  schemaVersion: STANDARD_PRESET_SCHEMA_VERSION,
  head: sanitizeHeadConfig(permanentCharacterConfigRaw.head as Partial<HeadConfig>),
  faceStyle: sanitizeFaceStyle(permanentCharacterConfigRaw.faceStyle),
  eyeConfig: sanitizeEyeCustomConfig(permanentCharacterConfigRaw.eyeConfig as Partial<EyeCustomConfig>),
  gaze: {
    x: typeof permanentCharacterConfigRaw.gaze?.x === 'number' ? permanentCharacterConfigRaw.gaze.x : 0,
    y: typeof permanentCharacterConfigRaw.gaze?.y === 'number' ? permanentCharacterConfigRaw.gaze.y : 0,
  },
  autoBlink:
    typeof permanentCharacterConfigRaw.autoBlink === 'boolean'
      ? permanentCharacterConfigRaw.autoBlink
      : true,
  expression: validExpressions.has(permanentCharacterConfigRaw.expression)
    ? (permanentCharacterConfigRaw.expression as ExpressionKey)
    : 'netral',
  skinColor:
    typeof permanentCharacterConfigRaw.skinColor === 'string' &&
    /^#[0-9a-fA-F]{6}$/.test(permanentCharacterConfigRaw.skinColor)
      ? permanentCharacterConfigRaw.skinColor
      : '#f4cab1',
  outfitStyle: permanentCharacterConfigRaw.outfitStyle || 'lumi_pastel_default',
  bodyScale: {
    x: typeof permanentCharacterConfigRaw.bodyScale?.x === 'number' ? permanentCharacterConfigRaw.bodyScale.x : 1,
    y: typeof permanentCharacterConfigRaw.bodyScale?.y === 'number' ? permanentCharacterConfigRaw.bodyScale.y : 1,
    z: typeof permanentCharacterConfigRaw.bodyScale?.z === 'number' ? permanentCharacterConfigRaw.bodyScale.z : 1,
  },
  accessories: sanitizeAccessoryConfig(
    permanentCharacterConfigRaw.accessories as Partial<AccessoryConfig>
  ),
  externalConfig: sanitizeExternalHairConfig({
    ...(permanentCharacterConfigRaw.externalConfig as Partial<ExternalHairConfig>),
    enabled: true,
    activeId: LUMI_DEFAULT_HAIR_ASSET.id,
    fileName: LUMI_DEFAULT_HAIR_ASSET.fileName,
  }),
  motionMode: validMotions.has(permanentCharacterConfigRaw.motionMode as MotionTestMode)
    ? (permanentCharacterConfigRaw.motionMode as MotionTestMode)
    : 'idle',
  outlineOn: Boolean(permanentCharacterConfigRaw.outlineOn),
  showReference: Boolean(permanentCharacterConfigRaw.showReference),
  camera: {
    pos: [...BUNDLED_CAMERA_SESSION.pos],
    target: [...BUNDLED_CAMERA_SESSION.target],
    activeView: BUNDLED_CAMERA_SESSION.activeView,
  },
};

function buildFallbackLumiManifest(): BundledGlbHairManifest {
  return {
    defaultHairId: LUMI_DEFAULT_HAIR_ASSET.id,
    hairs: [
      {
        id: LUMI_DEFAULT_HAIR_ASSET.id,
        name: LUMI_DEFAULT_HAIR_ASSET.name,
        fileName: LUMI_DEFAULT_HAIR_ASSET.fileName,
        assetUrl: LUMI_DEFAULT_HAIR_ASSET.assetUrl,
        mimeType: LUMI_DEFAULT_HAIR_ASSET.mimeType,
        config: { ...BUNDLED_PERMANENT_CHARACTER.externalConfig },
      },
    ],
  };
}

function decodeBase64ToArrayBuffer(b64: string): ArrayBuffer | null {
  try {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  } catch {
    return null;
  }
}

async function fetchGlbBufferWithFallback(entry: BundledGlbHairEntry): Promise<ArrayBuffer | null> {
  const attempts: RequestCache[] = ['no-cache', 'default'];
  for (const cacheMode of attempts) {
    try {
      const res = await fetch(entry.assetUrl, { cache: cacheMode });
      if (res.ok) {
        const buffer = await res.arrayBuffer();
        if (buffer.byteLength > 0) return buffer;
      }
    } catch {
      // retry next attempt
    }
  }

  if (entry.id === LUMI_DEFAULT_HAIR_ASSET.id) {
    try {
      const res = await fetch(BUNDLED_LUMI_PROFILE_FALLBACK_URL, { cache: 'default' });
      if (res.ok) {
        const json = (await res.json()) as { glbAsset?: { bufferBase64?: string } } | null;
        const b64 = json?.glbAsset?.bufferBase64;
        if (typeof b64 === 'string' && b64.length > 0) {
          const decoded = decodeBase64ToArrayBuffer(b64);
          if (decoded && decoded.byteLength > 0) return decoded;
        }
      }
    } catch {
      // ignore fallback error
    }
  }

  return null;
}

export async function loadBundledGlbHairManifest(): Promise<BundledGlbHairManifest> {
  try {
    const res = await fetch(BUNDLED_HAIR_MANIFEST_URL, { cache: 'no-cache' });
    if (!res.ok) return buildFallbackLumiManifest();
    const raw = (await res.json()) as Partial<BundledGlbHairManifest> | null;
    if (!raw || typeof raw !== 'object') return buildFallbackLumiManifest();
    const hairs = Array.isArray(raw.hairs)
      ? raw.hairs.filter(
          (item): item is BundledGlbHairEntry =>
            Boolean(
              item &&
                typeof item === 'object' &&
                typeof item.id === 'string' &&
                item.id.length > 0 &&
                typeof item.assetUrl === 'string' &&
                item.assetUrl.length > 0
            )
        )
      : [];
    if (hairs.length === 0) return buildFallbackLumiManifest();
    const defaultHairId =
      typeof raw.defaultHairId === 'string' && hairs.some((h) => h.id === raw.defaultHairId)
        ? raw.defaultHairId
        : hairs[0]?.id ?? LUMI_DEFAULT_HAIR_ASSET.id;
    return { defaultHairId, hairs };
  } catch {
    return buildFallbackLumiManifest();
  }
}

export async function loadBundledGlbHairRecords(): Promise<{
  defaultHairId: string | null;
  records: StoredGlbHairRecord[];
}> {
  const manifest = await loadBundledGlbHairManifest();
  if (manifest.hairs.length === 0) {
    return { defaultHairId: null, records: [] };
  }

  const settled = await Promise.all(
    manifest.hairs.map(async (entry, idx): Promise<StoredGlbHairRecord | null> => {
      const buffer = await fetchGlbBufferWithFallback(entry);
      if (!buffer || buffer.byteLength === 0) return null;
      const fileName = entry.fileName || `${entry.id}.glb`;
      const baseConfig =
        entry.id === LUMI_DEFAULT_HAIR_ASSET.id
          ? BUNDLED_PERMANENT_CHARACTER.externalConfig
          : DEFAULT_EXTERNAL_HAIR_CONFIG;
      return {
        id: entry.id,
        name:
          entry.name?.trim() ||
          (entry.id === LUMI_DEFAULT_HAIR_ASSET.id
            ? LUMI_DEFAULT_HAIR_ASSET.name
            : cleanGlbDisplayName(fileName)),
        fileName,
        mimeType: entry.mimeType || 'model/gltf-binary',
        buffer,
        config: sanitizeExternalHairConfig({
          ...baseConfig,
          ...entry.config,
          enabled: true,
          activeId: entry.id,
          fileName,
        }),
        thumbnail: typeof entry.thumbnail === 'string' ? entry.thumbnail : '',
        createdAt: idx + 1,
        updatedAt: idx + 1,
        isBundled: true,
      };
    })
  );

  const records = settled.filter((r): r is StoredGlbHairRecord => r !== null);
  const validDefaultId =
    manifest.defaultHairId && records.some((r) => r.id === manifest.defaultHairId)
      ? manifest.defaultHairId
      : records[0]?.id ?? null;

  return { defaultHairId: validDefaultId, records };
}

export async function ensureLumiGlbRecord(
  existingRecords: StoredGlbHairRecord[]
): Promise<StoredGlbHairRecord | null> {
  const existing = existingRecords.find(
    (r) => r.id === LUMI_DEFAULT_HAIR_ASSET.id && r.buffer && r.buffer.byteLength > 0
  );
  if (existing) {
    return {
      ...existing,
      name: existing.name || LUMI_DEFAULT_HAIR_ASSET.name,
      fileName: existing.fileName || LUMI_DEFAULT_HAIR_ASSET.fileName,
      config: sanitizeExternalHairConfig({
        ...BUNDLED_PERMANENT_CHARACTER.externalConfig,
        enabled: true,
        activeId: LUMI_DEFAULT_HAIR_ASSET.id,
        fileName: existing.fileName || LUMI_DEFAULT_HAIR_ASSET.fileName,
      }),
      isBundled: true,
    };
  }
  const bundled = await loadBundledGlbHairRecords();
  return (
    bundled.records.find((r) => r.id === LUMI_DEFAULT_HAIR_ASSET.id) ??
    bundled.records[0] ??
    null
  );
}

const VALID_SNAPSHOT_MOTIONS = new Set<MotionTestMode>(['idle', 'turn_head', 'walk', 'run', 'jump']);
const VALID_SNAPSHOT_VIEWS = new Set([
  'depan',
  'samping_kiri',
  'belakang',
  'samping_kanan',
  'closeup_wajah',
  'closeup_outfit',
]);
const VALID_SNAPSHOT_EXPRESSIONS = new Set<string>(EXPRESSION_PRESETS.map((e) => e.key));

export function sanitizeLockedSnapshot(raw: unknown): CharacterLockedSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<CharacterLockedSnapshot>;
  if (typeof s.id !== 'string' || !s.id.trim()) return null;

  const gazeRaw = s.gaze && typeof s.gaze === 'object' ? s.gaze : { x: 0, y: 0 };
  const bodyRaw = s.bodyScale && typeof s.bodyScale === 'object' ? s.bodyScale : { x: 1, y: 1, z: 1 };
  const camRaw = s.camera && typeof s.camera === 'object' ? s.camera : null;
  const activeViewRaw = camRaw?.activeView;
  const sanitizedView: CharacterLockedSnapshot['camera']['activeView'] =
    activeViewRaw === null
      ? null
      : typeof activeViewRaw === 'string' && VALID_SNAPSHOT_VIEWS.has(activeViewRaw)
      ? (activeViewRaw as CharacterLockedSnapshot['camera']['activeView'])
      : BUNDLED_CAMERA_SESSION.activeView;

  const resolvedBodyProfile = sanitizeBodyProfile(s.bodyProfile);
  const resolvedCharacterType = inferCharacterType(s.characterType, resolvedBodyProfile);
  const hairMetaRaw = s.hairAssetMeta && typeof s.hairAssetMeta === 'object' ? s.hairAssetMeta : null;
  const hairUrl =
    hairMetaRaw && typeof hairMetaRaw.assetUrl === 'string' && !hairMetaRaw.assetUrl.startsWith('blob:')
      ? hairMetaRaw.assetUrl
      : null;

  const clampNum = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const vec3Or = (v: unknown, fb: [number, number, number]): [number, number, number] =>
    Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n))
      ? [v[0], v[1], v[2]]
      : [...fb];

  return {
    id: s.id.trim(),
    name: typeof s.name === 'string' && s.name.trim() ? s.name.trim() : s.id.trim(),
    characterType: resolvedCharacterType,
    bodyProfile: resolvedBodyProfile,
    bodyScale: sanitizeBodyScale(bodyRaw),
    head: sanitizeHeadConfig(s.head),
    faceStyle: sanitizeFaceStyle(s.faceStyle),
    eyeConfig: sanitizeEyeCustomConfig(s.eyeConfig),
    gaze: {
      x: clampNum(typeof gazeRaw.x === 'number' && Number.isFinite(gazeRaw.x) ? gazeRaw.x : 0, -1, 1),
      y: clampNum(typeof gazeRaw.y === 'number' && Number.isFinite(gazeRaw.y) ? gazeRaw.y : 0, -1, 1),
    },
    autoBlink: typeof s.autoBlink === 'boolean' ? s.autoBlink : true,
    expression:
      typeof s.expression === 'string' && VALID_SNAPSHOT_EXPRESSIONS.has(s.expression)
        ? (s.expression as ExpressionKey)
        : 'netral',
    ...(typeof s.expressionIntensity === 'number' && Number.isFinite(s.expressionIntensity)
      ? { expressionIntensity: clampNum(s.expressionIntensity, 0, 1) }
      : {}),
    skinColor: sanitizeSkinColor(s.skinColor, BUNDLED_PERMANENT_CHARACTER.skinColor),
    outfitStyle:
      typeof s.outfitStyle === 'string' && s.outfitStyle.length > 0
        ? s.outfitStyle
        : BUNDLED_PERMANENT_CHARACTER.outfitStyle,
    outfitFitting: sanitizeOutfitFitting(s.outfitFitting),
    ...(s.outfitFittingMap && typeof s.outfitFittingMap === 'object'
      ? { outfitFittingMap: sanitizeOutfitFittingMap(s.outfitFittingMap) }
      : {}),
    ...(s.customOutfitFitMap && typeof s.customOutfitFitMap === 'object'
      ? { customOutfitFitMap: sanitizeCustomClothingFitMap(s.customOutfitFitMap) }
      : {}),
    accessories: sanitizeAccessoryConfig(s.accessories),
    externalConfig: sanitizeExternalHairConfig(s.externalConfig),
    hairAssetMeta: hairMetaRaw
      ? {
          id: typeof hairMetaRaw.id === 'string' ? hairMetaRaw.id : '',
          name: typeof hairMetaRaw.name === 'string' ? hairMetaRaw.name : 'Hair',
          fileName: typeof hairMetaRaw.fileName === 'string' ? hairMetaRaw.fileName : 'hair.glb',
          mimeType:
            typeof hairMetaRaw.mimeType === 'string' ? hairMetaRaw.mimeType : 'model/gltf-binary',
          ...(hairUrl ? { assetUrl: hairUrl } : {}),
        }
      : null,
    motionMode:
      typeof s.motionMode === 'string' && VALID_SNAPSHOT_MOTIONS.has(s.motionMode as MotionTestMode)
        ? (s.motionMode as MotionTestMode)
        : 'idle',
    outlineOn: Boolean(s.outlineOn),
    showReference: Boolean(s.showReference),
    camera: camRaw
      ? {
          pos: vec3Or(camRaw.pos, BUNDLED_CAMERA_SESSION.pos),
          target: vec3Or(camRaw.target, BUNDLED_CAMERA_SESSION.target),
          activeView: sanitizedView,
        }
      : {
          pos: [...BUNDLED_CAMERA_SESSION.pos],
          target: [...BUNDLED_CAMERA_SESSION.target],
          activeView: BUNDLED_CAMERA_SESSION.activeView,
        },
    ...(typeof s.thumbnail === 'string' && s.thumbnail.startsWith('data:image/')
      ? { thumbnail: s.thumbnail }
      : {}),
    lockedVersion:
      typeof s.lockedVersion === 'number' && Number.isFinite(s.lockedVersion)
        ? s.lockedVersion
        : 1,
    lockedAt:
      typeof s.lockedAt === 'number' && Number.isFinite(s.lockedAt) ? s.lockedAt : Date.now(),
    storageVersion:
      typeof s.storageVersion === 'number' && Number.isFinite(s.storageVersion)
        ? s.storageVersion
        : 1,
  };
}

export interface PermanentSourceCharacterBundle {
  id: string;
  name: string;
  characterType: CharacterTypeId;
  locked: boolean;
  lockedVersion: number;
  storageVersion: number;
  lastLockedSnapshot: CharacterLockedSnapshot | null;
  glbAssetUrl: string | null;
  isPermanentSource: true;
  createdAt: number;
  updatedAt: number;
  head: HeadConfig;
  accessories: AccessoryConfig;
  faceStyle: FaceStyleId;
  eyeConfig: EyeCustomConfig;
  gaze: { x: number; y: number };
  autoBlink: boolean;
  expression: ExpressionKey;
  skinColor: string;
  outfitStyle: string;
  outfitFitting: OutfitFittingConfig;
  outfitFittingMap?: Record<string, OutfitFittingConfig>;
  customOutfitFitMap?: Record<string, CustomClothingFitConfig>;
  bodyProfile: BodyProfileId;
  bodyScale: { x: number; y: number; z: number };
  externalConfig: ExternalHairConfig;
  glbRecord: StoredGlbHairRecord | null;
  thumbnail: string;
  motionMode: MotionTestMode;
  camera: PermanentCharacterBaseConfig['camera'];
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => resolve('');
    reader.readAsDataURL(blob);
  });
}

export async function loadPermanentSourceCharacters(): Promise<{
  characters: PermanentSourceCharacterBundle[];
  standardLumiOverride: PermanentSourceCharacterBundle | null;
  filePersistenceSupported: boolean | null;
}> {
  let rawEntries: unknown[] = Array.isArray(permanentCharactersRegistryRaw)
    ? [...permanentCharactersRegistryRaw]
    : [];
  let filePersistenceSupported: boolean | null = null;

  try {
    const res = await fetch('/api/permanent-characters/list', { cache: 'no-cache' });
    if (res.ok) {
      const data = (await res.json()) as {
        characters?: unknown[];
        filePersistenceSupported?: boolean;
      };
      if (typeof data.filePersistenceSupported === 'boolean') {
        filePersistenceSupported = data.filePersistenceSupported;
      }
      if (Array.isArray(data.characters)) {
        rawEntries = data.characters;
      }
    }
  } catch {
    // Fallback to static bundle in pure offline/static preview
  }

  if (rawEntries.length === 0) {
    return { characters: [], standardLumiOverride: null, filePersistenceSupported };
  }

  const results = await Promise.all(
    rawEntries.map(async (rawItem): Promise<PermanentSourceCharacterBundle | null> => {
      if (!rawItem || typeof rawItem !== 'object') return null;
      const r = rawItem as Record<string, unknown>;
      const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : '';
      if (!id) return null;

      const bodyProfile = sanitizeBodyProfile(r.bodyProfile);
      const characterType = inferCharacterType(r.characterType, bodyProfile);
      const head = sanitizeHead(r.head as Partial<HeadConfig>);
      const accessories = sanitizeAcc(r.accessories as Partial<AccessoryConfig>);
      const faceStyle = sanitizeFaceStyle(r.faceStyle);
      const eyeConfig = sanitizeEyeCustomConfig(r.eyeConfig as Partial<EyeCustomConfig>);
      const gazeRaw = (r.gaze && typeof r.gaze === 'object' ? r.gaze : {}) as { x?: number; y?: number };
      const bodyRaw = (r.bodyScale && typeof r.bodyScale === 'object' ? r.bodyScale : {}) as {
        x?: number;
        y?: number;
        z?: number;
      };
      const extCfg = sanitizeExternalHairConfig(r.externalConfig as Partial<ExternalHairConfig>);

      let glbRecord: StoredGlbHairRecord | null = null;
      const glbAssetUrl =
        typeof r.glbAssetUrl === 'string' && r.glbAssetUrl && !r.glbAssetUrl.startsWith('blob:')
          ? r.glbAssetUrl
          : null;
      if (extCfg.enabled && extCfg.activeId && glbAssetUrl) {
        try {
          const res = await fetch(glbAssetUrl, { cache: 'no-cache' });
          if (res.ok) {
            const buffer = await res.arrayBuffer();
            if (buffer.byteLength > 0) {
              const fileName =
                (typeof r.glbFileName === 'string' && r.glbFileName) ||
                extCfg.fileName ||
                `${extCfg.activeId}.glb`;
              glbRecord = {
                id: extCfg.activeId,
                name: cleanGlbDisplayName(fileName),
                fileName,
                mimeType: 'model/gltf-binary',
                buffer,
                config: sanitizeExternalHairConfig({
                  ...extCfg,
                  enabled: true,
                  activeId: extCfg.activeId,
                  fileName,
                }),
                thumbnail: '',
                createdAt: typeof r.createdAt === 'number' ? r.createdAt : Date.now(),
                updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : Date.now(),
                isBundled: true,
              };
            }
          }
        } catch {
          glbRecord = null;
        }
      }

      let thumbnail = typeof r.thumbnail === 'string' ? r.thumbnail : '';
      const thumbnailUrl =
        typeof r.thumbnailUrl === 'string' && r.thumbnailUrl && !r.thumbnailUrl.startsWith('blob:')
          ? r.thumbnailUrl
          : null;
      if (!thumbnail && thumbnailUrl) {
        try {
          const tres = await fetch(thumbnailUrl, { cache: 'no-cache' });
          if (tres.ok) {
            thumbnail = await blobToDataUrl(await tres.blob());
          }
        } catch {
          // ignore
        }
      }

      const camRaw = (r.camera && typeof r.camera === 'object' ? r.camera : {}) as Partial<
        PermanentCharacterBaseConfig['camera']
      >;

      return {
        id,
        name: typeof r.name === 'string' && r.name.trim() ? r.name.trim() : id,
        characterType,
        locked: typeof r.locked === 'boolean' ? r.locked : id === STANDARD_MAIN_PRESET_ID,
        lockedVersion: typeof r.lockedVersion === 'number' && Number.isFinite(r.lockedVersion) ? r.lockedVersion : 0,
        storageVersion: typeof r.storageVersion === 'number' && Number.isFinite(r.storageVersion) ? r.storageVersion : 1,
        lastLockedSnapshot: sanitizeLockedSnapshot(r.lastLockedSnapshot),
        glbAssetUrl,
        isPermanentSource: true,
        createdAt: typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) ? r.createdAt : Date.now(),
        updatedAt: typeof r.updatedAt === 'number' && Number.isFinite(r.updatedAt) ? r.updatedAt : Date.now(),
        head,
        accessories,
        faceStyle,
        eyeConfig,
        gaze: {
          x: typeof gazeRaw.x === 'number' && Number.isFinite(gazeRaw.x) ? gazeRaw.x : 0,
          y: typeof gazeRaw.y === 'number' && Number.isFinite(gazeRaw.y) ? gazeRaw.y : 0,
        },
        autoBlink: typeof r.autoBlink === 'boolean' ? r.autoBlink : true,
        expression: validExpressions.has(String(r.expression))
          ? (r.expression as ExpressionKey)
          : 'netral',
        skinColor: sanitizeSkinColor(r.skinColor, '#f4cab1'),
        outfitStyle: sanitizeOutfitId(r.outfitStyle),
        outfitFitting: sanitizeOutfitFitting(r.outfitFitting as Partial<OutfitFittingConfig>),
        ...(r.outfitFittingMap && typeof r.outfitFittingMap === 'object'
          ? { outfitFittingMap: sanitizeOutfitFittingMap(r.outfitFittingMap) }
          : {}),
        ...(r.customOutfitFitMap && typeof r.customOutfitFitMap === 'object'
          ? { customOutfitFitMap: sanitizeCustomClothingFitMap(r.customOutfitFitMap) }
          : {}),
        bodyProfile,
        bodyScale: sanitizeBodyScale(bodyRaw),
        externalConfig: glbRecord ? extCfg : { ...DEFAULT_EXTERNAL_HAIR_CONFIG },
        glbRecord,
        thumbnail,
        motionMode: validMotions.has(r.motionMode as MotionTestMode)
          ? (r.motionMode as MotionTestMode)
          : 'idle',
        camera: {
          pos:
            Array.isArray(camRaw.pos) && camRaw.pos.length === 3
              ? [Number(camRaw.pos[0]), Number(camRaw.pos[1]), Number(camRaw.pos[2])]
              : [...BUNDLED_CAMERA_SESSION.pos],
          target:
            Array.isArray(camRaw.target) && camRaw.target.length === 3
              ? [Number(camRaw.target[0]), Number(camRaw.target[1]), Number(camRaw.target[2])]
              : [...BUNDLED_CAMERA_SESSION.target],
          activeView: camRaw.activeView ?? BUNDLED_CAMERA_SESSION.activeView,
        },
      };
    })
  );

  const validList = results.filter((item): item is PermanentSourceCharacterBundle => item !== null);
  const standardLumiOverride = validList.find((c) => c.id === STANDARD_MAIN_PRESET_ID) ?? null;
  const characters = validList.filter((c) => c.id !== STANDARD_MAIN_PRESET_ID);
  return { characters, standardLumiOverride, filePersistenceSupported };
}

