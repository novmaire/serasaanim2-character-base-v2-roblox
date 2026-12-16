import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  Scissors,
  Shirt,
  Smile,
  User,
  Users,
  X,
} from 'lucide-react';
import { LumiViewport, type LumiViewportHandle } from './studio/LumiViewport';
import type { MotionTestMode } from './studio/engine';
import {
  type HeadConfig,
  type HeadShapeId,
  DEFAULT_HEAD_CONFIG,
  HEAD_SHAPE_PRESETS,
  sanitizeHeadConfig,
} from './studio/headEngine';
import {
  type AccessoryConfig,
  DEFAULT_ACCESSORY_CONFIG,
  EMPTY_ACCESSORY_CONFIG,
  sanitizeAccessoryConfig,
} from './studio/accessoriesEngine';
import {
  type ExternalHairConfig,
  type LoadedExternalHairAsset,
  DEFAULT_EXTERNAL_HAIR_CONFIG,
  createAutoFittedExternalConfig,
  loadExternalHairFromBuffer,
  sanitizeExternalHairConfig,
  validateExternalHairFit,
} from './studio/gltfHairLoader';
import {
  type StoredGlbHairRecord,
  cleanGlbDisplayName,
  deleteStoredGlbHair,
  flushStoredGlbHairSync,
  listStoredGlbHairs,
  saveStoredGlbHair,
} from './studio/externalHairStorage';
import {
  type ClothingGarmentScope,
  type CustomClothingFitConfig,
  type LoadedExternalClothingAsset,
  DEFAULT_CUSTOM_CLOTHING_FIT,
  computeSmartAutoClothingFit,
  loadExternalClothingFromBuffer,
  sanitizeCustomClothingFit,
  sanitizeCustomClothingFitMap,
} from './studio/gltfClothingLoader';
import {
  getExternalClothingThumbnail,
  getExternalHairThumbnail,
} from './studio/thumbnailRenderer';
import {
  BUNDLED_PERMANENT_CHARACTER,
  LEGACY_BUNDLED_HAIR_ID,
  LUMI_DEFAULT_HAIR_ASSET,
  STANDARD_MAIN_PRESET_ID,
  STANDARD_MAIN_PRESET_NAME,
  STANDARD_PRESET_SCHEMA_VERSION,
  ensureLumiGlbRecord,
  loadBundledGlbHairRecords,
  loadPermanentSourceCharacters,
} from './studio/permanentCharacter';
import {
  buildCharacterPackageZip,
  buildCharacterProfileBundle,
  commitPermanentSourceCharacter,
  importCharacterPackageFile,
  removePermanentSourceCharacter,
  triggerFileDownload,
} from './studio/characterProfileBundle';
import {
  type StudioSessionSnapshot,
  type StudioViewKey,
  DEFAULT_CAMERA_SESSION,
  createDefaultStudioSession,
  flushStudioSessionToIdbSync,
  loadCustomPresetsFromIdb,
  loadLastStudioSession,
  loadStandardMainPresetFromStorage,
  saveCustomPresetsToIdb,
  saveMigrationBackupIfNeeded,
  saveStandardMainPresetToStorage,
  saveStudioSessionToIdb,
  saveStudioSessionToLocalSync,
  sanitizeLockedSnapshot,
} from './studio/sessionStorage';
import {
  type ExpressionKey,
  type EyeCustomConfig,
  type FaceStyleId,
  DEFAULT_EYE_CUSTOM_CONFIG,
  DEFAULT_FACE_STYLE,
  EXPRESSION_PRESETS,
  sanitizeEyeCustomConfig,
  sanitizeFaceStyle,
} from './studio/faceEngine';
import {
  type OutfitFittingConfig,
  type OutfitId,
  DEFAULT_OUTFIT_FITTING,
  isCustomClothingId,
  sanitizeOutfitFitting,
  sanitizeOutfitFittingMap,
  sanitizeOutfitId,
} from './studio/clothingEngine';
import {
  type BodyProfileId,
  type BodyScaleVec,
  type CharacterTypeId,
  CHARACTER_TYPE_SPECS,
  DEFAULT_BODY_PROFILE,
  DEFAULT_CHARACTER_TYPE,
  inferCharacterType,
  sanitizeBodyProfile,
  sanitizeBodyScale,
  sanitizeCharacterType,
  sanitizeSkinColor,
} from './studio/bodyProfile';
import {
  type ModularBinaryAsset,
  type ModularCategory,
  type ModularLibraryItem,
  MODULAR_CATEGORIES,
  MODULAR_CATEGORY_META,
  characterPresetToModularItem,
  getBuiltinModularItemsForCategory,
  makeSafeModularId,
  modularItemToCharacterPreset,
} from './studio/modularLibraryModels';
import {
  deleteModularLibraryItemUnified,
  hydrateAllModularLibraries,
  saveModularLibraryItemUnified,
  toggleModularItemLockUnified,
} from './studio/modularLibraryStorage';
import {
  exportFullLibraryBackupZip,
  exportModularCategoryCollectionZip,
  exportModularItemZip,
  importFullLibraryRestoreZip,
  importModularCategoryZip,
} from './studio/modularZipBundle';
import {
  HairCustomizerPanel,
  type CharacterLockedSnapshot,
  type CharacterPreset,
  type CustomizerTab,
  type ImportedGlbHairItem,
} from './components/HairCustomizerPanel';

const PRESETS_STORAGE_KEY = 'lumi_character_presets_v3';
const LEGACY_PRESETS_STORAGE_KEY = 'lumi_character_presets_v2';
const LEGACY_INDEPENDENT_MALE_PRESET_ID = 'preset-male-r15-blocky-independent';

function generateUniqueCharacterId(existing?: CharacterPreset[]): string {
  const used = new Set((existing ?? []).map((p) => p.id));
  let candidate = `char-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  while (used.has(candidate)) {
    candidate = `char-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }
  return candidate;
}

const DEFAULT_STANDARD_PRESET: CharacterPreset = {
  id: STANDARD_MAIN_PRESET_ID,
  name: STANDARD_MAIN_PRESET_NAME,
  characterType: DEFAULT_CHARACTER_TYPE,
  locked: true,
  isPermanentSource: true,
  schemaVersion: STANDARD_PRESET_SCHEMA_VERSION,
  updatedAt: 0,
  head: { ...BUNDLED_PERMANENT_CHARACTER.head },
  accessories: { ...BUNDLED_PERMANENT_CHARACTER.accessories },
  faceStyle: BUNDLED_PERMANENT_CHARACTER.faceStyle,
  eyeConfig: { ...BUNDLED_PERMANENT_CHARACTER.eyeConfig },
  gaze: { ...BUNDLED_PERMANENT_CHARACTER.gaze },
  autoBlink: BUNDLED_PERMANENT_CHARACTER.autoBlink,
  expression: BUNDLED_PERMANENT_CHARACTER.expression,
  expressionIntensity: 1,
  skinColor: BUNDLED_PERMANENT_CHARACTER.skinColor,
  outfitStyle: BUNDLED_PERMANENT_CHARACTER.outfitStyle,
  outfitFitting: { ...DEFAULT_OUTFIT_FITTING },
  bodyProfile: DEFAULT_BODY_PROFILE,
  bodyScale: { ...BUNDLED_PERMANENT_CHARACTER.bodyScale },
  externalConfig: { ...BUNDLED_PERMANENT_CHARACTER.externalConfig },
  glbRecord: null,
  motionMode: BUNDLED_PERMANENT_CHARACTER.motionMode,
  outlineOn: BUNDLED_PERMANENT_CHARACTER.outlineOn,
  showReference: BUNDLED_PERMANENT_CHARACTER.showReference,
  camera: {
    pos: [...DEFAULT_CAMERA_SESSION.pos],
    target: [...DEFAULT_CAMERA_SESSION.target],
    activeView: DEFAULT_CAMERA_SESSION.activeView,
  },
};

function isSnapshotMatchingOriginalLumi(snap: StudioSessionSnapshot): boolean {
  const lumi = BUNDLED_PERMANENT_CHARACTER;
  const sameBody = sanitizeBodyProfile(snap.bodyProfile) === DEFAULT_BODY_PROFILE;
  const sameOutfit = sanitizeOutfitId(snap.outfitStyle) === lumi.outfitStyle;
  const sameFace = sanitizeFaceStyle(snap.faceStyle) === lumi.faceStyle;
  const sameHead = snap.head.shape === lumi.head.shape;
  const sameSkin =
    sanitizeSkinColor(snap.skinColor, '#f4cab1').toLowerCase() ===
    lumi.skinColor.toLowerCase();
  const sameBodyScale =
    Math.abs((snap.bodyScale?.x ?? 1) - lumi.bodyScale.x) < 0.01 &&
    Math.abs((snap.bodyScale?.y ?? 1) - lumi.bodyScale.y) < 0.01 &&
    Math.abs((snap.bodyScale?.z ?? 1) - lumi.bodyScale.z) < 0.01;
  const sameHair =
    Boolean(snap.externalConfig?.enabled) === Boolean(lumi.externalConfig.enabled) &&
    snap.externalConfig?.activeId === lumi.externalConfig.activeId;
  return (
    sameBody &&
    sameOutfit &&
    sameFace &&
    sameHead &&
    sameSkin &&
    sameBodyScale &&
    sameHair
  );
}

function isPresetMatchingOriginalLumi(preset: CharacterPreset | null | undefined): boolean {
  if (!preset) return false;
  const lumi = BUNDLED_PERMANENT_CHARACTER;
  const sameBody = sanitizeBodyProfile(preset.bodyProfile) === DEFAULT_BODY_PROFILE;
  const sameOutfit = sanitizeOutfitId(preset.outfitStyle) === lumi.outfitStyle;
  const sameFace = sanitizeFaceStyle(preset.faceStyle) === lumi.faceStyle;
  const sameHead = preset.head?.shape === lumi.head.shape;
  const sameSkin =
    sanitizeSkinColor(preset.skinColor, '#f4cab1').toLowerCase() ===
    lumi.skinColor.toLowerCase();
  const sameBodyScale =
    Math.abs((preset.bodyScale?.x ?? 1) - lumi.bodyScale.x) < 0.01 &&
    Math.abs((preset.bodyScale?.y ?? 1) - lumi.bodyScale.y) < 0.01 &&
    Math.abs((preset.bodyScale?.z ?? 1) - lumi.bodyScale.z) < 0.01;
  const sameHair =
    Boolean(preset.externalConfig?.enabled) === Boolean(lumi.externalConfig.enabled) &&
    preset.externalConfig?.activeId === lumi.externalConfig.activeId;
  return (
    sameBody &&
    sameOutfit &&
    sameFace &&
    sameHead &&
    sameSkin &&
    sameBodyScale &&
    sameHair
  );
}

function createLockedSnapshotFromPreset(
  preset: CharacterPreset,
  lockedVersion: number,
  storageVersion: number
): CharacterLockedSnapshot {
  const cloned = clonePresetData(preset);
  const extCfg = cloned.externalConfig
    ? sanitizeExternalHairConfig(cloned.externalConfig)
    : { ...DEFAULT_EXTERNAL_HAIR_CONFIG };
  const rec = preset.glbRecord ?? null;
  const assetUrl =
    typeof preset.glbAssetUrl === 'string' && preset.glbAssetUrl && !preset.glbAssetUrl.startsWith('blob:')
      ? preset.glbAssetUrl
      : preset.id === STANDARD_MAIN_PRESET_ID
      ? LUMI_DEFAULT_HAIR_ASSET.assetUrl
      : null;

  return {
    id: preset.id,
    name: preset.name,
    characterType: cloned.characterType,
    bodyProfile: cloned.bodyProfile,
    bodyScale: cloned.bodyScale,
    head: cloned.head,
    faceStyle: cloned.faceStyle,
    eyeConfig: cloned.eyeConfig,
    gaze: cloned.gaze,
    autoBlink: cloned.autoBlink,
    expression: cloned.expression,
    expressionIntensity: cloned.expressionIntensity,
    skinColor: cloned.skinColor,
    outfitStyle: cloned.outfitStyle,
    outfitFitting: cloned.outfitFitting,
    outfitFittingMap: cloned.outfitFittingMap,
    customOutfitFitMap: cloned.customOutfitFitMap,
    accessories: cloned.accessories,
    externalConfig: extCfg,
    hairAssetMeta:
      extCfg.enabled && (rec || extCfg.activeId)
        ? {
            id: rec?.id || extCfg.activeId || '',
            name: rec?.name || cleanGlbDisplayName(extCfg.fileName || 'hair.glb'),
            fileName: rec?.fileName || extCfg.fileName || 'hair.glb',
            mimeType: rec?.mimeType || 'model/gltf-binary',
            ...(assetUrl ? { assetUrl } : {}),
          }
        : null,
    motionMode: cloned.motionMode,
    outlineOn: cloned.outlineOn,
    showReference: cloned.showReference,
    camera: {
      pos: [...cloned.camera.pos],
      target: [...cloned.camera.target],
      activeView: cloned.camera.activeView,
    },
    ...(preset.thumbnail ? { thumbnail: preset.thumbnail } : {}),
    lockedVersion,
    lockedAt: Date.now(),
    storageVersion,
  };
}

function lockedSnapshotToPreset(
  basePreset: CharacterPreset,
  lockedSnap: CharacterLockedSnapshot,
  glbSource: StoredGlbHairRecord | null
): CharacterPreset {
  const hasGlb = Boolean(lockedSnap.externalConfig.enabled && lockedSnap.externalConfig.activeId);
  const resolvedGlb: StoredGlbHairRecord | null =
    hasGlb && glbSource && glbSource.buffer.byteLength > 0
      ? {
          ...glbSource,
          buffer: glbSource.buffer.slice(0),
          config: sanitizeExternalHairConfig({
            ...lockedSnap.externalConfig,
            enabled: true,
            activeId: glbSource.id,
            fileName: glbSource.fileName,
          }),
        }
      : null;

  return {
    ...basePreset,
    name: lockedSnap.name || basePreset.name,
    characterType: inferCharacterType(lockedSnap.characterType, lockedSnap.bodyProfile),
    lockedVersion: lockedSnap.lockedVersion,
    lastLockedSnapshot: lockedSnap,
    thumbnail: lockedSnap.thumbnail ?? basePreset.thumbnail,
    updatedAt: Date.now(),
    head: sanitizeHeadConfig({ ...lockedSnap.head }),
    accessories: sanitizeAccessoryConfig({ ...lockedSnap.accessories }),
    faceStyle: sanitizeFaceStyle(lockedSnap.faceStyle),
    eyeConfig: sanitizeEyeCustomConfig({ ...lockedSnap.eyeConfig }),
    gaze: { ...lockedSnap.gaze },
    autoBlink: lockedSnap.autoBlink,
    expression: lockedSnap.expression,
    expressionIntensity:
      typeof lockedSnap.expressionIntensity === 'number' && Number.isFinite(lockedSnap.expressionIntensity)
        ? Math.max(0, Math.min(1, lockedSnap.expressionIntensity))
        : 1,
    skinColor: sanitizeSkinColor(lockedSnap.skinColor, '#f4cab1'),
    outfitStyle: sanitizeOutfitId(lockedSnap.outfitStyle),
    outfitFitting: sanitizeOutfitFitting(lockedSnap.outfitFitting),
    ...(lockedSnap.outfitFittingMap
      ? { outfitFittingMap: sanitizeOutfitFittingMap(lockedSnap.outfitFittingMap) }
      : {}),
    ...(lockedSnap.customOutfitFitMap
      ? { customOutfitFitMap: sanitizeCustomClothingFitMap(lockedSnap.customOutfitFitMap) }
      : {}),
    bodyProfile: sanitizeBodyProfile(lockedSnap.bodyProfile),
    bodyScale: sanitizeBodyScale(lockedSnap.bodyScale),
    externalConfig: resolvedGlb
      ? sanitizeExternalHairConfig({
          ...lockedSnap.externalConfig,
          enabled: true,
          activeId: resolvedGlb.id,
          fileName: resolvedGlb.fileName,
        })
      : sanitizeExternalHairConfig(lockedSnap.externalConfig),
    glbRecord: resolvedGlb,
    motionMode: lockedSnap.motionMode,
    outlineOn: lockedSnap.outlineOn,
    showReference: lockedSnap.showReference,
    camera: {
      pos: [...lockedSnap.camera.pos],
      target: [...lockedSnap.camera.target],
      activeView: lockedSnap.camera.activeView,
    },
  };
}

function buildPresetFromSnapshot(
  id: string,
  name: string,
  locked: boolean,
  snap: StudioSessionSnapshot,
  glbSource: StoredGlbHairRecord | null,
  extra?: {
    characterType?: CharacterTypeId;
    thumbnail?: string;
    isPermanentSource?: boolean;
    createdAt?: number;
    lockedVersion?: number;
    storageVersion?: number;
    lastLockedSnapshot?: CharacterLockedSnapshot | null;
    glbAssetUrl?: string | null;
  }
): CharacterPreset {
  const hasGlb = Boolean(snap.externalConfig.enabled && snap.externalConfig.activeId);
  const clonedGlb: StoredGlbHairRecord | null =
    hasGlb && glbSource && glbSource.buffer.byteLength > 0
      ? {
          ...glbSource,
          buffer: glbSource.buffer.slice(0),
          config: sanitizeExternalHairConfig({
            ...snap.externalConfig,
            enabled: true,
            activeId: glbSource.id,
            fileName: glbSource.fileName,
          }),
        }
      : null;

  const bodyProfile = sanitizeBodyProfile(snap.bodyProfile);
  const resolvedType = inferCharacterType(extra?.characterType ?? snap.characterType, bodyProfile);
  const now = Date.now();
  const lockedVersion = extra?.lockedVersion ?? (locked ? 1 : 0);
  const storageVersion = extra?.storageVersion ?? 1;

  const preset: CharacterPreset = {
    id,
    name,
    characterType: resolvedType,
    locked,
    lockedVersion,
    storageVersion,
    ...(extra?.glbAssetUrl && !extra.glbAssetUrl.startsWith('blob:')
      ? { glbAssetUrl: extra.glbAssetUrl }
      : {}),
    ...(extra?.isPermanentSource ? { isPermanentSource: true } : {}),
    ...(extra?.thumbnail ? { thumbnail: extra.thumbnail } : {}),
    createdAt: extra?.createdAt ?? now,
    schemaVersion: STANDARD_PRESET_SCHEMA_VERSION,
    updatedAt: now,
    head: sanitizeHeadConfig({ ...snap.head }),
    accessories: sanitizeAccessoryConfig({ ...snap.accessories }),
    faceStyle: sanitizeFaceStyle(snap.faceStyle),
    eyeConfig: sanitizeEyeCustomConfig({ ...snap.eyeConfig }),
    gaze: { ...snap.gaze },
    autoBlink: snap.autoBlink,
    expression: snap.expression,
    expressionIntensity:
      typeof snap.expressionIntensity === 'number' && Number.isFinite(snap.expressionIntensity)
        ? Math.max(0, Math.min(1, snap.expressionIntensity))
        : 1,
    skinColor: sanitizeSkinColor(snap.skinColor, '#f4cab1'),
    outfitStyle: snap.outfitStyle,
    outfitFitting: sanitizeOutfitFitting(snap.outfitFitting),
    outfitFittingMap: sanitizeOutfitFittingMap(snap.outfitFittingMap),
    customOutfitFitMap: sanitizeCustomClothingFitMap(snap.customOutfitFitMap),
    bodyProfile,
    bodyScale: sanitizeBodyScale(snap.bodyScale),
    externalConfig: clonedGlb
      ? sanitizeExternalHairConfig({
          ...snap.externalConfig,
          enabled: true,
          activeId: clonedGlb.id,
          fileName: clonedGlb.fileName,
        })
      : hasGlb
      ? sanitizeExternalHairConfig({
          ...snap.externalConfig,
          enabled: true,
        })
      : { ...DEFAULT_EXTERNAL_HAIR_CONFIG },
    glbRecord: clonedGlb,
    motionMode: snap.motionMode,
    outlineOn: snap.outlineOn,
    showReference: snap.showReference,
    camera: {
      pos: [...snap.camera.pos],
      target: [...snap.camera.target],
      activeView: snap.camera.activeView,
    },
  };

  if (extra?.lastLockedSnapshot !== undefined) {
    preset.lastLockedSnapshot = extra.lastLockedSnapshot;
  } else if (locked) {
    preset.lastLockedSnapshot = createLockedSnapshotFromPreset(
      preset,
      lockedVersion || 1,
      storageVersion
    );
  }

  return preset;
}

function presetToSessionSnapshot(
  preset: CharacterPreset,
  base: StudioSessionSnapshot
): StudioSessionSnapshot {
  const cloned = clonePresetData(preset);
  return {
    ...base,
    updatedAt: preset.updatedAt ?? base.updatedAt,
    head: cloned.head,
    accessories: cloned.accessories,
    faceStyle: cloned.faceStyle,
    eyeConfig: cloned.eyeConfig,
    gaze: cloned.gaze,
    autoBlink: cloned.autoBlink,
    expression: cloned.expression,
    expressionIntensity: cloned.expressionIntensity,
    skinColor: cloned.skinColor,
    outfitStyle: cloned.outfitStyle,
    outfitFitting: cloned.outfitFitting,
    outfitFittingMap: cloned.outfitFittingMap,
    customOutfitFitMap: cloned.customOutfitFitMap,
    bodyProfile: cloned.bodyProfile,
    characterType: cloned.characterType,
    bodyScale: cloned.bodyScale,
    externalConfig: cloned.externalConfig
      ? sanitizeExternalHairConfig(cloned.externalConfig)
      : { ...DEFAULT_EXTERNAL_HAIR_CONFIG },
    motionMode: cloned.motionMode,
    outlineOn: cloned.outlineOn,
    showReference: cloned.showReference,
    editingImportedId: null,
    activePresetId: preset.id,
    camera: {
      pos: [...cloned.camera.pos],
      target: [...cloned.camera.target],
      activeView: cloned.camera.activeView,
    },
  };
}

function clonePresetData(p: CharacterPreset): {
  head: HeadConfig;
  accessories: AccessoryConfig;
  faceStyle: FaceStyleId;
  eyeConfig: EyeCustomConfig;
  gaze: { x: number; y: number };
  autoBlink: boolean;
  expression: ExpressionKey;
  expressionIntensity: number;
  skinColor: string;
  outfitStyle: string;
  outfitFitting: OutfitFittingConfig;
  outfitFittingMap: Record<string, OutfitFittingConfig>;
  customOutfitFitMap: Record<string, CustomClothingFitConfig>;
  bodyProfile: BodyProfileId;
  characterType: CharacterTypeId;
  bodyScale: BodyScaleVec;
  externalConfig?: ExternalHairConfig;
  glbRecord: StoredGlbHairRecord | null;
  motionMode: MotionTestMode;
  outlineOn: boolean;
  showReference: boolean;
  camera: {
    pos: [number, number, number];
    target: [number, number, number];
    activeView: ViewKey | null;
  };
} {
  const bodyProfile = sanitizeBodyProfile(p.bodyProfile);
  return {
    head: sanitizeHeadConfig({ ...p.head }),
    accessories: sanitizeAccessoryConfig({ ...p.accessories }),
    faceStyle: sanitizeFaceStyle(p.faceStyle),
    eyeConfig: sanitizeEyeCustomConfig(p.eyeConfig),
    gaze: p.gaze ? { ...p.gaze } : { x: 0, y: 0 },
    autoBlink: typeof p.autoBlink === 'boolean' ? p.autoBlink : true,
    expression: p.expression ?? 'netral',
    expressionIntensity:
      typeof p.expressionIntensity === 'number' && Number.isFinite(p.expressionIntensity)
        ? Math.max(0, Math.min(1, p.expressionIntensity))
        : 1,
    skinColor: sanitizeSkinColor(p.skinColor, '#f4cab1'),
    outfitStyle: p.outfitStyle ?? 'lumi_pastel_default',
    outfitFitting: sanitizeOutfitFitting(p.outfitFitting),
    outfitFittingMap: sanitizeOutfitFittingMap(p.outfitFittingMap),
    customOutfitFitMap: sanitizeCustomClothingFitMap(p.customOutfitFitMap),
    bodyProfile,
    characterType: inferCharacterType(p.characterType, bodyProfile),
    bodyScale: sanitizeBodyScale(p.bodyScale),
    ...(p.externalConfig
      ? { externalConfig: sanitizeExternalHairConfig({ ...p.externalConfig }) }
      : {}),
    glbRecord: p.glbRecord
      ? {
          ...p.glbRecord,
          buffer: p.glbRecord.buffer.slice(0),
          config: sanitizeExternalHairConfig({ ...p.glbRecord.config }),
        }
      : null,
    motionMode: p.motionMode ?? 'idle',
    outlineOn: Boolean(p.outlineOn),
    showReference: Boolean(p.showReference),
    camera: p.camera
      ? {
          pos: [...p.camera.pos],
          target: [...p.camera.target],
          activeView: p.camera.activeView,
        }
      : {
          pos: [...DEFAULT_CAMERA_SESSION.pos],
          target: [...DEFAULT_CAMERA_SESSION.target],
          activeView: DEFAULT_CAMERA_SESSION.activeView,
        },
  };
}

