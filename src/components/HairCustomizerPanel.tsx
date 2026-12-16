import { useEffect, useState } from 'react';
import {
  BookmarkCheck,
  Check,
  Copy,
  Download,
  FolderOpen,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  type HeadConfig,
  type HeadShapeId,
  HEAD_SHAPE_PRESETS,
} from '../studio/headEngine';
import {
  type AccessoryConfig,
  ACCESSORY_OPTIONS,
  EMPTY_ACCESSORY_CONFIG,
} from '../studio/accessoriesEngine';
import {
  type ExternalHairConfig,
  type ExternalMaterialMode,
} from '../studio/gltfHairLoader';
import {
  getAccessoryThumbnail,
  getFaceThumbnail,
  getHeadThumbnail,
  getOutfitThumbnail,
} from '../studio/thumbnailRenderer';
import {
  type OutfitFittingConfig,
  type OutfitId,
  CLOTHING_LIBRARY,
  DEFAULT_OUTFIT_FITTING,
  isCustomClothingId,
  sanitizeOutfitId,
} from '../studio/clothingEngine';
import {
  type ClothingGarmentScope,
  type CustomClothingFitConfig,
} from '../studio/gltfClothingLoader';
import {
  type ExpressionKey,
  type EyeCustomConfig,
  type FaceStyleId,
  BROW_SHAPE_OPTIONS,
  BROW_SLIT_OPTIONS,
  EXPRESSION_PRESETS,
  EYE_DESIGN_OPTIONS,
  IRIS_COLOR_SWATCHES,
} from '../studio/faceEngine';
import { type StoredGlbHairRecord, cleanGlbDisplayName } from '../studio/externalHairStorage';
import { type MotionTestMode } from '../studio/engine';
import type { StudioViewKey } from '../studio/sessionStorage';
import { LUMI_DEFAULT_HAIR_ASSET, STANDARD_MAIN_PRESET_ID } from '../studio/permanentCharacter';
import {
  type BodyProfileId,
  type BodyScaleVec,
  type CharacterTypeId,
  BODY_PROFILE_OPTIONS,
  BODY_PROFILE_SPECS,
  CHARACTER_TYPE_OPTIONS,
  CHARACTER_TYPE_SPECS,
  SKIN_COLOR_SWATCHES,
  inferCharacterType,
} from '../studio/bodyProfile';
import type { ModularCategory, ModularLibraryItem } from '../studio/modularLibraryModels';
import { ModularCategoryLibraryBar } from './ModularCategoryLibraryBar';

export interface ImportedGlbHairItem {
  id: string;
  name: string;
  fileName: string;
  thumbnail: string;
  config: ExternalHairConfig;
}

export interface CharacterLockedSnapshot {
  id: string;
  name: string;
  characterType: CharacterTypeId;
  bodyProfile: BodyProfileId;
  bodyScale: { x: number; y: number; z: number };
  head: HeadConfig;
  faceStyle: FaceStyleId;
  eyeConfig: EyeCustomConfig;
  gaze: { x: number; y: number };
  autoBlink: boolean;
  expression: ExpressionKey;
  expressionIntensity?: number;
  skinColor: string;
  outfitStyle: string;
  outfitFitting: OutfitFittingConfig;
  outfitFittingMap?: Record<string, OutfitFittingConfig>;
  customOutfitFitMap?: Record<string, CustomClothingFitConfig>;
  accessories: AccessoryConfig;
  externalConfig: ExternalHairConfig;
  hairAssetMeta?: {
    id: string;
    name: string;
    fileName: string;
    mimeType: string;
    assetUrl?: string | null;
  } | null;
  motionMode: MotionTestMode;
  outlineOn: boolean;
  showReference: boolean;
  camera: {
    pos: [number, number, number];
    target: [number, number, number];
    activeView: StudioViewKey | null;
  };
  thumbnail?: string;
  lockedVersion: number;
  lockedAt: number;
  storageVersion: number;
}

export interface CharacterPreset {
  id: string;
  name: string;
  characterType?: CharacterTypeId;
  locked?: boolean;
  lockedVersion?: number;
  storageVersion?: number;
  lastLockedSnapshot?: CharacterLockedSnapshot | null;
  glbAssetUrl?: string | null;
  isPermanentSource?: boolean;
  thumbnail?: string;
  createdAt?: number;
  schemaVersion?: number;
  updatedAt?: number;
  head: HeadConfig;
  accessories: AccessoryConfig;
  faceStyle?: FaceStyleId;
  eyeConfig?: EyeCustomConfig;
  gaze?: { x: number; y: number };
  autoBlink?: boolean;
  expression?: ExpressionKey;
  expressionIntensity?: number;
  skinColor?: string;
  outfitStyle?: string;
  outfitFitting?: OutfitFittingConfig;
  outfitFittingMap?: Record<string, OutfitFittingConfig>;
  customOutfitFitMap?: Record<string, CustomClothingFitConfig>;
  bodyProfile?: BodyProfileId;
  bodyScale?: { x: number; y: number; z: number };
  externalConfig?: ExternalHairConfig;
  glbRecord?: StoredGlbHairRecord | null;
  motionMode?: MotionTestMode;
  outlineOn?: boolean;
  showReference?: boolean;
  camera?: {
    pos: [number, number, number];
    target: [number, number, number];
    activeView: StudioViewKey | null;
  };
}

export type CustomizerTab = 'face' | 'head' | 'hair' | 'clothing' | 'accessories' | 'presets';

interface HairCustomizerPanelProps {
  head: HeadConfig;
  accessories: AccessoryConfig;
  faceStyle: FaceStyleId;
  eyeConfig: EyeCustomConfig;
  gaze: { x: number; y: number };
  autoBlink: boolean;
  expression: ExpressionKey;
  expressionIntensity: number;
  bodyProfile: BodyProfileId;
  characterType: CharacterTypeId;
  bodyScale: BodyScaleVec;
  skinColor: string;
  outfitStyle: OutfitId;
  outfitFitting: OutfitFittingConfig;
  customClothingFit: CustomClothingFitConfig;
  clothingLoading: boolean;
  clothingError: string | null;
  clothingNotice: string | null;
  activeTab: CustomizerTab;
  externalConfig: ExternalHairConfig;
  importedHairs: ImportedGlbHairItem[];
  editingImportedId: string | null;
  importedSavedNotice: boolean;
  externalLoading: boolean;
  externalError: string | null;
  presets: CharacterPreset[];
  activePresetId: string | null;
  permanentSavingId: string | null;
  exportingPackage: boolean;
  appliedNotice: boolean;
  characterSavedNotice: boolean;
  independentSavedNotice: boolean;
  profileTransferNotice: string | null;
  profileTransferError: string | null;
  profileImporting: boolean;
  onChangeTab: (tab: CustomizerTab) => void;
  onChangeFaceStyle: (next: FaceStyleId) => void;
  onChangeEyeConfig: (next: EyeCustomConfig) => void;
  onResetEyeConfig: () => void;
  onChangeGaze: (gx: number, gy: number) => void;
  onTriggerBlink: () => void;
  onToggleAutoBlink: () => void;
  onChangeExpression: (key: ExpressionKey) => void;
  onChangeExpressionIntensity: (intensity: number) => void;
  onChangeHead: (next: HeadConfig) => void;
  onSelectHeadPreset: (shape: HeadShapeId) => void;
  onChangeAccessories: (next: AccessoryConfig) => void;
  onChangeBodyProfile: (next: BodyProfileId) => void;
  onChangeCharacterType: (type: CharacterTypeId, applyTypeDefaults?: boolean) => void;
  onChangeBodyScale: (scale: BodyScaleVec) => void;
  onResetBodyScaleToTypeDefault: () => void;
  onChangeSkinColor: (hex: string) => void;
  onChangeOutfitStyle: (next: OutfitId) => void;
  onChangeOutfitFitting: (next: OutfitFittingConfig) => void;
  onResetOutfitFitting: () => void;
  onUploadClothingFile: (file: File) => void;
  onChangeCustomClothingFit: (next: CustomClothingFitConfig) => void;
  onReAutoFitCustomClothing: () => void;
  onResetCustomClothingFit: () => void;
  onSaveIndependentMaleCharacter: () => void;
  onChangeExternalConfig: (next: ExternalHairConfig) => void;
  onUploadExternalFile: (file: File) => void;
  onSelectImportedHair: (id: string) => void;
  onUnequipExternalHair: () => void;
  onStartEditImportedHair: (id: string) => void;
  onCloseEditImportedHair: () => void;
  onRenameImportedHair: (id: string, nextName: string) => void;
  onDeleteImportedHair: (id: string) => void;
  onAutoFitExternalHair: () => void;
  onResetExternalTransform: () => void;
  onSaveExternalSettings: () => void;
  onReset: () => void;
  onApply: () => void;
  onCreateNewCharacter: (
    name: string,
    type: CharacterTypeId,
    mode: 'blank_type' | 'clone_active'
  ) => void;
  onSaveActiveCharacter: () => void;
  onRenamePreset: (id: string, nextName: string) => void;
  onCommitPermanentSource: (preset: CharacterPreset) => void;
  onExportCharacterZip: (preset: CharacterPreset) => void;
  onExportActiveCharacterZip: () => void;
  onExportCharacterProfile: () => void;
  onImportCharacterProfile: (file: File) => void;
  onSavePreset: (name: string) => void;
  onLoadPreset: (preset: CharacterPreset) => void;
  onDuplicatePreset: (preset: CharacterPreset) => void;
  onDeletePreset: (id: string) => void;
  onTogglePresetLock: (id: string) => void;
  modularItems: ModularLibraryItem[];
  modularBusy: boolean;
  modularNotice: string | null;
  modularError: string | null;
  onSaveCurrentToModularLibrary: (category: ModularCategory, name: string) => void;
  onApplyModularItem: (item: ModularLibraryItem) => void;
  onExportModularItemZip: (item: ModularLibraryItem) => void;
  onExportCategoryCollectionZip: (category: ModularCategory) => void;
  onImportCategoryZip: (category: ModularCategory, file: File) => void;
  onRenameModularItem: (item: ModularLibraryItem, nextName: string) => void;
  onDuplicateModularItem: (item: ModularLibraryItem) => void;
  onDeleteModularItem: (item: ModularLibraryItem) => void;
  onToggleModularItemLock: (item: ModularLibraryItem) => void;
  onCommitModularSource: (item: ModularLibraryItem) => void;
  onExportFullBackupZip: () => void;
  onImportFullRestoreZip: (file: File) => void;
  filePersistenceSupported?: boolean | null;
  onClose: () => void;
}

interface SliderRowProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  formatValue?: (v: number) => string;
  onChange: (val: number) => void;
}

function SliderRow({ id, label, value, min, max, step, formatValue, onChange }: SliderRowProps) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-xs">
        <label htmlFor={id} className="font-medium text-zinc-700">
          {label}
        </label>
        <span className="font-mono tabular-nums text-zinc-500">
          {formatValue ? formatValue(value) : value.toFixed(2)}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full h-1.5 bg-zinc-200 rounded-lg appearance-none cursor-pointer accent-zinc-900"
      />
    </div>
  );
}

