import permanentLibraryRaw from './permanentLibrary.json';
import {
  getSharedHairDb,
  MODULAR_BINARY_STORE_NAME,
  MODULAR_LIBRARY_STORE_NAME,
  resetSharedHairDbCache,
  saveStoredGlbHair,
  type StoredGlbHairRecord,
} from './externalHairStorage';
import {
  DEFAULT_EXTERNAL_HAIR_CONFIG,
  sanitizeExternalHairConfig,
} from './gltfHairLoader';
import {
  makeSafeModularId,
  type ModularBinaryAsset,
  type ModularCategory,
  type ModularLibraryItem,
  sanitizeModularItem,
} from './modularLibraryModels';

const MODULAR_LOCAL_CACHE_KEY = 'lumi_modular_library_meta_v1';

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

// -----------------------------------------------------------------------------
// IndexedDB Storage for Modular Items + Binary Assets
// -----------------------------------------------------------------------------
async function withDb<T>(fn: (db: IDBDatabase) => Promise<T>): Promise<T> {
  try {
    const db = await getSharedHairDb();
    return await fn(db);
  } catch {
    resetSharedHairDbCache();
    const db = await getSharedHairDb();
    return await fn(db);
  }
}

function readLocalMetaCache(): ModularLibraryItem[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(MODULAR_LOCAL_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((entry) => sanitizeModularItem(entry))
      .filter((entry): entry is ModularLibraryItem => entry !== null);
  } catch {
    return [];
  }
}

function writeLocalMetaCache(items: ModularLibraryItem[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    // Strip large thumbnails from localStorage mirror to stay cleanly within quota
    const compact = items.map((item) => ({
      ...item,
      thumbnail:
        item.thumbnail && item.thumbnail.length <= 28000 ? item.thumbnail : undefined,
    }));
    window.localStorage.setItem(MODULAR_LOCAL_CACHE_KEY, JSON.stringify(compact));
  } catch {
    // ignore quota error
  }
}

export async function listModularLibraryFromIdb(): Promise<ModularLibraryItem[]> {
  try {
    const rows = await withDb<ModularLibraryItem[]>(
      (db) =>
        new Promise((resolve, reject) => {
          const tx = db.transaction(MODULAR_LIBRARY_STORE_NAME, 'readonly');
          const req = tx.objectStore(MODULAR_LIBRARY_STORE_NAME).getAll();
          req.onsuccess = () => {
            const list = Array.isArray(req.result) ? req.result : [];
            const clean = list
              .map((entry) => sanitizeModularItem(entry))
              .filter((entry): entry is ModularLibraryItem => entry !== null);
            resolve(clean);
          };
          req.onerror = () => reject(req.error);
          tx.onabort = () => reject(tx.error);
        })
    );
    if (rows.length > 0) {
      writeLocalMetaCache(rows);
      return rows;
    }
    const fallback = readLocalMetaCache();
    if (fallback.length > 0) {
      await Promise.all(fallback.map((item) => putModularItemToIdb(item)));
    }
    return fallback;
  } catch {
    return readLocalMetaCache();
  }
}

export async function putModularItemToIdb(item: ModularLibraryItem): Promise<void> {
  const clean = sanitizeModularItem(item);
  if (!clean) return;
  await withDb<void>(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(MODULAR_LIBRARY_STORE_NAME, 'readwrite');
        tx.objectStore(MODULAR_LIBRARY_STORE_NAME).put(clean);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      })
  );
  const current = readLocalMetaCache().filter(
    (entry) => !(entry.id === clean.id && entry.category === clean.category)
  );
  current.push(clean);
  writeLocalMetaCache(current);
}

export async function deleteModularItemFromIdb(id: string): Promise<void> {
  await withDb<void>(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(MODULAR_LIBRARY_STORE_NAME, 'readwrite');
        tx.objectStore(MODULAR_LIBRARY_STORE_NAME).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      })
  );
  const current = readLocalMetaCache().filter((entry) => entry.id !== id);
  writeLocalMetaCache(current);
}