function computeCameraHudMetrics(
  pos: [number, number, number],
  target: [number, number, number]
): { azimuthDeg: number; distance: number } {
  const dx = pos[0] - target[0];
  const dy = pos[1] - target[1];
  const dz = pos[2] - target[2];
  const distance = Number(Math.hypot(dx, dy, dz).toFixed(2));
  let az = (Math.atan2(dx, dz) * 180) / Math.PI;
  if (az < 0) az += 360;
  return { azimuthDeg: Math.round(az), distance };
}

function loadLocalCustomPresets(): CharacterPreset[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    window.localStorage.removeItem(LEGACY_PRESETS_STORAGE_KEY);
    const raw = window.localStorage.getItem(PRESETS_STORAGE_KEY);
    const custom: CharacterPreset[] = [];
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item.id === 'string' && item.id !== STANDARD_MAIN_PRESET_ID) {
            const bodyProfile = sanitizeBodyProfile(item.bodyProfile);
            const lastLockedSnapshot = sanitizeLockedSnapshot(item.lastLockedSnapshot);
            custom.push({
              id: item.id,
              name: String(item.name || 'Karakter'),
              characterType: inferCharacterType(item.characterType, bodyProfile),
              locked: typeof item.locked === 'boolean' ? item.locked : false,
              ...(typeof item.lockedVersion === 'number' ? { lockedVersion: item.lockedVersion } : {}),
              ...(typeof item.storageVersion === 'number' ? { storageVersion: item.storageVersion } : {}),
              ...(lastLockedSnapshot ? { lastLockedSnapshot } : {}),
              ...(typeof item.glbAssetUrl === 'string' && !item.glbAssetUrl.startsWith('blob:')
                ? { glbAssetUrl: item.glbAssetUrl }
                : {}),
              ...(item.isPermanentSource ? { isPermanentSource: true } : {}),
              ...(typeof item.thumbnail === 'string' ? { thumbnail: item.thumbnail } : {}),
              ...(typeof item.createdAt === 'number' ? { createdAt: item.createdAt } : {}),
              ...(typeof item.updatedAt === 'number' ? { updatedAt: item.updatedAt } : {}),
              head: sanitizeHeadConfig(item.head),
              accessories: sanitizeAccessoryConfig(item.accessories),
              faceStyle: sanitizeFaceStyle(item.faceStyle),
              eyeConfig: sanitizeEyeCustomConfig(item.eyeConfig),
              ...(item.gaze ? { gaze: item.gaze } : {}),
              ...(typeof item.autoBlink === 'boolean' ? { autoBlink: item.autoBlink } : {}),
              ...(item.expression ? { expression: item.expression } : {}),
              ...(typeof item.expressionIntensity === 'number' && Number.isFinite(item.expressionIntensity)
                ? { expressionIntensity: Math.max(0, Math.min(1, item.expressionIntensity)) }
                : {}),
              ...(item.skinColor ? { skinColor: sanitizeSkinColor(item.skinColor, '#f4cab1') } : {}),
              ...(item.outfitStyle ? { outfitStyle: item.outfitStyle } : {}),
              ...(item.outfitFitting ? { outfitFitting: sanitizeOutfitFitting(item.outfitFitting) } : {}),
              ...(item.outfitFittingMap && typeof item.outfitFittingMap === 'object'
                ? { outfitFittingMap: sanitizeOutfitFittingMap(item.outfitFittingMap) }
                : {}),
              ...(item.customOutfitFitMap && typeof item.customOutfitFitMap === 'object'
                ? { customOutfitFitMap: sanitizeCustomClothingFitMap(item.customOutfitFitMap) }
                : {}),
              bodyProfile,
              ...(item.bodyScale ? { bodyScale: sanitizeBodyScale(item.bodyScale) } : {}),
              ...(item.externalConfig
                ? { externalConfig: sanitizeExternalHairConfig(item.externalConfig) }
                : {}),
              ...(item.motionMode ? { motionMode: item.motionMode } : {}),
              ...(typeof item.outlineOn === 'boolean' ? { outlineOn: item.outlineOn } : {}),
              ...(typeof item.showReference === 'boolean'
                ? { showReference: item.showReference }
                : {}),
              ...(item.camera ? { camera: item.camera } : {}),
            });
          }
        }
      }
    }
    return custom;
  } catch {
    return [];
  }
}

function loadSavedPresets(): CharacterPreset[] {
  return [DEFAULT_STANDARD_PRESET, ...loadLocalCustomPresets()];
}

function persistCustomPresetsLocal(allPresets: CharacterPreset[]) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const customOnly = allPresets
      .filter((p) => p.id !== STANDARD_MAIN_PRESET_ID)
      .map(({ glbRecord: _omitBinary, ...rest }) => ({ ...rest, locked: Boolean(rest.locked) }));
    try {
      window.localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(customOnly));
    } catch {
      const compact = customOnly.map(({ thumbnail: _omitThumb, lastLockedSnapshot, ...rest }) => ({
        ...rest,
        ...(lastLockedSnapshot
          ? { lastLockedSnapshot: { ...lastLockedSnapshot, thumbnail: undefined } }
          : {}),
      }));
      window.localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(compact));
    }
  } catch {
    // ignore storage quota errors; IndexedDB remains primary persistence
  }
}