export function HairCustomizerPanel({
  head,
  accessories,
  faceStyle,
  eyeConfig,
  gaze,
  autoBlink,
  expression,
  expressionIntensity,
  bodyProfile,
  characterType,
  bodyScale,
  skinColor,
  outfitStyle,
  outfitFitting,
  customClothingFit,
  clothingLoading,
  clothingError,
  clothingNotice,
  activeTab,
  externalConfig,
  importedHairs,
  editingImportedId,
  importedSavedNotice,
  externalLoading,
  externalError,
  presets,
  activePresetId,
  permanentSavingId,
  exportingPackage,
  appliedNotice,
  characterSavedNotice,
  independentSavedNotice,
  profileTransferNotice,
  profileTransferError,
  profileImporting,
  onChangeTab,
  onChangeFaceStyle,
  onChangeEyeConfig,
  onResetEyeConfig,
  onChangeGaze,
  onTriggerBlink,
  onToggleAutoBlink,
  onChangeExpression,
  onChangeExpressionIntensity,
  onChangeHead,
  onSelectHeadPreset,
  onChangeAccessories,
  onChangeBodyProfile,
  onChangeCharacterType,
  onChangeBodyScale,
  onResetBodyScaleToTypeDefault,
  onChangeSkinColor,
  onChangeOutfitStyle,
  onChangeOutfitFitting,
  onResetOutfitFitting,
  onUploadClothingFile,
  onChangeCustomClothingFit,
  onReAutoFitCustomClothing,
  onResetCustomClothingFit,
  onSaveIndependentMaleCharacter,
  onChangeExternalConfig,
  onUploadExternalFile,
  onSelectImportedHair,
  onUnequipExternalHair,
  onStartEditImportedHair,
  onCloseEditImportedHair,
  onRenameImportedHair,
  onDeleteImportedHair,
  onAutoFitExternalHair,
  onResetExternalTransform,
  onSaveExternalSettings,
  onReset,
  onApply,
  onCreateNewCharacter,
  onSaveActiveCharacter,
  onRenamePreset,
  onCommitPermanentSource,
  onExportCharacterZip,
  onExportActiveCharacterZip,
  onExportCharacterProfile,
  onImportCharacterProfile,
  onSavePreset,
  onLoadPreset,
  onDuplicatePreset,
  onDeletePreset,
  onTogglePresetLock,
  modularItems,
  modularBusy,
  modularNotice,
  modularError,
  onSaveCurrentToModularLibrary,
  onApplyModularItem,
  onExportModularItemZip,
  onExportCategoryCollectionZip,
  onImportCategoryZip,
  onRenameModularItem,
  onDuplicateModularItem,
  onDeleteModularItem,
  onToggleModularItemLock,
  onCommitModularSource,
  onExportFullBackupZip,
  onImportFullRestoreZip,
  filePersistenceSupported = null,
  onClose,
}: HairCustomizerPanelProps) {
  const [presetName, setPresetName] = useState('');
  const [quickEyePresetName, setQuickEyePresetName] = useState('');
  const [quickSavedNotice, setQuickSavedNotice] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [renamingCharId, setRenamingCharId] = useState<string | null>(null);
  const [renameCharDraft, setRenameCharDraft] = useState('');
  const [confirmDeleteCharId, setConfirmDeleteCharId] = useState<string | null>(null);
  const [confirmLockCharId, setConfirmLockCharId] = useState<string | null>(null);
  const [showNewCharForm, setShowNewCharForm] = useState(false);
  const [newCharName, setNewCharName] = useState('');
  const [newCharType, setNewCharType] = useState<CharacterTypeId>('male_standard');
  const [selectedClothingPreviewId, setSelectedClothingPreviewId] = useState<OutfitId>('vintage_plaid_streetwear');

  // Cached real 3D thumbnails rendered incrementally for the active tab
  const [faceThumbs, setFaceThumbs] = useState<Record<string, string>>({});
  const [headThumbs, setHeadThumbs] = useState<Record<string, string>>({});
  const [accThumbs, setAccThumbs] = useState<Record<string, string>>({});
  const [outfitThumbs, setOutfitThumbs] = useState<Record<string, string>>({});

  useEffect(() => {
    if (activeTab !== 'face') return;
    let cancelled = false;
    let idx = 0;
    let raf = 0;
    const step = () => {
      if (cancelled || idx >= EYE_DESIGN_OPTIONS.length) return;
      const batch: Record<string, string> = {};
      for (let b = 0; b < 2 && idx < EYE_DESIGN_OPTIONS.length; b++, idx++) {
        const opt = EYE_DESIGN_OPTIONS[idx];
        batch[`${head.shape}:${opt.id}:${eyeConfig.irisColor}:${skinColor}`] = getFaceThumbnail(
          head,
          opt.id,
          eyeConfig,
          skinColor
        );
      }
      setFaceThumbs((prev) => ({ ...prev, ...batch }));
      if (idx < EYE_DESIGN_OPTIONS.length) {
        raf = window.requestAnimationFrame(step);
      }
    };
    raf = window.requestAnimationFrame(step);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
    };
  }, [activeTab, head.shape, eyeConfig.irisColor, skinColor]);

  useEffect(() => {
    if (activeTab !== 'head') return;
    let cancelled = false;
    let idx = 0;
    let raf = 0;
    const step = () => {
      if (cancelled || idx >= HEAD_SHAPE_PRESETS.length) return;
      const batch: Record<string, string> = {};
      for (let b = 0; b < 2 && idx < HEAD_SHAPE_PRESETS.length; b++, idx++) {
        const p = HEAD_SHAPE_PRESETS[idx];
        batch[p.id] = getHeadThumbnail(p.config);
      }
      setHeadThumbs((prev) => ({ ...prev, ...batch }));
      if (idx < HEAD_SHAPE_PRESETS.length) {
        raf = window.requestAnimationFrame(step);
      }
    };
    raf = window.requestAnimationFrame(step);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
    };
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== 'accessories') return;
    let cancelled = false;
    const keys: Array<keyof AccessoryConfig | 'none'> = ['none', ...ACCESSORY_OPTIONS.map((a) => a.key)];
    let idx = 0;
    let raf = 0;
    const step = () => {
      if (cancelled || idx >= keys.length) return;
      const batch: Record<string, string> = {};
      for (let b = 0; b < 2 && idx < keys.length; b++, idx++) {
        const k = keys[idx];
        const cacheKey = `${head.shape}:${k}`;
        batch[cacheKey] = getAccessoryThumbnail(head, k);
      }
      setAccThumbs((prev) => ({ ...prev, ...batch }));
      if (idx < keys.length) {
        raf = window.requestAnimationFrame(step);
      }
    };
    raf = window.requestAnimationFrame(step);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
    };
  }, [activeTab, head]);

  useEffect(() => {
    if (activeTab !== 'clothing') return;
    let cancelled = false;
    let idx = 0;
    let raf = 0;
    const step = () => {
      if (cancelled || idx >= CLOTHING_LIBRARY.length) return;
      const item = CLOTHING_LIBRARY[idx++];
      const fit =
        item.id === 'vintage_plaid_streetwear'
          ? outfitFitting
          : DEFAULT_OUTFIT_FITTING;
      const url = getOutfitThumbnail(item.id, fit, bodyProfile);
      setOutfitThumbs((prev) => ({ ...prev, [item.id]: url }));
      if (idx < CLOTHING_LIBRARY.length) {
        raf = window.requestAnimationFrame(step);
      }
    };
    raf = window.requestAnimationFrame(step);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
    };
  }, [activeTab, outfitFitting, bodyProfile]);

  const noAccessories =
    !accessories.clips &&
    !accessories.bows &&
    !accessories.flowers &&
    !accessories.headband &&
    !accessories.bonnet &&
    !accessories.hat &&
    !accessories.headphones;

  const toggleAccessory = (key: keyof AccessoryConfig) => {
    onChangeAccessories({
      ...accessories,
      [key]: !accessories[key],
    });
  };

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = presetName.trim();
    if (!trimmed) return;
    onSavePreset(trimmed);
    setPresetName('');
  };

  const editingItem = editingImportedId
    ? importedHairs.find((item) => item.id === editingImportedId) ?? null
    : null;

  const handleAxisScaleChange = (axis: 'scaleX' | 'scaleY' | 'scaleZ', nextVal: number) => {
    const clampAxis = (v: number) => Math.max(0.25, Math.min(2.5, Number(v.toFixed(2))));
    const clampedNext = clampAxis(nextVal);
    if (!externalConfig.lockAspectRatio) {
      onChangeExternalConfig({ ...externalConfig, [axis]: clampedNext });
      return;
    }
    const prevAxis = Math.max(0.01, externalConfig[axis]);
    const ratio = clampedNext / prevAxis;
    onChangeExternalConfig({
      ...externalConfig,
      scaleX: axis === 'scaleX' ? clampedNext : clampAxis(externalConfig.scaleX * ratio),
      scaleY: axis === 'scaleY' ? clampedNext : clampAxis(externalConfig.scaleY * ratio),
      scaleZ: axis === 'scaleZ' ? clampedNext : clampAxis(externalConfig.scaleZ * ratio),
    });
  };

  return (
    <aside
      aria-label="Studio Kustomisasi Kepala dan Rambut"
      className={`absolute sm:static sm:inset-auto sm:w-[410px] shrink-0 bg-white border-l border-zinc-900/12 shadow-xl z-40 flex flex-col ${
        editingItem && activeTab === 'hair' ? 'top-[42%] inset-x-0 bottom-0' : 'inset-0'
      }`}
    >
      {/* Panel Header */}
      <div className="px-4 py-3 border-b border-zinc-900/10 flex items-center justify-between shrink-0">
        <div>
          <h2 className="text-sm font-bold text-zinc-900">Studio Kustomisasi</h2>
          <p className="text-xs text-zinc-500">Wajah, kepala, rambut, pakaian, tipe tubuh &amp; karakter</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup studio kustomisasi"
          className="p-2 rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Category Tabs (single-line mobile-friendly scrollable bar) */}
      <div className="px-3 py-2 border-b border-zinc-900/10 bg-zinc-50 shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto">
          {(
            [
              { id: 'face', label: 'Wajah' },
              { id: 'head', label: 'Kepala' },
              { id: 'hair', label: 'Rambut' },
              { id: 'clothing', label: 'Pakaian' },
              { id: 'presets', label: 'Karakter' },
              { id: 'accessories', label: 'Aksesori' },
            ] as const
          ).map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onChangeTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-zinc-900 text-white'
                    : 'text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-950'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
        {/* ==================== TAB 0: WAJAH -> KATEGORI MATA ==================== */}
        {activeTab === 'face' && (
          <>
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-900">Kategori: Mata</h3>
                <span className="text-xs text-zinc-500 tabular-nums">{EYE_DESIGN_OPTIONS.length} desain</span>
              </div>
              <p className="text-xs text-zinc-500">
                Setiap desain mata mempertahankan bentuk, iris, bulu mata, eyeliner, dan kelopaknya di seluruh {EXPRESSION_PRESETS.length} ekspresi &amp; kedipan.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {EYE_DESIGN_OPTIONS.map((opt) => {
                  const active = faceStyle === opt.id;
                  const thumb = faceThumbs[`${head.shape}:${opt.id}:${eyeConfig.irisColor}:${skinColor}`];
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeFaceStyle(opt.id)}
                      className={`group flex flex-col overflow-hidden rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'border-zinc-900 ring-2 ring-zinc-900/15 bg-zinc-50'
                          : 'border-zinc-900/12 bg-white hover:border-zinc-900/35'
                      }`}
                    >
                      <div className="aspect-square w-full bg-[#f1f3f8] overflow-hidden flex items-center justify-center">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={opt.label}
                            className="w-full h-full object-cover block"
                          />
                        ) : (
                          <span className="text-[11px] text-zinc-400">Render 3D...</span>
                        )}
                      </div>
                      <div className="px-2 py-1.5">
                        <div className="text-[11px] font-semibold text-zinc-900 truncate">
                          {opt.label}
                        </div>
                        <div className="text-[10px] text-zinc-500 truncate">
                          {opt.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <hr className="border-zinc-900/8" />

            {/* Iris Color */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-900">Warna Iris</h3>
                <span className="text-xs font-mono uppercase tabular-nums text-zinc-500">
                  {eyeConfig.irisColor === 'default'
                    ? EYE_DESIGN_OPTIONS.find((d) => d.id === faceStyle)?.defaultIrisHex ?? '#281e22'
                    : eyeConfig.irisColor}
                </span>
              </div>
              <div className="flex items-center flex-wrap gap-2">
                {IRIS_COLOR_SWATCHES.map((sw) => {
                  const active = eyeConfig.irisColor.toLowerCase() === sw.value.toLowerCase();
                  return (
                    <button
                      key={sw.value}
                      type="button"
                      title={sw.label}
                      aria-label={`Warna iris ${sw.label}`}
                      onClick={() => onChangeEyeConfig({ ...eyeConfig, irisColor: sw.value })}
                      className={`w-7 h-7 rounded-lg border transition-transform cursor-pointer ${
                        active
                          ? 'border-zinc-900 ring-2 ring-zinc-900/25 scale-105'
                          : 'border-zinc-900/15 hover:scale-105'
                      }`}
                      style={{ background: sw.swatch }}
                    />
                  );
                })}
                <label
                  title="Pilih warna iris kustom"
                  className="inline-flex items-center gap-1.5 px-2.5 h-7 rounded-lg border border-zinc-900/15 bg-zinc-50 hover:bg-zinc-100 text-xs font-medium text-zinc-700 cursor-pointer"
                >
                  <input
                    type="color"
                    value={
                      eyeConfig.irisColor === 'default'
                        ? EYE_DESIGN_OPTIONS.find((d) => d.id === faceStyle)?.defaultIrisHex ?? '#281e22'
                        : eyeConfig.irisColor
                    }
                    onChange={(e) => onChangeEyeConfig({ ...eyeConfig, irisColor: e.target.value })}
                    className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
                  />
                  <span>Kustom</span>
                </label>
              </div>
            </section>

            <hr className="border-zinc-900/8" />

            {/* Geometry & Position Real-Time Sliders */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-900">Bentuk &amp; Posisi Mata</h3>
                <button
                  type="button"
                  onClick={onResetEyeConfig}
                  className="text-[11px] font-medium text-zinc-500 hover:text-zinc-900 cursor-pointer"
                >
                  Reset Mata
                </button>
              </div>

              <SliderRow
                id="eye-size"
                label="Ukuran Mata"
                value={eyeConfig.size}
                min={0.78}
                max={1.26}
                step={0.02}
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(size) => onChangeEyeConfig({ ...eyeConfig, size })}
              />
              <SliderRow
                id="eye-width"
                label="Lebar Mata"
                value={eyeConfig.width}
                min={0.78}
                max={1.26}
                step={0.02}
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(width) => onChangeEyeConfig({ ...eyeConfig, width })}
              />
              <SliderRow
                id="eye-height"
                label="Tinggi Mata"
                value={eyeConfig.height}
                min={0.75}
                max={1.28}
                step={0.02}
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(height) => onChangeEyeConfig({ ...eyeConfig, height })}
              />
              <SliderRow
                id="eye-spacing"
                label="Jarak Antarmata"
                value={eyeConfig.spacing}
                min={0.82}
                max={1.22}
                step={0.02}
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(spacing) => onChangeEyeConfig({ ...eyeConfig, spacing })}
              />
              <SliderRow
                id="eye-offx"
                label="Posisi Horizontal Mata"
                value={eyeConfig.offsetX}
                min={-16}
                max={16}
                step={1}
                formatValue={(v) => (v >= 0 ? `+${v}` : `${v}`)}
                onChange={(offsetX) => onChangeEyeConfig({ ...eyeConfig, offsetX })}
              />
              <SliderRow
                id="eye-offy"
                label="Posisi Vertikal Mata"
                value={eyeConfig.offsetY}
                min={-18}
                max={18}
                step={1}
                formatValue={(v) => (v >= 0 ? `+${v}` : `${v}`)}
                onChange={(offsetY) => onChangeEyeConfig({ ...eyeConfig, offsetY })}
              />
              <SliderRow
                id="eye-tilt"
                label="Kemiringan Mata"
                value={eyeConfig.tiltDeg}
                min={-16}
                max={16}
                step={1}
                formatValue={(v) => `${v > 0 ? '+' : ''}${v}°`}
                onChange={(tiltDeg) => onChangeEyeConfig({ ...eyeConfig, tiltDeg })}
              />
            </section>

            <hr className="border-zinc-900/8" />

            {/* Iris, Lashes, Highlights, Brow & Blush */}
            <section className="space-y-3">
              <h3 className="text-xs font-semibold text-zinc-900">Detail Iris, Bulu Mata, Alis &amp; Blush</h3>
              <SliderRow
                id="eye-iris-size"
                label="Ukuran Iris"
                value={eyeConfig.irisSize}
                min={0.76}
                max={1.24}
                step={0.02}
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(irisSize) => onChangeEyeConfig({ ...eyeConfig, irisSize })}
              />
              <SliderRow
                id="eye-pupil-size"
                label="Ukuran Pupil"
                value={eyeConfig.pupilSize}
                min={0.65}
                max={1.35}
                step={0.02}
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(pupilSize) => onChangeEyeConfig({ ...eyeConfig, pupilSize })}
              />
              <SliderRow
                id="eye-lash-len"
                label="Panjang Bulu Mata"
                value={eyeConfig.lashLength}
                min={0.65}
                max={1.45}
                step={0.02}
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(lashLength) => onChangeEyeConfig({ ...eyeConfig, lashLength })}
              />
              <SliderRow
                id="eye-lash-thk"
                label="Ketebalan Bulu Mata"
                value={eyeConfig.lashThickness}
                min={0.65}
                max={1.45}
                step={0.02}
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(lashThickness) => onChangeEyeConfig({ ...eyeConfig, lashThickness })}
              />
              <SliderRow
                id="eye-hi"
                label="Intensitas Highlight"
                value={eyeConfig.highlightIntensity}
                min={0}
                max={1.4}
                step={0.05}
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(highlightIntensity) => onChangeEyeConfig({ ...eyeConfig, highlightIntensity })}
              />

              <div className="space-y-1.5 pt-1">
                <span className="text-xs font-medium text-zinc-700 block">Bentuk Alis</span>
                <div className="flex items-center flex-wrap gap-1.5">
                  {BROW_SHAPE_OPTIONS.map((b) => {
                    const active = eyeConfig.browShape === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => onChangeEyeConfig({ ...eyeConfig, browShape: b.id })}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-zinc-900 text-white border-zinc-900'
                            : 'bg-white text-zinc-700 border-zinc-900/15 hover:bg-zinc-50'
                        }`}
                      >
                        {b.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <SliderRow
                id="eye-brow-thk"
                label="Ketebalan Alis"
                value={eyeConfig.browThickness}
                min={0.5}
                max={4.2}
                step={0.05}
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(browThickness) => onChangeEyeConfig({ ...eyeConfig, browThickness })}
              />
              <SliderRow
                id="eye-brow-spacing"
                label="Jarak Antaralis"
                value={eyeConfig.browSpacing}
                min={0.7}
                max={1.35}
                step={0.02}
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(browSpacing) => onChangeEyeConfig({ ...eyeConfig, browSpacing })}
              />
              <div className="space-y-1.5 pt-1">
                <span className="text-xs font-medium text-zinc-700 block">Potongan Alis (Slit)</span>
                <div className="flex items-center flex-wrap gap-1.5">
                  {BROW_SLIT_OPTIONS.map((s) => {
                    const active = eyeConfig.browSlit === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => onChangeEyeConfig({ ...eyeConfig, browSlit: s.id })}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-zinc-900 text-white border-zinc-900'
                            : 'bg-white text-zinc-700 border-zinc-900/15 hover:bg-zinc-50'
                        }`}
                      >
                        {s.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <SliderRow
                id="eye-blush"
                label="Intensitas Blush"
                value={eyeConfig.blushIntensity}
                min={0}
                max={1.4}
                step={0.05}
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(blushIntensity) => onChangeEyeConfig({ ...eyeConfig, blushIntensity })}
              />
            </section>

            <hr className="border-zinc-900/8" />

            {/* Facial Expressions V2 + 0-100% Intensity */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-semibold text-zinc-900">Ekspresi Wajah &amp; Intensitas</h3>
                  <p className="text-[11px] text-zinc-500">
                    {EXPRESSION_PRESETS.length} ekspresi dengan transisi halus 0–100%, kompatibel kedipan &amp; lip-sync.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onChangeExpression('netral');
                    onChangeExpressionIntensity(1);
                  }}
                  className="text-[11px] font-medium text-zinc-500 hover:text-zinc-900 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Reset Netral
                </button>
              </div>

              <SliderRow
                id="face-expression-intensity"
                label="Intensitas Ekspresi"
                value={expressionIntensity}
                min={0}
                max={1}
                step={0.05}
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={onChangeExpressionIntensity}
              />

              <div className="grid grid-cols-3 gap-1.5">
                {EXPRESSION_PRESETS.map((exp) => {
                  const active = expression === exp.key;
                  return (
                    <button
                      key={exp.key}
                      type="button"
                      onClick={() => onChangeExpression(exp.key)}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-medium border text-center truncate transition-colors cursor-pointer ${
                        active
                          ? 'bg-zinc-900 text-white border-zinc-900'
                          : 'bg-white text-zinc-700 border-zinc-900/15 hover:bg-zinc-50'
                      }`}
                    >
                      {exp.label}
                    </button>
                  );
                })}
              </div>
            </section>

            <hr className="border-zinc-900/8" />

            {/* Gaze Direction & Blink Test */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-900">Arah Pandangan &amp; Kedipan</h3>
                <button
                  type="button"
                  onClick={() => onChangeGaze(0, 0)}
                  className="text-[11px] font-medium text-zinc-500 hover:text-zinc-900 cursor-pointer"
                >
                  Pusatkan
                </button>
              </div>

              <div className="flex items-center flex-wrap gap-1.5">
                {[
                  { label: 'Kiri', gx: -0.75, gy: 0 },
                  { label: 'Tengah', gx: 0, gy: 0 },
                  { label: 'Kanan', gx: 0.75, gy: 0 },
                  { label: 'Atas', gx: 0, gy: -0.65 },
                  { label: 'Bawah', gx: 0, gy: 0.65 },
                ].map((pos) => (
                  <button
                    key={pos.label}
                    type="button"
                    onClick={() => onChangeGaze(pos.gx, pos.gy)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      Math.abs(gaze.x - pos.gx) < 0.08 && Math.abs(gaze.y - pos.gy) < 0.08
                        ? 'bg-zinc-900 text-white border-zinc-900'
                        : 'bg-white text-zinc-700 border-zinc-900/15 hover:bg-zinc-50'
                    }`}
                  >
                    {pos.label}
                  </button>
                ))}
              </div>

              <SliderRow
                id="eye-gaze-x"
                label="Pandangan Kiri / Kanan"
                value={gaze.x}
                min={-1}
                max={1}
                step={0.05}
                onChange={(gx) => onChangeGaze(gx, gaze.y)}
              />
              <SliderRow
                id="eye-gaze-y"
                label="Pandangan Atas / Bawah"
                value={gaze.y}
                min={-1}
                max={1}
                step={0.05}
                onChange={(gy) => onChangeGaze(gaze.x, gy)}
              />

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onTriggerBlink}
                  className="flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 whitespace-nowrap cursor-pointer"
                >
                  Uji Kedipan Mata
                </button>
                <button
                  type="button"
                  onClick={onToggleAutoBlink}
                  className={`py-1.5 px-3 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 cursor-pointer ${
                    autoBlink
                      ? 'bg-zinc-100 text-zinc-900 border-zinc-400'
                      : 'bg-white text-zinc-600 border-zinc-900/15'
                  }`}
                >
                  {autoBlink ? 'Auto Kedip: Aktif' : 'Auto Kedip: Nonaktif'}
                </button>
              </div>
            </section>

            <hr className="border-zinc-900/8" />

            {/* Quick Save Preset right inside Mata category */}
            <section className="space-y-2">
              <h3 className="text-xs font-semibold text-zinc-900">Simpan Preset Mata &amp; Karakter</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const trimmed = quickEyePresetName.trim();
                  if (!trimmed) return;
                  onSavePreset(trimmed);
                  setQuickEyePresetName('');
                  setQuickSavedNotice(true);
                  window.setTimeout(() => setQuickSavedNotice(false), 1600);
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={quickEyePresetName}
                  onChange={(e) => setQuickEyePresetName(e.target.value)}
                  placeholder="Nama preset baru..."
                  maxLength={36}
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-zinc-50 border border-zinc-900/15 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900"
                />
                <button
                  type="submit"
                  disabled={!quickEyePresetName.trim()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {quickSavedNotice ? 'Tersimpan' : 'Simpan Preset'}
                </button>
              </form>
            </section>

            <hr className="border-zinc-900/8" />

            <ModularCategoryLibraryBar
              category="face"
              items={modularItems}
              busy={modularBusy}
              onSaveCurrent={onSaveCurrentToModularLibrary}
              onApplyItem={onApplyModularItem}
              onExportItemZip={onExportModularItemZip}
              onExportCollectionZip={onExportCategoryCollectionZip}
              onImportCategoryZip={onImportCategoryZip}
              onRenameItem={onRenameModularItem}
              onDuplicateItem={onDuplicateModularItem}
              onDeleteItem={onDeleteModularItem}
              onToggleLockItem={onToggleModularItemLock}
              onCommitSourceItem={onCommitModularSource}
            />
          </>
        )}
        {/* ==================== TAB 1: HEAD ENGINE ==================== */}
        {activeTab === 'head' && (
          <>
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-900">Bentuk Kepala (Tanpa Rambut)</h3>
                <span className="text-xs text-zinc-500 tabular-nums">{HEAD_SHAPE_PRESETS.length} model</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {HEAD_SHAPE_PRESETS.map((preset) => {
                  const active = head.shape === preset.id;
                  const thumb = headThumbs[preset.id];
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onSelectHeadPreset(preset.id)}
                      className={`group flex flex-col overflow-hidden rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'border-zinc-900 ring-2 ring-zinc-900/15 bg-zinc-50'
                          : 'border-zinc-900/12 bg-white hover:border-zinc-900/35'
                      }`}
                    >
                      <div className="aspect-square w-full bg-[#f1f3f8] overflow-hidden flex items-center justify-center">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={preset.label}
                            className="w-full h-full object-cover block"
                          />
                        ) : (
                          <span className="text-[11px] text-zinc-400">Render 3D...</span>
                        )}
                      </div>
                      <div className="px-2 py-1.5">
                        <div className="text-[11px] font-semibold text-zinc-900 truncate">
                          {preset.label}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <hr className="border-zinc-900/8" />

            <section className="space-y-3">
              <h3 className="text-xs font-semibold text-zinc-900">Proporsi &amp; Lengkungan Kepala</h3>
              <SliderRow
                id="head-width"
                label="Lebar Kepala"
                value={head.width}
                min={0.68}
                max={0.96}
                step={0.01}
                onChange={(width) => onChangeHead({ ...head, width })}
              />
              <SliderRow
                id="head-height"
                label="Tinggi Kepala"
                value={head.height}
                min={0.60}
                max={0.84}
                step={0.01}
                onChange={(height) => onChangeHead({ ...head, height })}
              />
              <SliderRow
                id="head-depth"
                label="Kedalaman Kepala"
                value={head.depth}
                min={0.64}
                max={0.86}
                step={0.01}
                onChange={(depth) => onChangeHead({ ...head, depth })}
              />
              <SliderRow
                id="head-topcurve"
                label="Kelengkungan Bagian Atas"
                value={head.topCurve}
                min={0}
                max={1}
                step={0.02}
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(topCurve) => onChangeHead({ ...head, topCurve })}
              />
              <SliderRow
                id="head-corner"
                label="Kebulatan Sudut Kepala"
                value={head.cornerRadius}
                min={0.03}
                max={0.18}
                step={0.005}
                formatValue={(v) => v.toFixed(3)}
                onChange={(cornerRadius) => onChangeHead({ ...head, cornerRadius })}
              />
            </section>

            <hr className="border-zinc-900/8" />

            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-900">Warna Kulit Karakter</h3>
                <span className="text-xs font-mono uppercase tabular-nums text-zinc-500">
                  {skinColor}
                </span>
              </div>
              <div className="flex items-center flex-wrap gap-2">
                {SKIN_COLOR_SWATCHES.map((sw) => {
                  const active = skinColor.toLowerCase() === sw.hex.toLowerCase();
                  return (
                    <button
                      key={sw.hex}
                      type="button"
                      title={sw.label}
                      aria-label={`Warna kulit ${sw.label}`}
                      onClick={() => onChangeSkinColor(sw.hex)}
                      className={`w-7 h-7 rounded-lg border transition-transform cursor-pointer ${
                        active
                          ? 'border-zinc-900 ring-2 ring-zinc-900/25 scale-105'
                          : 'border-zinc-900/15 hover:scale-105'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  );
                })}
                <label
                  title="Pilih warna kulit kustom"
                  className="inline-flex items-center gap-1.5 px-2.5 h-7 rounded-lg border border-zinc-900/15 bg-zinc-50 hover:bg-zinc-100 text-xs font-medium text-zinc-700 cursor-pointer"
                >
                  <input
                    type="color"
                    value={skinColor}
                    onChange={(e) => onChangeSkinColor(e.target.value)}
                    className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
                  />
                  <span>Kustom</span>
                </label>
              </div>
            </section>

            <hr className="border-zinc-900/8" />

            <ModularCategoryLibraryBar
              category="head"
              items={modularItems}
              busy={modularBusy}
              onSaveCurrent={onSaveCurrentToModularLibrary}
              onApplyItem={onApplyModularItem}
              onExportItemZip={onExportModularItemZip}
              onExportCollectionZip={onExportCategoryCollectionZip}
              onImportCategoryZip={onImportCategoryZip}
              onRenameItem={onRenameModularItem}
              onDuplicateItem={onDuplicateModularItem}
              onDeleteItem={onDeleteModularItem}
              onToggleLockItem={onToggleModularItemLock}
              onCommitSourceItem={onCommitModularSource}
            />
          </>
        )}

        {/* ==================== TAB: CLOTHING LIBRARY & PROPORSI TUBUH R15 ==================== */}
        {activeTab === 'clothing' && (
          <>
            {/* 9 Character Types + R15 Rig & Manual Proportions */}
            <section className="p-3 rounded-xl border border-zinc-900/15 bg-zinc-50 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-zinc-900">Tipe &amp; Proporsi Tubuh Karakter</h3>
                  <p className="text-[11px] text-zinc-500">
                    9 tipe karakter dengan konfigurasi tubuh independen yang dapat disesuaikan manual.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onResetBodyScaleToTypeDefault}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-white border border-zinc-900/15 text-zinc-700 hover:bg-zinc-100 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Default Tipe</span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {CHARACTER_TYPE_OPTIONS.map((spec) => {
                  const active = characterType === spec.id;
                  return (
                    <button
                      key={spec.id}
                      type="button"
                      title={spec.description}
                      onClick={() => onChangeCharacterType(spec.id, true)}
                      className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
                        active
                          ? 'border-zinc-900 ring-2 ring-zinc-900/15 bg-white'
                          : 'border-zinc-900/12 bg-white/75 hover:border-zinc-900/35'
                      }`}
                    >
                      <div className="text-[11px] font-semibold text-zinc-900 leading-tight truncate">
                        {spec.label}
                      </div>
                      <div className="text-[9px] text-zinc-500 mt-0.5 truncate">
                        {spec.category}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2.5 pt-2 border-t border-zinc-900/10">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-zinc-800">Penyesuaian Skala Tubuh Manual</span>
                  <span className="text-[10px] font-mono text-zinc-500">
                    {CHARACTER_TYPE_SPECS[characterType].label}
                  </span>
                </div>
                <SliderRow
                  id="body-scale-y"
                  label="Tinggi Tubuh (Y)"
                  value={bodyScale.y}
                  min={0.72}
                  max={1.18}
                  step={0.01}
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                  onChange={(y) => onChangeBodyScale({ ...bodyScale, y })}
                />
                <SliderRow
                  id="body-scale-x"
                  label="Lebar Tubuh & Bahu (X)"
                  value={bodyScale.x}
                  min={0.78}
                  max={1.18}
                  step={0.01}
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                  onChange={(x) => onChangeBodyScale({ ...bodyScale, x })}
                />
                <SliderRow
                  id="body-scale-z"
                  label="Kedalaman Tubuh (Z)"
                  value={bodyScale.z}
                  min={0.78}
                  max={1.18}
                  step={0.01}
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                  onChange={(z) => onChangeBodyScale({ ...bodyScale, z })}
                />
              </div>

              <div className="space-y-1.5 pt-2 border-t border-zinc-900/10">
                <span className="text-[11px] font-semibold text-zinc-800 block">Geometri Dasar Rig R15</span>
                <div className="grid grid-cols-1 gap-1.5">
                  {BODY_PROFILE_OPTIONS.map((spec) => {
                    const active = bodyProfile === spec.id;
                    return (
                      <button
                        key={spec.id}
                        type="button"
                        onClick={() => onChangeBodyProfile(spec.id)}
                        className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
                          active
                            ? 'border-zinc-900 ring-2 ring-zinc-900/15 bg-white'
                            : 'border-zinc-900/12 bg-white/70 hover:border-zinc-900/35'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-zinc-900">{spec.label}</span>
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                              active
                                ? 'bg-zinc-900 text-white'
                                : 'bg-zinc-200/70 text-zinc-600'
                            }`}
                          >
                            {active ? 'Aktif' : spec.subtitle}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {bodyProfile === 'male_r15_blocky' && (
                <button
                  type="button"
                  onClick={onSaveIndependentMaleCharacter}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  {independentSavedNotice ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Tersimpan di Character Library</span>
                    </>
                  ) : (
                    <>
                      <BookmarkCheck className="w-3.5 h-3.5" />
                      <span>Simpan sebagai Karakter Cowok Independen</span>
                    </>
                  )}
                </button>
              )}

              <ModularCategoryLibraryBar
                category="body"
                items={modularItems}
                busy={modularBusy}
                onSaveCurrent={onSaveCurrentToModularLibrary}
                onApplyItem={onApplyModularItem}
                onExportItemZip={onExportModularItemZip}
                onExportCollectionZip={onExportCategoryCollectionZip}
                onImportCategoryZip={onImportCategoryZip}
                onRenameItem={onRenameModularItem}
                onDuplicateItem={onDuplicateModularItem}
                onDeleteItem={onDeleteModularItem}
                onToggleLockItem={onToggleModularItemLock}
                onCommitSourceItem={onCommitModularSource}
              />
            </section>

            <hr className="border-zinc-900/8" />

            <section className="space-y-3">
              {(() => {
                const importedClothingItems = modularItems.filter(
                  (i) => i.category === 'clothing' && isCustomClothingId(i.id)
                );
                const activeOutfitId = sanitizeOutfitId(outfitStyle);
                const scopeLabelMap: Record<ClothingGarmentScope, string> = {
                  full_outfit: 'Setelan Penuh',
                  top: 'Atasan',
                  bottom: 'Bawahan',
                  shoe: 'Sepatu',
                };
                return (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-semibold text-zinc-900">Clothing Library</h3>
                        <p className="text-[11px] text-zinc-500 tabular-nums">
                          {CLOTHING_LIBRARY.length + importedClothingItems.length} koleksi pakaian 3D · Kompatibel Rig R15
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-zinc-900 text-white hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer">
                          <Plus className="w-3 h-3" />
                          <span>{clothingLoading ? 'Memuat...' : 'Import Pakaian (.glb)'}</span>
                          <input
                            type="file"
                            accept=".glb,.gltf"
                            disabled={clothingLoading}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) onUploadClothingFile(file);
                              e.target.value = '';
                            }}
                            className="sr-only"
                          />
                        </label>
                        {activeOutfitId !== 'lumi_pastel_default' && (
                          <button
                            type="button"
                            onClick={() => onChangeOutfitStyle('lumi_pastel_default')}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium bg-white border border-zinc-900/15 text-zinc-700 hover:bg-zinc-100 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Default</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {(clothingError || clothingNotice) && (
                      <div
                        className={`px-3 py-2 rounded-lg text-[11px] border ${
                          clothingError
                            ? 'bg-rose-50 border-rose-200 text-rose-800'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        }`}
                      >
                        {clothingError || clothingNotice}
                      </div>
                    )}

                    <div className="space-y-3">
                      {CLOTHING_LIBRARY.map((item) => {
                        const isEquipped = activeOutfitId === item.id;
                        const isInspected = selectedClothingPreviewId === item.id;
                        const thumb = outfitThumbs[item.id];
                        return (
                          <div
                            key={item.id}
                            onClick={() => setSelectedClothingPreviewId(item.id)}
                            className={`rounded-xl border overflow-hidden transition-all cursor-pointer ${
                              isEquipped
                                ? 'border-zinc-900 ring-2 ring-zinc-900/15 bg-zinc-50'
                                : isInspected
                                ? 'border-zinc-900/40 bg-zinc-50/60'
                                : 'border-zinc-900/12 bg-white hover:border-zinc-900/30'
                            }`}
                          >
                            <div className="flex gap-3 p-2.5">
                              <div className="w-24 h-24 rounded-lg bg-[#f1f3f8] border border-zinc-900/10 overflow-hidden shrink-0 flex items-center justify-center relative">
                                {thumb ? (
                                  <img
                                    src={thumb}
                                    alt={item.name}
                                    className="w-full h-full object-cover block"
                                  />
                                ) : (
                                  <span className="text-[10px] text-zinc-400">Render 3D...</span>
                                )}
                                {isEquipped && (
                                  <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-zinc-900 text-white text-[9px] font-semibold">
                                    Dipakai
                                  </span>
                                )}
                              </div>

                              <div className="flex-1 min-w-0 flex flex-col justify-between gap-1.5">
                                <div className="space-y-0.5">
                                  <div className="flex items-center justify-between gap-1.5">
                                    <span className="text-xs font-bold text-zinc-900 truncate">
                                      {item.name}
                                    </span>
                                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-zinc-200/70 text-zinc-700 whitespace-nowrap shrink-0">
                                      {item.category}
                                    </span>
                                  </div>
                                  <p className="text-[11px] font-medium text-zinc-600 truncate">
                                    {item.subtitle}
                                  </p>
                                  <p className="text-[10px] text-zinc-500 leading-snug line-clamp-2">
                                    {item.description}
                                  </p>
                                </div>

                                <div className="flex items-center justify-between gap-2 pt-1">
                                  <div className="flex items-center gap-1 flex-wrap">
                                    {item.tags.slice(0, 3).map((tag) => (
                                      <span
                                        key={tag}
                                        className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-zinc-100 text-zinc-600 border border-zinc-900/8"
                                      >
                                        {tag}
                                      </span>
                                    ))}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedClothingPreviewId(item.id);
                                      onChangeOutfitStyle(item.id);
                                    }}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                                      isEquipped
                                        ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                                        : 'bg-zinc-900 text-white hover:bg-zinc-800'
                                    }`}
                                  >
                                    {isEquipped ? 'Aktif di Karakter' : 'Pasang Outfit'}
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}

                      {importedClothingItems.map((item) => {
                        const targetId =
                          typeof item.payload?.outfitStyle === 'string' && item.payload.outfitStyle
                            ? item.payload.outfitStyle
                            : item.id;
                        const isEquipped = activeOutfitId === targetId;
                        const scopeRaw =
                          typeof item.payload?.garmentScope === 'string'
                            ? (item.payload.garmentScope as ClothingGarmentScope)
                            : 'full_outfit';
                        const scopeText = scopeLabelMap[scopeRaw] ?? 'Setelan Penuh';
                        return (
                          <div
                            key={item.id}
                            onClick={() => setSelectedClothingPreviewId(targetId)}
                            className={`rounded-xl border overflow-hidden transition-all cursor-pointer ${
                              isEquipped
                                ? 'border-zinc-900 ring-2 ring-zinc-900/15 bg-zinc-50'
                                : 'border-zinc-900/12 bg-white hover:border-zinc-900/30'
                            }`}
                          >
                            <div className="flex gap-3 p-2.5">
                              <div className="w-24 h-24 rounded-lg bg-[#f1f3f8] border border-zinc-900/10 overflow-hidden shrink-0 flex items-center justify-center relative">
                                {item.thumbnail ? (
                                  <img
                                    src={item.thumbnail}
                                    alt={item.name}
                                    className="w-full h-full object-cover block"
                                  />
                                ) : (
                                  <span className="text-[10px] text-zinc-400">GLB 3D</span>
                                )}
                                {isEquipped && (
                                  <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-zinc-900 text-white text-[9px] font-semibold">
                                    Dipakai
                                  </span>
                                )}
                              </div>

                              <div className="flex-1 min-w-0 flex flex-col justify-between gap-1.5">
                                <div className="space-y-0.5">
                                  <div className="flex items-center justify-between gap-1.5">
                                    <span className="text-xs font-bold text-zinc-900 truncate">
                                      {item.name}
                                    </span>
                                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-zinc-200/70 text-zinc-700 whitespace-nowrap shrink-0">
                                      Impor GLB
                                    </span>
                                  </div>
                                  <p className="text-[11px] font-medium text-zinc-600 truncate">
                                    {item.subtitle || 'Pakaian 3D Impor'} · {scopeText}
                                  </p>
                                  <p className="text-[10px] text-zinc-500 leading-snug">
                                    Auto-Fit cerdas dijalankan otomatis pada pemasangan pertama ke karakter ini.
                                  </p>
                                </div>

                                <div className="flex items-center justify-end gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedClothingPreviewId(targetId);
                                      onChangeOutfitStyle(targetId);
                                    }}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                                      isEquipped
                                        ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                                        : 'bg-zinc-900 text-white hover:bg-zinc-800'
                                    }`}
                                  >
                                    {isEquipped ? 'Aktif di Karakter' : 'Pasang Outfit'}
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                );
              })()}
            </section>

            {/* Konfigurasi Fitting for Vintage Plaid Streetwear */}
            {(selectedClothingPreviewId === 'vintage_plaid_streetwear' ||
              sanitizeOutfitId(outfitStyle) === 'vintage_plaid_streetwear') && (
              <>
                <hr className="border-zinc-900/8" />
                <section className="p-3.5 rounded-xl border border-zinc-900/15 bg-zinc-50 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold text-zinc-900">
                        Konfigurasi Fitting · Vintage Plaid Streetwear
                      </h4>
                      <p className="text-[11px] text-zinc-500">
                        Menyesuaikan potongan oversized kemeja, inner &amp; jeans baggy tanpa mengubah ukuran tubuh R15.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onResetOutfitFitting}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-white border border-zinc-900/15 text-zinc-700 hover:bg-zinc-100 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset</span>
                    </button>
                  </div>

                  <SliderRow
                    id="fit-shirt-oversize"
                    label="Lebar Oversized Kemeja"
                    value={outfitFitting.shirtOversize}
                    min={0.92}
                    max={1.18}
                    step={0.01}
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    onChange={(shirtOversize) =>
                      onChangeOutfitFitting({ ...outfitFitting, shirtOversize })
                    }
                  />
                  <SliderRow
                    id="fit-shirt-length"
                    label="Panjang Hem Kemeja"
                    value={outfitFitting.shirtLength}
                    min={0.94}
                    max={1.12}
                    step={0.01}
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    onChange={(shirtLength) =>
                      onChangeOutfitFitting({ ...outfitFitting, shirtLength })
                    }
                  />
                  <SliderRow
                    id="fit-sleeve-spread"
                    label="Lebar Lengan Pendek"
                    value={outfitFitting.sleeveSpread}
                    min={0.94}
                    max={1.16}
                    step={0.01}
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    onChange={(sleeveSpread) =>
                      onChangeOutfitFitting({ ...outfitFitting, sleeveSpread })
                    }
                  />
                  <SliderRow
                    id="fit-jeans-baggy"
                    label="Volume Jeans Baggy"
                    value={outfitFitting.jeansBaggy}
                    min={0.92}
                    max={1.20}
                    step={0.01}
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    onChange={(jeansBaggy) =>
                      onChangeOutfitFitting({ ...outfitFitting, jeansBaggy })
                    }
                  />
                  <SliderRow
                    id="fit-hem-stack"
                    label="Drop / Lipatan Bawah Jeans"
                    value={outfitFitting.hemStack}
                    min={-0.035}
                    max={0.035}
                    step={0.005}
                    formatValue={(v) => (v >= 0 ? `+${v.toFixed(3)}` : v.toFixed(3))}
                    onChange={(hemStack) =>
                      onChangeOutfitFitting({ ...outfitFitting, hemStack })
                    }
                  />
                  <SliderRow
                    id="fit-shoe-scale"
                    label="Proporsi Sepatu"
                    value={outfitFitting.shoeScale}
                    min={0.92}
                    max={1.12}
                    step={0.01}
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    onChange={(shoeScale) =>
                      onChangeOutfitFitting({ ...outfitFitting, shoeScale })
                    }
                  />

                  <div className="pt-1 border-t border-zinc-900/10 text-[10px] text-zinc-500 leading-relaxed">
                    Detail tersimpan: Kemeja flanel kotak-kotak cokelat-abu + kerah + 4 kancing + grafis putih dada · Inner putih tulang lengan panjang · Jeans biru denim washed + jahitan &amp; lipatan lutut · Sepatu hitam sol cokelat gelap.
                  </div>
                </section>
              </>
            )}

            {/* Konfigurasi Fitting Manual untuk Pakaian Impor 3D (.glb / .gltf) */}
            {isCustomClothingId(sanitizeOutfitId(outfitStyle)) && (
              <>
                <hr className="border-zinc-900/8" />
                <section className="p-3.5 rounded-xl border border-zinc-900/15 bg-zinc-50 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold text-zinc-900">
                        Konfigurasi Fitting · Pakaian Impor 3D
                      </h4>
                      <p className="text-[11px] text-zinc-500">
                        Tersimpan per karakter &amp; pakaian. Tidak menjalankan Auto-Fit ulang secara otomatis.
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={onReAutoFitCustomClothing}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-zinc-900 text-white hover:bg-zinc-800 whitespace-nowrap cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Auto-Fit</span>
                      </button>
                      <button
                        type="button"
                        onClick={onResetCustomClothingFit}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-white border border-zinc-900/15 text-zinc-700 hover:bg-zinc-100 whitespace-nowrap cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[11px] font-medium text-zinc-700 block">
                      Jenis Bagian Pakaian
                    </span>
                    <div className="grid grid-cols-4 gap-1">
                      {(
                        [
                          { id: 'full_outfit', label: 'Setelan' },
                          { id: 'top', label: 'Atasan' },
                          { id: 'bottom', label: 'Bawahan' },
                          { id: 'shoe', label: 'Sepatu' },
                        ] as Array<{ id: ClothingGarmentScope; label: string }>
                      ).map((sc) => (
                        <button
                          key={sc.id}
                          type="button"
                          onClick={() =>
                            onChangeCustomClothingFit({
                              ...customClothingFit,
                              garmentScope: sc.id,
                            })
                          }
                          className={`py-1 px-1.5 rounded-md text-[10px] font-medium border cursor-pointer ${
                            customClothingFit.garmentScope === sc.id
                              ? 'bg-zinc-900 text-white border-zinc-900'
                              : 'bg-white text-zinc-700 border-zinc-900/15 hover:bg-zinc-100'
                          }`}
                        >
                          {sc.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <SliderRow
                    id="custom-cloth-sx"
                    label="Skala X (Lebar)"
                    value={customClothingFit.scaleX}
                    min={0.72}
                    max={1.45}
                    step={0.01}
                    formatValue={(v) => `${v.toFixed(2)}x`}
                    onChange={(scaleX) =>
                      onChangeCustomClothingFit({ ...customClothingFit, scaleX })
                    }
                  />
                  <SliderRow
                    id="custom-cloth-sy"
                    label="Skala Y (Tinggi)"
                    value={customClothingFit.scaleY}
                    min={0.72}
                    max={1.45}
                    step={0.01}
                    formatValue={(v) => `${v.toFixed(2)}x`}
                    onChange={(scaleY) =>
                      onChangeCustomClothingFit({ ...customClothingFit, scaleY })
                    }
                  />
                  <SliderRow
                    id="custom-cloth-sz"
                    label="Skala Z (Kedalaman)"
                    value={customClothingFit.scaleZ}
                    min={0.72}
                    max={1.45}
                    step={0.01}
                    formatValue={(v) => `${v.toFixed(2)}x`}
                    onChange={(scaleZ) =>
                      onChangeCustomClothingFit({ ...customClothingFit, scaleZ })
                    }
                  />
                  <SliderRow
                    id="custom-cloth-ox"
                    label="Offset X"
                    value={customClothingFit.offsetX}
                    min={-0.3}
                    max={0.3}
                    step={0.005}
                    formatValue={(v) => (v >= 0 ? `+${v.toFixed(3)}` : v.toFixed(3))}
                    onChange={(offsetX) =>
                      onChangeCustomClothingFit({ ...customClothingFit, offsetX })
                    }
                  />
                  <SliderRow
                    id="custom-cloth-oy"
                    label="Offset Y"
                    value={customClothingFit.offsetY}
                    min={-0.35}
                    max={0.35}
                    step={0.005}
                    formatValue={(v) => (v >= 0 ? `+${v.toFixed(3)}` : v.toFixed(3))}
                    onChange={(offsetY) =>
                      onChangeCustomClothingFit({ ...customClothingFit, offsetY })
                    }
                  />
                  <SliderRow
                    id="custom-cloth-oz"
                    label="Offset Z"
                    value={customClothingFit.offsetZ}
                    min={-0.25}
                    max={0.25}
                    step={0.005}
                    formatValue={(v) => (v >= 0 ? `+${v.toFixed(3)}` : v.toFixed(3))}
                    onChange={(offsetZ) =>
                      onChangeCustomClothingFit({ ...customClothingFit, offsetZ })
                    }
                  />
                  <SliderRow
                    id="custom-cloth-clearance"
                    label="Jarak Permukaan (Clearance)"
                    value={customClothingFit.clearance}
                    min={0.006}
                    max={0.045}
                    step={0.001}
                    formatValue={(v) => v.toFixed(3)}
                    onChange={(clearance) =>
                      onChangeCustomClothingFit({ ...customClothingFit, clearance })
                    }
                  />

                  <label className="flex items-center justify-between gap-2 pt-1 text-xs font-medium text-zinc-700 cursor-pointer">
                    <span>Pertahankan Siluet Rok &amp; Hem</span>
                    <input
                      type="checkbox"
                      checked={customClothingFit.preserveSilhouette}
                      onChange={(e) =>
                        onChangeCustomClothingFit({
                          ...customClothingFit,
                          preserveSilhouette: e.target.checked,
                        })
                      }
                      className="w-4 h-4 accent-zinc-900 cursor-pointer"
                    />
                  </label>
                </section>
              </>
            )}

            <hr className="border-zinc-900/8" />

            <ModularCategoryLibraryBar
              category="clothing"
              items={modularItems}
              busy={modularBusy}
              onSaveCurrent={onSaveCurrentToModularLibrary}
              onApplyItem={onApplyModularItem}
              onExportItemZip={onExportModularItemZip}
              onExportCollectionZip={onExportCategoryCollectionZip}
              onImportCategoryZip={onImportCategoryZip}
              onRenameItem={onRenameModularItem}
              onDuplicateItem={onDuplicateModularItem}
              onDeleteItem={onDeleteModularItem}
              onToggleLockItem={onToggleModularItemLock}
              onCommitSourceItem={onCommitModularSource}
            />
          </>
        )}

        {/* ==================== TAB 2: GLB HAIR GALLERY & IMPORTER ==================== */}
        {activeTab === 'hair' && (
          <>
            {/* Female GLB Collection Only */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-zinc-900">Rambut Perempuan</h3>
                  <p className="text-[11px] text-zinc-500 tabular-nums">
                    {importedHairs.length} gaya · Khusus koleksi GLB
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer">
                  <Plus className="w-3.5 h-3.5" />
                  <span>{externalLoading ? 'Memuat...' : 'Tambah Rambut'}</span>
                  <input
                    type="file"
                    accept=".glb,.gltf"
                    disabled={externalLoading}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) onUploadExternalFile(file);
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>
              </div>

              {externalConfig.enabled && externalConfig.activeId && (
                <button
                  type="button"
                  onClick={onUnequipExternalHair}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-zinc-900/15 text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Lepas Rambut (Tampilkan Tanpa Rambut)</span>
                </button>
              )}

              {externalError && (
                <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                  {externalError}
                </div>
              )}

              {importedHairs.length === 0 && (
                <div className="p-4 rounded-xl border border-dashed border-zinc-900/20 bg-zinc-50 text-center space-y-1.5">
                  <p className="text-xs font-semibold text-zinc-800">
                    Belum ada rambut GLB diimpor
                  </p>
                  <p className="text-[11px] text-zinc-500 leading-relaxed">
                    Karakter ditampilkan tanpa rambut. Klik <span className="font-semibold text-zinc-700">Tambah Rambut</span> untuk mengimpor file <span className="font-mono">.glb</span> atau <span className="font-mono">.gltf</span>.
                  </p>
                </div>
              )}

              {importedHairs.length > 0 && (
                <div className="grid grid-cols-2 gap-2.5">
                  {importedHairs.map((item) => {
                    const isActive = externalConfig.enabled && externalConfig.activeId === item.id;
                    const isEditing = editingImportedId === item.id;
                    const isRenaming = renamingId === item.id;
                    const isConfirmingDelete = confirmDeleteId === item.id;

                    return (
                      <div
                        key={item.id}
                        className={`flex flex-col overflow-hidden rounded-xl border transition-all ${
                          isActive
                            ? 'border-zinc-900 ring-2 ring-zinc-900/15 bg-zinc-50'
                            : 'border-zinc-900/12 bg-white hover:border-zinc-900/30'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectImportedHair(item.id)}
                          className="relative aspect-square w-full bg-[#f1f3f8] overflow-hidden flex items-center justify-center cursor-pointer"
                        >
                          {item.thumbnail ? (
                            <img
                              src={item.thumbnail}
                              alt={item.name}
                              className="w-full h-full object-cover block"
                            />
                          ) : (
                            <span className="text-[11px] text-zinc-400">Preview 3D</span>
                          )}
                          {isActive && (
                            <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-zinc-900 text-white text-[10px] font-semibold">
                              Aktif
                            </span>
                          )}
                        </button>

                        <div className="p-2 space-y-1.5">
                          {isRenaming ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                const trimmed = renameDraft.trim();
                                if (trimmed) onRenameImportedHair(item.id, trimmed);
                                setRenamingId(null);
                              }}
                              className="flex items-center gap-1"
                            >
                              <input
                                type="text"
                                value={renameDraft}
                                onChange={(e) => setRenameDraft(e.target.value)}
                                maxLength={36}
                                autoFocus
                                className="flex-1 min-w-0 px-1.5 py-0.5 text-[11px] bg-white border border-zinc-900/25 rounded focus:outline-none focus:border-zinc-900"
                              />
                              <button
                                type="submit"
                                title="Simpan nama"
                                className="p-1 rounded bg-zinc-900 text-white hover:bg-zinc-800 cursor-pointer"
                              >
                                <Check className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                title="Batal"
                                onClick={() => setRenamingId(null)}
                                className="p-1 rounded bg-zinc-100 text-zinc-600 hover:bg-zinc-200 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </form>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onSelectImportedHair(item.id)}
                              className="w-full text-left cursor-pointer"
                            >
                              <div className="text-[11px] font-semibold text-zinc-900 truncate">
                                {item.name}
                              </div>
                            </button>
                          )}

                          {isConfirmingDelete ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteImportedHair(item.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="flex-1 py-1 px-1.5 rounded text-[10px] font-semibold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
                              >
                                Ya, Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="py-1 px-2 rounded text-[10px] font-medium bg-zinc-100 text-zinc-700 hover:bg-zinc-200 cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  isEditing
                                    ? onCloseEditImportedHair()
                                    : onStartEditImportedHair(item.id)
                                }
                                className={`flex-1 inline-flex items-center justify-center gap-1 py-1 px-1.5 rounded text-[10px] font-semibold border transition-colors cursor-pointer ${
                                  isEditing
                                    ? 'bg-zinc-900 text-white border-zinc-900'
                                    : 'bg-zinc-50 text-zinc-800 border-zinc-900/15 hover:bg-zinc-100'
                                }`}
                              >
                                <SlidersHorizontal className="w-2.5 h-2.5" />
                                <span>{isEditing ? 'Tutup' : 'Edit'}</span>
                              </button>
                              <button
                                type="button"
                                title="Ganti Nama"
                                aria-label={`Ganti nama ${item.name}`}
                                onClick={() => {
                                  setRenamingId(item.id);
                                  setRenameDraft(item.name);
                                  setConfirmDeleteId(null);
                                }}
                                className="p-1 rounded border border-zinc-900/15 bg-white text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                title="Hapus"
                                aria-label={`Hapus ${item.name}`}
                                onClick={() => {
                                  setConfirmDeleteId(item.id);
                                  setRenamingId(null);
                                }}
                                className="p-1 rounded border border-zinc-900/15 bg-white text-zinc-500 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Live GLB Edit Panel (keeps 3D preview visible side-by-side) */}
              {editingItem && (
                <div className="p-3.5 rounded-xl border border-zinc-900/20 bg-zinc-50 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-xs font-bold text-zinc-900 truncate">
                        Edit: {editingItem.name}
                      </h4>
                      <p className="text-[11px] text-zinc-500 truncate">{editingItem.fileName}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={onAutoFitExternalHair}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-zinc-900 text-white hover:bg-zinc-800 cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Auto Fit</span>
                      </button>
                      <button
                        type="button"
                        onClick={onCloseEditImportedHair}
                        aria-label="Tutup panel edit rambut"
                        className="p-1 rounded-lg text-zinc-500 hover:bg-zinc-200 hover:text-zinc-900 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <SliderRow
                    id="ext-scale"
                    label="Skala Keseluruhan"
                    value={externalConfig.scale}
                    min={0.2}
                    max={3.0}
                    step={0.01}
                    formatValue={(v) => `${v.toFixed(2)}x`}
                    onChange={(scale) => onChangeExternalConfig({ ...externalConfig, scale })}
                  />

                  <div className="space-y-2.5 pt-1 border-t border-zinc-900/10">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-800">Skala X / Y / Z</span>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeExternalConfig({
                            ...externalConfig,
                            lockAspectRatio: !externalConfig.lockAspectRatio,
                          })
                        }
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                          externalConfig.lockAspectRatio
                            ? 'bg-zinc-900 text-white border-zinc-900'
                            : 'bg-white text-zinc-700 border-zinc-900/15 hover:bg-zinc-100'
                        }`}
                      >
                        {externalConfig.lockAspectRatio ? (
                          <Lock className="w-3 h-3" />
                        ) : (
                          <Unlock className="w-3 h-3" />
                        )}
                        <span>Lock Aspect Ratio</span>
                      </button>
                    </div>
                    <SliderRow
                      id="ext-sx"
                      label="Skala X (Lebar)"
                      value={externalConfig.scaleX}
                      min={0.25}
                      max={2.5}
                      step={0.01}
                      formatValue={(v) => `${v.toFixed(2)}x`}
                      onChange={(val) => handleAxisScaleChange('scaleX', val)}
                    />
                    <SliderRow
                      id="ext-sy"
                      label="Skala Y (Tinggi)"
                      value={externalConfig.scaleY}
                      min={0.25}
                      max={2.5}
                      step={0.01}
                      formatValue={(v) => `${v.toFixed(2)}x`}
                      onChange={(val) => handleAxisScaleChange('scaleY', val)}
                    />
                    <SliderRow
                      id="ext-sz"
                      label="Skala Z (Kedalaman)"
                      value={externalConfig.scaleZ}
                      min={0.25}
                      max={2.5}
                      step={0.01}
                      formatValue={(v) => `${v.toFixed(2)}x`}
                      onChange={(val) => handleAxisScaleChange('scaleZ', val)}
                    />
                  </div>

                  <div className="space-y-2.5 pt-1 border-t border-zinc-900/10">
                    <span className="text-xs font-semibold text-zinc-800 block">Posisi X / Y / Z</span>
                    <SliderRow
                      id="ext-px"
                      label="Posisi X"
                      value={externalConfig.posX}
                      min={-0.6}
                      max={0.6}
                      step={0.005}
                      formatValue={(v) => (v >= 0 ? `+${v.toFixed(3)}` : v.toFixed(3))}
                      onChange={(posX) => onChangeExternalConfig({ ...externalConfig, posX })}
                    />
                    <SliderRow
                      id="ext-py"
                      label="Posisi Y"
                      value={externalConfig.posY}
                      min={-0.6}
                      max={0.6}
                      step={0.005}
                      formatValue={(v) => (v >= 0 ? `+${v.toFixed(3)}` : v.toFixed(3))}
                      onChange={(posY) => onChangeExternalConfig({ ...externalConfig, posY })}
                    />
                    <SliderRow
                      id="ext-pz"
                      label="Posisi Z"
                      value={externalConfig.posZ}
                      min={-0.6}
                      max={0.6}
                      step={0.005}
                      formatValue={(v) => (v >= 0 ? `+${v.toFixed(3)}` : v.toFixed(3))}
                      onChange={(posZ) => onChangeExternalConfig({ ...externalConfig, posZ })}
                    />
                  </div>

                  <div className="space-y-2.5 pt-1 border-t border-zinc-900/10">
                    <span className="text-xs font-semibold text-zinc-800 block">Rotasi X / Y / Z</span>
                    <SliderRow
                      id="ext-rx"
                      label="Rotasi X"
                      value={externalConfig.rotXDeg}
                      min={-180}
                      max={180}
                      step={1}
                      formatValue={(v) => `${Math.round(v)}°`}
                      onChange={(rotXDeg) => onChangeExternalConfig({ ...externalConfig, rotXDeg })}
                    />
                    <SliderRow
                      id="ext-ry"
                      label="Rotasi Y"
                      value={externalConfig.rotYDeg}
                      min={-180}
                      max={180}
                      step={1}
                      formatValue={(v) => `${Math.round(v)}°`}
                      onChange={(rotYDeg) => onChangeExternalConfig({ ...externalConfig, rotYDeg })}
                    />
                    <SliderRow
                      id="ext-rz"
                      label="Rotasi Z"
                      value={externalConfig.rotZDeg}
                      min={-180}
                      max={180}
                      step={1}
                      formatValue={(v) => `${Math.round(v)}°`}
                      onChange={(rotZDeg) => onChangeExternalConfig({ ...externalConfig, rotZDeg })}
                    />
                  </div>

                  <div className="space-y-2.5 pt-1 border-t border-zinc-900/10">
                    <span className="text-xs font-semibold text-zinc-800 block">Material &amp; Warna</span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'original', label: 'Original' },
                          { id: 'tint', label: 'Tint Warna' },
                          { id: 'override', label: 'Warna Solid' },
                        ] as Array<{ id: ExternalMaterialMode; label: string }>
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() =>
                            onChangeExternalConfig({ ...externalConfig, materialMode: m.id })
                          }
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border cursor-pointer ${
                            externalConfig.materialMode === m.id
                              ? 'bg-zinc-900 text-white border-zinc-900'
                              : 'bg-white text-zinc-700 border-zinc-900/15'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>

                    {externalConfig.materialMode !== 'original' && (
                      <>
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-zinc-700">Warna Material</span>
                          <input
                            type="color"
                            value={externalConfig.color}
                            onChange={(e) =>
                              onChangeExternalConfig({ ...externalConfig, color: e.target.value })
                            }
                            className="w-8 h-6 p-0 border border-zinc-300 rounded cursor-pointer"
                          />
                        </div>
                        <SliderRow
                          id="ext-rough"
                          label="Roughness"
                          value={externalConfig.roughness}
                          min={0.1}
                          max={1.0}
                          step={0.02}
                          onChange={(roughness) =>
                            onChangeExternalConfig({ ...externalConfig, roughness })
                          }
                        />
                        <SliderRow
                          id="ext-metal"
                          label="Metalness"
                          value={externalConfig.metalness}
                          min={0}
                          max={1.0}
                          step={0.02}
                          onChange={(metalness) =>
                            onChangeExternalConfig({ ...externalConfig, metalness })
                          }
                        />
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-zinc-900/10">
                    <button
                      type="button"
                      onClick={onResetExternalTransform}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-zinc-900/15 text-zinc-700 hover:bg-zinc-100 whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset Transform</span>
                    </button>
                    <button
                      type="button"
                      onClick={onSaveExternalSettings}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 whitespace-nowrap cursor-pointer"
                    >
                      {importedSavedNotice ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Tersimpan</span>
                        </>
                      ) : (
                        <>
                          <Save className="w-3.5 h-3.5" />
                          <span>Simpan Pengaturan</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </section>

            <hr className="border-zinc-900/8" />

            <ModularCategoryLibraryBar
              category="hair"
              items={modularItems}
              busy={modularBusy}
              allowQuickSaveCurrent={false}
              onApplyItem={onApplyModularItem}
              onExportItemZip={onExportModularItemZip}
              onExportCollectionZip={onExportCategoryCollectionZip}
              onImportCategoryZip={onImportCategoryZip}
              onRenameItem={onRenameModularItem}
              onDuplicateItem={onDuplicateModularItem}
              onDeleteItem={onDeleteModularItem}
              onToggleLockItem={onToggleModularItemLock}
              onCommitSourceItem={onCommitModularSource}
            />
          </>
        )}

        {/* ==================== TAB 3: HEAD ACCESSORIES GALLERY ==================== */}
        {activeTab === 'accessories' && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-zinc-900">Aksesori Kepala (Terpisah)</h3>
              <span className="text-xs text-zinc-500">Klik untuk aktif/nonaktif</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {/* Tanpa Aksesori card */}
              <button
                type="button"
                onClick={() => onChangeAccessories({ ...EMPTY_ACCESSORY_CONFIG })}
                className={`flex flex-col overflow-hidden rounded-xl border text-left transition-all cursor-pointer ${
                  noAccessories
                    ? 'border-zinc-900 ring-2 ring-zinc-900/15 bg-zinc-50'
                    : 'border-zinc-900/12 bg-white hover:border-zinc-900/35'
                }`}
              >
                <div className="aspect-square w-full bg-[#f1f3f8] overflow-hidden flex items-center justify-center">
                  {accThumbs[`${head.shape}:none`] ? (
                    <img
                      src={accThumbs[`${head.shape}:none`]}
                      alt="Tanpa Aksesori"
                      className="w-full h-full object-cover block"
                    />
                  ) : (
                    <span className="text-[11px] text-zinc-400">Render 3D...</span>
                  )}
                </div>
                <div className="px-2 py-1.5 flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold text-zinc-900 truncate">
                    Tanpa Aksesori
                  </span>
                </div>
              </button>

              {ACCESSORY_OPTIONS.map((item) => {
                const active = accessories[item.key];
                const thumb = accThumbs[`${head.shape}:${item.key}`];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => toggleAccessory(item.key)}
                    className={`flex flex-col overflow-hidden rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'border-rose-500 ring-2 ring-rose-500/20 bg-rose-50/40'
                        : 'border-zinc-900/12 bg-white hover:border-zinc-900/35'
                    }`}
                  >
                    <div className="aspect-square w-full bg-[#f1f3f8] overflow-hidden flex items-center justify-center">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={item.label}
                          className="w-full h-full object-cover block"
                        />
                      ) : (
                        <span className="text-[11px] text-zinc-400">Render 3D...</span>
                      )}
                    </div>
                    <div className="px-2 py-1.5 flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold text-zinc-900 truncate">
                        {item.label}
                      </span>
                      <span
                        className={`w-3.5 h-3.5 rounded flex items-center justify-center shrink-0 ${
                          active ? 'bg-rose-600 text-white' : 'bg-zinc-200'
                        }`}
                      >
                        {active && <Check className="w-2.5 h-2.5" />}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <hr className="border-zinc-900/8" />

            <ModularCategoryLibraryBar
              category="accessory"
              items={modularItems}
              busy={modularBusy}
              onSaveCurrent={onSaveCurrentToModularLibrary}
              onApplyItem={onApplyModularItem}
              onExportItemZip={onExportModularItemZip}
              onExportCollectionZip={onExportCategoryCollectionZip}
              onImportCategoryZip={onImportCategoryZip}
              onRenameItem={onRenameModularItem}
              onDuplicateItem={onDuplicateModularItem}
              onDeleteItem={onDeleteModularItem}
              onToggleLockItem={onToggleModularItemLock}
              onCommitSourceItem={onCommitModularSource}
            />
          </section>
        )}

        {/* ==================== TAB: CHARACTER LIBRARY & MULTI-CHARACTER SYSTEM ==================== */}
        {activeTab === 'presets' && (() => {
          const activePreset = presets.find((p) => p.id === activePresetId) ?? null;
          const activeTypeSpec = CHARACTER_TYPE_SPECS[characterType];
          const isActiveLocked = Boolean(activePreset?.locked);
          return (
            <section className="space-y-4">
              {(modularNotice || modularError) && (
                <div
                  className={`px-3 py-2 rounded-lg text-[11px] border ${
                    modularError
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  }`}
                >
                  {modularError || modularNotice}
                </div>
              )}

              {/* Active Character Summary & Quick Save */}
              <div className="p-3 rounded-xl border border-zinc-900/18 bg-white space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-11 h-11 rounded-lg bg-[#f1f3f8] border border-zinc-900/10 overflow-hidden shrink-0 flex items-center justify-center">
                      {activePreset?.thumbnail ? (
                        <img
                          src={activePreset.thumbnail}
                          alt={activePreset.name}
                          className="w-full h-full object-cover block"
                        />
                      ) : (
                        <Users className="w-4 h-4 text-zinc-400" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="text-xs font-bold text-zinc-900 truncate">
                          {activePreset ? activePreset.name : 'Draft Karakter Aktif'}
                        </h3>
                        {isActiveLocked && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-zinc-200/80 text-[9px] font-semibold text-zinc-700 shrink-0">
                            <Lock className="w-2.5 h-2.5" />
                            Terkunci
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-500 truncate">
                        {activeTypeSpec.label} · {BODY_PROFILE_SPECS[bodyProfile].label}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {activePreset && (
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmLockCharId(activePreset.id);
                          setConfirmDeleteCharId(null);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold border border-zinc-900/15 bg-zinc-50 text-zinc-800 hover:bg-zinc-100 cursor-pointer"
                      >
                        {isActiveLocked ? (
                          <>
                            <Unlock className="w-3 h-3" />
                            <span>Buka Kunci</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-3 h-3" />
                            <span>Kunci</span>
                          </>
                        )}
                      </button>
                    )}
                    <span className="text-[11px] font-medium text-zinc-500 tabular-nums shrink-0">
                      {presets.length}
                    </span>
                  </div>
                </div>

                {activePreset && confirmLockCharId === activePreset.id && (
                  <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-zinc-100 border border-zinc-900/15">
                    <span className="text-[11px] font-medium text-zinc-800">
                      {isActiveLocked
                        ? `Buka kunci "${activePreset.name}" agar dapat diedit & disimpan?`
                        : `Kunci "${activePreset.name}" dari perubahan & penghapusan tidak disengaja?`}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onTogglePresetLock(activePreset.id);
                          setConfirmLockCharId(null);
                        }}
                        className="px-2 py-1 rounded text-[10px] font-semibold bg-zinc-900 text-white hover:bg-zinc-800 cursor-pointer"
                      >
                        {isActiveLocked ? 'Ya, Buka Kunci' : 'Ya, Kunci'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmLockCharId(null)}
                        className="px-2 py-1 rounded text-[10px] font-medium bg-white border border-zinc-900/15 text-zinc-700 hover:bg-zinc-200 cursor-pointer"
                      >
                        Batal
                      </button>
                    </div>
                  </div>
                )}

                {isActiveLocked && activePreset ? (
                  <div className="px-2.5 py-2 rounded-lg bg-zinc-50 border border-zinc-900/10 text-[11px] text-zinc-600 leading-snug">
                    Karakter <span className="font-semibold text-zinc-900">{activePreset.name}</span> sedang terkunci agar tidak tertimpa. Klik <span className="font-semibold text-zinc-900">Buka Kunci</span> jika ingin mengedit &amp; menyimpannya, atau gunakan <span className="font-semibold text-zinc-900">Simpan Baru</span> untuk membuat variasi terpisah.
                  </div>
                ) : activePreset ? (
                  <button
                    type="button"
                    onClick={onSaveActiveCharacter}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 whitespace-nowrap cursor-pointer"
                  >
                    {characterSavedNotice ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Karakter &amp; Thumbnail Diperbarui</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-3.5 h-3.5" />
                        <span>Simpan Perubahan &ldquo;{activePreset.name}&rdquo;</span>
                      </>
                    )}
                  </button>
                ) : (
                  <div className="px-2.5 py-2 rounded-lg bg-zinc-50 border border-zinc-900/10 text-[11px] text-zinc-600 leading-snug">
                    Anda sedang mengedit draft independen. Isi nama karakter di kolom <span className="font-semibold text-zinc-900">Simpan Baru</span> di bawah untuk menyimpannya sebagai karakter baru.
                  </div>
                )}
              </div>

              {/* Add New Character (+ 9 Character Types) */}
              <div className="p-3 rounded-xl border border-zinc-900/15 bg-zinc-50 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-zinc-900">Character Library</h3>
                    <p className="text-[11px] text-zinc-500">
                      Tambah karakter baru, salin karakter aktif, atau simpan profil permanen.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowNewCharForm((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                      showNewCharForm
                        ? 'bg-zinc-200 text-zinc-900'
                        : 'bg-zinc-900 text-white hover:bg-zinc-800'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Karakter</span>
                  </button>
                </div>

                {showNewCharForm && (
                  <div className="p-2.5 rounded-lg bg-white border border-zinc-900/15 space-y-2.5">
                    <input
                      type="text"
                      value={newCharName}
                      onChange={(e) => setNewCharName(e.target.value)}
                      placeholder="Nama karakter baru (mis. Sora, Arka, Rina)..."
                      maxLength={36}
                      className="w-full px-2.5 py-1.5 text-xs bg-zinc-50 border border-zinc-900/15 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900"
                    />
                    <div className="space-y-1">
                      <span className="text-[11px] font-semibold text-zinc-700 block">
                        Pilih Tipe Karakter (9 Tipe)
                      </span>
                      <div className="grid grid-cols-3 gap-1">
                        {CHARACTER_TYPE_OPTIONS.map((spec) => {
                          const selected = newCharType === spec.id;
                          return (
                            <button
                              key={spec.id}
                              type="button"
                              onClick={() => setNewCharType(spec.id)}
                              className={`px-1.5 py-1 rounded text-[10px] font-medium border text-left truncate cursor-pointer ${
                                selected
                                  ? 'bg-zinc-900 text-white border-zinc-900'
                                  : 'bg-zinc-50 text-zinc-700 border-zinc-900/12 hover:bg-zinc-100'
                              }`}
                            >
                              {spec.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                      <button
                        type="button"
                        disabled={!newCharName.trim()}
                        onClick={() => {
                          const name = newCharName.trim();
                          if (!name) return;
                          onCreateNewCharacter(name, newCharType, 'blank_type');
                          setNewCharName('');
                          setShowNewCharForm(false);
                        }}
                        className="py-1.5 px-2 rounded-lg text-[11px] font-semibold bg-zinc-900 text-white hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      >
                        Buat Baru (Default Tipe)
                      </button>
                      <button
                        type="button"
                        disabled={!newCharName.trim()}
                        onClick={() => {
                          const name = newCharName.trim();
                          if (!name) return;
                          onCreateNewCharacter(name, newCharType, 'clone_active');
                          setNewCharName('');
                          setShowNewCharForm(false);
                        }}
                        className="py-1.5 px-2 rounded-lg text-[11px] font-semibold bg-white border border-zinc-900/20 text-zinc-900 hover:bg-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      >
                        Salin Tampilan Aktif
                      </button>
                    </div>
                  </div>
                )}

                {/* Quick Save current preview as a new library entry */}
                <form onSubmit={handleSaveSubmit} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder="Simpan tampilan aktif sebagai karakter baru..."
                    maxLength={36}
                    className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-zinc-900/15 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900"
                  />
                  <button
                    type="submit"
                    disabled={!presetName.trim()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Simpan Baru
                  </button>
                </form>
              </div>

              {/* Export ZIP Package & Import ZIP/JSON */}
              <div className="p-3 rounded-xl border border-zinc-900/15 bg-white space-y-2.5">
                <div>
                  <h3 className="text-xs font-bold text-zinc-900">Ekspor &amp; Impor Paket Karakter (.zip / .json)</h3>
                  <p className="text-[11px] text-zinc-500">
                    Paket ZIP mandiri berisi profil JSON, aset GLB, material, wajah, fitting &amp; thumbnail — siap ditransfer ke <span className="font-semibold text-zinc-700">Lumi Multi-Character Master</span>.
                  </p>
                </div>

                {profileTransferError && (
                  <div className="px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-800">
                    {profileTransferError}
                  </div>
                )}
                {profileTransferNotice && (
                  <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800">
                    {profileTransferNotice}
                  </div>
                )}

                <button
                  type="button"
                  disabled={exportingPackage}
                  onClick={onExportActiveCharacterZip}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 disabled:opacity-55 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {exportingPackage ? 'Mengemas Paket 3D (.zip)...' : 'Export Character Package (.zip)'}
                  </span>
                </button>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={onExportCharacterProfile}
                    className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white border border-zinc-900/20 text-zinc-900 hover:bg-zinc-100 whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Profil JSON</span>
                  </button>
                  <label className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white border border-zinc-900/20 text-zinc-900 hover:bg-zinc-100 whitespace-nowrap cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{profileImporting ? 'Mengimpor...' : 'Import (.zip / .json)'}</span>
                    <input
                      type="file"
                      accept=".zip,.json,application/zip,application/json"
                      disabled={profileImporting}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) onImportCharacterProfile(file);
                        e.target.value = '';
                      }}
                      className="sr-only"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={modularBusy || presets.length === 0}
                    onClick={() => onExportCategoryCollectionZip('character')}
                    className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold bg-zinc-50 border border-zinc-900/15 text-zinc-800 hover:bg-zinc-100 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Export Koleksi Karakter</span>
                  </button>
                  <label className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold bg-zinc-50 border border-zinc-900/15 text-zinc-800 hover:bg-zinc-100 whitespace-nowrap cursor-pointer">
                    <Upload className="w-3 h-3" />
                    <span>Import ke Library (.zip)</span>
                    <input
                      type="file"
                      accept=".zip,.json,application/zip,application/json"
                      disabled={modularBusy}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) onImportCategoryZip('character', file);
                        e.target.value = '';
                      }}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              {/* Full Library Backup & Restore (All 7 Categories + Binary Assets + Lock States) */}
              <div className="p-3 rounded-xl border border-zinc-900/15 bg-zinc-50 space-y-2">
                <div>
                  <h3 className="text-xs font-bold text-zinc-900">Backup &amp; Pulihkan Seluruh Library</h3>
                  <p className="text-[11px] text-zinc-500">
                    Mencadangkan &amp; memulihkan ke-7 kategori library, aset biner GLB/tekstur, konfigurasi, &amp; status kunci dalam satu file ZIP tanpa duplikasi ID.
                  </p>
                  {filePersistenceSupported === false && (
                    <p className="mt-1.5 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-1">
                      Mode ini bersifat read-only untuk file proyek server; data tetap tersimpan di IndexedDB dan gunakan Backup Library .zip di bawah untuk cadangan portabel penuh.
                    </p>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={modularBusy}
                    onClick={onExportFullBackupZip}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-zinc-900 text-white hover:bg-zinc-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Backup Library .zip</span>
                  </button>
                  <label className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-white border border-zinc-900/20 text-zinc-900 hover:bg-zinc-100 whitespace-nowrap cursor-pointer">
                    <Upload className="w-3 h-3" />
                    <span>Pulihkan Library .zip</span>
                    <input
                      type="file"
                      accept=".zip,application/zip"
                      disabled={modularBusy}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) onImportFullRestoreZip(file);
                        e.target.value = '';
                      }}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              <hr className="border-zinc-900/8" />

              {/* Character List */}
              <div className="space-y-2.5">
                {presets.map((p) => {
                  const isActive = activePresetId === p.id;
                  const isLumiStd = p.id === STANDARD_MAIN_PRESET_ID;
                  const matchedGlb = p.externalConfig?.activeId
                    ? importedHairs.find((h) => h.id === p.externalConfig?.activeId)
                    : undefined;
                  const hasGlb =
                    Boolean(p.externalConfig?.enabled && p.externalConfig?.activeId) || isLumiStd;
                  const hairDisplayName =
                    matchedGlb?.name ||
                    p.glbRecord?.name ||
                    (isLumiStd
                      ? LUMI_DEFAULT_HAIR_ASSET.name
                      : p.externalConfig?.fileName
                      ? cleanGlbDisplayName(p.externalConfig.fileName)
                      : '');
                  const resolvedType = inferCharacterType(p.characterType, p.bodyProfile);
                  const typeLabel = CHARACTER_TYPE_SPECS[resolvedType].label;
                  const isRenaming = renamingCharId === p.id;
                  const isConfirmDelete = confirmDeleteCharId === p.id;
                  const isSavingPerm = permanentSavingId === p.id;
                  const thumbSrc = p.thumbnail || headThumbs[p.head.shape] || '';

                  return (
                    <div
                      key={p.id}
                      className={`p-2.5 rounded-xl border space-y-2 transition-all ${
                        isActive
                          ? 'border-zinc-900 ring-2 ring-zinc-900/12 bg-zinc-50'
                          : 'border-zinc-900/12 bg-white'
                      }`}
                    >
                      <div className="flex gap-2.5">
                        <button
                          type="button"
                          onClick={() => onLoadPreset(p)}
                          className="w-14 h-14 rounded-lg bg-[#f1f3f8] border border-zinc-900/10 overflow-hidden shrink-0 flex items-center justify-center relative cursor-pointer"
                        >
                          {thumbSrc ? (
                            <img
                              src={thumbSrc}
                              alt={p.name}
                              className="w-full h-full object-cover block"
                            />
                          ) : (
                            <Users className="w-5 h-5 text-zinc-400" />
                          )}
                          {isActive && (
                            <span className="absolute bottom-0 inset-x-0 bg-zinc-900/90 text-white text-[9px] font-semibold text-center py-0.5">
                              Aktif
                            </span>
                          )}
                        </button>

                        <div className="flex-1 min-w-0 space-y-1">
                          {isRenaming ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                const trimmed = renameCharDraft.trim();
                                if (trimmed) onRenamePreset(p.id, trimmed);
                                setRenamingCharId(null);
                              }}
                              className="flex items-center gap-1"
                            >
                              <input
                                type="text"
                                value={renameCharDraft}
                                onChange={(e) => setRenameCharDraft(e.target.value)}
                                maxLength={36}
                                autoFocus
                                className="flex-1 min-w-0 px-2 py-1 text-xs bg-white border border-zinc-900/30 rounded focus:outline-none focus:border-zinc-900"
                              />
                              <button
                                type="submit"
                                title="Simpan nama"
                                className="p-1 rounded bg-zinc-900 text-white hover:bg-zinc-800 cursor-pointer"
                              >
                                <Check className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                title="Batal"
                                onClick={() => setRenamingCharId(null)}
                                className="p-1 rounded bg-zinc-100 text-zinc-600 hover:bg-zinc-200 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </form>
                          ) : (
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-xs font-bold text-zinc-900 truncate">
                                {p.name}
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                {p.locked && (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-zinc-200/80 text-[9px] font-semibold text-zinc-700">
                                    <Lock className="w-2.5 h-2.5" />
                                    Terkunci
                                  </span>
                                )}
                                {p.id !== STANDARD_MAIN_PRESET_ID && p.isPermanentSource && (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-100 text-[9px] font-semibold text-emerald-800">
                                    Permanen Source
                                  </span>
                                )}
                              </div>
                            </div>
                          )}

                          <div className="flex items-center flex-wrap gap-1">
                            <span className="px-1.5 py-0.5 rounded bg-zinc-100 border border-zinc-900/8 text-[10px] font-medium text-zinc-700">
                              {typeLabel}
                            </span>
                            <span
                              className="w-3 h-3 rounded-full border border-zinc-900/20 inline-block"
                              title={`Kulit ${p.skinColor ?? '#f4cab1'}`}
                              style={{ backgroundColor: p.skinColor ?? '#f4cab1' }}
                            />
                            <span className="text-[10px] text-zinc-500 truncate">
                              {hasGlb ? `GLB · ${hairDisplayName || 'rambut'}` : 'Tanpa Rambut'}
                            </span>
                          </div>

                          <p className="text-[10px] text-zinc-500 leading-snug truncate">
                            Kepala {p.head.shape.replace(/_/g, ' ')}
                            {' · '}Outfit {(p.outfitStyle ?? 'lumi_pastel_default').replace(/_/g, ' ')}
                            {p.bodyScale ? ` · Skala ${Math.round(p.bodyScale.y * 100)}%` : ''}
                          </p>
                        </div>
                      </div>

                      {isConfirmDelete ? (
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-rose-200/70">
                          <span className="text-[11px] font-medium text-rose-700">
                            Hapus &ldquo;{p.name}&rdquo;?
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeletePreset(p.id);
                                setConfirmDeleteCharId(null);
                              }}
                              className="px-2.5 py-1 rounded text-[11px] font-semibold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
                            >
                              Ya, Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCharId(null)}
                              className="px-2.5 py-1 rounded text-[11px] font-medium bg-zinc-100 text-zinc-700 hover:bg-zinc-200 cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        </div>
                      ) : confirmLockCharId === p.id ? (
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-zinc-900/12">
                          <span className="text-[11px] font-medium text-zinc-800">
                            {p.locked
                              ? `Buka kunci "${p.name}"?`
                              : `Kunci "${p.name}"?`}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onTogglePresetLock(p.id);
                                setConfirmLockCharId(null);
                              }}
                              className="px-2.5 py-1 rounded text-[11px] font-semibold bg-zinc-900 text-white hover:bg-zinc-800 cursor-pointer"
                            >
                              {p.locked ? 'Ya, Buka' : 'Ya, Kunci'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmLockCharId(null)}
                              className="px-2.5 py-1 rounded text-[11px] font-medium bg-zinc-100 text-zinc-700 hover:bg-zinc-200 cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center flex-wrap gap-1.5 pt-0.5">
                          <button
                            type="button"
                            onClick={() => onLoadPreset(p)}
                            className={`flex-1 min-w-[84px] inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                              isActive
                                ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                                : 'bg-zinc-900 text-white hover:bg-zinc-800'
                            }`}
                          >
                            <FolderOpen className="w-3 h-3" />
                            <span>{isActive ? 'Sedang Aktif' : 'Pilih'}</span>
                          </button>

                          <button
                            type="button"
                            title="Duplikat Karakter"
                            onClick={() => onDuplicatePreset(p)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium bg-zinc-100 text-zinc-700 hover:bg-zinc-200 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            <span>Duplikat</span>
                          </button>

                          <button
                            type="button"
                            disabled={exportingPackage}
                            title="Export Character Package (.zip)"
                            onClick={() => onExportCharacterZip(p)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium bg-zinc-100 text-zinc-700 hover:bg-zinc-200 disabled:opacity-55 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            <span>ZIP</span>
                          </button>

                          <button
                            type="button"
                            title={p.locked ? 'Buka Kunci Karakter' : 'Kunci Karakter'}
                            aria-label={p.locked ? `Buka kunci ${p.name}` : `Kunci ${p.name}`}
                            onClick={() => {
                              setConfirmLockCharId(p.id);
                              setConfirmDeleteCharId(null);
                              setRenamingCharId(null);
                            }}
                            className={`p-1.5 rounded-lg border shrink-0 cursor-pointer ${
                              p.locked
                                ? 'bg-zinc-100 border-zinc-900/20 text-zinc-800 hover:bg-zinc-200'
                                : 'bg-white border-zinc-900/15 text-zinc-600 hover:bg-zinc-100'
                            }`}
                          >
                            {p.locked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                          </button>

                          {!p.locked && (
                            <>
                              <button
                                type="button"
                                title="Ubah Nama Karakter"
                                aria-label={`Ubah nama ${p.name}`}
                                onClick={() => {
                                  setRenamingCharId(p.id);
                                  setRenameCharDraft(p.name);
                                  setConfirmDeleteCharId(null);
                                  setConfirmLockCharId(null);
                                }}
                                className="p-1.5 rounded-lg bg-white border border-zinc-900/15 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 shrink-0 cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>

                              <button
                                type="button"
                                disabled={isSavingPerm}
                                title="Simpan Permanen ke Source Code & Aset Proyek"
                                onClick={() => onCommitPermanentSource(p)}
                                className={`p-1.5 rounded-lg border shrink-0 cursor-pointer ${
                                  p.isPermanentSource
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                                    : 'bg-white border-zinc-900/15 text-zinc-700 hover:bg-zinc-100'
                                }`}
                              >
                                <BookmarkCheck className="w-3 h-3" />
                              </button>

                              {p.id !== STANDARD_MAIN_PRESET_ID && (
                                <button
                                  type="button"
                                  title="Hapus Karakter"
                                  aria-label={`Hapus karakter ${p.name}`}
                                  onClick={() => {
                                    setConfirmDeleteCharId(p.id);
                                    setRenamingCharId(null);
                                    setConfirmLockCharId(null);
                                  }}
                                  className="p-1.5 rounded-lg bg-white border border-zinc-900/15 text-zinc-500 hover:bg-rose-50 hover:text-rose-600 shrink-0 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })()}
      </div>

      {/* Persistent Footer Actions */}
      <div className="px-4 py-3 border-t border-zinc-900/10 bg-zinc-50 flex flex-col gap-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onReset}
            title="Reset karakter aktif ke hasil edit terakhir yang berhasil dikunci"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-zinc-700 bg-white border border-zinc-900/15 hover:bg-zinc-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>

          <button
            type="button"
            onClick={onApply}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-zinc-900 hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {appliedNotice ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Diterapkan
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                Terapkan
              </>
            )}
          </button>
        </div>
      </div>
    </aside>
  );
}