export async function putModularBinaryToIdb(asset: ModularBinaryAsset): Promise<void> {
  const copy: ModularBinaryAsset = {
    assetId: asset.assetId,
    fileName: asset.fileName,
    mimeType: asset.mimeType,
    buffer: asset.buffer.slice(0),
  };
  await withDb<void>(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(MODULAR_BINARY_STORE_NAME, 'readwrite');
        tx.objectStore(MODULAR_BINARY_STORE_NAME).put(copy);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      })
  );
}

export async function listAllModularBinariesFromIdb(): Promise<Map<string, ModularBinaryAsset>> {
  const map = new Map<string, ModularBinaryAsset>();
  try {
    const rows = await withDb<ModularBinaryAsset[]>(
      (db) =>
        new Promise((resolve, reject) => {
          const tx = db.transaction(MODULAR_BINARY_STORE_NAME, 'readonly');
          const req = tx.objectStore(MODULAR_BINARY_STORE_NAME).getAll();
          req.onsuccess = () =>
            resolve(Array.isArray(req.result) ? (req.result as ModularBinaryAsset[]) : []);
          req.onerror = () => reject(req.error);
          tx.onabort = () => reject(tx.error);
        })
    );
    for (const r of rows) {
      if (!r || typeof r.assetId !== 'string') continue;
      let buf: ArrayBuffer | null = null;
      if (r.buffer instanceof ArrayBuffer) {
        buf = r.buffer;
      } else if (ArrayBuffer.isView(r.buffer)) {
        const view = r.buffer as ArrayBufferView;
        buf = new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice().buffer;
      }
      if (buf && buf.byteLength > 0) {
        map.set(r.assetId, {
          assetId: r.assetId,
          fileName: r.fileName || `${r.assetId}.bin`,
          mimeType: r.mimeType || 'application/octet-stream',
          buffer: buf,
        });
      }
    }
  } catch {
    // ignore IDB read error
  }
  return map;
}

export async function deleteModularBinaryFromIdb(assetId: string): Promise<void> {
  try {
    await withDb<void>(
      (db) =>
        new Promise((resolve, reject) => {
          const tx = db.transaction(MODULAR_BINARY_STORE_NAME, 'readwrite');
          tx.objectStore(MODULAR_BINARY_STORE_NAME).delete(assetId);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
        })
    );
  } catch {
    // ignore
  }
}

// -----------------------------------------------------------------------------
// Source Code Registry Loader (/api/permanent-library/list + permanentLibrary.json)
// -----------------------------------------------------------------------------
export async function loadPermanentSourceLibrary(): Promise<{
  items: ModularLibraryItem[];
  binaries: Map<string, ModularBinaryAsset>;
}> {
  const binaries = new Map<string, ModularBinaryAsset>();
  let rawItems: unknown[] = Array.isArray(permanentLibraryRaw) ? [...permanentLibraryRaw] : [];

  try {
    const res = await fetch('/api/permanent-library/list', { cache: 'no-cache' });
    if (res.ok) {
      const data = (await res.json()) as { items?: unknown[] };
      if (Array.isArray(data.items)) {
        rawItems = data.items;
      }
    }
  } catch {
    // Fallback to statically bundled permanentLibrary.json in production/static builds
  }

  const items: ModularLibraryItem[] = [];
  for (const raw of rawItems) {
    const clean = sanitizeModularItem(raw);
    if (!clean) continue;
    items.push(clean);
    if (clean.assetUrlMap) {
      await Promise.all(
        Object.entries(clean.assetUrlMap).map(async ([assetId, info]) => {
          if (!info?.url) return;
          try {
            const assetRes = await fetch(info.url, { cache: 'no-cache' });
            if (!assetRes.ok) return;
            const buffer = await assetRes.arrayBuffer();
            if (buffer.byteLength > 0) {
              binaries.set(assetId, {
                assetId,
                fileName: info.fileName || `${assetId}.bin`,
                mimeType: info.mimeType || 'application/octet-stream',
                buffer,
              });
            }
          } catch {
            // ignore broken fetch
          }
        })
      );
    }
  }

  return { items, binaries };
}