function resizeDataUrlThumbnail(dataUrl: string, size = 240): Promise<string> {
  return new Promise((resolve) => {
    if (!dataUrl || !dataUrl.startsWith('data:image/')) {
      resolve('');
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        const side = Math.min(img.width, img.height);
        const sx = Math.max(0, Math.floor((img.width - side) * 0.5));
        const sy = Math.max(0, Math.floor((img.height - side) * 0.28));
        ctx.fillStyle = '#f1f3f8';
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve('');
    img.src = dataUrl;
  });
}

type ViewKey = StudioViewKey;

const MOTION_MODES: Array<{ key: MotionTestMode; label: string }> = [
  { key: 'idle', label: 'Diam' },
  { key: 'turn_head', label: 'Menoleh' },
  { key: 'walk', label: 'Jalan' },
  { key: 'run', label: 'Lari' },
  { key: 'jump', label: 'Lompat' },
];

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export default function App() {
  const viewportRef = useRef<LumiViewportHandle | null>(null);
  const [sessionRestored, setSessionRestored] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');

  const [head, setHead] = useState<HeadConfig>(() => ({ ...BUNDLED_PERMANENT_CHARACTER.head }));
  const [accessories, setAccessories] = useState<AccessoryConfig>(() => ({
    ...BUNDLED_PERMANENT_CHARACTER.accessories,
  }));
  const [faceStyle, setFaceStyle] = useState<FaceStyleId>(
    BUNDLED_PERMANENT_CHARACTER.faceStyle ?? DEFAULT_FACE_STYLE
  );
  const [eyeConfig, setEyeConfig] = useState<EyeCustomConfig>(() => ({
    ...BUNDLED_PERMANENT_CHARACTER.eyeConfig,
  }));
  const [gaze, setGaze] = useState<{ x: number; y: number }>(() => ({
    ...BUNDLED_PERMANENT_CHARACTER.gaze,
  }));
  const [autoBlink, setAutoBlink] = useState(BUNDLED_PERMANENT_CHARACTER.autoBlink);
  const [skinColor, setSkinColor] = useState(BUNDLED_PERMANENT_CHARACTER.skinColor);
  const [outfitStyle, setOutfitStyle] = useState<OutfitId>(() =>
    sanitizeOutfitId(BUNDLED_PERMANENT_CHARACTER.outfitStyle)
  );
  const [outfitFitting, setOutfitFitting] = useState<OutfitFittingConfig>(() => ({
    ...DEFAULT_OUTFIT_FITTING,
  }));
  const [outfitFittingMap, setOutfitFittingMap] = useState<Record<string, OutfitFittingConfig>>({});
  const outfitFittingMapRef = useRef(outfitFittingMap);
  outfitFittingMapRef.current = outfitFittingMap;
  const [customOutfitFitMap, setCustomOutfitFitMap] = useState<Record<string, CustomClothingFitConfig>>({});
  const customOutfitFitMapRef = useRef(customOutfitFitMap);
  customOutfitFitMapRef.current = customOutfitFitMap;
  const [externalClothingAsset, setExternalClothingAsset] =
    useState<LoadedExternalClothingAsset | null>(null);
  const externalClothingAssetRef = useRef(externalClothingAsset);
  externalClothingAssetRef.current = externalClothingAsset;
  const [clothingLoading, setClothingLoading] = useState(false);
  const [clothingError, setClothingError] = useState<string | null>(null);
  const [clothingNotice, setClothingNotice] = useState<string | null>(null);
  const clothingAssetCacheRef = useRef<Map<string, LoadedExternalClothingAsset>>(new Map());
  const [bodyProfile, setBodyProfile] = useState<BodyProfileId>(DEFAULT_BODY_PROFILE);
  const [characterType, setCharacterType] = useState<CharacterTypeId>(DEFAULT_CHARACTER_TYPE);
  const [bodyScale, setBodyScale] = useState<BodyScaleVec>(() => ({
    ...BUNDLED_PERMANENT_CHARACTER.bodyScale,
  }));

  const [externalConfig, setExternalConfig] = useState<ExternalHairConfig>(() => ({
    ...BUNDLED_PERMANENT_CHARACTER.externalConfig,
  }));
  const [externalAsset, setExternalAsset] = useState<LoadedExternalHairAsset | null>(null);
  const [storedHairs, setStoredHairs] = useState<StoredGlbHairRecord[]>([]);
  const [editingImportedId, setEditingImportedId] = useState<string | null>(null);
  const [importedSavedNotice, setImportedSavedNotice] = useState(false);
  const [externalLoading, setExternalLoading] = useState(false);
  const [externalError, setExternalError] = useState<string | null>(null);
  const assetCacheRef = useRef<Map<string, LoadedExternalHairAsset>>(new Map());
  const bundledRecordsRef = useRef<StoredGlbHairRecord[]>([]);

  const [presets, setPresets] = useState<CharacterPreset[]>(loadSavedPresets);
  const [activePresetId, setActivePresetId] = useState<string | null>(STANDARD_MAIN_PRESET_ID);
  const [hairPanelOpen, setHairPanelOpen] = useState(false);
  const [customizerTab, setCustomizerTab] = useState<CustomizerTab>('face');
  const [appliedNotice, setAppliedNotice] = useState(false);
  const [characterSavedNotice, setCharacterSavedNotice] = useState(false);
  const [permanentSavingId, setPermanentSavingId] = useState<string | null>(null);
  const [independentSavedNotice, setIndependentSavedNotice] = useState(false);
  const [profileTransferNotice, setProfileTransferNotice] = useState<string | null>(null);
  const [profileTransferError, setProfileTransferError] = useState<string | null>(null);
  const [profileImporting, setProfileImporting] = useState(false);
  const [exportingPackage, setExportingPackage] = useState(false);

  const [filePersistenceSupported, setFilePersistenceSupported] = useState<boolean | null>(null);
  const [modularUserItems, setModularUserItems] = useState<ModularLibraryItem[]>([]);
  const modularUserItemsRef = useRef<ModularLibraryItem[]>([]);
  modularUserItemsRef.current = modularUserItems;
  const modularBinariesRef = useRef<Map<string, ModularBinaryAsset>>(new Map());
  const [modularBusy, setModularBusy] = useState(false);
  const [modularNotice, setModularNotice] = useState<string | null>(null);
  const [modularError, setModularError] = useState<string | null>(null);

  const initialCamHud = computeCameraHudMetrics(
    DEFAULT_CAMERA_SESSION.pos,
    DEFAULT_CAMERA_SESSION.target
  );
  const [ready, setReady] = useState(false);
  const [azimuthDeg, setAzimuthDeg] = useState(initialCamHud.azimuthDeg);
  const [distance, setDistance] = useState(initialCamHud.distance);
  const [activeView, setActiveView] = useState<ViewKey | null>(DEFAULT_CAMERA_SESSION.activeView);
  const [cameraPose, setCameraPose] = useState<{
    pos: [number, number, number];
    target: [number, number, number];
  }>({
    pos: [...DEFAULT_CAMERA_SESSION.pos],
    target: [...DEFAULT_CAMERA_SESSION.target],
  });
  const [expression, setExpression] = useState<ExpressionKey>(
    BUNDLED_PERMANENT_CHARACTER.expression
  );
  const [expressionIntensity, setExpressionIntensity] = useState<number>(1);
  const [motionMode, setMotionMode] = useState<MotionTestMode>(
    BUNDLED_PERMANENT_CHARACTER.motionMode
  );
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const isMountedRef = useRef(true);
  const canAutoSaveRef = useRef(false);
  const skipFirstEffectSaveRef = useRef(true);
  const idbSaveTimerRef = useRef(0);
  const glbConfigSyncTimerRef = useRef(0);
  const pendingSessionDebounceRef = useRef(false);
  const pendingGlbDebounceRef = useRef(false);
  const pendingIdbTxCountRef = useRef(0);
  const lastTxFailedRef = useRef(false);
  const latestSnapshotRef = useRef<StudioSessionSnapshot>(createDefaultStudioSession());
  const storedHairsRef = useRef<StoredGlbHairRecord[]>([]);
  storedHairsRef.current = storedHairs;
  const presetsRef = useRef<CharacterPreset[]>(presets);
  presetsRef.current = presets;
  const lastSelectedPresetIdRef = useRef<string | null>(STANDARD_MAIN_PRESET_ID);
  const lockBusyRef = useRef<Set<string>>(new Set());
  const applyRequestSeqRef = useRef(0);
  const thumbCaptureTimerRef = useRef(0);

  const allModularItems = useMemo<ModularLibraryItem[]>(() => {
    const out = new Map<string, ModularLibraryItem>();
    for (const cat of MODULAR_CATEGORIES) {
      const builtins = getBuiltinModularItemsForCategory(cat, {
        storedHairs,
        characterPresets: presets,
      });
      for (const b of builtins) {
        out.set(`${cat}::${b.id}`, b);
      }
    }
    for (const item of modularUserItems) {
      if (item.category === 'character') continue;
      if (item.category === 'hair' && item.assetRefs?.[0]) {
        const bin = modularBinariesRef.current.get(item.assetRefs[0]);
        if (bin) {
          out.set(`${item.category}::${item.id}`, item);
          continue;
        }
      }
      out.set(`${item.category}::${item.id}`, item);
    }
    return Array.from(out.values());
  }, [modularUserItems, presets, storedHairs]);

  const refreshSaveStatus = useCallback(() => {
    if (!isMountedRef.current) return;
    if (lastTxFailedRef.current) {
      setSaveStatus('error');
      return;
    }
    if (
      pendingSessionDebounceRef.current ||
      pendingGlbDebounceRef.current ||
      pendingIdbTxCountRef.current > 0
    ) {
      setSaveStatus('saving');
    } else {
      setSaveStatus('saved');
    }
  }, []);

  const trackIdbWrite = useCallback(
    async <T,>(op: () => Promise<T>): Promise<T> => {
      lastTxFailedRef.current = false;
      pendingIdbTxCountRef.current += 1;
      refreshSaveStatus();
      try {
        return await op();
      } catch (err) {
        lastTxFailedRef.current = true;
        throw err;
      } finally {
        pendingIdbTxCountRef.current = Math.max(0, pendingIdbTxCountRef.current - 1);
        refreshSaveStatus();
      }
    },
    [refreshSaveStatus]
  );

  const flushActiveGlbRecordNow = useCallback(
    (cfg: ExternalHairConfig, syncImmediately = false) => {
      if (!cfg.enabled || !cfg.activeId) return;
      window.clearTimeout(glbConfigSyncTimerRef.current);
      pendingGlbDebounceRef.current = false;
      const rec = storedHairsRef.current.find((r) => r.id === cfg.activeId);
      if (!rec) {
        refreshSaveStatus();
        return;
      }
      if (rec.id === BUNDLED_PERMANENT_CHARACTER.externalConfig.activeId) {
        refreshSaveStatus();
        return;
      }
      const updatedRecord: StoredGlbHairRecord = {
        ...rec,
        config: sanitizeExternalHairConfig({
          ...cfg,
          enabled: true,
          activeId: rec.id,
          fileName: rec.fileName,
        }),
        updatedAt: Date.now(),
      };
      storedHairsRef.current = storedHairsRef.current.map((r) =>
        r.id === rec.id ? updatedRecord : r
      );
      setStoredHairs(storedHairsRef.current);
      void trackIdbWrite(() =>
        syncImmediately ? flushStoredGlbHairSync(updatedRecord) : saveStoredGlbHair(updatedRecord)
      ).catch(() => {});
    },
    [refreshSaveStatus, trackIdbWrite]
  );

  const pushAppearance = useCallback(
    (
      nextHead: HeadConfig,
      nextAcc: AccessoryConfig,
      nextExtCfg: ExternalHairConfig,
      nextExtAsset: LoadedExternalHairAsset | null
    ) => {
      viewportRef.current?.setAppearance(nextHead, nextAcc, {
        asset: nextExtAsset,
        config: nextExtCfg,
      });
    },
    []
  );

  const getOrLoadCachedAsset = useCallback(
    async (record: StoredGlbHairRecord): Promise<LoadedExternalHairAsset> => {
      const existing = assetCacheRef.current.get(record.id);
      if (existing) return existing;
      const loaded = await loadExternalHairFromBuffer(record.buffer.slice(0), record.fileName);
      assetCacheRef.current.set(record.id, loaded);
      return loaded;
    },
    []
  );

  const resolveOrLoadClothingAsset = useCallback(
    async (outfitId: string): Promise<LoadedExternalClothingAsset | null> => {
      if (!isCustomClothingId(outfitId)) return null;
      const cached = clothingAssetCacheRef.current.get(outfitId);
      if (cached) return cached;
      const modItem = modularUserItemsRef.current.find(
        (i) =>
          i.category === 'clothing' &&
          (i.id === outfitId || i.payload?.outfitStyle === outfitId)
      );
      if (!modItem) return null;
      const assetRef =
        modItem.assetRefs?.[0] ??
        (typeof modItem.payload?.clothingAssetId === 'string'
          ? modItem.payload.clothingAssetId
          : null);
      if (!assetRef) return null;
      let bin = modularBinariesRef.current.get(assetRef);
      if (!bin && modItem.assetUrlMap?.[assetRef]?.url) {
        try {
          const res = await fetch(modItem.assetUrlMap[assetRef].url, { cache: 'no-cache' });
          if (res.ok) {
            const buf = await res.arrayBuffer();
            if (buf.byteLength > 0) {
              bin = {
                assetId: assetRef,
                fileName: modItem.assetUrlMap[assetRef].fileName || `${outfitId}.glb`,
                mimeType: modItem.assetUrlMap[assetRef].mimeType || 'model/gltf-binary',
                buffer: buf,
              };
              modularBinariesRef.current.set(assetRef, bin);
            }
          }
        } catch {
          // ignore
        }
      }
      if (!bin || bin.buffer.byteLength === 0) return null;
      const loaded = await loadExternalClothingFromBuffer(bin.buffer.slice(0), bin.fileName);
      clothingAssetCacheRef.current.set(outfitId, loaded);
      return loaded;
    },
    []
  );

  // Dispose all cached Three.js GLB assets on app unmount
  useEffect(() => {
    const cache = assetCacheRef.current;
    const clothCache = clothingAssetCacheRef.current;
    return () => {
      cache.forEach((asset) => asset.dispose());
      cache.clear();
      clothCache.forEach((asset) => asset.dispose());
      clothCache.clear();
    };
  }, []);

  // Restore last session, presets & GLB assets BEFORE mounting LumiViewport
  useEffect(() => {
    let cancelled = false;
    isMountedRef.current = true;

    (async () => {
      const [
        { snapshot, hasPersistedSession, hasExplicitBodyProfile },
        initialRecords,
        idbCustomPresets,
        storedStandardPreset,
        bundledResult,
        permanentSourceResult,
        hydratedModular,
      ] = await Promise.all([
        loadLastStudioSession(),
        listStoredGlbHairs(),
        loadCustomPresetsFromIdb(),
        loadStandardMainPresetFromStorage(),
        loadBundledGlbHairRecords(),
        loadPermanentSourceCharacters(),
        hydrateAllModularLibraries(),
      ]);
      if (cancelled) return;

      const {
        characters: permanentSourceChars,
        standardLumiOverride,
        filePersistenceSupported: serverFileSupport,
      } = permanentSourceResult;
      setFilePersistenceSupported(serverFileSupport);

      for (const [k, v] of hydratedModular.binaries.entries()) {
        modularBinariesRef.current.set(k, v);
      }
      const nextModularNonChar = hydratedModular.items.filter((i) => i.category !== 'character');
      modularUserItemsRef.current = nextModularNonChar;
      setModularUserItems(nextModularNonChar);

      // Purge any leftover legacy synthetic bundled hair record if present
      const hadLegacyBundled = initialRecords.some((r) => r.id === LEGACY_BUNDLED_HAIR_ID);
      let records = initialRecords.filter((r) => r.id !== LEGACY_BUNDLED_HAIR_ID);
      if (hadLegacyBundled) {
        void deleteStoredGlbHair(LEGACY_BUNDLED_HAIR_ID).catch(() => {});
      }

      // Restore any modular binary hair items that exist in source/IDB library
      const postModularHairs = await listStoredGlbHairs();
      if (cancelled) return;
      for (const hr of postModularHairs) {
        if (hr.id !== LEGACY_BUNDLED_HAIR_ID && !records.some((r) => r.id === hr.id)) {
          records.push(hr);
        }
      }

      const storedHadLegacy =
        storedStandardPreset?.externalConfig?.activeId === LEGACY_BUNDLED_HAIR_ID ||
        storedStandardPreset?.glbRecord?.id === LEGACY_BUNDLED_HAIR_ID;
      const validStoredStandard =
        storedStandardPreset && !storedHadLegacy ? storedStandardPreset : null;
      const standardExplicitlyUnlocked = validStoredStandard?.locked === false;
      const standardMatchesOriginalSource = isPresetMatchingOriginalLumi(validStoredStandard);
      const pollutedStoredStandard =
        validStoredStandard && !standardExplicitlyUnlocked && !standardMatchesOriginalSource
          ? validStoredStandard
          : null;

      const needsSourceStandardUpgrade =
        !validStoredStandard ||
        (!standardExplicitlyUnlocked && !standardMatchesOriginalSource) ||
        (validStoredStandard.schemaVersion ?? 1) < STANDARD_PRESET_SCHEMA_VERSION ||
        (!standardExplicitlyUnlocked &&
          Boolean(bundledResult.defaultHairId) &&
          !validStoredStandard.externalConfig?.enabled);

      bundledRecordsRef.current = bundledResult.records;

      // Always keep authoritative bundled Lumi hair records clean from source assets
      if (bundledResult.records.length > 0) {
        const byId = new Map<string, StoredGlbHairRecord>();
        for (const rec of records) byId.set(rec.id, rec);
        for (const bundledRec of bundledResult.records) {
          const existing = byId.get(bundledRec.id);
          if (
            !existing ||
            bundledRec.id === BUNDLED_PERMANENT_CHARACTER.externalConfig.activeId ||
            needsSourceStandardUpgrade
          ) {
            byId.set(bundledRec.id, bundledRec);
            void saveStoredGlbHair(bundledRec).catch(() => {});
          }
        }
        records = Array.from(byId.values());
      }

      // Preserve any GLB record trapped inside a polluted standard preset
      if (
        pollutedStoredStandard?.glbRecord &&
        pollutedStoredStandard.glbRecord.id !== BUNDLED_PERMANENT_CHARACTER.externalConfig.activeId &&
        !records.some((r) => r.id === pollutedStoredStandard.glbRecord!.id)
      ) {
        records = [...records, pollutedStoredStandard.glbRecord];
        void saveStoredGlbHair(pollutedStoredStandard.glbRecord).catch(() => {});
      }

      // Priority:
      // 1. Auto-Saved last session (hasPersistedSession === true)
      // 2. Polluted standard fallback if no session (so customized character isn't lost before extraction)
      // 3. Authoritative Lumi defaults
      const usedStandardFallback = Boolean(!hasPersistedSession && validStoredStandard);
      let baseSnapshot =
        usedStandardFallback && validStoredStandard
          ? presetToSessionSnapshot(validStoredStandard, snapshot)
          : snapshot;

      if (!hasPersistedSession && !usedStandardFallback && bundledResult.defaultHairId) {
        const bundledDefault = records.find((r) => r.id === bundledResult.defaultHairId);
        if (bundledDefault) {
          const sourceExtCfg =
            BUNDLED_PERMANENT_CHARACTER.externalConfig.enabled &&
            BUNDLED_PERMANENT_CHARACTER.externalConfig.activeId === bundledDefault.id
              ? BUNDLED_PERMANENT_CHARACTER.externalConfig
              : bundledDefault.config;
          baseSnapshot = {
            ...baseSnapshot,
            externalConfig: sanitizeExternalHairConfig({
              ...sourceExtCfg,
              enabled: true,
              activeId: bundledDefault.id,
              fileName: bundledDefault.fileName,
            }),
          };
        }
      }

      let restoredAsset: LoadedExternalHairAsset | null = null;
      let restoredExtCfg: ExternalHairConfig = baseSnapshot.externalConfig;
      let restoredAcc: AccessoryConfig = sanitizeAccessoryConfig(baseSnapshot.accessories);
      let activeGlbRecord: StoredGlbHairRecord | null = null;

      if (
        baseSnapshot.externalConfig.enabled &&
        baseSnapshot.externalConfig.activeId &&
        baseSnapshot.externalConfig.activeId !== LEGACY_BUNDLED_HAIR_ID
      ) {
        let target = records.find((r) => r.id === baseSnapshot.externalConfig.activeId);
        if (
          !target &&
          validStoredStandard?.glbRecord &&
          validStoredStandard.glbRecord.id === baseSnapshot.externalConfig.activeId
        ) {
          target = validStoredStandard.glbRecord;
          records = [...records, target];
          void saveStoredGlbHair(target).catch(() => {});
        }
        if (
          !target &&
          baseSnapshot.externalConfig.activeId === LUMI_DEFAULT_HAIR_ASSET.id
        ) {
          target = (await ensureLumiGlbRecord(records)) ?? undefined;
          if (cancelled) return;
          if (target) {
            records = [...records, target];
            void saveStoredGlbHair(target).catch(() => {});
          }
        }
        if (target) {
          try {
            restoredAsset = await getOrLoadCachedAsset(target);
            if (cancelled) return;
            const sessionOwnsThisHair =
              baseSnapshot.externalConfig.enabled &&
              baseSnapshot.externalConfig.activeId === target.id;
            const preferRecordConfig =
              !sessionOwnsThisHair &&
              target.updatedAt > baseSnapshot.updatedAt &&
              target.config.activeId === target.id;
            restoredExtCfg = sanitizeExternalHairConfig({
              ...(preferRecordConfig ? target.config : baseSnapshot.externalConfig),
              enabled: true,
              activeId: target.id,
              fileName: target.fileName,
            });
            if (!target.thumbnail) {
              const generatedThumb = getExternalHairThumbnail(
                baseSnapshot.head,
                restoredAsset,
                restoredExtCfg
              );
              if (generatedThumb) {
                const targetId = target.id;
                const thumbUpdated = { ...target, thumbnail: generatedThumb };
                records = records.map((r) => (r.id === targetId ? thumbUpdated : r));
                target = thumbUpdated;
              }
            }
            activeGlbRecord = target;
          } catch {
            restoredAsset = null;
            restoredExtCfg =
              baseSnapshot.externalConfig.activeId === LUMI_DEFAULT_HAIR_ASSET.id
                ? baseSnapshot.externalConfig
                : { ...DEFAULT_EXTERNAL_HAIR_CONFIG };
          }
        } else {
          restoredExtCfg =
            baseSnapshot.externalConfig.activeId === LUMI_DEFAULT_HAIR_ASSET.id
              ? baseSnapshot.externalConfig
              : { ...DEFAULT_EXTERNAL_HAIR_CONFIG };
        }
      } else if (baseSnapshot.externalConfig.activeId === LEGACY_BUNDLED_HAIR_ID) {
        restoredExtCfg = { ...DEFAULT_EXTERNAL_HAIR_CONFIG };
        restoredAcc = { ...DEFAULT_ACCESSORY_CONFIG };
      }

      // Register any GLB records bundled with permanent source characters
      if (permanentSourceChars.length > 0) {
        const byId = new Map<string, StoredGlbHairRecord>();
        for (const rec of records) byId.set(rec.id, rec);
        for (const permChar of permanentSourceChars) {
          if (permChar.glbRecord && !byId.has(permChar.glbRecord.id)) {
            byId.set(permChar.glbRecord.id, permChar.glbRecord);
            void saveStoredGlbHair(permChar.glbRecord).catch(() => {});
          }
        }
        records = Array.from(byId.values());
      }

      storedHairsRef.current = records;
      setStoredHairs(records);

      const validEditingId =
        baseSnapshot.editingImportedId &&
        records.some((r) => r.id === baseSnapshot.editingImportedId)
          ? baseSnapshot.editingImportedId
          : null;

      const baseRestored: StudioSessionSnapshot = {
        ...baseSnapshot,
        accessories: restoredAcc,
        externalConfig: restoredExtCfg,
        editingImportedId: validEditingId,
      };

      // Resolve source-code bundled GLB asset for Lumi permanently
      let sourceDefaultGlb =
        bundledResult.records.find((r) => r.id === LUMI_DEFAULT_HAIR_ASSET.id) ??
        (bundledResult.defaultHairId
          ? bundledResult.records.find((r) => r.id === bundledResult.defaultHairId) ??
            records.find((r) => r.id === bundledResult.defaultHairId)
          : null) ??
        records.find((r) => r.id === LUMI_DEFAULT_HAIR_ASSET.id) ??
        null;
      if (!sourceDefaultGlb) {
        sourceDefaultGlb = await ensureLumiGlbRecord(records);
        if (cancelled) return;
        if (sourceDefaultGlb) {
          bundledRecordsRef.current = [
            ...bundledRecordsRef.current.filter((r) => r.id !== sourceDefaultGlb!.id),
            sourceDefaultGlb,
          ];
          if (!records.some((r) => r.id === sourceDefaultGlb!.id)) {
            records = [...records, sourceDefaultGlb];
            storedHairsRef.current = records;
            setStoredHairs(records);
          }
          void saveStoredGlbHair(sourceDefaultGlb).catch(() => {});
        }
      }

      // Construct Lumi standard preset: preserve saved edits & lock flag if user unlocked Lumi,
      // otherwise restore authoritative original Lumi source profile & assets cleanly.
      const sourceStdBase = createDefaultStudioSession();
      const sourceStdExt = sanitizeExternalHairConfig({
        ...BUNDLED_PERMANENT_CHARACTER.externalConfig,
        enabled: true,
        activeId: sourceDefaultGlb?.id ?? LUMI_DEFAULT_HAIR_ASSET.id,
        fileName: sourceDefaultGlb?.fileName ?? LUMI_DEFAULT_HAIR_ASSET.fileName,
      });
      const sourceStdSnap: StudioSessionSnapshot = {
        ...sourceStdBase,
        bodyProfile: DEFAULT_BODY_PROFILE,
        characterType: DEFAULT_CHARACTER_TYPE,
        outfitFitting: { ...DEFAULT_OUTFIT_FITTING },
        externalConfig: sourceStdExt,
      };
      const verifiedLumiThumb =
        (standardMatchesOriginalSource || standardExplicitlyUnlocked) && validStoredStandard?.thumbnail
          ? validStoredStandard.thumbnail
          : '';
      const rawStandardResolved =
        standardLumiOverride &&
        (!validStoredStandard ||
          (standardLumiOverride.storageVersion ?? 0) > (validStoredStandard.storageVersion ?? 0) ||
          ((standardLumiOverride.storageVersion ?? 0) === (validStoredStandard.storageVersion ?? 0) &&
            (standardLumiOverride.updatedAt ?? 0) >= (validStoredStandard.updatedAt ?? 0)))
          ? {
              ...standardLumiOverride,
              id: STANDARD_MAIN_PRESET_ID,
              isPermanentSource: true,
              glbRecord:
                standardLumiOverride.glbRecord ??
                validStoredStandard?.glbRecord ??
                sourceDefaultGlb,
              thumbnail:
                standardLumiOverride.thumbnail || validStoredStandard?.thumbnail || '',
            }
          : null;

      let resolvedStandardPreset: CharacterPreset =
        rawStandardResolved
          ? rawStandardResolved
          : standardExplicitlyUnlocked && validStoredStandard
          ? {
              ...validStoredStandard,
              id: STANDARD_MAIN_PRESET_ID,
              locked: false,
              isPermanentSource: true,
              glbRecord:
                validStoredStandard.glbRecord ??
                (validStoredStandard.externalConfig?.enabled &&
                validStoredStandard.externalConfig.activeId
                  ? records.find((r) => r.id === validStoredStandard.externalConfig?.activeId) ??
                    sourceDefaultGlb
                  : null),
            }
          : buildPresetFromSnapshot(
              STANDARD_MAIN_PRESET_ID,
              validStoredStandard?.name || STANDARD_MAIN_PRESET_NAME,
              typeof validStoredStandard?.locked === 'boolean' ? validStoredStandard.locked : true,
              sourceStdSnap,
              sourceDefaultGlb,
              {
                characterType: DEFAULT_CHARACTER_TYPE,
                isPermanentSource: true,
                thumbnail: verifiedLumiThumb,
                lockedVersion: validStoredStandard?.lockedVersion ?? 1,
                storageVersion: validStoredStandard?.storageVersion ?? 1,
                lastLockedSnapshot: validStoredStandard?.lastLockedSnapshot,
                glbAssetUrl: validStoredStandard?.glbAssetUrl ?? LUMI_DEFAULT_HAIR_ASSET.assetUrl,
              }
            );
      if (resolvedStandardPreset.locked && !resolvedStandardPreset.lastLockedSnapshot) {
        resolvedStandardPreset = {
          ...resolvedStandardPreset,
          lockedVersion: resolvedStandardPreset.lockedVersion ?? 1,
          storageVersion: resolvedStandardPreset.storageVersion ?? 1,
          lastLockedSnapshot: createLockedSnapshotFromPreset(
            resolvedStandardPreset,
            resolvedStandardPreset.lockedVersion ?? 1,
            resolvedStandardPreset.storageVersion ?? 1
          ),
        };
      }
      if (
        !rawStandardResolved &&
        !standardExplicitlyUnlocked &&
        (!standardMatchesOriginalSource || needsSourceStandardUpgrade)
      ) {
        void saveStandardMainPresetToStorage(resolvedStandardPreset).catch(() => {});
      } else if (rawStandardResolved) {
        void saveStandardMainPresetToStorage(resolvedStandardPreset).catch(() => {});
      }

      const isNonLumiPreview = !isSnapshotMatchingOriginalLumi(baseRestored);
      const sessionSourceVer =
        typeof baseSnapshot.sourceSchemaVersion === 'number' ? baseSnapshot.sourceSchemaVersion : 5;
      const sessionNeedsBundledHairUpgrade =
        sessionSourceVer < STANDARD_PRESET_SCHEMA_VERSION &&
        (!baseSnapshot.externalConfig.enabled ||
          baseSnapshot.externalConfig.activeId === LEGACY_BUNDLED_HAIR_ID ||
          baseSnapshot.externalConfig.activeId === bundledResult.defaultHairId ||
          baseSnapshot.externalConfig.activeId === LUMI_DEFAULT_HAIR_ASSET.id);

      // Sync active preview to original Lumi ONLY when locked & no customized/polluted character is present
      const shouldSyncActiveToSourceStandard =
        !rawStandardResolved &&
        !standardExplicitlyUnlocked &&
        !isNonLumiPreview &&
        !pollutedStoredStandard &&
        (!hasPersistedSession ||
          (baseSnapshot.activePresetId === STANDARD_MAIN_PRESET_ID &&
            (!restoredAsset || sessionNeedsBundledHairUpgrade)));

      let finalRestored: StudioSessionSnapshot = {
        ...baseRestored,
        sourceSchemaVersion: STANDARD_PRESET_SCHEMA_VERSION,
        bodyProfile: sanitizeBodyProfile(baseRestored.bodyProfile),
        characterType: inferCharacterType(
          baseRestored.characterType,
          sanitizeBodyProfile(baseRestored.bodyProfile)
        ),
        activePresetId: baseRestored.activePresetId ?? STANDARD_MAIN_PRESET_ID,
      };

      if (shouldSyncActiveToSourceStandard) {
        const syncedSnap = presetToSessionSnapshot(resolvedStandardPreset, finalRestored);
        let syncedAsset: LoadedExternalHairAsset | null = null;
        let syncedExt = syncedSnap.externalConfig;
        if (syncedExt.enabled && syncedExt.activeId) {
          let targetRec =
            records.find((r) => r.id === syncedExt.activeId) ??
            resolvedStandardPreset.glbRecord ??
            sourceDefaultGlb ??
            null;
          if (!targetRec) {
            targetRec = await ensureLumiGlbRecord(records);
            if (cancelled) return;
          }
          if (targetRec) {
            try {
              syncedAsset = await getOrLoadCachedAsset(targetRec);
            } catch {
              syncedAsset = null;
              syncedExt = sourceStdExt;
            }
          } else {
            syncedExt = sourceStdExt;
          }
        }
        restoredAsset = syncedAsset;
        finalRestored = {
          ...syncedSnap,
          sourceSchemaVersion: STANDARD_PRESET_SCHEMA_VERSION,
          externalConfig: syncedExt,
          activePresetId: STANDARD_MAIN_PRESET_ID,
        };
      }

      // Merge custom characters across localStorage, IndexedDB, modular library, and permanent project files.
      // Compare storageVersion first, then updatedAt, and preserve lock status + lastLockedSnapshot everywhere.
      const isIncomingPresetNewer = (incoming: CharacterPreset, prev: CharacterPreset | undefined): boolean => {
        if (!prev) return true;
        const incVer = incoming.storageVersion ?? 0;
        const prevVer = prev.storageVersion ?? 0;
        if (incVer !== prevVer) return incVer > prevVer;
        return (incoming.updatedAt ?? 0) >= (prev.updatedAt ?? 0);
      };

      const mergeTwoPresets = (
        prev: CharacterPreset | undefined,
        incoming: CharacterPreset
      ): CharacterPreset => {
        if (!prev) return incoming;
        const newer = isIncomingPresetNewer(incoming, prev) ? incoming : prev;
        const older = newer === incoming ? prev : incoming;
        const locked =
          typeof newer.locked === 'boolean' ? newer.locked : Boolean(older.locked);
        const lockedVersion = Math.max(newer.lockedVersion ?? 0, older.lockedVersion ?? 0);
        const storageVersion = Math.max(newer.storageVersion ?? 1, older.storageVersion ?? 1);
        const lastLockedSnapshot =
          newer.lastLockedSnapshot ?? older.lastLockedSnapshot ?? null;
        return {
          ...newer,
          locked,
          lockedVersion,
          storageVersion,
          ...(lastLockedSnapshot ? { lastLockedSnapshot } : {}),
          isPermanentSource: Boolean(newer.isPermanentSource || older.isPermanentSource),
          glbAssetUrl: newer.glbAssetUrl ?? older.glbAssetUrl ?? null,
          glbRecord: newer.glbRecord ?? older.glbRecord ?? null,
          thumbnail: newer.thumbnail || older.thumbnail || '',
        };
      };

      const mergedCustomMap = new Map<string, CharacterPreset>();
      for (const p of loadLocalCustomPresets()) {
        if (p.id !== STANDARD_MAIN_PRESET_ID) {
          mergedCustomMap.set(p.id, { ...p, locked: Boolean(p.locked) });
        }
      }
      for (const p of idbCustomPresets) {
        if (p.id !== STANDARD_MAIN_PRESET_ID) {
          mergedCustomMap.set(p.id, mergeTwoPresets(mergedCustomMap.get(p.id), p));
        }
      }
      for (const modItem of hydratedModular.items) {
        if (modItem.category !== 'character' || modItem.id === STANDARD_MAIN_PRESET_ID) continue;
        const converted = modularItemToCharacterPreset(modItem, hydratedModular.binaries);
        if (!converted) continue;
        mergedCustomMap.set(
          converted.id,
          mergeTwoPresets(mergedCustomMap.get(converted.id), converted)
        );
      }
      for (const permChar of permanentSourceChars) {
        if (permChar.id === STANDARD_MAIN_PRESET_ID) continue;
        const asPreset: CharacterPreset = {
          id: permChar.id,
          name: permChar.name,
          characterType: permChar.characterType,
          locked: Boolean(permChar.locked),
          lockedVersion: permChar.lockedVersion ?? (permChar.locked ? 1 : 0),
          storageVersion: permChar.storageVersion ?? 1,
          lastLockedSnapshot: permChar.lastLockedSnapshot ?? null,
          glbAssetUrl: permChar.glbAssetUrl ?? null,
          isPermanentSource: true,
          thumbnail: permChar.thumbnail || '',
          createdAt: permChar.createdAt,
          updatedAt: permChar.updatedAt,
          schemaVersion: STANDARD_PRESET_SCHEMA_VERSION,
          head: permChar.head,
          accessories: permChar.accessories,
          faceStyle: permChar.faceStyle,
          eyeConfig: permChar.eyeConfig,
          gaze: permChar.gaze,
          autoBlink: permChar.autoBlink,
          expression: permChar.expression,
          ...(typeof permChar.lastLockedSnapshot?.expressionIntensity === 'number'
            ? { expressionIntensity: permChar.lastLockedSnapshot.expressionIntensity }
            : {}),
          skinColor: permChar.skinColor,
          outfitStyle: permChar.outfitStyle,
          outfitFitting: permChar.outfitFitting,
          ...(permChar.outfitFittingMap ? { outfitFittingMap: permChar.outfitFittingMap } : {}),
          ...(permChar.customOutfitFitMap ? { customOutfitFitMap: permChar.customOutfitFitMap } : {}),
          bodyProfile: permChar.bodyProfile,
          bodyScale: permChar.bodyScale,
          externalConfig: permChar.externalConfig,
          glbRecord: permChar.glbRecord,
          motionMode: permChar.motionMode,
          camera: permChar.camera,
        };
        mergedCustomMap.set(
          permChar.id,
          mergeTwoPresets(mergedCustomMap.get(permChar.id), asPreset)
        );
      }
      for (const [charId, charPreset] of mergedCustomMap.entries()) {
        if (charPreset.locked && !charPreset.lastLockedSnapshot) {
          const lv = charPreset.lockedVersion || 1;
          const sv = charPreset.storageVersion || 1;
          mergedCustomMap.set(charId, {
            ...charPreset,
            lockedVersion: lv,
            storageVersion: sv,
            lastLockedSnapshot: createLockedSnapshotFromPreset(charPreset, lv, sv),
          });
        }
      }

      // Step 1: Back up any non-Lumi / male character BEFORE repairing identity & storage
      if (isNonLumiPreview || pollutedStoredStandard) {
        await saveMigrationBackupIfNeeded({
          sessionSnapshot: hasPersistedSession && isNonLumiPreview ? baseRestored : null,
          pollutedStandardPreset: pollutedStoredStandard,
          glbRecord: activeGlbRecord ?? pollutedStoredStandard?.glbRecord ?? null,
        });
      }

      // Step 2: Move non-Lumi / custom character out of STANDARD_MAIN_PRESET_ID into an independent,
      // unlocked, renameable character slot WITHOUT overwriting any existing user-renamed preset.
      let migratedCustomOnBoot = false;
      const activeCustomPreset =
        finalRestored.activePresetId && finalRestored.activePresetId !== STANDARD_MAIN_PRESET_ID
          ? mergedCustomMap.get(finalRestored.activePresetId) ?? null
          : null;

      if (mergedCustomMap.has(LEGACY_INDEPENDENT_MALE_PRESET_ID)) {
        const leg = mergedCustomMap.get(LEGACY_INDEPENDENT_MALE_PRESET_ID)!;
        const nextId = generateUniqueCharacterId(Array.from(mergedCustomMap.values()));
        const legBody = sanitizeBodyProfile(leg.bodyProfile);
        const legType = inferCharacterType(leg.characterType, legBody);
        const migratedPreset: CharacterPreset = {
          ...leg,
          id: nextId,
          name: leg.name?.trim() || CHARACTER_TYPE_SPECS[legType].label,
          characterType: legType,
          locked: false,
        };
        mergedCustomMap.delete(LEGACY_INDEPENDENT_MALE_PRESET_ID);
        mergedCustomMap.set(nextId, migratedPreset);
        if (finalRestored.activePresetId === LEGACY_INDEPENDENT_MALE_PRESET_ID) {
          finalRestored = { ...finalRestored, activePresetId: nextId };
        }
        migratedCustomOnBoot = true;
      }

      const needsIndependentExtraction =
        !shouldSyncActiveToSourceStandard &&
        (isNonLumiPreview || Boolean(pollutedStoredStandard)) &&
        (!activeCustomPreset ||
          finalRestored.activePresetId === STANDARD_MAIN_PRESET_ID ||
          finalRestored.activePresetId === LEGACY_INDEPENDENT_MALE_PRESET_ID ||
          !finalRestored.activePresetId);

      if (needsIndependentExtraction && isNonLumiPreview) {
        const preservedBody =
          !hasExplicitBodyProfile && finalRestored.outfitStyle === 'vintage_plaid_streetwear'
            ? ('male_r15_blocky' as BodyProfileId)
            : sanitizeBodyProfile(finalRestored.bodyProfile);
        const preservedType = inferCharacterType(finalRestored.characterType, preservedBody);

        const matchingExisting =
          Array.from(mergedCustomMap.values()).find(
            (p) =>
              p.outfitStyle === finalRestored.outfitStyle &&
              p.faceStyle === finalRestored.faceStyle &&
              sanitizeBodyProfile(p.bodyProfile) === preservedBody &&
              (p.externalConfig?.activeId ?? null) === (finalRestored.externalConfig?.activeId ?? null)
          ) ?? null;

        if (matchingExisting) {
          finalRestored = {
            ...finalRestored,
            bodyProfile: preservedBody,
            characterType: preservedType,
            activePresetId: matchingExisting.id,
          };
        } else {
          const targetId = generateUniqueCharacterId(Array.from(mergedCustomMap.values()));
          const targetName = CHARACTER_TYPE_SPECS[preservedType].label;
          finalRestored = {
            ...finalRestored,
            bodyProfile: preservedBody,
            characterType: preservedType,
            activePresetId: targetId,
          };
          const extractedPreset = buildPresetFromSnapshot(
            targetId,
            targetName,
            false,
            finalRestored,
            activeGlbRecord,
            {
              characterType: preservedType,
              isPermanentSource: false,
              thumbnail: pollutedStoredStandard?.thumbnail || '',
            }
          );
          mergedCustomMap.set(targetId, extractedPreset);
        }
        migratedCustomOnBoot = true;
      } else if (pollutedStoredStandard) {
        const alreadyInLibrary = Array.from(mergedCustomMap.values()).some(
          (p) =>
            p.outfitStyle === pollutedStoredStandard.outfitStyle &&
            p.faceStyle === pollutedStoredStandard.faceStyle &&
            p.externalConfig?.activeId === pollutedStoredStandard.externalConfig?.activeId &&
            sanitizeBodyProfile(p.bodyProfile) === sanitizeBodyProfile(pollutedStoredStandard.bodyProfile)
        );
        if (!alreadyInLibrary) {
          const rescuedBody = sanitizeBodyProfile(pollutedStoredStandard.bodyProfile);
          const rescuedType = inferCharacterType(pollutedStoredStandard.characterType, rescuedBody);
          const targetId = generateUniqueCharacterId(Array.from(mergedCustomMap.values()));
          const rescuedGlb =
            pollutedStoredStandard.glbRecord ??
            (pollutedStoredStandard.externalConfig?.activeId
              ? records.find((r) => r.id === pollutedStoredStandard.externalConfig?.activeId) ?? null
              : null);
          const rescuedPreset: CharacterPreset = {
            ...pollutedStoredStandard,
            id: targetId,
            name: CHARACTER_TYPE_SPECS[rescuedType].label,
            characterType: rescuedType,
            locked: false,
            isPermanentSource: false,
            glbRecord: rescuedGlb,
          };
          mergedCustomMap.set(targetId, rescuedPreset);
          migratedCustomOnBoot = true;
          if (!hasPersistedSession || finalRestored.activePresetId === STANDARD_MAIN_PRESET_ID) {
            finalRestored = {
              ...presetToSessionSnapshot(rescuedPreset, finalRestored),
              activePresetId: targetId,
            };
            if (rescuedGlb) {
              try {
                restoredAsset = await getOrLoadCachedAsset(rescuedGlb);
                activeGlbRecord = rescuedGlb;
              } catch {
                restoredAsset = null;
              }
            }
          }
        }
      }

      // Never allow a non-Lumi live character to remain tagged as Lumi when Lumi is locked
      if (
        finalRestored.activePresetId === STANDARD_MAIN_PRESET_ID &&
        resolvedStandardPreset.locked &&
        !isSnapshotMatchingOriginalLumi(finalRestored)
      ) {
        finalRestored = { ...finalRestored, activePresetId: null };
      }

      const camHud = computeCameraHudMetrics(finalRestored.camera.pos, finalRestored.camera.target);

      latestSnapshotRef.current = finalRestored;
      if (
        shouldSyncActiveToSourceStandard ||
        migratedCustomOnBoot ||
        (finalRestored.activePresetId !== baseRestored.activePresetId && hasPersistedSession)
      ) {
        saveStudioSessionToLocalSync(finalRestored);
        void saveStudioSessionToIdb(finalRestored).catch(() => {});
      }

      const nextPresetList = [
        resolvedStandardPreset,
        ...Array.from(mergedCustomMap.values()),
      ];
      presetsRef.current = nextPresetList;
      setPresets(nextPresetList);
      persistCustomPresetsLocal(nextPresetList);
      if (migratedCustomOnBoot || permanentSourceChars.length > 0 || rawStandardResolved) {
        void saveCustomPresetsToIdb(nextPresetList).catch(() => {});
      }

      lastSelectedPresetIdRef.current = finalRestored.activePresetId ?? STANDARD_MAIN_PRESET_ID;

      const restoredOutfitId = sanitizeOutfitId(finalRestored.outfitStyle);
      const restoredFitMap = sanitizeOutfitFittingMap(finalRestored.outfitFittingMap);
      const restoredCustomFitMap = sanitizeCustomClothingFitMap(finalRestored.customOutfitFitMap);
      let restoredClothingAsset: LoadedExternalClothingAsset | null = null;
      if (isCustomClothingId(restoredOutfitId)) {
        try {
          restoredClothingAsset = await resolveOrLoadClothingAsset(restoredOutfitId);
        } catch {
          restoredClothingAsset = null;
        }
        if (cancelled) return;
      }

      setHead(finalRestored.head);
      setAccessories(finalRestored.accessories);
      setFaceStyle(finalRestored.faceStyle);
      setEyeConfig(finalRestored.eyeConfig);
      setGaze(finalRestored.gaze);
      setAutoBlink(finalRestored.autoBlink);
      setSkinColor(finalRestored.skinColor);
      setOutfitStyle(restoredOutfitId);
      setOutfitFitting(sanitizeOutfitFitting(restoredFitMap[restoredOutfitId] ?? finalRestored.outfitFitting));
      setOutfitFittingMap(restoredFitMap);
      setCustomOutfitFitMap(restoredCustomFitMap);
      setExternalClothingAsset(restoredClothingAsset);
      const resolvedBody = sanitizeBodyProfile(finalRestored.bodyProfile);
      setBodyProfile(resolvedBody);
      setCharacterType(inferCharacterType(finalRestored.characterType, resolvedBody));
      setBodyScale(sanitizeBodyScale(finalRestored.bodyScale));
      setExternalConfig(finalRestored.externalConfig);
      setExternalAsset(restoredAsset);
      setEditingImportedId(finalRestored.editingImportedId);
      setActivePresetId(finalRestored.activePresetId);
      setMotionMode(finalRestored.motionMode);
      setDockCollapsed(finalRestored.dockCollapsed);
      setHairPanelOpen(finalRestored.hairPanelOpen);
      setCustomizerTab(finalRestored.customizerTab);
      setActiveView(finalRestored.camera.activeView);
      setCameraPose({
        pos: [...finalRestored.camera.pos],
        target: [...finalRestored.camera.target],
      });
      setAzimuthDeg(camHud.azimuthDeg);
      setDistance(camHud.distance);
      setExpression(finalRestored.expression);
      setExpressionIntensity(finalRestored.expressionIntensity ?? 1);

      if (hasPersistedSession || usedStandardFallback) {
        setSaveStatus('saved');
      }

      skipFirstEffectSaveRef.current = true;
      canAutoSaveRef.current = true;
      setSessionRestored(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [getOrLoadCachedAsset, resolveOrLoadClothingAsset]);



  // Unified Auto-Save effect whenever any studio, character, or camera setting changes
  useEffect(() => {
    if (!sessionRestored || !canAutoSaveRef.current) return;

    const snapshot: StudioSessionSnapshot = {
      version: 3,
      sourceSchemaVersion: STANDARD_PRESET_SCHEMA_VERSION,
      updatedAt: Date.now(),
      head,
      accessories,
      faceStyle,
      eyeConfig,
      gaze,
      autoBlink,
      expression,
      expressionIntensity,
      externalConfig,
      skinColor,
      outfitStyle,
      outfitFitting,
      outfitFittingMap,
      customOutfitFitMap,
      bodyProfile,
      characterType,
      bodyScale,
      motionMode,
      outlineOn: false,
      showReference: false,
      dockCollapsed,
      hairPanelOpen,
      customizerTab,
      editingImportedId,
      activePresetId,
      camera: {
        pos: [...cameraPose.pos],
        target: [...cameraPose.target],
        activeView,
      },
    };
    latestSnapshotRef.current = snapshot;

    if (skipFirstEffectSaveRef.current) {
      skipFirstEffectSaveRef.current = false;
      return;
    }

    lastTxFailedRef.current = false;
    pendingSessionDebounceRef.current = true;
    if (externalConfig.enabled && externalConfig.activeId) {
      pendingGlbDebounceRef.current = true;
    }
    refreshSaveStatus();

    // Best-effort synchronous localStorage mirror (IndexedDB is authoritative)
    saveStudioSessionToLocalSync(snapshot);

    window.clearTimeout(idbSaveTimerRef.current);
    idbSaveTimerRef.current = window.setTimeout(() => {
      pendingSessionDebounceRef.current = false;
      void trackIdbWrite(() => saveStudioSessionToIdb(snapshot)).catch(() => {});
    }, 60);

    const activePresetLocked = Boolean(
      activePresetId && presetsRef.current.find((p) => p.id === activePresetId)?.locked
    );

    // Keep per-GLB record config synced automatically for custom GLB hairs when active character is unlocked
    if (
      externalConfig.enabled &&
      externalConfig.activeId &&
      externalConfig.activeId !== BUNDLED_PERMANENT_CHARACTER.externalConfig.activeId &&
      !activePresetLocked
    ) {
      const activeId = externalConfig.activeId;
      window.clearTimeout(glbConfigSyncTimerRef.current);
      glbConfigSyncTimerRef.current = window.setTimeout(() => {
        pendingGlbDebounceRef.current = false;
        const rec = storedHairsRef.current.find((r) => r.id === activeId);
        if (!rec || rec.id === BUNDLED_PERMANENT_CHARACTER.externalConfig.activeId) {
          refreshSaveStatus();
          return;
        }
        const updatedRec: StoredGlbHairRecord = {
          ...rec,
          config: sanitizeExternalHairConfig({
            ...externalConfig,
            enabled: true,
            activeId: rec.id,
            fileName: rec.fileName,
          }),
          updatedAt: Date.now(),
        };
        storedHairsRef.current = storedHairsRef.current.map((r) =>
          r.id === rec.id ? updatedRec : r
        );
        void trackIdbWrite(() => saveStoredGlbHair(updatedRec)).catch(() => {});
      }, 180);
    }
  }, [
    sessionRestored,
    head,
    accessories,
    faceStyle,
    eyeConfig,
    gaze,
    autoBlink,
    expression,
    expressionIntensity,
    externalConfig,
    skinColor,
    outfitStyle,
    outfitFitting,
    outfitFittingMap,
    customOutfitFitMap,
    bodyProfile,
    characterType,
    bodyScale,
    motionMode,
    dockCollapsed,
    hairPanelOpen,
    customizerTab,
    editingImportedId,
    activePresetId,
    cameraPose,
    activeView,
    refreshSaveStatus,
    trackIdbWrite,
  ]);

  const commitSessionSnapshotNow = useCallback(
    (patch: Partial<StudioSessionSnapshot>) => {
      if (!canAutoSaveRef.current) return;
      window.clearTimeout(idbSaveTimerRef.current);
      pendingSessionDebounceRef.current = false;
      const liveCam = viewportRef.current?.getCameraPose();
      const base = latestSnapshotRef.current;
      const nextSnap: StudioSessionSnapshot = {
        ...base,
        ...patch,
        updatedAt: Date.now(),
        camera: patch.camera ?? {
          ...base.camera,
          pos: liveCam ? liveCam.pos : base.camera.pos,
          target: liveCam ? liveCam.target : base.camera.target,
        },
      };
      latestSnapshotRef.current = nextSnap;
      saveStudioSessionToLocalSync(nextSnap);
      void trackIdbWrite(() => saveStudioSessionToIdb(nextSnap)).catch(() => {});
    },
    [trackIdbWrite]
  );

  // Flush latest state synchronously on tab/preview switch, pagehide, beforeunload, or React unmount
  useEffect(() => {
    const flushNow = () => {
      if (!canAutoSaveRef.current) return;
      window.clearTimeout(idbSaveTimerRef.current);
      window.clearTimeout(glbConfigSyncTimerRef.current);
      pendingSessionDebounceRef.current = false;
      pendingGlbDebounceRef.current = false;

      const liveCam = viewportRef.current?.getCameraPose();
      const current = latestSnapshotRef.current;
      const flushed: StudioSessionSnapshot = {
        ...current,
        updatedAt: Date.now(),
        camera: {
          ...current.camera,
          pos: liveCam ? liveCam.pos : current.camera.pos,
          target: liveCam ? liveCam.target : current.camera.target,
        },
      };
      latestSnapshotRef.current = flushed;
      saveStudioSessionToLocalSync(flushed);
      void trackIdbWrite(() => flushStudioSessionToIdbSync(flushed)).catch(() => {});

      if (flushed.externalConfig.enabled && flushed.externalConfig.activeId) {
        flushActiveGlbRecordNow(flushed.externalConfig, true);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushNow();
      }
    };

    window.addEventListener('pagehide', flushNow);
    window.addEventListener('beforeunload', flushNow);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      flushNow();
      isMountedRef.current = false;
      window.clearTimeout(idbSaveTimerRef.current);
      window.clearTimeout(glbConfigSyncTimerRef.current);
      window.removeEventListener('pagehide', flushNow);
      window.removeEventListener('beforeunload', flushNow);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [flushActiveGlbRecordNow, trackIdbWrite]);

  const handleCameraChange = useCallback((az: number, dist: number) => {
    setAzimuthDeg(az);
    setDistance(dist);
  }, []);

  const handleCameraPoseChange = useCallback(
    (
      pos: [number, number, number],
      target: [number, number, number],
      isUserAdjustment?: boolean
    ) => {
      setCameraPose((prev) => {
        if (
          prev.pos[0] === pos[0] &&
          prev.pos[1] === pos[1] &&
          prev.pos[2] === pos[2] &&
          prev.target[0] === target[0] &&
          prev.target[1] === target[1] &&
          prev.target[2] === target[2]
        ) {
          return prev;
        }
        return { pos, target };
      });
      if (isUserAdjustment) {
        setActiveView(null);
      }
    },
    []
  );

  // Protect ANY locked character preset from accidental overwrite when editing preview
  const isPresetLockedById = useCallback((id: string | null) => {
    if (!id) return false;
    return Boolean(presetsRef.current.find((p) => p.id === id)?.locked);
  }, []);

  const detachIfLockedPreset = useCallback(() => {
    setActivePresetId((prev) => (isPresetLockedById(prev) ? null : prev));
  }, [isPresetLockedById]);

  const captureCompactThumbnail = useCallback(async (): Promise<string> => {
    const raw = viewportRef.current?.captureSnapshot();
    if (!raw) return '';
    return resizeDataUrlThumbnail(raw, 240);
  }, []);

  const handleHeadChange = (next: HeadConfig) => {
    setHead(next);
    detachIfLockedPreset();
    pushAppearance(next, accessories, externalConfig, externalAsset);
  };

  const handleSelectHeadPreset = (shape: HeadShapeId) => {
    const found = HEAD_SHAPE_PRESETS.find((p) => p.id === shape);
    if (!found) return;
    const nextHead = { ...found.config };
    setHead(nextHead);
    detachIfLockedPreset();
    pushAppearance(nextHead, accessories, externalConfig, externalAsset);
  };

  const handleUnequipExternalHair = () => {
    if (externalConfig.enabled && externalConfig.activeId) {
      flushActiveGlbRecordNow(externalConfig, false);
    }
    const nextExt: ExternalHairConfig = { ...DEFAULT_EXTERNAL_HAIR_CONFIG };
    setExternalAsset(null);
    setExternalConfig(nextExt);
    setEditingImportedId(null);
    const shouldDetach = isPresetLockedById(activePresetId);
    const nextActiveId = shouldDetach ? null : activePresetId;
    if (shouldDetach) setActivePresetId(null);
    pushAppearance(head, accessories, nextExt, null);
    commitSessionSnapshotNow({
      externalConfig: nextExt,
      editingImportedId: null,
      activePresetId: nextActiveId,
    });
  };

  const handleAccessoriesChange = (next: AccessoryConfig) => {
    setAccessories(next);
    detachIfLockedPreset();
    pushAppearance(head, next, externalConfig, externalAsset);
  };

  const handleExternalConfigChange = (next: ExternalHairConfig) => {
    const sanitized = sanitizeExternalHairConfig(next);
    setExternalConfig(sanitized);
    detachIfLockedPreset();
    if (
      sanitized.activeId &&
      sanitized.activeId !== BUNDLED_PERMANENT_CHARACTER.externalConfig.activeId
    ) {
      const updatedList = storedHairsRef.current.map((item) =>
        item.id === sanitized.activeId ? { ...item, config: sanitized } : item
      );
      storedHairsRef.current = updatedList;
      setStoredHairs(updatedList);
    }
    pushAppearance(head, accessories, sanitized, externalAsset);
  };

  const handleUploadExternalFile = async (file: File) => {
    if (externalConfig.enabled && externalConfig.activeId) {
      flushActiveGlbRecordNow(externalConfig, false);
    }
    setExternalLoading(true);
    setExternalError(null);
    try {
      const lower = file.name.toLowerCase();
      if (!lower.endsWith('.glb') && !lower.endsWith('.gltf')) {
        throw new Error('Format file harus .glb atau .gltf.');
      }
      const buffer = await file.arrayBuffer();
      const loaded = await loadExternalHairFromBuffer(buffer.slice(0), file.name);
      const id = `glb-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const autoCfg = createAutoFittedExternalConfig(
        {
          enabled: true,
          activeId: id,
          fileName: file.name,
        },
        loaded
      );
      const thumbnail = getExternalHairThumbnail(head, loaded, autoCfg);
      const now = Date.now();
      const record: StoredGlbHairRecord = {
        id,
        name: cleanGlbDisplayName(file.name),
        fileName: file.name,
        mimeType: file.type || 'model/gltf-binary',
        buffer,
        config: autoCfg,
        thumbnail,
        createdAt: now,
        updatedAt: now,
      };

      await trackIdbWrite(() => saveStoredGlbHair(record));
      assetCacheRef.current.set(id, loaded);

      // Persist GLB hair into 7-category Modular Library + Firestore + Dev Source
      const hairAssetId = makeSafeModularId('hair_glb', id);
      const hairModItem: ModularLibraryItem = {
        id,
        category: 'hair',
        name: record.name,
        subtitle: record.fileName,
        source: 'user',
        locked: false,
        schemaVersion: 1,
        createdAt: now,
        updatedAt: now,
        thumbnail: thumbnail || undefined,
        assetRefs: [hairAssetId],
        payload: {
          externalConfig: autoCfg,
          fileName: record.fileName,
          mimeType: record.mimeType,
          headBoneBinding: 'head',
          hairAssetId,
        },
      };
      const hairBin: ModularBinaryAsset = {
        assetId: hairAssetId,
        fileName: record.fileName,
        mimeType: record.mimeType,
        buffer: buffer.slice(0),
      };
      modularBinariesRef.current.set(hairAssetId, hairBin);
      setModularUserItems((prev) => [
        ...prev.filter((i) => !(i.category === 'hair' && i.id === id)),
        hairModItem,
      ]);
      void saveModularLibraryItemUnified(hairModItem, [hairBin], {
        persistToSource: true,
      }).catch(() => {});

      // Automatically disable all previous procedural hair & accessories (zero stacking)
      const clearedAcc: AccessoryConfig = { ...EMPTY_ACCESSORY_CONFIG };
      const nextStored = [...storedHairsRef.current, record];
      storedHairsRef.current = nextStored;
      setAccessories(clearedAcc);
      setStoredHairs(nextStored);
      setExternalAsset(loaded);
      setExternalConfig(autoCfg);
      setEditingImportedId(null);
      const shouldDetach = isPresetLockedById(activePresetId);
      const nextActiveId = shouldDetach ? null : activePresetId;
      if (shouldDetach) setActivePresetId(null);
      pushAppearance(head, clearedAcc, autoCfg, loaded);
      commitSessionSnapshotNow({
        accessories: clearedAcc,
        externalConfig: autoCfg,
        editingImportedId: null,
        activePresetId: nextActiveId,
      });
    } catch (err) {
      setExternalError(err instanceof Error ? err.message : 'Gagal memuat aset rambut 3D.');
    } finally {
      setExternalLoading(false);
    }
  };

  const handleSelectImportedHair = async (id: string) => {
    if (externalConfig.enabled && externalConfig.activeId && externalConfig.activeId !== id) {
      flushActiveGlbRecordNow(externalConfig, false);
    }
    const record = storedHairsRef.current.find((item) => item.id === id);
    if (!record) return;
    setExternalLoading(true);
    setExternalError(null);
    try {
      const loaded = await getOrLoadCachedAsset(record);
      const clearedAcc: AccessoryConfig = { ...EMPTY_ACCESSORY_CONFIG };
      const nextCfg = sanitizeExternalHairConfig({
        ...record.config,
        enabled: true,
        activeId: record.id,
        fileName: record.fileName,
      });
      setAccessories(clearedAcc);
      setExternalAsset(loaded);
      setExternalConfig(nextCfg);
      const shouldDetach = isPresetLockedById(activePresetId);
      const nextActiveId = shouldDetach ? null : activePresetId;
      if (shouldDetach) setActivePresetId(null);
      pushAppearance(head, clearedAcc, nextCfg, loaded);
      commitSessionSnapshotNow({
        accessories: clearedAcc,
        externalConfig: nextCfg,
        activePresetId: nextActiveId,
      });
    } catch (err) {
      setExternalError(err instanceof Error ? err.message : 'Gagal memuat rambut tersimpan.');
    } finally {
      setExternalLoading(false);
    }
  };

  const handleStartEditImportedHair = async (id: string) => {
    if (!externalConfig.enabled || externalConfig.activeId !== id) {
      await handleSelectImportedHair(id);
    }
    setEditingImportedId(id);
  };

  const handleAutoFitExternalHair = () => {
    if (!externalAsset || !externalConfig.activeId) return;
    const fitted = createAutoFittedExternalConfig(
      {
        enabled: true,
        activeId: externalConfig.activeId,
        fileName: externalConfig.fileName,
        materialMode: externalConfig.materialMode,
        color: externalConfig.color,
        roughness: externalConfig.roughness,
        metalness: externalConfig.metalness,
      },
      externalAsset
    );
    const prevValidation = validateExternalHairFit(externalAsset, externalConfig, head);
    const nextValidation = validateExternalHairFit(externalAsset, fitted, head);
    if (prevValidation.score > nextValidation.score && prevValidation.score >= 85) {
      setExternalError('Pengaturan rambut saat ini dipertahankan karena sudah lebih pas.');
      return;
    }
    setExternalError(null);
    detachIfLockedPreset();
    handleExternalConfigChange(fitted);
  };

  const handleResetExternalTransform = () => {
    if (!externalConfig.activeId) return;
    const resetCfg = createAutoFittedExternalConfig(
      {
        enabled: true,
        activeId: externalConfig.activeId,
        fileName: externalConfig.fileName,
        materialMode: externalConfig.materialMode,
        color: externalConfig.color,
        roughness: externalConfig.roughness,
        metalness: externalConfig.metalness,
      },
      externalAsset
    );
    detachIfLockedPreset();
    handleExternalConfigChange(resetCfg);
  };

  const handleSaveExternalSettings = async () => {
    const targetId = editingImportedId ?? externalConfig.activeId;
    if (!targetId) return;
    const existing = storedHairsRef.current.find((r) => r.id === targetId);
    if (!existing) return;

    try {
      const asset = await getOrLoadCachedAsset(existing);
      const nextCfg = sanitizeExternalHairConfig({
        ...externalConfig,
        enabled: true,
        activeId: targetId,
        fileName: existing.fileName,
      });
      const updatedThumb = getExternalHairThumbnail(head, asset, nextCfg);
      const updatedRecord: StoredGlbHairRecord = {
        ...existing,
        config: nextCfg,
        thumbnail: updatedThumb,
        updatedAt: Date.now(),
      };
      window.clearTimeout(glbConfigSyncTimerRef.current);
      pendingGlbDebounceRef.current = false;
      await trackIdbWrite(() => saveStoredGlbHair(updatedRecord));
      const updatedList = storedHairsRef.current.map((r) =>
        r.id === targetId ? updatedRecord : r
      );
      storedHairsRef.current = updatedList;
      setStoredHairs(updatedList);
      commitSessionSnapshotNow({ externalConfig: nextCfg });

      const hairAssetId = makeSafeModularId('hair_glb', updatedRecord.id);
      const hairBin: ModularBinaryAsset = {
        assetId: hairAssetId,
        fileName: updatedRecord.fileName,
        mimeType: updatedRecord.mimeType,
        buffer: updatedRecord.buffer.slice(0),
      };
      const modHair: ModularLibraryItem = {
        id: updatedRecord.id,
        category: 'hair',
        name: updatedRecord.name,
        subtitle: updatedRecord.fileName,
        source: updatedRecord.isBundled ? 'builtin' : 'user',
        locked: false,
        schemaVersion: 1,
        createdAt: updatedRecord.createdAt || Date.now(),
        updatedAt: updatedRecord.updatedAt,
        thumbnail: updatedThumb || undefined,
        assetRefs: [hairAssetId],
        payload: {
          externalConfig: nextCfg,
          fileName: updatedRecord.fileName,
          mimeType: updatedRecord.mimeType,
          headBoneBinding: 'head',
          hairAssetId,
        },
      };
      modularBinariesRef.current.set(hairAssetId, hairBin);
      await saveModularLibraryItemUnified(modHair, [hairBin], {
        persistToSource: true,
      });

      setImportedSavedNotice(true);
      window.setTimeout(() => setImportedSavedNotice(false), 1600);
    } catch (err) {
      setExternalError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan rambut.');
    }
  };

  const handleRenameImportedHair = async (id: string, nextName: string) => {
    const existing = storedHairsRef.current.find((r) => r.id === id);
    if (!existing) return;
    const updatedRecord: StoredGlbHairRecord = {
      ...existing,
      name: nextName,
      updatedAt: Date.now(),
    };
    try {
      await trackIdbWrite(() => saveStoredGlbHair(updatedRecord));
      const updatedList = storedHairsRef.current.map((r) => (r.id === id ? updatedRecord : r));
      storedHairsRef.current = updatedList;
      setStoredHairs(updatedList);
    } catch (err) {
      setExternalError(err instanceof Error ? err.message : 'Gagal mengganti nama rambut.');
    }
  };

  const handleDeleteImportedHair = async (id: string) => {
    const usedByLocked = presetsRef.current.find(
      (p) =>
        p.locked &&
        (p.externalConfig?.activeId === id ||
          p.lastLockedSnapshot?.externalConfig?.activeId === id ||
          p.lastLockedSnapshot?.hairAssetMeta?.id === id)
    );
    if (usedByLocked) {
      setExternalError(
        `Rambut tidak dapat dihapus karena sedang digunakan oleh karakter terkunci "${usedByLocked.name}".`
      );
      return;
    }
    const modMatch = modularUserItemsRef.current.find(
      (i) => i.category === 'hair' && i.id === id
    );
    if (modMatch?.locked) {
      setExternalError(`Rambut "${modMatch.name}" sedang dikunci.`);
      return;
    }

    if (externalConfig.activeId === id) {
      window.clearTimeout(glbConfigSyncTimerRef.current);
      pendingGlbDebounceRef.current = false;
    }
    try {
      await trackIdbWrite(() => deleteStoredGlbHair(id));
    } catch (err) {
      setExternalError(err instanceof Error ? err.message : 'Gagal menghapus rambut dari penyimpanan.');
      return;
    }

    if (modMatch && !modMatch.locked) {
      setModularUserItems((prev) =>
        prev.filter((i) => !(i.category === 'hair' && i.id === id))
      );
      void deleteModularLibraryItemUnified(modMatch).catch(() => {});
    }

    const cached = assetCacheRef.current.get(id);
    if (cached) {
      cached.dispose();
      assetCacheRef.current.delete(id);
    }

    const nextStored = storedHairsRef.current.filter((r) => r.id !== id);
    storedHairsRef.current = nextStored;
    setStoredHairs(nextStored);
    const nextEditId = editingImportedId === id ? null : editingImportedId;
    if (editingImportedId === id) {
      setEditingImportedId(null);
    }
    if (externalConfig.activeId === id) {
      const nextCfg: ExternalHairConfig = { ...DEFAULT_EXTERNAL_HAIR_CONFIG };
      setExternalAsset(null);
      setExternalConfig(nextCfg);
      pushAppearance(head, accessories, nextCfg, null);
      commitSessionSnapshotNow({
        externalConfig: nextCfg,
        editingImportedId: nextEditId,
      });
    }
  };

  const handleFaceStyleChange = (next: FaceStyleId) => {
    setFaceStyle(next);
    detachIfLockedPreset();
    viewportRef.current?.setFaceConfig(next, eyeConfig);
  };

  const handleEyeConfigChange = (next: EyeCustomConfig) => {
    setEyeConfig(next);
    detachIfLockedPreset();
    viewportRef.current?.setFaceConfig(faceStyle, next);
  };

  const handleResetEyeConfig = () => {
    const next = { ...DEFAULT_EYE_CUSTOM_CONFIG };
    setEyeConfig(next);
    setGaze({ x: 0, y: 0 });
    detachIfLockedPreset();
    viewportRef.current?.setFaceConfig(faceStyle, next);
    viewportRef.current?.setGaze(0, 0);
  };

  const handleGazeChange = (gx: number, gy: number) => {
    setGaze({ x: gx, y: gy });
    viewportRef.current?.setGaze(gx, gy);
  };

  const handleTriggerBlink = () => {
    viewportRef.current?.triggerBlink();
  };

  const handleToggleAutoBlink = () => {
    const next = !autoBlink;
    setAutoBlink(next);
    viewportRef.current?.setAutoBlink(next);
  };

  const handleBodyProfileChange = (next: BodyProfileId) => {
    const safeNext = sanitizeBodyProfile(next);
    setBodyProfile(safeNext);
    detachIfLockedPreset();
    viewportRef.current?.setBodyProfile(safeNext);
    const activeCustomFit = isCustomClothingId(outfitStyle)
      ? customOutfitFitMapRef.current[outfitStyle]
      : undefined;
    viewportRef.current?.setOutfit(
      outfitStyle,
      outfitFitting,
      safeNext,
      isCustomClothingId(outfitStyle)
        ? { asset: externalClothingAssetRef.current, fit: activeCustomFit }
        : null
    );
  };

  const handleCharacterTypeChange = (type: CharacterTypeId, applyTypeDefaults = true) => {
    const safeType = sanitizeCharacterType(type);
    const spec = CHARACTER_TYPE_SPECS[safeType];
    setCharacterType(safeType);
    detachIfLockedPreset();
    if (applyTypeDefaults) {
      const nextBody = spec.defaultBodyProfile;
      const nextScale = { ...spec.defaultBodyScale };
      setBodyProfile(nextBody);
      setBodyScale(nextScale);
      viewportRef.current?.setBodyProfile(nextBody);
      viewportRef.current?.setBodyScale(nextScale);
      const activeCustomFit = isCustomClothingId(outfitStyle)
        ? customOutfitFitMapRef.current[outfitStyle]
        : undefined;
      viewportRef.current?.setOutfit(
        outfitStyle,
        outfitFitting,
        nextBody,
        isCustomClothingId(outfitStyle)
          ? { asset: externalClothingAssetRef.current, fit: activeCustomFit }
          : null
      );
    }
  };

  const handleBodyScaleChange = (next: BodyScaleVec) => {
    const safeScale = sanitizeBodyScale(next);
    setBodyScale(safeScale);
    detachIfLockedPreset();
    viewportRef.current?.setBodyScale(safeScale);
  };

  const handleResetBodyScaleToTypeDefault = () => {
    const spec = CHARACTER_TYPE_SPECS[characterType];
    const nextScale = { ...spec.defaultBodyScale };
    setBodyScale(nextScale);
    detachIfLockedPreset();
    viewportRef.current?.setBodyScale(nextScale);
  };

  const handleSkinColorChange = (hex: string) => {
    const safeHex = sanitizeSkinColor(hex, '#f4cab1');
    setSkinColor(safeHex);
    detachIfLockedPreset();
    viewportRef.current?.setSkinColor(safeHex);
  };

  const handleUploadClothingFile = async (file: File) => {
    setClothingLoading(true);
    setClothingError(null);
    setClothingNotice(null);
    try {
      const lower = file.name.toLowerCase();
      if (!lower.endsWith('.glb') && !lower.endsWith('.gltf')) {
        throw new Error('Format file pakaian harus .glb atau .gltf.');
      }
      const buffer = await file.arrayBuffer();
      const loaded = await loadExternalClothingFromBuffer(buffer.slice(0), file.name);
      const now = Date.now();
      const displayName = cleanGlbDisplayName(file.name);
      const id = makeSafeModularId('custom_clothing', `custom_clothing_${now}_${displayName}`);
      const finalId = isCustomClothingId(id) ? id : `custom_clothing_${id}`;
      const clothAssetId = makeSafeModularId('cloth_glb', finalId);
      const previewFit = computeSmartAutoClothingFit(loaded, bodyProfile);
      const thumbnail = getExternalClothingThumbnail(loaded, bodyProfile, previewFit);

      // Save unmodified original asset to Clothing Library WITHOUT auto-equipping
      clothingAssetCacheRef.current.set(finalId, loaded);
      const bin: ModularBinaryAsset = {
        assetId: clothAssetId,
        fileName: file.name,
        mimeType: file.type || 'model/gltf-binary',
        buffer: buffer.slice(0),
      };
      modularBinariesRef.current.set(clothAssetId, bin);

      const modItem: ModularLibraryItem = {
        id: finalId,
        category: 'clothing',
        name: displayName,
        subtitle: file.name,
        source: 'user',
        locked: false,
        schemaVersion: 1,
        createdAt: now,
        updatedAt: now,
        thumbnail: thumbnail || undefined,
        assetRefs: [clothAssetId],
        payload: {
          outfitStyle: finalId,
          outfitFitting: { ...DEFAULT_OUTFIT_FITTING },
          fileName: file.name,
          mimeType: bin.mimeType,
          clothingAssetId: clothAssetId,
          garmentScope: loaded.analysis.detectedScope as ClothingGarmentScope,
        },
      };

      const res = await saveModularLibraryItemUnified(modItem, [bin], {
        persistToSource: true,
      });
      const nextModList = [
        ...modularUserItemsRef.current.filter(
          (i) => !(i.category === 'clothing' && i.id === res.item.id)
        ),
        res.item,
      ];
      modularUserItemsRef.current = nextModList;
      setModularUserItems(nextModList);
      setClothingNotice(
        `Pakaian "${displayName}" disimpan ke Library (belum dipasang). Klik "Pasang Outfit" untuk Smart Auto-Fit pertama kali.`
      );
      window.setTimeout(() => setClothingNotice(null), 4000);
    } catch (err) {
      setClothingError(err instanceof Error ? err.message : 'Gagal mengimpor file pakaian 3D.');
    } finally {
      setClothingLoading(false);
    }
  };

  const handleOutfitStyleChange = async (next: OutfitId) => {
    const safeId = sanitizeOutfitId(next);
    setClothingError(null);
    detachIfLockedPreset();

    if (!isCustomClothingId(safeId)) {
      const nextFit = sanitizeOutfitFitting(
        outfitFittingMapRef.current[safeId] ?? outfitFitting
      );
      setOutfitStyle(safeId);
      setOutfitFitting(nextFit);
      setExternalClothingAsset(null);
      viewportRef.current?.setOutfit(safeId, nextFit, bodyProfile, null);
      return;
    }

    setClothingLoading(true);
    try {
      const loaded = await resolveOrLoadClothingAsset(safeId);
      if (!loaded) {
        throw new Error('Model pakaian 3D impor tidak ditemukan di penyimpanan.');
      }
      // Run Smart Auto Outfit Fit ONLY on first equip onto this character
      const existingFit = customOutfitFitMapRef.current[safeId];
      const resolvedCustomFit = existingFit
        ? sanitizeCustomClothingFit(existingFit)
        : computeSmartAutoClothingFit(loaded, bodyProfile);

      if (!existingFit) {
        const nextCustomMap = {
          ...customOutfitFitMapRef.current,
          [safeId]: resolvedCustomFit,
        };
        customOutfitFitMapRef.current = nextCustomMap;
        setCustomOutfitFitMap(nextCustomMap);
        setClothingNotice(
          `Smart Auto-Fit dijalankan untuk "${cleanGlbDisplayName(loaded.fileName)}" pada karakter ini.`
        );
        window.setTimeout(() => setClothingNotice(null), 3200);
      }

      setOutfitStyle(safeId);
      setExternalClothingAsset(loaded);
      viewportRef.current?.setOutfit(safeId, outfitFitting, bodyProfile, {
        asset: loaded,
        fit: resolvedCustomFit,
      });
    } catch (err) {
      setClothingError(err instanceof Error ? err.message : 'Gagal memasang pakaian impor 3D.');
    } finally {
      setClothingLoading(false);
    }
  };

  const handleOutfitFittingChange = (next: OutfitFittingConfig) => {
    const safeFit = sanitizeOutfitFitting(next);
    setOutfitFitting(safeFit);
    setOutfitFittingMap((prev) => ({
      ...prev,
      [outfitStyle]: safeFit,
    }));
    detachIfLockedPreset();
    if (outfitStyle === 'vintage_plaid_streetwear') {
      viewportRef.current?.setOutfit(outfitStyle, safeFit, bodyProfile);
    }
  };

  const handleResetOutfitFitting = () => {
    const resetFit = { ...DEFAULT_OUTFIT_FITTING };
    setOutfitFitting(resetFit);
    setOutfitFittingMap((prev) => ({
      ...prev,
      [outfitStyle]: resetFit,
    }));
    detachIfLockedPreset();
    if (outfitStyle === 'vintage_plaid_streetwear') {
      viewportRef.current?.setOutfit(outfitStyle, resetFit, bodyProfile);
    }
  };

  const handleCustomClothingFitChange = (next: CustomClothingFitConfig) => {
    if (!isCustomClothingId(outfitStyle)) return;
    const safeFit = sanitizeCustomClothingFit(next);
    const nextMap = {
      ...customOutfitFitMapRef.current,
      [outfitStyle]: safeFit,
    };
    customOutfitFitMapRef.current = nextMap;
    setCustomOutfitFitMap(nextMap);
    detachIfLockedPreset();
    if (externalClothingAssetRef.current) {
      viewportRef.current?.setOutfit(outfitStyle, outfitFitting, bodyProfile, {
        asset: externalClothingAssetRef.current,
        fit: safeFit,
      });
    }
  };

  const handleReAutoFitCustomClothing = () => {
    if (!isCustomClothingId(outfitStyle) || !externalClothingAssetRef.current) return;
    const fitted = computeSmartAutoClothingFit(externalClothingAssetRef.current, bodyProfile);
    handleCustomClothingFitChange(fitted);
    setClothingNotice('Smart Auto-Fit dijalankan ulang sesuai proporsi tubuh aktif.');
    window.setTimeout(() => setClothingNotice(null), 2600);
  };

  const handleResetCustomClothingFit = () => {
    if (!isCustomClothingId(outfitStyle)) return;
    handleCustomClothingFitChange({ ...DEFAULT_CUSTOM_CLOTHING_FIT });
  };

  const buildCurrentLiveSnapshot = useCallback(
    (overrides?: Partial<StudioSessionSnapshot>): StudioSessionSnapshot => {
      const liveCam = viewportRef.current?.getCameraPose();
      return {
        ...latestSnapshotRef.current,
        updatedAt: Date.now(),
        head,
        accessories,
        faceStyle,
        eyeConfig,
        gaze,
        autoBlink,
        expression,
        expressionIntensity,
        externalConfig,
        skinColor,
        outfitStyle,
        outfitFitting,
        outfitFittingMap,
        customOutfitFitMap,
        bodyProfile,
        characterType,
        bodyScale,
        motionMode,
        outlineOn: false,
        showReference: false,
        camera: {
          pos: liveCam ? liveCam.pos : cameraPose.pos,
          target: liveCam ? liveCam.target : cameraPose.target,
          activeView,
        },
        ...overrides,
      };
    },
    [
      accessories,
      activeView,
      autoBlink,
      bodyProfile,
      bodyScale,
      cameraPose.pos,
      cameraPose.target,
      characterType,
      customOutfitFitMap,
      expression,
      expressionIntensity,
      externalConfig,
      eyeConfig,
      faceStyle,
      gaze,
      head,
      motionMode,
      outfitFitting,
      outfitFittingMap,
      outfitStyle,
      skinColor,
    ]
  );

  const findActiveGlbRecord = useCallback(
    (cfg: ExternalHairConfig): StoredGlbHairRecord | null => {
      if (!cfg.enabled || !cfg.activeId) return null;
      return (
        storedHairsRef.current.find((r) => r.id === cfg.activeId) ??
        bundledRecordsRef.current.find((r) => r.id === cfg.activeId) ??
        null
      );
    },
    []
  );

  const syncPresetToUnifiedLibrary = useCallback(
    async (preset: CharacterPreset, persistToSource = true) => {
      const modItem = characterPresetToModularItem(preset);
      const bins: ModularBinaryAsset[] = [];
      if (preset.glbRecord && preset.glbRecord.buffer.byteLength > 0 && modItem.assetRefs?.[0]) {
        const bin: ModularBinaryAsset = {
          assetId: modItem.assetRefs[0],
          fileName: preset.glbRecord.fileName,
          mimeType: preset.glbRecord.mimeType || 'model/gltf-binary',
          buffer: preset.glbRecord.buffer.slice(0),
        };
        bins.push(bin);
        modularBinariesRef.current.set(bin.assetId, bin);
      }
      return saveModularLibraryItemUnified(modItem, bins, {
        persistToSource,
      });
    },
    []
  );

  const commitPresetsState = useCallback(
    async (next: CharacterPreset[]) => {
      presetsRef.current = next;
      setPresets(next);
      persistCustomPresetsLocal(next);
      await trackIdbWrite(() => saveCustomPresetsToIdb(next));
    },
    [trackIdbWrite]
  );

  const handleSaveIndependentMaleCharacter = async () => {
    setProfileTransferError(null);
    try {
      const existingActive = activePresetId
        ? presetsRef.current.find((p) => p.id === activePresetId && !p.locked)
        : null;

      if (existingActive) {
        await handleSaveActiveCharacter();
        setIndependentSavedNotice(true);
        window.setTimeout(() => setIndependentSavedNotice(false), 1800);
        return;
      }

      if (externalConfig.enabled && externalConfig.activeId) {
        flushActiveGlbRecordNow(externalConfig, false);
      }
      const resolvedType = inferCharacterType(characterType, bodyProfile);
      const snap = buildCurrentLiveSnapshot({ characterType: resolvedType });
      const activeRec = findActiveGlbRecord(snap.externalConfig);
      const thumb = await captureCompactThumbnail();
      const newId = generateUniqueCharacterId(presetsRef.current);
      const newPreset = buildPresetFromSnapshot(
        newId,
        CHARACTER_TYPE_SPECS[resolvedType].label,
        false,
        snap,
        activeRec,
        {
          characterType: resolvedType,
          thumbnail: thumb,
        }
      );

      const next = [...presetsRef.current, newPreset];
      await commitPresetsState(next);
      await syncPresetToUnifiedLibrary(newPreset, true).catch(() => {});
      lastSelectedPresetIdRef.current = newId;
      setActivePresetId(newId);
      commitSessionSnapshotNow({
        characterType: resolvedType,
        activePresetId: newId,
      });
      setIndependentSavedNotice(true);
      window.setTimeout(() => setIndependentSavedNotice(false), 1800);
    } catch (err) {
      setProfileTransferError(
        err instanceof Error ? err.message : 'Gagal menyimpan karakter independen ke penyimpanan.'
      );
    }
  };

  const applyPresetAppearance = useCallback(
    async (preset: CharacterPreset) => {
      const reqSeq = ++applyRequestSeqRef.current;
      lastSelectedPresetIdRef.current = preset.id;
      if (externalConfig.enabled && externalConfig.activeId) {
        flushActiveGlbRecordNow(externalConfig, false);
      }
      const cloned = clonePresetData(preset);

      let nextExt: ExternalHairConfig = { ...DEFAULT_EXTERNAL_HAIR_CONFIG };
      let nextAsset: LoadedExternalHairAsset | null = null;
      const nextAcc: AccessoryConfig = cloned.accessories;

      const isLumiPreset = preset.id === STANDARD_MAIN_PRESET_ID;
      const effectiveExtCfg =
        isLumiPreset && (!cloned.externalConfig?.enabled || !cloned.externalConfig?.activeId)
          ? BUNDLED_PERMANENT_CHARACTER.externalConfig
          : cloned.externalConfig;

      if (effectiveExtCfg?.enabled && effectiveExtCfg.activeId) {
        const targetId = effectiveExtCfg.activeId;
        let rec =
          isLumiPreset
            ? bundledRecordsRef.current.find((r) => r.id === targetId) ??
              (cloned.glbRecord && cloned.glbRecord.id === targetId ? cloned.glbRecord : null) ??
              storedHairsRef.current.find((r) => r.id === targetId) ??
              null
            : storedHairsRef.current.find((r) => r.id === targetId) ??
              (cloned.glbRecord && cloned.glbRecord.id === targetId ? cloned.glbRecord : null) ??
              bundledRecordsRef.current.find((r) => r.id === targetId) ??
              null;
        if (!rec) {
          if (isLumiPreset || targetId === LUMI_DEFAULT_HAIR_ASSET.id) {
            rec = await ensureLumiGlbRecord(storedHairsRef.current);
            if (reqSeq !== applyRequestSeqRef.current) return;
            if (rec) {
              bundledRecordsRef.current = [
                ...bundledRecordsRef.current.filter((r) => r.id !== rec!.id),
                rec,
              ];
            }
          } else {
            const bundled = await loadBundledGlbHairRecords();
            if (reqSeq !== applyRequestSeqRef.current) return;
            if (bundled.records.length > 0) {
              bundledRecordsRef.current = bundled.records;
              rec = bundled.records.find((r) => r.id === targetId) ?? null;
            }
            const portableAssetUrl =
              preset.glbAssetUrl ?? preset.lastLockedSnapshot?.hairAssetMeta?.assetUrl ?? null;
            if (!rec && portableAssetUrl && !portableAssetUrl.startsWith('blob:')) {
              try {
                const glbRes = await fetch(portableAssetUrl, { cache: 'no-store' });
                if (reqSeq !== applyRequestSeqRef.current) return;
                if (glbRes.ok) {
                  const buf = await glbRes.arrayBuffer();
                  if (reqSeq !== applyRequestSeqRef.current) return;
                  if (buf.byteLength > 0) {
                    const fileName = effectiveExtCfg.fileName || 'hair.glb';
                    rec = {
                      id: targetId,
                      name: cleanGlbDisplayName(fileName),
                      fileName,
                      mimeType: 'model/gltf-binary',
                      buffer: buf,
                      config: effectiveExtCfg,
                      thumbnail: '',
                      createdAt: preset.createdAt ?? Date.now(),
                      updatedAt: preset.updatedAt ?? Date.now(),
                    };
                  }
                }
              } catch {
                // ignore optional remote asset fetch failure
              }
            }
          }
        }
        if (rec && !storedHairsRef.current.some((r) => r.id === rec!.id)) {
          const nextStored = [...storedHairsRef.current, rec];
          storedHairsRef.current = nextStored;
          setStoredHairs(nextStored);
          void trackIdbWrite(() => saveStoredGlbHair(rec!)).catch(() => {});
        }
        if (rec) {
          try {
            nextAsset = await getOrLoadCachedAsset(rec);
            if (reqSeq !== applyRequestSeqRef.current) return;
            nextExt = sanitizeExternalHairConfig({
              ...effectiveExtCfg,
              enabled: true,
              activeId: rec.id,
              fileName: rec.fileName,
            });
            if (!rec.thumbnail) {
              const thumb = getExternalHairThumbnail(cloned.head, nextAsset, nextExt);
              if (thumb) {
                const updatedRec: StoredGlbHairRecord = { ...rec, thumbnail: thumb };
                const updatedList = storedHairsRef.current.map((r) =>
                  r.id === updatedRec.id ? updatedRec : r
                );
                storedHairsRef.current = updatedList;
                setStoredHairs(updatedList);
              }
            }
          } catch {
            nextAsset = null;
            nextExt = isLumiPreset ? effectiveExtCfg : { ...DEFAULT_EXTERNAL_HAIR_CONFIG };
          }
        } else if (isLumiPreset) {
          nextExt = effectiveExtCfg;
        }
      }
      if (reqSeq !== applyRequestSeqRef.current) return;

      const nextOutfitId = sanitizeOutfitId(cloned.outfitStyle);
      let nextClothingAsset: LoadedExternalClothingAsset | null = null;
      if (isCustomClothingId(nextOutfitId)) {
        try {
          nextClothingAsset = await resolveOrLoadClothingAsset(nextOutfitId);
        } catch {
          nextClothingAsset = null;
        }
        if (reqSeq !== applyRequestSeqRef.current) return;
      }

      const nextCustomFit = isCustomClothingId(nextOutfitId)
        ? cloned.customOutfitFitMap[nextOutfitId]
          ? sanitizeCustomClothingFit(cloned.customOutfitFitMap[nextOutfitId])
          : nextClothingAsset && !preset.locked
          ? computeSmartAutoClothingFit(nextClothingAsset, cloned.bodyProfile)
          : sanitizeCustomClothingFit(DEFAULT_CUSTOM_CLOTHING_FIT)
        : undefined;
      const resolvedCustomMap =
        isCustomClothingId(nextOutfitId) &&
        nextCustomFit &&
        !preset.locked &&
        !cloned.customOutfitFitMap[nextOutfitId]
          ? { ...cloned.customOutfitFitMap, [nextOutfitId]: nextCustomFit }
          : cloned.customOutfitFitMap;

      setHead(cloned.head);
      setAccessories(nextAcc);
      setFaceStyle(cloned.faceStyle);
      setEyeConfig(cloned.eyeConfig);
      setGaze(cloned.gaze);
      setAutoBlink(cloned.autoBlink);
      setExpression(cloned.expression);
      setExpressionIntensity(cloned.expressionIntensity);
      setSkinColor(cloned.skinColor);
      setOutfitStyle(nextOutfitId);
      setOutfitFitting(sanitizeOutfitFitting(cloned.outfitFittingMap[nextOutfitId] ?? cloned.outfitFitting));
      setOutfitFittingMap(cloned.outfitFittingMap);
      setCustomOutfitFitMap(resolvedCustomMap);
      setExternalClothingAsset(nextClothingAsset);
      setBodyProfile(cloned.bodyProfile);
      setCharacterType(cloned.characterType);
      setBodyScale(cloned.bodyScale);
      setExternalAsset(nextAsset);
      setExternalConfig(nextExt);
      setMotionMode(cloned.motionMode);
      setActiveView(cloned.camera.activeView);
      setCameraPose({
        pos: [...cloned.camera.pos],
        target: [...cloned.camera.target],
      });
      const camHud = computeCameraHudMetrics(cloned.camera.pos, cloned.camera.target);
      setAzimuthDeg(camHud.azimuthDeg);
      setDistance(camHud.distance);
      setEditingImportedId(null);
      setActivePresetId(preset.id);

      pushAppearance(cloned.head, nextAcc, nextExt, nextAsset);
      viewportRef.current?.setBodyProfile(cloned.bodyProfile);
      viewportRef.current?.setBodyScale(cloned.bodyScale);
      viewportRef.current?.setSkinColor(cloned.skinColor);
      viewportRef.current?.setOutfit(
        nextOutfitId,
        sanitizeOutfitFitting(cloned.outfitFittingMap[nextOutfitId] ?? cloned.outfitFitting),
        cloned.bodyProfile,
        isCustomClothingId(nextOutfitId)
          ? { asset: nextClothingAsset, fit: nextCustomFit }
          : null
      );
      viewportRef.current?.setFaceConfig(cloned.faceStyle, cloned.eyeConfig);
      viewportRef.current?.setGaze(cloned.gaze.x, cloned.gaze.y);
      viewportRef.current?.setAutoBlink(cloned.autoBlink);
      viewportRef.current?.setExpressionPreset(cloned.expression, cloned.expressionIntensity);
      viewportRef.current?.setMotionMode(cloned.motionMode);
      viewportRef.current?.setCameraPose(cloned.camera.pos, cloned.camera.target);

      commitSessionSnapshotNow({
        head: cloned.head,
        accessories: nextAcc,
        faceStyle: cloned.faceStyle,
        eyeConfig: cloned.eyeConfig,
        gaze: cloned.gaze,
        autoBlink: cloned.autoBlink,
        expression: cloned.expression,
        expressionIntensity: cloned.expressionIntensity,
        skinColor: cloned.skinColor,
        outfitStyle: nextOutfitId,
        outfitFitting: sanitizeOutfitFitting(cloned.outfitFittingMap[nextOutfitId] ?? cloned.outfitFitting),
        outfitFittingMap: cloned.outfitFittingMap,
        customOutfitFitMap: resolvedCustomMap,
        bodyProfile: cloned.bodyProfile,
        characterType: cloned.characterType,
        bodyScale: cloned.bodyScale,
        externalConfig: nextExt,
        motionMode: cloned.motionMode,
        outlineOn: false,
        showReference: false,
        camera: {
          pos: [...cloned.camera.pos],
          target: [...cloned.camera.target],
          activeView: cloned.camera.activeView,
        },
        editingImportedId: null,
        activePresetId: preset.id,
      });

      // Auto-capture live thumbnail ONLY if unlocked & doesn't have one yet
      if (!preset.thumbnail && !preset.locked) {
        window.clearTimeout(thumbCaptureTimerRef.current);
        thumbCaptureTimerRef.current = window.setTimeout(() => {
          if (reqSeq !== applyRequestSeqRef.current) return;
          void captureCompactThumbnail().then((thumb) => {
            if (!thumb || !isMountedRef.current || reqSeq !== applyRequestSeqRef.current) return;
            setPresets((prev) => {
              const updated = prev.map((p) =>
                p.id === preset.id && !p.thumbnail && !p.locked
                  ? { ...p, thumbnail: thumb }
                  : p
              );
              presetsRef.current = updated;
              persistCustomPresetsLocal(updated);
              void saveCustomPresetsToIdb(updated).catch(() => {});
              if (preset.id === STANDARD_MAIN_PRESET_ID) {
                const updatedStd = updated.find((p) => p.id === STANDARD_MAIN_PRESET_ID);
                if (updatedStd && !updatedStd.locked) {
                  void saveStandardMainPresetToStorage(updatedStd).catch(() => {});
                }
              }
              return updated;
            });
          });
        }, 220);
      }
    },
    [
      captureCompactThumbnail,
      commitSessionSnapshotNow,
      externalConfig,
      flushActiveGlbRecordNow,
      getOrLoadCachedAsset,
      pushAppearance,
      resolveOrLoadClothingAsset,
      trackIdbWrite,
    ]
  );

  const handleResetAll = async () => {
    setProfileTransferError(null);
    const targetId =
      activePresetId ?? lastSelectedPresetIdRef.current ?? STANDARD_MAIN_PRESET_ID;
    const targetPreset =
      presetsRef.current.find((p) => p.id === targetId) ??
      presetsRef.current.find((p) => p.id === STANDARD_MAIN_PRESET_ID) ??
      DEFAULT_STANDARD_PRESET;

    if (targetPreset.lastLockedSnapshot) {
      const snap = targetPreset.lastLockedSnapshot;
      const snapHairId =
        snap.externalConfig.enabled && snap.externalConfig.activeId
          ? snap.externalConfig.activeId
          : null;
      let resolvedGlb: StoredGlbHairRecord | null = null;
      if (snapHairId) {
        resolvedGlb =
          (targetPreset.glbRecord && targetPreset.glbRecord.id === snapHairId
            ? targetPreset.glbRecord
            : null) ??
          storedHairsRef.current.find((r) => r.id === snapHairId) ??
          bundledRecordsRef.current.find((r) => r.id === snapHairId) ??
          null;
        if (!resolvedGlb && snapHairId === LUMI_DEFAULT_HAIR_ASSET.id) {
          resolvedGlb = await ensureLumiGlbRecord(storedHairsRef.current);
        }
        const metaUrl = snap.hairAssetMeta?.assetUrl ?? targetPreset.glbAssetUrl ?? null;
        if (!resolvedGlb && metaUrl && !metaUrl.startsWith('blob:')) {
          try {
            const res = await fetch(metaUrl, { cache: 'no-store' });
            if (res.ok) {
              const buf = await res.arrayBuffer();
              if (buf.byteLength > 0) {
                resolvedGlb = {
                  id: snapHairId,
                  name:
                    snap.hairAssetMeta?.name ||
                    cleanGlbDisplayName(snap.externalConfig.fileName || 'hair.glb'),
                  fileName:
                    snap.hairAssetMeta?.fileName || snap.externalConfig.fileName || 'hair.glb',
                  mimeType: snap.hairAssetMeta?.mimeType || 'model/gltf-binary',
                  buffer: buf,
                  config: snap.externalConfig,
                  thumbnail: '',
                  createdAt: snap.lockedAt,
                  updatedAt: snap.lockedAt,
                };
              }
            }
          } catch {
            // fallback to existing cached config
          }
        }
      }
      const restoredPreset = lockedSnapshotToPreset(targetPreset, snap, resolvedGlb);
      const nextList = presetsRef.current.map((p) =>
        p.id === restoredPreset.id ? restoredPreset : p
      );
      await commitPresetsState(nextList).catch(() => {});
      if (restoredPreset.id === STANDARD_MAIN_PRESET_ID) {
        await saveStandardMainPresetToStorage(restoredPreset).catch(() => {});
      }
      await applyPresetAppearance(restoredPreset);
      setProfileTransferNotice(
        `Karakter "${restoredPreset.name}" dikembalikan ke hasil edit terakhir yang berhasil dikunci.`
      );
      window.setTimeout(() => setProfileTransferNotice(null), 2800);
      return;
    }

    if (targetPreset.id === STANDARD_MAIN_PRESET_ID) {
      await applyPresetAppearance(DEFAULT_STANDARD_PRESET);
      return;
    }

    await applyPresetAppearance(targetPreset);
    setProfileTransferNotice(
      `Karakter "${targetPreset.name}" dikembalikan ke kondisi tersimpan terakhir.`
    );
    window.setTimeout(() => setProfileTransferNotice(null), 2600);
  };

  const handleExportActiveCharacterZip = async () => {
    if (exportingPackage) return;
    setExportingPackage(true);
    setProfileTransferError(null);
    try {
      if (externalConfig.enabled && externalConfig.activeId) {
        flushActiveGlbRecordNow(externalConfig, false);
      }
      const activePreset = activePresetId
        ? presetsRef.current.find((p) => p.id === activePresetId) ?? null
        : null;
      const snap = buildCurrentLiveSnapshot();
      let activeRec = findActiveGlbRecord(snap.externalConfig);
      if (
        !activeRec &&
        (activePreset?.id === STANDARD_MAIN_PRESET_ID ||
          snap.externalConfig.activeId === LUMI_DEFAULT_HAIR_ASSET.id)
      ) {
        activeRec = await ensureLumiGlbRecord(storedHairsRef.current);
      }
      const thumb = (await captureCompactThumbnail()) || activePreset?.thumbnail || '';
      const resolvedId = activePreset?.id ?? generateUniqueCharacterId(presetsRef.current);
      const resolvedName =
        activePreset?.name?.trim() || CHARACTER_TYPE_SPECS[characterType].label;
      const tempPreset = buildPresetFromSnapshot(
        resolvedId,
        resolvedName,
        activePreset?.id === STANDARD_MAIN_PRESET_ID,
        snap,
        activeRec,
        {
          characterType,
          thumbnail: thumb,
          isPermanentSource: activePreset?.isPermanentSource,
          createdAt: activePreset?.createdAt,
        }
      );
      const { blob, fileName } = await buildCharacterPackageZip(tempPreset, activeRec, thumb);
      triggerFileDownload(blob, fileName);
      setProfileTransferNotice(
        `Character Package "${tempPreset.name}" (.zip) lengkap aset 3D berhasil diekspor.`
      );
      window.setTimeout(() => setProfileTransferNotice(null), 3200);
    } catch (err) {
      setProfileTransferError(
        err instanceof Error ? err.message : 'Gagal membuat paket ZIP karakter.'
      );
    } finally {
      setExportingPackage(false);
    }
  };

  const handleExportCharacterZip = async (preset: CharacterPreset) => {
    if (exportingPackage) return;
    setExportingPackage(true);
    setProfileTransferError(null);
    try {
      const latestPreset = presetsRef.current.find((p) => p.id === preset.id) ?? preset;
      const isLumiStd = latestPreset.id === STANDARD_MAIN_PRESET_ID;
      const isLiveActiveCustom = activePresetId === latestPreset.id && !isLumiStd;

      let effectivePreset: CharacterPreset;
      let rec: StoredGlbHairRecord | null = null;
      let thumb = latestPreset.thumbnail || '';

      if (isLiveActiveCustom) {
        const snap = buildCurrentLiveSnapshot();
        rec = findActiveGlbRecord(snap.externalConfig);
        if (!rec && snap.externalConfig.activeId === LUMI_DEFAULT_HAIR_ASSET.id) {
          rec = await ensureLumiGlbRecord(storedHairsRef.current);
        }
        thumb = (await captureCompactThumbnail()) || thumb;
        effectivePreset = buildPresetFromSnapshot(
          latestPreset.id,
          latestPreset.name,
          false,
          snap,
          rec,
          {
            characterType: snap.characterType,
            thumbnail: thumb,
            isPermanentSource: latestPreset.isPermanentSource,
            createdAt: latestPreset.createdAt,
          }
        );
      } else {
        effectivePreset =
          isLumiStd && (!latestPreset.externalConfig?.enabled || !latestPreset.externalConfig?.activeId)
            ? {
                ...latestPreset,
                externalConfig: { ...BUNDLED_PERMANENT_CHARACTER.externalConfig },
              }
            : latestPreset;
        rec = effectivePreset.glbRecord ?? null;
        if (!rec && effectivePreset.externalConfig?.enabled && effectivePreset.externalConfig?.activeId) {
          rec =
            storedHairsRef.current.find((r) => r.id === effectivePreset.externalConfig?.activeId) ??
            bundledRecordsRef.current.find((r) => r.id === effectivePreset.externalConfig?.activeId) ??
            null;
        }
        if (!rec && (isLumiStd || effectivePreset.externalConfig?.activeId === LUMI_DEFAULT_HAIR_ASSET.id)) {
          rec = await ensureLumiGlbRecord(storedHairsRef.current);
        }
        if (activePresetId === latestPreset.id) {
          thumb = (await captureCompactThumbnail()) || thumb;
        }
      }

      const { blob, fileName } = await buildCharacterPackageZip(effectivePreset, rec, thumb);
      triggerFileDownload(blob, fileName);
      setProfileTransferNotice(
        `Character Package "${effectivePreset.name}" (.zip) lengkap aset 3D berhasil diekspor.`
      );
      window.setTimeout(() => setProfileTransferNotice(null), 3200);
    } catch (err) {
      setProfileTransferError(
        err instanceof Error ? err.message : 'Gagal membuat paket ZIP karakter.'
      );
    } finally {
      setExportingPackage(false);
    }
  };

  const handleExportCharacterProfile = async () => {
    setProfileTransferError(null);
    const activePreset = presetsRef.current.find((p) => p.id === activePresetId);
    const currentSnap = buildCurrentLiveSnapshot();
    let activeRec = findActiveGlbRecord(currentSnap.externalConfig);
    if (
      !activeRec &&
      (activePreset?.id === STANDARD_MAIN_PRESET_ID ||
        currentSnap.externalConfig.activeId === LUMI_DEFAULT_HAIR_ASSET.id)
    ) {
      activeRec = await ensureLumiGlbRecord(storedHairsRef.current);
    }
    const bundle = buildCharacterProfileBundle(
      currentSnap,
      activeRec,
      activePreset?.name ?? (activeRec ? `Lumi - ${activeRec.name}` : 'Lumi Character Profile')
    );
    const jsonBlob = new Blob([JSON.stringify(bundle)], { type: 'application/json' });
    triggerFileDownload(jsonBlob, 'lumi-character-profile.json');
    setProfileTransferNotice('Profil karakter & aset GLB (.json) berhasil diekspor.');
    window.setTimeout(() => setProfileTransferNotice(null), 2600);
  };

  const handleImportCharacterProfile = async (file: File) => {
    setProfileImporting(true);
    setProfileTransferError(null);
    setProfileTransferNotice(null);
    try {
      const imported = await importCharacterPackageFile(file);

      let nextAsset: LoadedExternalHairAsset | null = imported.loadedAsset;
      let nextExtCfg = imported.snapshot.externalConfig;
      let nextAcc = imported.snapshot.accessories;
      let savedGlbRec: StoredGlbHairRecord | null = null;

      if (imported.glbRecord && nextAsset) {
        const thumb =
          imported.glbRecord.thumbnail ||
          getExternalHairThumbnail(imported.snapshot.head, nextAsset, nextExtCfg);
        const fullRec: StoredGlbHairRecord = {
          ...imported.glbRecord,
          thumbnail: thumb,
        };
        savedGlbRec = fullRec;

        assetCacheRef.current.set(fullRec.id, nextAsset);
        await trackIdbWrite(() => saveStoredGlbHair(fullRec));

        const exists = storedHairsRef.current.some((r) => r.id === fullRec.id);
        const nextList = exists
          ? storedHairsRef.current.map((r) => (r.id === fullRec.id ? fullRec : r))
          : [...storedHairsRef.current, fullRec];
        storedHairsRef.current = nextList;
        setStoredHairs(nextList);

        const hairAssetId = makeSafeModularId('hair_glb', fullRec.id);
        const hairBin: ModularBinaryAsset = {
          assetId: hairAssetId,
          fileName: fullRec.fileName,
          mimeType: fullRec.mimeType,
          buffer: fullRec.buffer.slice(0),
        };
        const modHair: ModularLibraryItem = {
          id: fullRec.id,
          category: 'hair',
          name: fullRec.name,
          subtitle: fullRec.fileName,
          source: 'imported',
          locked: false,
          schemaVersion: 1,
          createdAt: fullRec.createdAt,
          updatedAt: fullRec.updatedAt,
          thumbnail: thumb || undefined,
          assetRefs: [hairAssetId],
          payload: {
            externalConfig: fullRec.config,
            fileName: fullRec.fileName,
            mimeType: fullRec.mimeType,
            headBoneBinding: 'head',
            hairAssetId,
          },
        };
        modularBinariesRef.current.set(hairAssetId, hairBin);
        setModularUserItems((prev) => [
          ...prev.filter((i) => !(i.category === 'hair' && i.id === modHair.id)),
          modHair,
        ]);
        void saveModularLibraryItemUnified(modHair, [hairBin], {
          persistToSource: true,
        }).catch(() => {});

        nextAcc = { ...EMPTY_ACCESSORY_CONFIG };
      } else {
        nextAsset = null;
        nextExtCfg = { ...DEFAULT_EXTERNAL_HAIR_CONFIG };
      }

      const importedBody = sanitizeBodyProfile(imported.snapshot.bodyProfile);
      const importedType = inferCharacterType(imported.characterType, importedBody);
      const importedScale = sanitizeBodyScale(imported.snapshot.bodyScale);
      const importedSkin = sanitizeSkinColor(imported.snapshot.skinColor, '#f4cab1');
      const importedSnap: StudioSessionSnapshot = {
        ...imported.snapshot,
        accessories: nextAcc,
        bodyProfile: importedBody,
        characterType: importedType,
        bodyScale: importedScale,
        skinColor: importedSkin,
        externalConfig: nextExtCfg,
      };

      const importedId = generateUniqueCharacterId(presetsRef.current);
      const importedPreset = buildPresetFromSnapshot(
        importedId,
        imported.profileName,
        false,
        importedSnap,
        savedGlbRec,
        {
          characterType: importedType,
          thumbnail: imported.thumbnail,
        }
      );

      const nextPresets = [...presetsRef.current, importedPreset];
      commitPresetsState(nextPresets);
      syncPresetToUnifiedLibrary(importedPreset, true);

      // Do NOT override the active character currently shown in viewport — only add to Character Library!
      setProfileTransferNotice(
        `Karakter "${imported.profileName}" berhasil ditambahkan permanen ke Character Library tanpa mengubah karakter aktif.`
      );
      window.setTimeout(() => setProfileTransferNotice(null), 3400);
    } catch (err) {
      setProfileTransferError(
        err instanceof Error ? err.message : 'Gagal mengimpor paket karakter.'
      );
    } finally {
      setProfileImporting(false);
    }
  };

  const handleApplyAll = async () => {
    window.clearTimeout(idbSaveTimerRef.current);
    window.clearTimeout(glbConfigSyncTimerRef.current);
    pendingSessionDebounceRef.current = false;
    pendingGlbDebounceRef.current = false;

    const liveCam = viewportRef.current?.getCameraPose();
    const current = latestSnapshotRef.current;
    const snapshot: StudioSessionSnapshot = {
      ...current,
      updatedAt: Date.now(),
      camera: {
        ...current.camera,
        pos: liveCam ? liveCam.pos : current.camera.pos,
        target: liveCam ? liveCam.target : current.camera.target,
      },
    };
    latestSnapshotRef.current = snapshot;
    saveStudioSessionToLocalSync(snapshot);
    try {
      await trackIdbWrite(async () => {
        await saveStudioSessionToIdb(snapshot);
        if (
          snapshot.externalConfig.enabled &&
          snapshot.externalConfig.activeId &&
          snapshot.externalConfig.activeId !== BUNDLED_PERMANENT_CHARACTER.externalConfig.activeId &&
          !isPresetLockedById(snapshot.activePresetId)
        ) {
          const rec = storedHairsRef.current.find(
            (r) => r.id === snapshot.externalConfig.activeId
          );
          if (rec) {
            const updatedRec: StoredGlbHairRecord = {
              ...rec,
              config: sanitizeExternalHairConfig({
                ...snapshot.externalConfig,
                enabled: true,
                activeId: rec.id,
                fileName: rec.fileName,
              }),
              updatedAt: Date.now(),
            };
            storedHairsRef.current = storedHairsRef.current.map((r) =>
              r.id === rec.id ? updatedRec : r
            );
            setStoredHairs(storedHairsRef.current);
            await saveStoredGlbHair(updatedRec);
          }
        }
      });
      setAppliedNotice(true);
      window.setTimeout(() => setAppliedNotice(false), 1600);
    } catch {
      // saveStatus is already set to 'error' by trackIdbWrite
    }
  };

  const handleCreateNewCharacter = async (
    name: string,
    type: CharacterTypeId,
    mode: 'blank_type' | 'clone_active'
  ) => {
    const safeType = sanitizeCharacterType(type);
    const spec = CHARACTER_TYPE_SPECS[safeType];
    const newId = `char-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    let newPreset: CharacterPreset;

    if (mode === 'clone_active') {
      const snap = buildCurrentLiveSnapshot({
        bodyProfile: spec.defaultBodyProfile,
        characterType: safeType,
        bodyScale: { ...spec.defaultBodyScale },
      });
      const activeRec = findActiveGlbRecord(snap.externalConfig);
      newPreset = buildPresetFromSnapshot(newId, name, false, snap, activeRec, {
        characterType: safeType,
      });
    } else {
      const isMaleFamily =
        safeType === 'male_standard' ||
        safeType === 'male_adult' ||
        safeType === 'boy_child' ||
        safeType === 'elder_male';
      const baseSnap = createDefaultStudioSession();
      const blankSnap: StudioSessionSnapshot = {
        ...baseSnap,
        updatedAt: Date.now(),
        head: { ...DEFAULT_HEAD_CONFIG },
        accessories: { ...EMPTY_ACCESSORY_CONFIG },
        faceStyle: isMaleFamily ? 'stoic_slit' : 'sweet_anime',
        eyeConfig: { ...DEFAULT_EYE_CUSTOM_CONFIG },
        gaze: { x: 0, y: 0 },
        autoBlink: true,
        expression: 'netral',
        expressionIntensity: 1,
        skinColor: spec.defaultSkinColor,
        outfitStyle: isMaleFamily ? 'vintage_plaid_streetwear' : 'lumi_pastel_default',
        outfitFitting: { ...DEFAULT_OUTFIT_FITTING },
        bodyProfile: spec.defaultBodyProfile,
        characterType: safeType,
        bodyScale: { ...spec.defaultBodyScale },
        externalConfig: { ...DEFAULT_EXTERNAL_HAIR_CONFIG },
        motionMode: 'idle',
      };
      newPreset = buildPresetFromSnapshot(newId, name, false, blankSnap, null, {
        characterType: safeType,
      });
    }

    const next = [...presetsRef.current, newPreset];
    await commitPresetsState(next);
    await syncPresetToUnifiedLibrary(newPreset, true).catch(() => {});
    await applyPresetAppearance(newPreset);
    window.clearTimeout(thumbCaptureTimerRef.current);
    thumbCaptureTimerRef.current = window.setTimeout(() => {
      void captureCompactThumbnail().then((thumb) => {
        if (!thumb || !isMountedRef.current) return;
        const updated = presetsRef.current.map((p) =>
          p.id === newId && !p.locked ? { ...p, thumbnail: thumb } : p
        );
        void commitPresetsState(updated).catch(() => {});
        const saved = updated.find((p) => p.id === newId && !p.locked);
        if (saved) void syncPresetToUnifiedLibrary(saved, true).catch(() => {});
      });
    }, 240);
  };

  const handleSaveActiveCharacter = async () => {
    setProfileTransferError(null);
    const currentPreset = presetsRef.current.find((p) => p.id === activePresetId);
    if (!currentPreset || currentPreset.locked) {
      if (currentPreset?.locked) {
        setProfileTransferError(
          `Karakter "${currentPreset.name}" sedang dikunci. Buka kunci terlebih dahulu untuk mengedit.`
        );
      }
      return;
    }
    try {
      if (externalConfig.enabled && externalConfig.activeId) {
        flushActiveGlbRecordNow(externalConfig, false);
      }
      const snap = buildCurrentLiveSnapshot();
      const activeRec = findActiveGlbRecord(snap.externalConfig);
      const thumb = (await captureCompactThumbnail()) || currentPreset.thumbnail || '';
      const nextStorageVersion = (currentPreset.storageVersion ?? 1) + 1;
      const updatedPreset = buildPresetFromSnapshot(
        currentPreset.id,
        currentPreset.name,
        false,
        snap,
        activeRec,
        {
          characterType: snap.characterType,
          thumbnail: thumb,
          isPermanentSource: currentPreset.isPermanentSource,
          createdAt: currentPreset.createdAt,
          lockedVersion: currentPreset.lockedVersion ?? 0,
          storageVersion: nextStorageVersion,
          lastLockedSnapshot: currentPreset.lastLockedSnapshot ?? null,
          glbAssetUrl: currentPreset.glbAssetUrl ?? null,
        }
      );

      const next = presetsRef.current.map((p) =>
        p.id === currentPreset.id ? updatedPreset : p
      );
      await commitPresetsState(next);
      if (updatedPreset.id === STANDARD_MAIN_PRESET_ID) {
        await trackIdbWrite(() => saveStandardMainPresetToStorage(updatedPreset));
      }
      await syncPresetToUnifiedLibrary(updatedPreset, true);
      commitSessionSnapshotNow({ activePresetId: updatedPreset.id });

      if (updatedPreset.isPermanentSource) {
        const res = await commitPermanentSourceCharacter(updatedPreset, activeRec, {
          expectedStorageVersion: currentPreset.storageVersion,
        });
        if (!res.ok) {
          throw new Error(res.error || 'Gagal menyimpan perubahan ke file proyek.');
        }
        const syncedPreset: CharacterPreset = {
          ...updatedPreset,
          storageVersion: res.storageVersion ?? updatedPreset.storageVersion,
          glbAssetUrl: res.glbAssetUrl ?? updatedPreset.glbAssetUrl ?? null,
          isPermanentSource: res.persistedToSource || updatedPreset.isPermanentSource,
        };
        const syncedNext = presetsRef.current.map((p) =>
          p.id === syncedPreset.id ? syncedPreset : p
        );
        await commitPresetsState(syncedNext);
        if (syncedPreset.id === STANDARD_MAIN_PRESET_ID) {
          await trackIdbWrite(() => saveStandardMainPresetToStorage(syncedPreset));
        }
        await syncPresetToUnifiedLibrary(syncedPreset, true).catch(() => {});
      }

      setCharacterSavedNotice(true);
      window.setTimeout(() => setCharacterSavedNotice(false), 1800);
    } catch (err) {
      setProfileTransferError(
        err instanceof Error ? err.message : 'Gagal menyimpan perubahan karakter.'
      );
    }
  };

  const handleSavePreset = async (name: string) => {
    setProfileTransferError(null);
    try {
      if (externalConfig.enabled && externalConfig.activeId) {
        flushActiveGlbRecordNow(externalConfig, false);
      }
      const trimmedName = name.trim() || CHARACTER_TYPE_SPECS[characterType].label;
      const snap = buildCurrentLiveSnapshot();
      const activeRec = findActiveGlbRecord(snap.externalConfig);
      const thumb = await captureCompactThumbnail();
      const newId = generateUniqueCharacterId(presetsRef.current);
      const newPreset = buildPresetFromSnapshot(
        newId,
        trimmedName,
        false,
        snap,
        activeRec,
        {
          characterType,
          thumbnail: thumb,
        }
      );
      const next = [...presetsRef.current, newPreset];
      await commitPresetsState(next);
      await syncPresetToUnifiedLibrary(newPreset, true).catch(() => {});
      lastSelectedPresetIdRef.current = newPreset.id;
      setActivePresetId(newPreset.id);
      commitSessionSnapshotNow({ activePresetId: newPreset.id });
      setCharacterSavedNotice(true);
      window.setTimeout(() => setCharacterSavedNotice(false), 1800);
    } catch (err) {
      setProfileTransferError(
        err instanceof Error ? err.message : 'Gagal menyimpan karakter baru ke penyimpanan.'
      );
    }
  };

  const handleLoadPreset = async (preset: CharacterPreset) => {
    await applyPresetAppearance(preset);
  };

  const handleRenamePreset = async (id: string, nextName: string) => {
    const target = presetsRef.current.find((p) => p.id === id);
    const trimmed = nextName.trim();
    if (!target || target.locked || !trimmed) return;
    setProfileTransferError(null);
    const prevList = presetsRef.current;
    try {
      const updatedTarget: CharacterPreset = {
        ...target,
        name: trimmed,
        locked: false,
        storageVersion: (target.storageVersion ?? 1) + 1,
        updatedAt: Date.now(),
      };
      const next = prevList.map((p) => (p.id === id ? updatedTarget : p));
      await commitPresetsState(next);
      if (updatedTarget.id === STANDARD_MAIN_PRESET_ID) {
        await trackIdbWrite(() => saveStandardMainPresetToStorage(updatedTarget));
      }
      await syncPresetToUnifiedLibrary(updatedTarget, true);
      if (updatedTarget.isPermanentSource) {
        const rec =
          updatedTarget.glbRecord ??
          (updatedTarget.externalConfig?.enabled && updatedTarget.externalConfig.activeId
            ? storedHairsRef.current.find((r) => r.id === updatedTarget.externalConfig?.activeId) ??
              bundledRecordsRef.current.find((r) => r.id === updatedTarget.externalConfig?.activeId) ??
              null
            : null);
        const res = await commitPermanentSourceCharacter(updatedTarget, rec, {
          expectedStorageVersion: target.storageVersion,
        });
        if (!res.ok) {
          throw new Error(res.error || 'Gagal mengganti nama pada file proyek.');
        }
        if (res.storageVersion && res.storageVersion !== updatedTarget.storageVersion) {
          const syncedTarget = { ...updatedTarget, storageVersion: res.storageVersion };
          const syncedNext = presetsRef.current.map((p) => (p.id === id ? syncedTarget : p));
          await commitPresetsState(syncedNext);
          if (id === STANDARD_MAIN_PRESET_ID) {
            await trackIdbWrite(() => saveStandardMainPresetToStorage(syncedTarget));
          }
        }
      }
    } catch (err) {
      presetsRef.current = prevList;
      setPresets(prevList);
      persistCustomPresetsLocal(prevList);
      setProfileTransferError(
        err instanceof Error ? err.message : 'Gagal mengganti nama karakter.'
      );
    }
  };

  const handleCommitPermanentSource = async (preset: CharacterPreset) => {
    if (preset.locked) return;
    setPermanentSavingId(preset.id);
    setProfileTransferError(null);
    const prevList = presetsRef.current;
    try {
      let targetPreset = preset;
      if (activePresetId === preset.id) {
        const snap = buildCurrentLiveSnapshot();
        const activeRec = findActiveGlbRecord(snap.externalConfig);
        const thumb = (await captureCompactThumbnail()) || preset.thumbnail || '';
        targetPreset = buildPresetFromSnapshot(preset.id, preset.name, false, snap, activeRec, {
          characterType: snap.characterType,
          thumbnail: thumb,
          isPermanentSource: true,
          createdAt: preset.createdAt,
          lockedVersion: preset.lockedVersion ?? 0,
          storageVersion: (preset.storageVersion ?? 1) + 1,
          lastLockedSnapshot: preset.lastLockedSnapshot ?? null,
          glbAssetUrl: preset.glbAssetUrl ?? null,
        });
      } else {
        targetPreset = {
          ...preset,
          locked: false,
          isPermanentSource: true,
          storageVersion: (preset.storageVersion ?? 1) + 1,
          updatedAt: Date.now(),
        };
      }

      const glbRec =
        targetPreset.glbRecord ??
        (targetPreset.externalConfig?.enabled && targetPreset.externalConfig.activeId
          ? storedHairsRef.current.find((r) => r.id === targetPreset.externalConfig?.activeId) ??
            bundledRecordsRef.current.find((r) => r.id === targetPreset.externalConfig?.activeId) ??
            null
          : null);

      const res = await commitPermanentSourceCharacter(targetPreset, glbRec, {
        expectedStorageVersion: preset.storageVersion,
      });
      if (!res.ok) {
        throw new Error(res.error || 'Gagal menyimpan karakter ke file proyek.');
      }

      const finalPreset: CharacterPreset = {
        ...targetPreset,
        storageVersion: res.storageVersion ?? targetPreset.storageVersion,
        glbAssetUrl: res.glbAssetUrl ?? targetPreset.glbAssetUrl ?? null,
        isPermanentSource: res.persistedToSource || targetPreset.isPermanentSource,
      };
      const next = prevList.map((p) => (p.id === targetPreset.id ? finalPreset : p));
      await commitPresetsState(next);
      if (finalPreset.id === STANDARD_MAIN_PRESET_ID) {
        await trackIdbWrite(() => saveStandardMainPresetToStorage(finalPreset));
      }
      await syncPresetToUnifiedLibrary(finalPreset, true);

      if (res.persistedToSource) {
        setProfileTransferNotice(
          `Karakter "${targetPreset.name}" berhasil ditulis permanen ke file proyek.`
        );
        window.setTimeout(() => setProfileTransferNotice(null), 3200);
      } else {
        setFilePersistenceSupported(false);
        setProfileTransferNotice(
          `Karakter "${targetPreset.name}" tersimpan di IndexedDB. Server saat ini tidak mendukung penulisan file proyek — gunakan Export Backup ZIP untuk salinan permanen.`
        );
        window.setTimeout(() => setProfileTransferNotice(null), 4200);
      }
    } catch (err) {
      presetsRef.current = prevList;
      setPresets(prevList);
      persistCustomPresetsLocal(prevList);
      setProfileTransferError(
        err instanceof Error ? err.message : 'Gagal menyimpan karakter permanen.'
      );
    } finally {
      setPermanentSavingId(null);
    }
  };

  const handleDuplicatePreset = (preset: CharacterPreset) => {
    const latest = presetsRef.current.find((p) => p.id === preset.id) ?? preset;
    const cloned = clonePresetData(latest);
    const dup: CharacterPreset = {
      id: generateUniqueCharacterId(presetsRef.current),
      name: `${latest.name} (Salinan)`,
      characterType: cloned.characterType,
      locked: false,
      lockedVersion: 0,
      storageVersion: 1,
      lastLockedSnapshot: null,
      isPermanentSource: false,
      ...(latest.thumbnail ? { thumbnail: latest.thumbnail } : {}),
      createdAt: Date.now(),
      schemaVersion: STANDARD_PRESET_SCHEMA_VERSION,
      updatedAt: Date.now(),
      head: cloned.head,
      accessories: cloned.accessories,
      faceStyle: cloned.faceStyle,
      eyeConfig: cloned.eyeConfig,
      gaze: cloned.gaze,
      autoBlink: cloned.autoBlink,
      expression: cloned.expression,
      expressionIntensity: cloned.expressionIntensity,
      skinColor: cloned.skinColor,
      outfitStyle: cloned.outfitStyle,
      outfitFitting: cloned.outfitFitting,
      outfitFittingMap: cloned.outfitFittingMap,
      customOutfitFitMap: cloned.customOutfitFitMap,
      bodyProfile: cloned.bodyProfile,
      bodyScale: cloned.bodyScale,
      motionMode: cloned.motionMode,
      outlineOn: cloned.outlineOn,
      showReference: cloned.showReference,
      camera: cloned.camera,
      ...(cloned.externalConfig ? { externalConfig: cloned.externalConfig } : {}),
      ...(cloned.glbRecord ? { glbRecord: cloned.glbRecord } : {}),
    };
    const next = [...presetsRef.current, dup];
    void commitPresetsState(next)
      .then(() => syncPresetToUnifiedLibrary(dup, true))
      .catch((err) => {
        setProfileTransferError(
          err instanceof Error ? err.message : 'Gagal menduplikat karakter.'
        );
      });
  };

  const handleDeletePreset = async (id: string) => {
    const target = presetsRef.current.find((p) => p.id === id);
    if (!target || target.id === STANDARD_MAIN_PRESET_ID || target.locked) {
      if (target?.locked) {
        setProfileTransferError(
          `Karakter "${target.name}" sedang dikunci dan tidak dapat dihapus.`
        );
      }
      return;
    }
    const prevList = presetsRef.current;
    try {
      const next = prevList.filter((p) => p.id !== id || p.id === STANDARD_MAIN_PRESET_ID);
      await commitPresetsState(next);
      if (activePresetId === id) {
        setActivePresetId(null);
      }
      if (target.isPermanentSource) {
        const rmRes = await removePermanentSourceCharacter(id);
        if (!rmRes.ok) {
          throw new Error(rmRes.error || 'Gagal menghapus file permanen karakter.');
        }
      }
      const modItem = characterPresetToModularItem(target);
      await deleteModularLibraryItemUnified(modItem);
      setProfileTransferNotice(`Karakter "${target.name}" berhasil dihapus.`);
      window.setTimeout(() => setProfileTransferNotice(null), 2400);
    } catch (err) {
      presetsRef.current = prevList;
      setPresets(prevList);
      persistCustomPresetsLocal(prevList);
      setProfileTransferError(
        err instanceof Error ? err.message : 'Gagal menghapus karakter secara permanen.'
      );
    }
  };

  const handleTogglePresetLock = async (id: string) => {
    if (lockBusyRef.current.has(id)) return;
    const target = presetsRef.current.find((p) => p.id === id);
    if (!target) return;

    lockBusyRef.current.add(id);
    setPermanentSavingId(id);
    setProfileTransferError(null);
    const prevList = presetsRef.current;

    try {
      const nextLocked = !target.locked;

      if (nextLocked) {
        // LOCK = Commit latest edits as permanent version WITHOUT running Auto-Fit
        const isLiveActive = activePresetId === id;
        if (isLiveActive && externalConfig.enabled && externalConfig.activeId) {
          flushActiveGlbRecordNow(externalConfig, false);
        }

        let basePreset = target;
        let activeRec: StoredGlbHairRecord | null = null;
        if (isLiveActive) {
          const snap = buildCurrentLiveSnapshot();
          activeRec = findActiveGlbRecord(snap.externalConfig);
          if (
            !activeRec &&
            (id === STANDARD_MAIN_PRESET_ID ||
              snap.externalConfig.activeId === LUMI_DEFAULT_HAIR_ASSET.id)
          ) {
            activeRec = await ensureLumiGlbRecord(storedHairsRef.current);
          }
          const thumb = (await captureCompactThumbnail()) || target.thumbnail || '';
          basePreset = buildPresetFromSnapshot(target.id, target.name, false, snap, activeRec, {
            characterType: snap.characterType,
            thumbnail: thumb,
            isPermanentSource: target.isPermanentSource,
            createdAt: target.createdAt,
            lockedVersion: target.lockedVersion ?? 0,
            storageVersion: target.storageVersion ?? 1,
            lastLockedSnapshot: target.lastLockedSnapshot ?? null,
            glbAssetUrl: target.glbAssetUrl ?? null,
          });
        } else {
          const hairId =
            target.externalConfig?.enabled && target.externalConfig.activeId
              ? target.externalConfig.activeId
              : null;
          activeRec =
            target.glbRecord ??
            (hairId
              ? storedHairsRef.current.find((r) => r.id === hairId) ??
                bundledRecordsRef.current.find((r) => r.id === hairId) ??
                null
              : null);
          if (!activeRec && (id === STANDARD_MAIN_PRESET_ID || hairId === LUMI_DEFAULT_HAIR_ASSET.id)) {
            activeRec = await ensureLumiGlbRecord(storedHairsRef.current);
          }
        }

        const nextLockedVersion = (target.lockedVersion ?? 0) + 1;
        const nextStorageVersion = (target.storageVersion ?? 0) + 1;
        let candidate: CharacterPreset = {
          ...basePreset,
          locked: true,
          lockedVersion: nextLockedVersion,
          storageVersion: nextStorageVersion,
          updatedAt: Date.now(),
        };
        const lockedSnap = createLockedSnapshotFromPreset(
          candidate,
          nextLockedVersion,
          nextStorageVersion
        );
        candidate = {
          ...candidate,
          lastLockedSnapshot: lockedSnap,
        };

        const nextList = prevList.map((p) => (p.id === id ? candidate : p));
        await commitPresetsState(nextList);
        if (id === STANDARD_MAIN_PRESET_ID) {
          await trackIdbWrite(() => saveStandardMainPresetToStorage(candidate));
        }
        if (isLiveActive) {
          await trackIdbWrite(() =>
            saveStudioSessionToIdb({
              ...latestSnapshotRef.current,
              updatedAt: Date.now(),
              activePresetId: id,
            })
          );
        }

        const srcRes = await commitPermanentSourceCharacter(candidate, activeRec, {
          commitLock: true,
          expectedStorageVersion: target.storageVersion,
        });

        if (!srcRes.ok) {
          throw new Error(
            srcRes.error ||
              'Gagal menulis penyimpanan permanen karakter. Kunci dibatalkan dan data dipertahankan.'
          );
        }

        const resolvedAssetUrl =
          srcRes.glbAssetUrl ?? candidate.glbAssetUrl ?? null;
        const finalLockedSnap: CharacterLockedSnapshot = {
          ...lockedSnap,
          storageVersion: srcRes.storageVersion ?? nextStorageVersion,
          hairAssetMeta: lockedSnap.hairAssetMeta
            ? {
                ...lockedSnap.hairAssetMeta,
                ...(resolvedAssetUrl ? { assetUrl: resolvedAssetUrl } : {}),
              }
            : null,
        };
        const finalPreset: CharacterPreset = {
          ...candidate,
          storageVersion: srcRes.storageVersion ?? nextStorageVersion,
          glbAssetUrl: resolvedAssetUrl,
          lastLockedSnapshot: finalLockedSnap,
          isPermanentSource: srcRes.persistedToSource || Boolean(candidate.isPermanentSource),
        };

        const finalList = presetsRef.current.map((p) => (p.id === id ? finalPreset : p));
        await commitPresetsState(finalList);
        if (id === STANDARD_MAIN_PRESET_ID) {
          await trackIdbWrite(() => saveStandardMainPresetToStorage(finalPreset));
        }
        await syncPresetToUnifiedLibrary(finalPreset, true).catch(() => {});

        if (srcRes.persistedToSource) {
          setProfileTransferNotice(
            `Karakter "${finalPreset.name}" berhasil dikunci (v${nextLockedVersion}) dan disimpan permanen ke IndexedDB + file proyek.`
          );
          window.setTimeout(() => setProfileTransferNotice(null), 3400);
        } else {
          setFilePersistenceSupported(false);
          setProfileTransferNotice(
            `Karakter "${finalPreset.name}" dikunci (v${nextLockedVersion}) & disimpan di IndexedDB. Lingkungan server read-only (penulisan file proyek tidak didukung) — gunakan Export Backup ZIP sebagai cadangan.`
          );
          window.setTimeout(() => setProfileTransferNotice(null), 4800);
        }
      } else {
        // UNLOCK = Allow editing while keeping lastLockedSnapshot for Reset
        const existingSnap =
          target.lastLockedSnapshot ??
          createLockedSnapshotFromPreset(
            target,
            target.lockedVersion || 1,
            target.storageVersion || 1
          );
        const nextStorageVersion = (target.storageVersion ?? 0) + 1;
        const unlockedPreset: CharacterPreset = {
          ...target,
          locked: false,
          lockedVersion: target.lockedVersion || existingSnap.lockedVersion || 1,
          storageVersion: nextStorageVersion,
          lastLockedSnapshot: existingSnap,
          updatedAt: Date.now(),
        };

        const nextList = prevList.map((p) => (p.id === id ? unlockedPreset : p));
        await commitPresetsState(nextList);
        if (id === STANDARD_MAIN_PRESET_ID) {
          await trackIdbWrite(() => saveStandardMainPresetToStorage(unlockedPreset));
        }

        const modItem = characterPresetToModularItem(unlockedPreset);
        await toggleModularItemLockUnified(modItem, false).catch(() =>
          syncPresetToUnifiedLibrary(unlockedPreset, true)
        );

        const rec =
          unlockedPreset.glbRecord ??
          (unlockedPreset.externalConfig?.enabled && unlockedPreset.externalConfig.activeId
            ? storedHairsRef.current.find((r) => r.id === unlockedPreset.externalConfig?.activeId) ??
              bundledRecordsRef.current.find(
                (r) => r.id === unlockedPreset.externalConfig?.activeId
              ) ??
              null
            : null);

        if (unlockedPreset.isPermanentSource) {
          const srcRes = await commitPermanentSourceCharacter(unlockedPreset, rec, {
            lockToggleOnly: true,
            expectedStorageVersion: target.storageVersion,
          });
          if (!srcRes.ok) {
            throw new Error(
              srcRes.error || 'Gagal membuka kunci karakter pada penyimpanan proyek.'
            );
          }
          if (srcRes.storageVersion && srcRes.storageVersion !== unlockedPreset.storageVersion) {
            const synced = presetsRef.current.map((p) =>
              p.id === id ? { ...p, storageVersion: srcRes.storageVersion } : p
            );
            await commitPresetsState(synced);
            if (id === STANDARD_MAIN_PRESET_ID) {
              const syncedStd = synced.find((p) => p.id === id);
              if (syncedStd) await trackIdbWrite(() => saveStandardMainPresetToStorage(syncedStd));
            }
          }
        }

        setProfileTransferNotice(
          `Kunci karakter "${unlockedPreset.name}" dibuka — siap diedit. Klik Kunci lagi untuk mengganti versi permanen.`
        );
        window.setTimeout(() => setProfileTransferNotice(null), 3000);
      }
    } catch (err) {
      presetsRef.current = prevList;
      setPresets(prevList);
      persistCustomPresetsLocal(prevList);
      await saveCustomPresetsToIdb(prevList).catch(() => {});
      const stdPrev = prevList.find((p) => p.id === STANDARD_MAIN_PRESET_ID);
      if (id === STANDARD_MAIN_PRESET_ID && stdPrev) {
        await saveStandardMainPresetToStorage(stdPrev).catch(() => {});
      }
      setProfileTransferError(
        err instanceof Error
          ? err.message
          : 'Gagal mengubah status kunci karakter. Data karakter sebelumnya dipertahankan.'
      );
    } finally {
      setPermanentSavingId(null);
      lockBusyRef.current.delete(id);
    }
  };

  // ---------------------------------------------------------------------------
  // Modular 7-Category Library Handlers
  // ---------------------------------------------------------------------------
  const showModularNotice = (msg: string) => {
    setModularError(null);
    setModularNotice(msg);
    window.setTimeout(() => setModularNotice(null), 3200);
  };

  const handleSaveCurrentToModularLibrary = async (category: ModularCategory, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setModularBusy(true);
    setModularError(null);
    try {
      const now = Date.now();
      const id = makeSafeModularId(category, `${category}_${trimmed}_${now}`);
      let payload: Record<string, unknown> = {};
      if (category === 'face') {
        payload = {
          faceStyle,
          eyeConfig: { ...eyeConfig },
          expression,
          expressionIntensity,
          gaze: { ...gaze },
          autoBlink,
        };
      } else if (category === 'head') {
        payload = { head: { ...head } };
      } else if (category === 'clothing') {
        payload = {
          outfitStyle,
          outfitFitting: { ...outfitFitting },
          ...(isCustomClothingId(outfitStyle) && customOutfitFitMapRef.current[outfitStyle]
            ? { customFit: customOutfitFitMapRef.current[outfitStyle] }
            : {}),
          skinColor,
        };
      } else if (category === 'accessory') {
        payload = { accessories: { ...accessories } };
      } else if (category === 'body') {
        payload = {
          characterType,
          bodyProfile,
          bodyScale: { ...bodyScale },
          skinColor,
        };
      }

      const item: ModularLibraryItem = {
        id,
        category,
        name: trimmed,
        subtitle: MODULAR_CATEGORY_META[category].singularLabel,
        source: 'user',
        locked: false,
        schemaVersion: 1,
        createdAt: now,
        updatedAt: now,
        payload,
      };
      const res = await saveModularLibraryItemUnified(item, [], {
        persistToSource: true,
      });
      setModularUserItems((prev) => [
        ...prev.filter((i) => !(i.category === category && i.id === res.item.id)),
        res.item,
      ]);
      showModularNotice(`"${trimmed}" tersimpan permanen ke ${MODULAR_CATEGORY_META[category].label}.`);
    } catch (err) {
      setModularError(err instanceof Error ? err.message : 'Gagal menyimpan item library.');
    } finally {
      setModularBusy(false);
    }
  };

  const handleApplyModularItem = async (item: ModularLibraryItem) => {
    const p = item.payload;
    if (item.category === 'face') {
      const nextFace = sanitizeFaceStyle(p.faceStyle);
      const nextEye = sanitizeEyeCustomConfig(p.eyeConfig as Partial<EyeCustomConfig>);
      setFaceStyle(nextFace);
      setEyeConfig(nextEye);
      detachIfLockedPreset();
      viewportRef.current?.setFaceConfig(nextFace, nextEye);
      if (p.gaze && typeof p.gaze === 'object') {
        const gz = p.gaze as { x?: number; y?: number };
        handleGazeChange(Number(gz.x) || 0, Number(gz.y) || 0);
      }
      if (typeof p.expressionIntensity === 'number' && Number.isFinite(p.expressionIntensity)) {
        const nextIntensity = Math.max(0, Math.min(1, p.expressionIntensity));
        setExpressionIntensity(nextIntensity);
        viewportRef.current?.setExpressionIntensity(nextIntensity);
      }
      showModularNotice(`Wajah "${item.name}" diterapkan ke karakter aktif.`);
    } else if (item.category === 'head') {
      const nextHead = sanitizeHeadConfig(p.head as Partial<HeadConfig>);
      handleHeadChange(nextHead);
      showModularNotice(`Kepala "${item.name}" diterapkan ke karakter aktif.`);
    } else if (item.category === 'hair') {
      await handleSelectImportedHair(item.id);
      showModularNotice(`Rambut "${item.name}" dipasang ke head bone.`);
    } else if (item.category === 'clothing') {
      const nextOutfit = sanitizeOutfitId(p.outfitStyle || item.id);
      if (isCustomClothingId(nextOutfit)) {
        if (
          p.customFit &&
          typeof p.customFit === 'object' &&
          !customOutfitFitMapRef.current[nextOutfit]
        ) {
          const importedFit = sanitizeCustomClothingFit(
            p.customFit as Partial<CustomClothingFitConfig>
          );
          const nextMap = { ...customOutfitFitMapRef.current, [nextOutfit]: importedFit };
          customOutfitFitMapRef.current = nextMap;
          setCustomOutfitFitMap(nextMap);
        }
        await handleOutfitStyleChange(nextOutfit);
      } else {
        const nextFit = sanitizeOutfitFitting(p.outfitFitting as Partial<OutfitFittingConfig>);
        setOutfitStyle(nextOutfit);
        setOutfitFitting(nextFit);
        setOutfitFittingMap((prev) => ({ ...prev, [nextOutfit]: nextFit }));
        setExternalClothingAsset(null);
        detachIfLockedPreset();
        viewportRef.current?.setOutfit(nextOutfit, nextFit, bodyProfile, null);
      }
      showModularNotice(`Pakaian "${item.name}" diterapkan ke karakter aktif.`);
    } else if (item.category === 'accessory') {
      const nextAcc = sanitizeAccessoryConfig(p.accessories as Partial<AccessoryConfig>);
      handleAccessoriesChange(nextAcc);
      showModularNotice(`Aksesori "${item.name}" diterapkan.`);
    } else if (item.category === 'body') {
      const nextBp = sanitizeBodyProfile(p.bodyProfile);
      const nextType = inferCharacterType(p.characterType, nextBp);
      const nextScale = sanitizeBodyScale(p.bodyScale as Partial<BodyScaleVec>);
      setCharacterType(nextType);
      setBodyProfile(nextBp);
      setBodyScale(nextScale);
      if (typeof p.skinColor === 'string') {
        const safeSkin = sanitizeSkinColor(p.skinColor, skinColor);
        setSkinColor(safeSkin);
        viewportRef.current?.setSkinColor(safeSkin);
      }
      detachIfLockedPreset();
      viewportRef.current?.setBodyProfile(nextBp);
      viewportRef.current?.setBodyScale(nextScale);
      const activeCustomFit = isCustomClothingId(outfitStyle)
        ? customOutfitFitMapRef.current[outfitStyle]
        : undefined;
      viewportRef.current?.setOutfit(
        outfitStyle,
        outfitFitting,
        nextBp,
        isCustomClothingId(outfitStyle)
          ? { asset: externalClothingAssetRef.current, fit: activeCustomFit }
          : null
      );
      showModularNotice(`Tipe tubuh "${item.name}" diterapkan ke karakter aktif.`);
    } else if (item.category === 'character') {
      const match = presetsRef.current.find((pr) => pr.id === item.id);
      if (match) await applyPresetAppearance(match);
    }
  };

  const handleExportModularItemZip = async (item: ModularLibraryItem) => {
    setModularBusy(true);
    setModularError(null);
    try {
      const { blob, fileName } = await exportModularItemZip(
        item,
        modularBinariesRef.current,
        item.thumbnail
      );
      triggerFileDownload(blob, fileName);
      showModularNotice(`Item "${item.name}" (.zip) berhasil diekspor.`);
    } catch (err) {
      setModularError(err instanceof Error ? err.message : 'Gagal mengekspor item ZIP.');
    } finally {
      setModularBusy(false);
    }
  };

  const handleExportCategoryCollectionZip = async (category: ModularCategory) => {
    setModularBusy(true);
    setModularError(null);
    try {
      const { blob, fileName } = await exportModularCategoryCollectionZip(
        category,
        allModularItems,
        modularBinariesRef.current
      );
      triggerFileDownload(blob, fileName);
      showModularNotice(
        `Koleksi ${MODULAR_CATEGORY_META[category].label} (.zip) berhasil diekspor.`
      );
    } catch (err) {
      setModularError(err instanceof Error ? err.message : 'Gagal mengekspor koleksi ZIP.');
    } finally {
      setModularBusy(false);
    }
  };

  const handleImportCategoryZip = async (category: ModularCategory, file: File) => {
    setModularBusy(true);
    setModularError(null);
    try {
      const { importedItems, binaries } = await importModularCategoryZip(
        file,
        category,
        allModularItems
      );
      const binById = new Map<string, ModularBinaryAsset>();
      for (const b of binaries) {
        binById.set(b.assetId, b);
        modularBinariesRef.current.set(b.assetId, b);
      }

      if (category === 'character') {
        const addedPresets: CharacterPreset[] = [];
        for (const item of importedItems) {
          const preset = modularItemToCharacterPreset(item, binById);
          if (!preset) continue;
          addedPresets.push(preset);
          if (preset.glbRecord) {
            await trackIdbWrite(() => saveStoredGlbHair(preset.glbRecord!));
            const nextHairs = [
              ...storedHairsRef.current.filter((r) => r.id !== preset.glbRecord!.id),
              preset.glbRecord,
            ];
            storedHairsRef.current = nextHairs;
            setStoredHairs(nextHairs);
          }
          const neededBins = (item.assetRefs ?? [])
            .map((id) => binById.get(id))
            .filter((b): b is ModularBinaryAsset => Boolean(b));
          await saveModularLibraryItemUnified(item, neededBins, {
            persistToSource: true,
          });
        }
        if (addedPresets.length > 0) {
          const next = [...presetsRef.current, ...addedPresets];
          await commitPresetsState(next);
        }
        showModularNotice(
          `${addedPresets.length} karakter diimpor permanen ke Character Library tanpa mengubah karakter aktif.`
        );
      } else {
        for (const item of importedItems) {
          const neededBins = (item.assetRefs ?? [])
            .map((id) => binById.get(id))
            .filter((b): b is ModularBinaryAsset => Boolean(b));
          await saveModularLibraryItemUnified(item, neededBins, {
            persistToSource: true,
          });
        }
        if (category === 'hair') {
          const refreshedHairs = await listStoredGlbHairs();
          storedHairsRef.current = refreshedHairs.filter((r) => r.id !== LEGACY_BUNDLED_HAIR_ID);
          setStoredHairs(storedHairsRef.current);
        }
        const byKey = new Map<string, ModularLibraryItem>();
        for (const it of modularUserItemsRef.current) byKey.set(`${it.category}::${it.id}`, it);
        for (const it of importedItems) byKey.set(`${it.category}::${it.id}`, it);
        const mergedModItems = Array.from(byKey.values());
        modularUserItemsRef.current = mergedModItems;
        setModularUserItems(mergedModItems);
        showModularNotice(
          `${importedItems.length} item diimpor permanen ke ${MODULAR_CATEGORY_META[category].label} tanpa mengubah karakter aktif.`
        );
      }
    } catch (err) {
      setModularError(err instanceof Error ? err.message : 'Gagal mengimpor file ZIP.');
    } finally {
      setModularBusy(false);
    }
  };

  const handleRenameModularItem = async (item: ModularLibraryItem, nextName: string) => {
    const trimmed = nextName.trim();
    if (!trimmed || item.locked) return;
    const updated: ModularLibraryItem = {
      ...item,
      name: trimmed,
      updatedAt: Date.now(),
    };
    const neededBins = (updated.assetRefs ?? [])
      .map((id) => modularBinariesRef.current.get(id))
      .filter((b): b is ModularBinaryAsset => Boolean(b));
    setModularUserItems((prev) => [
      ...prev.filter((i) => !(i.category === updated.category && i.id === updated.id)),
      updated,
    ]);
    await saveModularLibraryItemUnified(updated, neededBins, {
      persistToSource: true,
    });
    if (updated.category === 'hair') {
      await handleRenameImportedHair(updated.id, trimmed);
    }
  };

  const handleDuplicateModularItem = async (item: ModularLibraryItem) => {
    const now = Date.now();
    const newId = makeSafeModularId(item.category, `${item.id}_copy_${now}`);
    const clonedBins: ModularBinaryAsset[] = [];
    const newRefs: string[] = [];
    (item.assetRefs ?? []).forEach((ref, idx) => {
      const src = modularBinariesRef.current.get(ref);
      if (!src) return;
      const newAssetId = makeSafeModularId('asset', `${newId}_a${idx}`);
      newRefs.push(newAssetId);
      const bin: ModularBinaryAsset = {
        assetId: newAssetId,
        fileName: src.fileName,
        mimeType: src.mimeType,
        buffer: src.buffer.slice(0),
      };
      modularBinariesRef.current.set(newAssetId, bin);
      clonedBins.push(bin);
    });
    const dup: ModularLibraryItem = {
      ...item,
      id: newId,
      name: `${item.name} (Salinan)`,
      source: 'user',
      locked: false,
      createdAt: now,
      updatedAt: now,
      assetRefs: newRefs,
    };
    setModularUserItems((prev) => [...prev, dup]);
    await saveModularLibraryItemUnified(dup, clonedBins, {
      persistToSource: true,
    });
    showModularNotice(`"${item.name}" berhasil diduplikat.`);
  };

  const handleDeleteModularItem = async (item: ModularLibraryItem) => {
    if (item.locked || item.source === 'builtin') return;
    try {
      await deleteModularLibraryItemUnified(item);
      setModularUserItems((prev) =>
        prev.filter((i) => !(i.category === item.category && i.id === item.id))
      );
      if (item.category === 'hair') {
        await handleDeleteImportedHair(item.id);
      }
      showModularNotice(`Item "${item.name}" dihapus dari library.`);
    } catch (err) {
      setModularError(err instanceof Error ? err.message : 'Gagal menghapus item.');
    }
  };

  const handleToggleModularItemLock = async (item: ModularLibraryItem) => {
    const nextLocked = !item.locked;
    const updated = await toggleModularItemLockUnified(item, nextLocked);
    setModularUserItems((prev) => [
      ...prev.filter((i) => !(i.category === updated.category && i.id === updated.id)),
      updated,
    ]);
  };

  const handleCommitModularSource = async (item: ModularLibraryItem) => {
    if (item.locked) return;
    const neededBins = (item.assetRefs ?? [])
      .map((id) => modularBinariesRef.current.get(id))
      .filter((b): b is ModularBinaryAsset => Boolean(b));
    const res = await saveModularLibraryItemUnified(item, neededBins, {
      persistToSource: true,
    });
    setModularUserItems((prev) => [
      ...prev.filter((i) => !(i.category === res.item.category && i.id === res.item.id)),
      res.item,
    ]);
    showModularNotice(
      res.persistedToSource
        ? `"${item.name}" berhasil disimpan permanen ke file proyek.`
        : `"${item.name}" tersimpan di IndexedDB (server tidak mendukung penulisan file proyek — gunakan Export Backup ZIP).`
    );
  };

  const handleExportFullBackupZip = async () => {
    setModularBusy(true);
    setModularError(null);
    try {
      const { blob, fileName } = await exportFullLibraryBackupZip(
        allModularItems,
        modularBinariesRef.current,
        {
          activePresetId,
          exportedAt: Date.now(),
        }
      );
      triggerFileDownload(blob, fileName);
      showModularNotice(
        `Backup Seluruh Library (${allModularItems.length} item di 7 kategori) berhasil diekspor.`
      );
    } catch (err) {
      setModularError(err instanceof Error ? err.message : 'Gagal membuat backup ZIP.');
    } finally {
      setModularBusy(false);
    }
  };

  const handleImportFullRestoreZip = async (file: File) => {
    setModularBusy(true);
    setModularError(null);
    try {
      const result = await importFullLibraryRestoreZip(file, allModularItems);
      const binById = new Map<string, ModularBinaryAsset>();
      for (const b of result.binaries) {
        binById.set(b.assetId, b);
        modularBinariesRef.current.set(b.assetId, b);
      }

      const restoredChars: CharacterPreset[] = [];
      const nonCharRestored: ModularLibraryItem[] = [];

      for (const item of result.restoredItems) {
        const neededBins = (item.assetRefs ?? [])
          .map((id) => binById.get(id))
          .filter((b): b is ModularBinaryAsset => Boolean(b));
        await saveModularLibraryItemUnified(item, neededBins, {
          persistToSource: true,
        });
        if (item.category === 'character') {
          const preset = modularItemToCharacterPreset(item, binById);
          if (preset) {
            restoredChars.push(preset);
            if (preset.glbRecord) {
              await trackIdbWrite(() => saveStoredGlbHair(preset.glbRecord!));
            }
          }
        } else {
          nonCharRestored.push(item);
        }
      }

      if (nonCharRestored.length > 0) {
        const byKey = new Map<string, ModularLibraryItem>();
        for (const it of modularUserItemsRef.current) byKey.set(`${it.category}::${it.id}`, it);
        for (const it of nonCharRestored) byKey.set(`${it.category}::${it.id}`, it);
        const mergedModItems = Array.from(byKey.values());
        modularUserItemsRef.current = mergedModItems;
        setModularUserItems(mergedModItems);
      }

      if (restoredChars.length > 0) {
        const byId = new Map<string, CharacterPreset>();
        for (const p of presetsRef.current) byId.set(p.id, p);
        for (const p of restoredChars) {
          const prev = byId.get(p.id);
          if (prev?.locked) continue;
          byId.set(p.id, p);
          if (p.id === STANDARD_MAIN_PRESET_ID) {
            void saveStandardMainPresetToStorage(p).catch(() => {});
          }
        }
        commitPresetsState(Array.from(byId.values()));
      }

      const refreshedHairs = await listStoredGlbHairs();
      storedHairsRef.current = refreshedHairs.filter((r) => r.id !== LEGACY_BUNDLED_HAIR_ID);
      setStoredHairs(storedHairsRef.current);

      showModularNotice(
        `Pemulihan selesai: ${result.addedCount} baru, ${result.updatedCount} diperbarui, ${result.skippedLockedCount} terkunci dipertahankan.`
      );
    } catch (err) {
      setModularError(err instanceof Error ? err.message : 'Gagal memulihkan arsip backup ZIP.');
    } finally {
      setModularBusy(false);
    }
  };

  const handleResetCamera = () => {
    setActiveView('depan');
    viewportRef.current?.resetCamera();
  };

  const handleExpressionChange = (key: ExpressionKey) => {
    setExpression(key);
    viewportRef.current?.setExpressionPreset(key, expressionIntensity);
  };

  const handleExpressionIntensityChange = (intensity: number) => {
    const clamped = Math.max(0, Math.min(1, intensity));
    setExpressionIntensity(clamped);
    viewportRef.current?.setExpressionIntensity(clamped);
  };

  const handleMotionModeChange = (mode: MotionTestMode) => {
    setMotionMode(mode);
    viewportRef.current?.setMotionMode(mode);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'r' || e.key === 'R') {
        setActiveView('depan');
        viewportRef.current?.resetCamera();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#e7e9ee] text-zinc-900 overflow-hidden">
      {/* Top Bar */}
      <header className="h-14 border-b border-zinc-900/10 bg-[#f0f1f5] px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0 z-20">
        <span className="text-sm sm:text-base font-bold tracking-tight text-zinc-900 whitespace-nowrap shrink-0">
          Roblox Animation Studio
        </span>

        <div className="flex items-center gap-2.5 shrink-0">
          {saveStatus !== 'idle' && (
            <span
              role="status"
              aria-live="polite"
              className={`inline-flex items-center gap-1 text-[11px] font-medium whitespace-nowrap ${
                saveStatus === 'error'
                  ? 'text-rose-600'
                  : saveStatus === 'saving'
                  ? 'text-zinc-500'
                  : 'text-emerald-700'
              }`}
            >
              {saveStatus === 'saving' && <Loader2 className="w-3 h-3 animate-spin" />}
              {saveStatus === 'saved' && <Check className="w-3 h-3" />}
              {saveStatus === 'error' && <AlertCircle className="w-3 h-3" />}
              <span>
                {saveStatus === 'saving'
                  ? 'Menyimpan…'
                  : saveStatus === 'error'
                  ? 'Gagal menyimpan'
                  : 'Tersimpan'}
              </span>
            </span>
          )}

          <button
            type="button"
            onClick={handleResetCamera}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Reset Camera
          </button>
        </div>
      </header>

      {/* Main 3D Studio Stage + Head & Hair Customizer Sidebar */}
      <main className="relative flex-1 min-h-0 flex">
        <div className="relative flex-1 min-w-0 h-full overflow-hidden">
          {sessionRestored ? (
            <LumiViewport
              ref={viewportRef}
              initialHead={head}
              initialAccessories={accessories}
              initialFaceStyle={faceStyle}
              initialFaceConfig={eyeConfig}
              initialExpression={expression}
              initialExpressionIntensity={expressionIntensity}
              initialGaze={gaze}
              initialAutoBlink={autoBlink}
              initialBodyProfile={bodyProfile}
              initialBodyScale={bodyScale}
              initialSkinColor={skinColor}
              initialOutfitStyle={outfitStyle}
              initialOutfitFitting={outfitFitting}
              initialExternalClothing={
                isCustomClothingId(outfitStyle)
                  ? {
                      asset: externalClothingAsset,
                      fit: customOutfitFitMap[outfitStyle],
                    }
                  : null
              }
              initialMotionMode={motionMode}
              initialOutline={false}
              initialExternal={{ asset: externalAsset, config: externalConfig }}
              initialCamera={cameraPose}
              onReady={() => {
                setReady(true);
              }}
              onCameraChange={handleCameraChange}
              onCameraPoseChange={handleCameraPoseChange}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-[#e7e9ee]">
              <p className="text-sm font-medium text-zinc-600">Memulihkan sesi terakhir...</p>
            </div>
          )}

          {/* Minimal quiet spec readout (top-left, unboxed text) */}
          <div className="pointer-events-none absolute top-4 left-4 sm:left-6 flex items-center gap-2 text-xs text-zinc-500">
            <span className="font-semibold text-zinc-800">
              {presets.find((p) => p.id === activePresetId)?.name ??
                CHARACTER_TYPE_SPECS[characterType].shortLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span>{CHARACTER_TYPE_SPECS[characterType].label}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{azimuthDeg}°</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{distance.toFixed(1)}m</span>
          </div>

          {sessionRestored && !ready && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#e7e9ee]">
              <p className="text-sm font-medium text-zinc-600">Memuat studio 3D...</p>
            </div>
          )}

          {/* Collapsible Bottom Control Dock (solid surface, zero backdrop-blur over WebGL) */}
          <div
            className={`absolute left-1/2 -translate-x-1/2 max-w-[calc(100%-1.5rem)] z-30 transition-transform duration-200 ease-out ${
              dockCollapsed ? 'translate-y-[calc(100%-12px)] bottom-3' : 'bottom-4'
            }`}
          >
            <div className="flex flex-col items-center max-w-full">
              <button
                type="button"
                onClick={() => setDockCollapsed((v) => !v)}
                className="mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg bg-white border border-zinc-900/12 text-xs font-medium text-zinc-600 hover:text-zinc-900 shadow-sm whitespace-nowrap shrink-0 cursor-pointer"
              >
                {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                {dockCollapsed ? 'Tampilkan Kontrol' : 'Sembunyikan Kontrol'}
              </button>

              <div className="max-w-full rounded-xl bg-white border border-zinc-900/12 shadow-lg px-3.5 py-2.5 flex flex-col gap-2">
                {/* Row 1: Wajah, Kepala, Rambut, Preset, Orbit/Zoom, Camera Presets (< lg), Motion Test */}
                <div className="flex items-center justify-between gap-2.5 overflow-x-auto">
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (hairPanelOpen && customizerTab === 'face') {
                          setHairPanelOpen(false);
                        } else {
                          setCustomizerTab('face');
                          setHairPanelOpen(true);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        hairPanelOpen && customizerTab === 'face'
                          ? 'bg-zinc-900 text-white border-zinc-900'
                          : 'bg-white text-zinc-700 border-zinc-900/15 hover:bg-zinc-50'
                      }`}
                    >
                      <Smile className="w-3.5 h-3.5" />
                      Wajah
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (hairPanelOpen && customizerTab === 'head') {
                          setHairPanelOpen(false);
                        } else {
                          setCustomizerTab('head');
                          setHairPanelOpen(true);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        hairPanelOpen && customizerTab === 'head'
                          ? 'bg-zinc-900 text-white border-zinc-900'
                          : 'bg-white text-zinc-700 border-zinc-900/15 hover:bg-zinc-50'
                      }`}
                    >
                      <User className="w-3.5 h-3.5" />
                      Kepala
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (hairPanelOpen && customizerTab === 'hair') {
                          setHairPanelOpen(false);
                        } else {
                          setCustomizerTab('hair');
                          setHairPanelOpen(true);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        hairPanelOpen && customizerTab === 'hair'
                          ? 'bg-zinc-900 text-white border-zinc-900'
                          : 'bg-white text-zinc-700 border-zinc-900/15 hover:bg-zinc-50'
                      }`}
                    >
                      <Scissors className="w-3.5 h-3.5" />
                      Rambut
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (hairPanelOpen && customizerTab === 'clothing') {
                          setHairPanelOpen(false);
                        } else {
                          setCustomizerTab('clothing');
                          setHairPanelOpen(true);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        hairPanelOpen && customizerTab === 'clothing'
                          ? 'bg-zinc-900 text-white border-zinc-900'
                          : 'bg-white text-zinc-700 border-zinc-900/15 hover:bg-zinc-50'
                      }`}
                    >
                      <Shirt className="w-3.5 h-3.5" />
                      Pakaian
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (hairPanelOpen && customizerTab === 'presets') {
                          setHairPanelOpen(false);
                        } else {
                          setCustomizerTab('presets');
                          setHairPanelOpen(true);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        hairPanelOpen && customizerTab === 'presets'
                          ? 'bg-zinc-900 text-white border-zinc-900'
                          : 'bg-white text-zinc-700 border-zinc-900/15 hover:bg-zinc-50'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5" />
                      Karakter
                    </button>
                  </div>

                  <span className="h-4 w-px bg-zinc-200 shrink-0" aria-hidden="true" />

                  {/* Secondary motion & rig compatibility test */}
                  <div className="flex items-center gap-1 bg-zinc-100 p-1 rounded-lg shrink-0">
                    {MOTION_MODES.map((m) => {
                      const active = motionMode === m.key;
                      return (
                        <button
                          key={m.key}
                          type="button"
                          onClick={() => handleMotionModeChange(m.key)}
                          className={`px-2 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            active
                              ? 'bg-white text-zinc-950 shadow-sm'
                              : 'text-zinc-600 hover:text-zinc-900'
                          }`}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>

                </div>

                {/* Row 2: 21 Facial Expressions + Intensity & Blink trigger */}
                <div className="flex items-center gap-1 bg-zinc-100 p-1 rounded-lg overflow-x-auto">
                  {EXPRESSION_PRESETS.map((exp) => {
                    const active = expression === exp.key;
                    return (
                      <button
                        key={exp.key}
                        type="button"
                        onClick={() => handleExpressionChange(exp.key)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          active
                            ? 'bg-white text-zinc-950 shadow-sm'
                            : 'text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        {exp.label}
                      </button>
                    );
                  })}
                  <span className="h-4 w-px bg-zinc-300 mx-0.5 shrink-0" aria-hidden="true" />
                  <label className="inline-flex items-center gap-1.5 px-2 py-0.5 shrink-0 text-[11px] font-medium text-zinc-700">
                    <span>Intensitas</span>
                    <input
                      type="range"
                      aria-label="Intensitas Ekspresi Dock"
                      min={0}
                      max={1}
                      step={0.05}
                      value={expressionIntensity}
                      onChange={(e) => handleExpressionIntensityChange(parseFloat(e.target.value))}
                      className="w-16 h-1.5 bg-zinc-300 rounded-lg appearance-none cursor-pointer accent-zinc-900"
                    />
                    <span className="font-mono tabular-nums text-[10px] text-zinc-500 w-7 text-right">
                      {Math.round(expressionIntensity * 100)}%
                    </span>
                  </label>
                  <span className="h-4 w-px bg-zinc-300 mx-0.5 shrink-0" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={handleTriggerBlink}
                    className="px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 text-zinc-700 hover:bg-white hover:text-zinc-950 transition-colors cursor-pointer"
                  >
                    Kedip
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {hairPanelOpen && (
          <HairCustomizerPanel
            head={head}
            accessories={accessories}
            faceStyle={faceStyle}
            eyeConfig={eyeConfig}
            gaze={gaze}
            autoBlink={autoBlink}
            expression={expression}
            expressionIntensity={expressionIntensity}
            bodyProfile={bodyProfile}
            characterType={characterType}
            bodyScale={bodyScale}
            skinColor={skinColor}
            outfitStyle={outfitStyle}
            outfitFitting={outfitFitting}
            customClothingFit={customOutfitFitMap[outfitStyle] ?? DEFAULT_CUSTOM_CLOTHING_FIT}
            clothingLoading={clothingLoading}
            clothingError={clothingError}
            clothingNotice={clothingNotice}
            activeTab={customizerTab}
            externalConfig={externalConfig}
            importedHairs={storedHairs.map((r): ImportedGlbHairItem => ({
              id: r.id,
              name: r.name,
              fileName: r.fileName,
              thumbnail: r.thumbnail,
              config: r.config,
            }))}
            editingImportedId={editingImportedId}
            importedSavedNotice={importedSavedNotice}
            externalLoading={externalLoading}
            externalError={externalError}
            presets={presets}
            activePresetId={activePresetId}
            permanentSavingId={permanentSavingId}
            exportingPackage={exportingPackage}
            appliedNotice={appliedNotice}
            characterSavedNotice={characterSavedNotice}
            independentSavedNotice={independentSavedNotice}
            profileTransferNotice={profileTransferNotice}
            profileTransferError={profileTransferError}
            profileImporting={profileImporting}
            onChangeTab={setCustomizerTab}
            onChangeFaceStyle={handleFaceStyleChange}
            onChangeEyeConfig={handleEyeConfigChange}
            onResetEyeConfig={handleResetEyeConfig}
            onChangeGaze={handleGazeChange}
            onTriggerBlink={handleTriggerBlink}
            onToggleAutoBlink={handleToggleAutoBlink}
            onChangeExpression={handleExpressionChange}
            onChangeExpressionIntensity={handleExpressionIntensityChange}
            onChangeHead={handleHeadChange}
            onSelectHeadPreset={handleSelectHeadPreset}
            onChangeAccessories={handleAccessoriesChange}
            onChangeBodyProfile={handleBodyProfileChange}
            onChangeCharacterType={handleCharacterTypeChange}
            onChangeBodyScale={handleBodyScaleChange}
            onResetBodyScaleToTypeDefault={handleResetBodyScaleToTypeDefault}
            onChangeSkinColor={handleSkinColorChange}
            onChangeOutfitStyle={(next) => void handleOutfitStyleChange(next)}
            onChangeOutfitFitting={handleOutfitFittingChange}
            onResetOutfitFitting={handleResetOutfitFitting}
            onUploadClothingFile={(file) => void handleUploadClothingFile(file)}
            onChangeCustomClothingFit={handleCustomClothingFitChange}
            onReAutoFitCustomClothing={handleReAutoFitCustomClothing}
            onResetCustomClothingFit={handleResetCustomClothingFit}
            onSaveIndependentMaleCharacter={() => void handleSaveIndependentMaleCharacter()}
            onChangeExternalConfig={handleExternalConfigChange}
            onUploadExternalFile={handleUploadExternalFile}
            onSelectImportedHair={handleSelectImportedHair}
            onUnequipExternalHair={handleUnequipExternalHair}
            onStartEditImportedHair={handleStartEditImportedHair}
            onCloseEditImportedHair={() => setEditingImportedId(null)}
            onRenameImportedHair={handleRenameImportedHair}
            onDeleteImportedHair={handleDeleteImportedHair}
            onAutoFitExternalHair={handleAutoFitExternalHair}
            onResetExternalTransform={handleResetExternalTransform}
            onSaveExternalSettings={handleSaveExternalSettings}
            onReset={() => void handleResetAll()}
            onApply={handleApplyAll}
            onCreateNewCharacter={(name, type, mode) =>
              void handleCreateNewCharacter(name, type, mode)
            }
            onSaveActiveCharacter={() => void handleSaveActiveCharacter()}
            onRenamePreset={(id, nextName) => void handleRenamePreset(id, nextName)}
            onCommitPermanentSource={(preset) => void handleCommitPermanentSource(preset)}
            onExportCharacterZip={(preset) => void handleExportCharacterZip(preset)}
            onExportActiveCharacterZip={() => void handleExportActiveCharacterZip()}
            onExportCharacterProfile={() => void handleExportCharacterProfile()}
            onImportCharacterProfile={handleImportCharacterProfile}
            onSavePreset={(name) => void handleSavePreset(name)}
            onLoadPreset={handleLoadPreset}
            onDuplicatePreset={handleDuplicatePreset}
            onDeletePreset={(id) => void handleDeletePreset(id)}
            onTogglePresetLock={(id) => void handleTogglePresetLock(id)}
            filePersistenceSupported={filePersistenceSupported}
            modularItems={allModularItems}
            modularBusy={modularBusy}
            modularNotice={modularNotice}
            modularError={modularError}
            onSaveCurrentToModularLibrary={(cat, name) =>
              void handleSaveCurrentToModularLibrary(cat, name)
            }
            onApplyModularItem={(item) => void handleApplyModularItem(item)}
            onExportModularItemZip={(item) => void handleExportModularItemZip(item)}
            onExportCategoryCollectionZip={(cat) => void handleExportCategoryCollectionZip(cat)}
            onImportCategoryZip={(cat, file) => void handleImportCategoryZip(cat, file)}
            onRenameModularItem={(item, nextName) => void handleRenameModularItem(item, nextName)}
            onDuplicateModularItem={(item) => void handleDuplicateModularItem(item)}
            onDeleteModularItem={(item) => void handleDeleteModularItem(item)}
            onToggleModularItemLock={(item) => void handleToggleModularItemLock(item)}
            onCommitModularSource={(item) => void handleCommitModularSource(item)}
            onExportFullBackupZip={() => void handleExportFullBackupZip()}
            onImportFullRestoreZip={(file) => void handleImportFullRestoreZip(file)}
            onClose={() => setHairPanelOpen(false)}
          />
        )}
      </main>
    </div>
  );
}