export async function saveModularItemToServerSource(
  item: ModularLibraryItem,
  binaries: ModularBinaryAsset[] = []
): Promise<{ ok: boolean; persistedToSource: boolean; error?: string }> {
  try {
    const encodedBins = binaries.map((bin) => ({
      assetId: bin.assetId,
      fileName: bin.fileName,
      mimeType: bin.mimeType,
      dataBase64: arrayBufferToBase64(bin.buffer),
    }));
    const res = await fetch('/api/permanent-library/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        item,
        binaries: binaries.length > 0 ? encodedBins : undefined,
      }),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      persistedToSource?: boolean;
      error?: string;
    };
    if (!res.ok) {
      return {
        ok: false,
        persistedToSource: false,
        error: json.error || `HTTP ${res.status}`,
      };
    }
    return {
      ok: Boolean(json.ok),
      persistedToSource: Boolean(json.persistedToSource),
      error: json.error,
    };
  } catch (err) {
    return {
      ok: false,
      persistedToSource: false,
      error: err instanceof Error ? err.message : 'Server source API tidak terjangkau.',
    };
  }
}

export async function deleteModularItemFromServerSource(
  category: ModularCategory,
  id: string
): Promise<boolean> {
  try {
    const res = await fetch(
      `/api/permanent-library/${encodeURIComponent(category)}/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
    return res.ok;
  } catch {
    return false;
  }
}

// -----------------------------------------------------------------------------
// Unified Multi-Tier Persistence API (IndexedDB + LocalStorage + Project Source)
// -----------------------------------------------------------------------------
export interface PersistModularOptions {
  persistToSource?: boolean;
}

export async function saveModularLibraryItemUnified(
  item: ModularLibraryItem,
  binaries: ModularBinaryAsset[] = [],
  options: PersistModularOptions = {}
): Promise<{ item: ModularLibraryItem; persistedToSource: boolean; sourceError?: string }> {
  const normalizedId = makeSafeModularId(item.category, item.id);
  const now = Date.now();
  const normalizedItem: ModularLibraryItem = {
    ...item,
    id: normalizedId,
    updatedAt: Math.max(now, item.updatedAt || 0),
    assetRefs:
      binaries.length > 0
        ? Array.from(
            new Set([
              ...(item.assetRefs ?? []),
              ...binaries.map((b) => makeSafeModularId('asset', b.assetId)),
            ])
          )
        : item.assetRefs,
  };

  const normalizedBins: ModularBinaryAsset[] = binaries.map((b) => ({
    ...b,
    assetId: makeSafeModularId('asset', b.assetId),
  }));

  // 1. Always commit immediately to IndexedDB + localStorage fallback
  for (const bin of normalizedBins) {
    await putModularBinaryToIdb(bin);
  }
  await putModularItemToIdb(normalizedItem);

  // If this is a hair item with a GLB binary, mirror into GLB hair store so Hair Engine finds it seamlessly
  if (normalizedItem.category === 'hair' && normalizedBins.length > 0) {
    const primaryBin = normalizedBins[0];
    const extCfg = sanitizeExternalHairConfig({
      ...DEFAULT_EXTERNAL_HAIR_CONFIG,
      ...(normalizedItem.payload.externalConfig as Record<string, unknown> | undefined),
      enabled: true,
      activeId: normalizedItem.id,
      fileName: primaryBin.fileName,
    });
    const hairRec: StoredGlbHairRecord = {
      id: normalizedItem.id,
      name: normalizedItem.name,
      fileName: primaryBin.fileName,
      mimeType: primaryBin.mimeType,
      buffer: primaryBin.buffer.slice(0),
      config: extCfg,
      thumbnail: normalizedItem.thumbnail || '',
      createdAt: normalizedItem.createdAt,
      updatedAt: normalizedItem.updatedAt,
    };
    await saveStoredGlbHair(hairRec);
  }

  // 2. Persist to server project storage when requested
  let persistedToSource = false;
  let sourceError: string | undefined;
  if (options.persistToSource !== false) {
    const srvRes = await saveModularItemToServerSource(normalizedItem, normalizedBins);
    persistedToSource = srvRes.persistedToSource;
    if (!srvRes.ok && srvRes.error) {
      sourceError = srvRes.error;
    }
  }

  return { item: normalizedItem, persistedToSource, ...(sourceError ? { sourceError } : {}) };
}

export async function toggleModularItemLockUnified(
  item: ModularLibraryItem,
  nextLocked: boolean
): Promise<ModularLibraryItem> {
  const updated: ModularLibraryItem = {
    ...item,
    locked: nextLocked,
    updatedAt: Date.now(),
  };
  await putModularItemToIdb(updated);
  await saveModularItemToServerSource(updated, []);
  return updated;
}

export async function deleteModularLibraryItemUnified(item: ModularLibraryItem): Promise<void> {
  if (item.locked) {
    throw new Error('Item ini terkunci. Buka kunci terlebih dahulu sebelum menghapus.');
  }
  await deleteModularItemFromIdb(item.id);
  for (const assetId of item.assetRefs ?? []) {
    await deleteModularBinaryFromIdb(assetId);
  }
  await deleteModularItemFromServerSource(item.category, item.id);
}

export async function hydrateAllModularLibraries(): Promise<{
  items: ModularLibraryItem[];
  binaries: Map<string, ModularBinaryAsset>;
}> {
  const [sourceData, idbItems, idbBins] = await Promise.all([
    loadPermanentSourceLibrary(),
    listModularLibraryFromIdb(),
    listAllModularBinariesFromIdb(),
  ]);

  const itemMap = new Map<string, ModularLibraryItem>();
  const binMap = new Map<string, ModularBinaryAsset>(idbBins);

  for (const [k, v] of sourceData.binaries.entries()) {
    if (!binMap.has(k)) binMap.set(k, v);
  }

  const mergeItems = (incoming: ModularLibraryItem[]) => {
    for (const item of incoming) {
      const key = `${item.category}::${item.id}`;
      const prev = itemMap.get(key);
      if (!prev || item.updatedAt > prev.updatedAt) {
        itemMap.set(key, item);
      }
    }
  };

  mergeItems(sourceData.items);
  mergeItems(idbItems);

  // Mirror any restored binary hair items into StoredGlbHair store so 3D engine has direct access
  for (const item of itemMap.values()) {
    if (item.category === 'hair' && item.assetRefs && item.assetRefs.length > 0) {
      const bin = binMap.get(item.assetRefs[0]);
      if (bin && bin.buffer.byteLength > 0) {
        await saveStoredGlbHair({
          id: item.id,
          name: item.name,
          fileName: bin.fileName,
          mimeType: bin.mimeType,
          buffer: bin.buffer.slice(0),
          config: sanitizeExternalHairConfig({
            ...DEFAULT_EXTERNAL_HAIR_CONFIG,
            ...(item.payload.externalConfig as Record<string, unknown> | undefined),
            enabled: true,
            activeId: item.id,
            fileName: bin.fileName,
          }),
          thumbnail: item.thumbnail || '',
          createdAt: item.createdAt,
          updatedAt: item.updatedAt,
        });
      }
    }
  }

  return {
    items: Array.from(itemMap.values()).sort((a, b) => a.createdAt - b.createdAt),
    binaries: binMap,
  };
}
