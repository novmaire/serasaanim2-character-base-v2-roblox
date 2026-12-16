import express from 'express';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const PERMANENT_CHARACTERS_JSON_PATH = path.resolve(__dirname, 'src/studio/permanentCharacters.json');
const PERMANENT_CHARACTER_CONFIG_PATH = path.resolve(__dirname, 'src/studio/permanentCharacterConfig.json');
const PERMANENT_LIBRARY_JSON_PATH = path.resolve(__dirname, 'src/studio/permanentLibrary.json');
const HAIR_DIR_PATH = path.resolve(__dirname, 'public/assets/hair');
const CHARACTERS_DIR_PATH = path.resolve(__dirname, 'public/assets/characters');
const LIBRARY_DIR_PATH = path.resolve(__dirname, 'public/assets/library');
const DIST_DIR_PATH = path.resolve(__dirname, 'dist');

const VALID_LIBRARY_CATEGORIES = new Set([
  'face',
  'head',
  'hair',
  'clothing',
  'accessory',
  'body',
  'character',
]);

const STORAGE_SCHEMA_VERSION = 7;

interface SavePermanentCharacterPayload {
  character?: Record<string, unknown>;
  glbBase64?: string | null;
  glbFileName?: string | null;
  thumbnailPngBase64?: string | null;
  commitLock?: boolean;
  lockToggleOnly?: boolean;
  expectedStorageVersion?: number;
}

interface SaveLibraryItemPayload {
  item?: Record<string, unknown>;
  binaries?: Array<{
    assetId: string;
    fileName: string;
    mimeType: string;
    dataBase64: string;
  }>;
}

function sanitizeSafeSlug(rawId: unknown): string | null {
  if (typeof rawId !== 'string') return null;
  const trimmed = rawId.trim();
  if (!/^[a-z0-9][a-z0-9_-]{0,127}$/i.test(trimmed)) return null;
  if (trimmed.includes('..') || trimmed.includes('/') || trimmed.includes('\\')) return null;
  return trimmed;
}

function sanitizeSafeFileName(rawName: unknown, fallback: string): string {
  if (typeof rawName !== 'string') return fallback;
  const base = path.basename(rawName.trim()).replace(/[^a-zA-Z0-9._\-]/g, '_');
  return base || fallback;
}

function stripBlobUrls<T>(input: T): T {
  if (typeof input === 'string') {
    return (input.startsWith('blob:') ? '' : input) as unknown as T;
  }
  if (Array.isArray(input)) {
    return input.map((item) => stripBlobUrls(item)) as unknown as T;
  }
  if (input && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      out[k] = stripBlobUrls(v);
    }
    return out as T;
  }
  return input;
}

async function atomicWriteFile(targetPath: string, content: Buffer | string, encoding?: BufferEncoding): Promise<void> {
  const dir = path.dirname(targetPath);
  await fs.mkdir(dir, { recursive: true });
  const tmpPath = `${targetPath}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  try {
    if (typeof content === 'string') {
      await fs.writeFile(tmpPath, content, encoding ?? 'utf8');
    } else {
      await fs.writeFile(tmpPath, content);
    }
    await fs.rename(tmpPath, targetPath);
  } catch (err) {
    await fs.rm(tmpPath, { force: true }).catch(() => {});
    throw err;
  }
}

async function atomicWriteJson(targetPath: string, data: unknown): Promise<void> {
  await atomicWriteFile(targetPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

function isFilePersistenceSupported(): boolean {
  return !IS_PRODUCTION && existsSync(path.dirname(PERMANENT_CHARACTERS_JSON_PATH));
}

async function readPermanentCharactersRegistry(): Promise<Array<Record<string, unknown>>> {
  const byId = new Map<string, Record<string, unknown>>();

  if (existsSync(PERMANENT_CHARACTERS_JSON_PATH)) {
    try {
      const raw = await fs.readFile(PERMANENT_CHARACTERS_JSON_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === 'object' && typeof (item as Record<string, unknown>).id === 'string') {
            const clean = stripBlobUrls(item as Record<string, unknown>);
            byId.set(String(clean.id), clean);
          }
        }
      }
    } catch {
      // ignore corrupted index and rebuild from per-character dirs below
    }
  }

  if (existsSync(CHARACTERS_DIR_PATH)) {
    try {
      const dirents = await fs.readdir(CHARACTERS_DIR_PATH, { withFileTypes: true });
      for (const d of dirents) {
        if (!d.isDirectory()) continue;
        const safeId = sanitizeSafeSlug(d.name);
        if (!safeId) continue;
        const charJsonPath = path.join(CHARACTERS_DIR_PATH, safeId, 'character.json');
        if (!existsSync(charJsonPath)) continue;
        try {
          const rawChar = JSON.parse(await fs.readFile(charJsonPath, 'utf8')) as Record<string, unknown>;
          if (!rawChar || typeof rawChar !== 'object') continue;
          const cleanChar = stripBlobUrls<Record<string, unknown>>({ ...rawChar, id: safeId });
          const prev = byId.get(safeId);
          const prevVer = typeof prev?.storageVersion === 'number' ? prev.storageVersion : 0;
          const nextVer = typeof cleanChar.storageVersion === 'number' ? cleanChar.storageVersion : 0;
          const prevUpd = typeof prev?.updatedAt === 'number' ? prev.updatedAt : 0;
          const nextUpd = typeof cleanChar.updatedAt === 'number' ? cleanChar.updatedAt : 0;
          if (!prev || nextVer > prevVer || (nextVer === prevVer && nextUpd >= prevUpd)) {
            byId.set(safeId, cleanChar);
          }
        } catch {
          // ignore unreadable character folder
        }
      }
    } catch {
      // ignore directory scan failure
    }
  }

  return Array.from(byId.values());
}

async function readPermanentLibraryRegistry(): Promise<Array<Record<string, unknown>>> {
  if (!existsSync(PERMANENT_LIBRARY_JSON_PATH)) return [];
  try {
    const raw = await fs.readFile(PERMANENT_LIBRARY_JSON_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Array<Record<string, unknown>>) : [];
  } catch {
    return [];
  }
}

async function startServer() {
  const app = express();

  let viteServer: {
    middlewares: express.RequestHandler;
    moduleGraph: {
      getModulesByFile: (file: string) => Set<unknown> | undefined;
      invalidateModule: (mod: never) => void;
    };
  } | null = null;

  const invalidateFile = (filePath: string) => {
    if (!viteServer) return;
    const mods = viteServer.moduleGraph.getModulesByFile(filePath);
    if (mods) {
      for (const mod of mods) {
        viteServer.moduleGraph.invalidateModule(mod as never);
      }
    }
  };

  app.get('/api/storage-capabilities', (_req, res) => {
    res.json({
      ok: true,
      filePersistenceSupported: isFilePersistenceSupported(),
      storageSchemaVersion: STORAGE_SCHEMA_VERSION,
    });
  });

  app.get('/api/permanent-characters/list', async (_req, res) => {
    try {
      const characters = await readPermanentCharactersRegistry();
      res.json({
        ok: true,
        filePersistenceSupported: isFilePersistenceSupported(),
        storageSchemaVersion: STORAGE_SCHEMA_VERSION,
        characters,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal memuat karakter permanen.';
      res.status(500).json({
        ok: false,
        filePersistenceSupported: isFilePersistenceSupported(),
        error: message,
        characters: [],
      });
    }
  });

  app.post(
    '/api/permanent-character/commit',
    express.json({ limit: '64mb' }),
    async (_req, res) => {
      res.status(403).json({
        ok: false,
        persistedToSource: false,
        error: 'Gunakan /api/permanent-characters/save dengan alur Lock/Unlock resmi.',
      });
    }
  );

  // Save/update character & independent assets/JSON atomically on project disk
  app.post(
    '/api/permanent-characters/save',
    express.json({ limit: '64mb' }),
    async (req, res) => {
      try {
        const body = (req.body ?? {}) as SavePermanentCharacterPayload;
        const rawCharacter = body.character;
        if (!rawCharacter || typeof rawCharacter !== 'object') {
          res.status(400).json({ ok: false, error: 'Data karakter tidak valid.' });
          return;
        }
        const character = stripBlobUrls(rawCharacter);
        const safeId = sanitizeSafeSlug(character.id);
        if (!safeId) {
          res.status(400).json({ ok: false, error: 'ID karakter tidak valid.' });
          return;
        }

        if (!isFilePersistenceSupported()) {
          res.json({
            ok: true,
            persistedToSource: false,
            filePersistenceSupported: false,
            reason: 'production_readonly',
          });
          return;
        }

        const registry = await readPermanentCharactersRegistry();
        const existsIdx = registry.findIndex((item) => item && item.id === safeId);
        const existing = existsIdx >= 0 ? registry[existsIdx] : null;

        const wasLocked = existing?.locked === true;
        const nextLocked = Boolean(character.locked);
        const isCommitLock = Boolean(body.commitLock);
        const isLockToggleOnly = Boolean(body.lockToggleOnly);

        // Locked protection: an already-locked character cannot be overwritten or unlocked
        // accidentally until explicitly toggled via lockToggleOnly: true (with locked: false).
        if (wasLocked && !(isLockToggleOnly && !nextLocked)) {
          res.status(403).json({
            ok: false,
            persistedToSource: false,
            error: 'Karakter masih terkunci. Buka kunci terlebih dahulu untuk mengubah data permanen.',
          });
          return;
        }
        // When trying to save locked: true directly without commitLock or lockToggleOnly, block
        if (nextLocked && !isCommitLock && !isLockToggleOnly) {
          res.status(403).json({
            ok: false,
            persistedToSource: false,
            error: 'Karakter terkunci tidak boleh ditimpa secara otomatis.',
          });
          return;
        }

        // Prevent stale older writes from overwriting newer versions
        const existingStorageVer =
          typeof existing?.storageVersion === 'number' ? existing.storageVersion : 0;
        const incomingStorageVer =
          typeof character.storageVersion === 'number' ? character.storageVersion : 0;
        const expectedVer =
          typeof body.expectedStorageVersion === 'number' ? body.expectedStorageVersion : null;

        if (expectedVer !== null && expectedVer < existingStorageVer) {
          res.status(409).json({
            ok: false,
            persistedToSource: false,
            error: 'Versi karakter lebih lama dari penyimpanan permanen terbaru. Data baru dipertahankan.',
          });
          return;
        }
        if (
          existing &&
          typeof existing.updatedAt === 'number' &&
          typeof character.updatedAt === 'number' &&
          character.updatedAt < existing.updatedAt - 2000 &&
          !isCommitLock &&
          !isLockToggleOnly
        ) {
          res.status(409).json({
            ok: false,
            persistedToSource: false,
            error: 'Data yang dikirim lebih lama daripada versi permanen yang sudah tersimpan.',
          });
          return;
        }

        const charAssetDir = path.resolve(CHARACTERS_DIR_PATH, safeId);
        if (!charAssetDir.startsWith(CHARACTERS_DIR_PATH + path.sep)) {
          res.status(400).json({ ok: false, error: 'Path aset tidak valid.' });
          return;
        }
        await fs.mkdir(charAssetDir, { recursive: true });
        await fs.mkdir(path.join(charAssetDir, 'materials'), { recursive: true });
        await fs.mkdir(path.join(charAssetDir, 'clothing'), { recursive: true });
        await fs.mkdir(path.join(charAssetDir, 'r15'), { recursive: true });
        await fs.mkdir(path.join(charAssetDir, 'textures'), { recursive: true });

        const extCfg =
          character.externalConfig && typeof character.externalConfig === 'object'
            ? (character.externalConfig as Record<string, unknown>)
            : null;
        const hairEnabled = Boolean(extCfg?.enabled);

        let glbAssetUrl: string | null =
          typeof existing?.glbAssetUrl === 'string' && existing.glbAssetUrl && !existing.glbAssetUrl.startsWith('blob:')
            ? existing.glbAssetUrl
            : null;

        if (isLockToggleOnly) {
          if (!glbAssetUrl) {
            const existingDiskGlb = path.join(charAssetDir, 'hair.glb');
            if (existsSync(existingDiskGlb)) {
              glbAssetUrl = `/assets/characters/${safeId}/hair.glb`;
            }
          }
        } else if (typeof body.glbBase64 === 'string' && body.glbBase64.length > 0) {
          const glbBytes = Buffer.from(body.glbBase64, 'base64');
          if (glbBytes.byteLength > 0) {
            await atomicWriteFile(path.join(charAssetDir, 'hair.glb'), glbBytes);
            glbAssetUrl = `/assets/characters/${safeId}/hair.glb`;
          }
        } else if (hairEnabled) {
          const existingDiskGlb = path.join(charAssetDir, 'hair.glb');
          if (existsSync(existingDiskGlb)) {
            glbAssetUrl = `/assets/characters/${safeId}/hair.glb`;
          } else if (
            safeId === 'builtin-lumi-standar-utama' &&
            existsSync(path.join(HAIR_DIR_PATH, 'permanent-hair.glb'))
          ) {
            glbAssetUrl = '/assets/hair/permanent-hair.glb';
          }
        } else {
          const oldGlbPath = path.join(charAssetDir, 'hair.glb');
          if (existsSync(oldGlbPath)) {
            await fs.rm(oldGlbPath, { force: true });
          }
          glbAssetUrl = null;
        }

        let thumbnailUrl: string | null =
          typeof existing?.thumbnailUrl === 'string' && existing.thumbnailUrl && !existing.thumbnailUrl.startsWith('blob:')
            ? existing.thumbnailUrl
            : null;

        if (typeof body.thumbnailPngBase64 === 'string' && body.thumbnailPngBase64.length > 0) {
          const cleanB64 = body.thumbnailPngBase64.replace(/^data:image\/\w+;base64,/, '');
          const imgBytes = Buffer.from(cleanB64, 'base64');
          if (imgBytes.byteLength > 0) {
            await atomicWriteFile(path.join(charAssetDir, 'thumbnail.png'), imgBytes);
            thumbnailUrl = `/assets/characters/${safeId}/thumbnail.png`;
          }
        } else if (existsSync(path.join(charAssetDir, 'thumbnail.png'))) {
          thumbnailUrl = `/assets/characters/${safeId}/thumbnail.png`;
        }

        const nextStorageVersion = Math.max(existingStorageVer + 1, incomingStorageVer);
        const nextLockedVersion =
          typeof character.lockedVersion === 'number'
            ? character.lockedVersion
            : typeof existing?.lockedVersion === 'number'
            ? existing.lockedVersion
            : 0;
        const now = Date.now();

        // Patch lastLockedSnapshot asset metadata to portable URL paths
        let normalizedLastLocked =
          character.lastLockedSnapshot && typeof character.lastLockedSnapshot === 'object'
            ? stripBlobUrls(character.lastLockedSnapshot as Record<string, unknown>)
            : existing?.lastLockedSnapshot && typeof existing.lastLockedSnapshot === 'object'
            ? (existing.lastLockedSnapshot as Record<string, unknown>)
            : null;

        if (normalizedLastLocked && glbAssetUrl) {
          const prevHairMeta =
            normalizedLastLocked.hairAssetMeta && typeof normalizedLastLocked.hairAssetMeta === 'object'
              ? (normalizedLastLocked.hairAssetMeta as Record<string, unknown>)
              : {};
          normalizedLastLocked = {
            ...normalizedLastLocked,
            hairAssetMeta: {
              ...prevHairMeta,
              assetUrl: glbAssetUrl,
            },
          };
        }

        const glbFileName =
          typeof body.glbFileName === 'string' && body.glbFileName.trim()
            ? body.glbFileName.trim()
            : typeof character.glbFileName === 'string' && character.glbFileName.trim()
            ? character.glbFileName.trim()
            : typeof existing?.glbFileName === 'string' && existing.glbFileName.trim()
            ? existing.glbFileName.trim()
            : null;

        const characterJsonPath = `/assets/characters/${safeId}/character.json`;
        const materialConfigPath = `/assets/characters/${safeId}/materials/material-config.json`;
        const clothingSpecPath = `/assets/characters/${safeId}/clothing/clothing-spec.json`;
        const r15RigSpecPath = `/assets/characters/${safeId}/r15/r15-rig-spec.json`;

        const effectiveChar =
          isLockToggleOnly && existing
            ? { ...existing, ...character }
            : character;

        if (!isLockToggleOnly) {
          await Promise.all([
            atomicWriteJson(path.join(charAssetDir, 'materials', 'material-config.json'), {
              characterId: safeId,
              skinColor: effectiveChar.skinColor ?? '#f4cab1',
              eyeConfig: effectiveChar.eyeConfig ?? null,
              hairMaterial: extCfg
                ? {
                    materialMode: extCfg.materialMode ?? 'original',
                    color: extCfg.color ?? '#ffffff',
                    roughness: extCfg.roughness ?? 0.5,
                    metalness: extCfg.metalness ?? 0.05,
                  }
                : null,
              updatedAt: now,
            }),
            atomicWriteJson(path.join(charAssetDir, 'clothing', 'clothing-spec.json'), {
              characterId: safeId,
              outfitStyle: effectiveChar.outfitStyle ?? 'lumi_pastel_default',
              outfitFitting: effectiveChar.outfitFitting ?? null,
              accessories: effectiveChar.accessories ?? null,
              updatedAt: now,
            }),
            atomicWriteJson(path.join(charAssetDir, 'r15', 'r15-rig-spec.json'), {
              characterId: safeId,
              characterType: effectiveChar.characterType ?? 'female_standard',
              bodyProfile: effectiveChar.bodyProfile ?? 'lumi_default',
              bodyScale: effectiveChar.bodyScale ?? { x: 1, y: 1, z: 1 },
              head: effectiveChar.head ?? null,
              motionMode: effectiveChar.motionMode ?? 'idle',
              updatedAt: now,
            }),
          ]);
        }

        const storedEntry: Record<string, unknown> = {
          ...effectiveChar,
          id: safeId,
          locked: nextLocked,
          lockedVersion: nextLockedVersion,
          storageVersion: nextStorageVersion,
          storageSchemaVersion: STORAGE_SCHEMA_VERSION,
          isPermanentSource: true,
          glbAssetUrl,
          glbFileName,
          thumbnailUrl,
          characterJsonPath,
          materialConfigPath,
          clothingSpecPath,
          r15RigSpecPath,
          lastLockedSnapshot: normalizedLastLocked,
          updatedAt: now,
        };

        // 1. Atomic write independent character.json
        await atomicWriteJson(path.join(charAssetDir, 'character.json'), storedEntry);

        // 2. Atomic write registry index (permanentCharacters.json)
        if (existsIdx >= 0) {
          registry[existsIdx] = storedEntry;
        } else {
          registry.push(storedEntry);
        }
        await atomicWriteJson(PERMANENT_CHARACTERS_JSON_PATH, registry);

        // 3. If saving Lumi standard ID explicitly, also sync permanentCharacterConfig.json atomically
        if (safeId === 'builtin-lumi-standar-utama' && existsSync(PERMANENT_CHARACTER_CONFIG_PATH)) {
          try {
            const rawCfg = JSON.parse(await fs.readFile(PERMANENT_CHARACTER_CONFIG_PATH, 'utf8'));
            const nextCfg = {
              ...rawCfg,
              name: typeof character.name === 'string' ? character.name : rawCfg.name,
              characterType: character.characterType ?? rawCfg.characterType,
              bodyProfile: character.bodyProfile ?? rawCfg.bodyProfile,
              head: character.head ?? rawCfg.head,
              faceStyle: character.faceStyle ?? rawCfg.faceStyle,
              eyeConfig: character.eyeConfig ?? rawCfg.eyeConfig,
              gaze: character.gaze ?? rawCfg.gaze,
              autoBlink: typeof character.autoBlink === 'boolean' ? character.autoBlink : rawCfg.autoBlink,
              expression: character.expression ?? rawCfg.expression,
              skinColor: character.skinColor ?? rawCfg.skinColor,
              outfitStyle: character.outfitStyle ?? rawCfg.outfitStyle,
              outfitFitting: character.outfitFitting ?? rawCfg.outfitFitting,
              bodyScale: character.bodyScale ?? rawCfg.bodyScale,
              accessories: character.accessories ?? rawCfg.accessories,
              externalConfig: character.externalConfig ?? rawCfg.externalConfig,
            };
            await atomicWriteJson(PERMANENT_CHARACTER_CONFIG_PATH, nextCfg);
            invalidateFile(PERMANENT_CHARACTER_CONFIG_PATH);
          } catch {
            // non-fatal
          }
        }

        invalidateFile(PERMANENT_CHARACTERS_JSON_PATH);

        res.json({
          ok: true,
          persistedToSource: true,
          filePersistenceSupported: true,
          id: safeId,
          locked: nextLocked,
          lockedVersion: nextLockedVersion,
          storageVersion: nextStorageVersion,
          glbAssetUrl,
          thumbnailUrl,
          characterJsonPath,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Gagal menyimpan karakter permanen.';
        res.status(500).json({ ok: false, persistedToSource: false, error: message });
      }
    }
  );

  app.delete('/api/permanent-characters/:id', async (req, res) => {
    try {
      const safeId = sanitizeSafeSlug(req.params.id);
      if (!safeId) {
        res.status(400).json({ ok: false, error: 'ID karakter tidak valid.' });
        return;
      }
      if (!isFilePersistenceSupported()) {
        res.json({ ok: true, persistedToSource: false, filePersistenceSupported: false });
        return;
      }
      const registry = await readPermanentCharactersRegistry();
      const target = registry.find((item) => item && item.id === safeId);
      if (target && target.locked === true) {
        res.status(403).json({ ok: false, error: 'Karakter terkunci tidak dapat dihapus.' });
        return;
      }
      const next = registry.filter((item) => item && item.id !== safeId);
      await atomicWriteJson(PERMANENT_CHARACTERS_JSON_PATH, next);
      const charAssetDir = path.resolve(CHARACTERS_DIR_PATH, safeId);
      if (charAssetDir.startsWith(CHARACTERS_DIR_PATH + path.sep) && existsSync(charAssetDir)) {
        await fs.rm(charAssetDir, { recursive: true, force: true });
      }
      invalidateFile(PERMANENT_CHARACTERS_JSON_PATH);
      res.json({ ok: true, persistedToSource: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal menghapus karakter permanen.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  // ---------------------------------------------------------------------------
  // Modular 7-Category Permanent Source Library API
  // ---------------------------------------------------------------------------
  app.get('/api/permanent-library/list', async (_req, res) => {
    try {
      const items = await readPermanentLibraryRegistry();
      res.json({
        ok: true,
        filePersistenceSupported: isFilePersistenceSupported(),
        items,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal memuat library permanen.';
      res.status(500).json({
        ok: false,
        filePersistenceSupported: isFilePersistenceSupported(),
        error: message,
        items: [],
      });
    }
  });

  app.post(
    '/api/permanent-library/save',
    express.json({ limit: '64mb' }),
    async (req, res) => {
      try {
        const body = (req.body ?? {}) as SaveLibraryItemPayload;
        const item = body.item ? stripBlobUrls(body.item) : null;
        if (!item || typeof item !== 'object') {
          res.status(400).json({ ok: false, error: 'Data item library tidak valid.' });
          return;
        }
        const safeId = sanitizeSafeSlug(item.id);
        const category = typeof item.category === 'string' ? item.category : '';
        if (!safeId || !VALID_LIBRARY_CATEGORIES.has(category)) {
          res.status(400).json({ ok: false, error: 'ID atau kategori library tidak valid.' });
          return;
        }

        if (!isFilePersistenceSupported()) {
          res.json({
            ok: true,
            persistedToSource: false,
            filePersistenceSupported: false,
            reason: 'production_readonly',
          });
          return;
        }

        const registry = await readPermanentLibraryRegistry();
        const existingIdx = registry.findIndex(
          (entry) => entry && entry.id === safeId && entry.category === category
        );
        const existingItem = existingIdx >= 0 ? registry[existingIdx] : null;
        const nextLocked = Boolean(item.locked);
        const wasLocked = Boolean(existingItem?.locked);
        const isOnlyLockChange =
          existingItem !== null &&
          wasLocked !== nextLocked &&
          body.binaries === undefined;

        if (wasLocked && !isOnlyLockChange) {
          res.status(403).json({
            ok: false,
            persistedToSource: false,
            error: 'Item ini sedang terkunci. Buka kunci terlebih dahulu untuk mengubahnya.',
          });
          return;
        }

        const itemAssetDir = path.resolve(LIBRARY_DIR_PATH, category, safeId);
        if (!itemAssetDir.startsWith(LIBRARY_DIR_PATH + path.sep)) {
          res.status(400).json({ ok: false, error: 'Path aset library tidak valid.' });
          return;
        }

        const assetUrlMap: Record<string, { url: string; fileName: string; mimeType: string }> =
          existingItem && typeof existingItem.assetUrlMap === 'object' && existingItem.assetUrlMap
            ? { ...(existingItem.assetUrlMap as Record<string, { url: string; fileName: string; mimeType: string }>) }
            : {};

        if (Array.isArray(body.binaries) && body.binaries.length > 0) {
          await fs.mkdir(itemAssetDir, { recursive: true });
          for (const bin of body.binaries) {
            if (!bin || typeof bin.dataBase64 !== 'string') continue;
            const binId = sanitizeSafeSlug(bin.assetId);
            if (!binId) continue;
            const cleanName = sanitizeSafeFileName(bin.fileName, `${binId}.bin`);
            const storedFile = `${binId}_${cleanName}`;
            const rawB64 = bin.dataBase64.replace(/^data:[^;]+;base64,/, '');
            const bytes = Buffer.from(rawB64, 'base64');
            if (bytes.byteLength === 0) continue;
            await atomicWriteFile(path.join(itemAssetDir, storedFile), bytes);
            assetUrlMap[binId] = {
              url: `/assets/library/${category}/${safeId}/${storedFile}`,
              fileName: cleanName,
              mimeType:
                typeof bin.mimeType === 'string' && bin.mimeType
                  ? bin.mimeType
                  : 'application/octet-stream',
            };
          }
        }

        const storedEntry: Record<string, unknown> = {
          ...item,
          id: safeId,
          category,
          locked: nextLocked,
          isPermanentSource: true,
          assetUrlMap,
          updatedAt: Date.now(),
        };

        await fs.mkdir(itemAssetDir, { recursive: true });
        await atomicWriteJson(path.join(itemAssetDir, 'item.json'), storedEntry);

        if (existingIdx >= 0) {
          registry[existingIdx] = storedEntry;
        } else {
          registry.push(storedEntry);
        }

        await atomicWriteJson(PERMANENT_LIBRARY_JSON_PATH, registry);
        invalidateFile(PERMANENT_LIBRARY_JSON_PATH);

        res.json({
          ok: true,
          persistedToSource: true,
          filePersistenceSupported: true,
          id: safeId,
          category,
          assetUrlMap,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Gagal menyimpan item library.';
        res.status(500).json({ ok: false, persistedToSource: false, error: message });
      }
    }
  );

  app.delete('/api/permanent-library/:category/:id', async (req, res) => {
    try {
      const category = req.params.category;
      const safeId = sanitizeSafeSlug(req.params.id);
      if (!safeId || !VALID_LIBRARY_CATEGORIES.has(category)) {
        res.status(400).json({ ok: false, error: 'Parameter kategori atau ID tidak valid.' });
        return;
      }
      if (!isFilePersistenceSupported()) {
        res.json({ ok: true, persistedToSource: false, filePersistenceSupported: false });
        return;
      }
      const registry = await readPermanentLibraryRegistry();
      const target = registry.find((entry) => entry && entry.id === safeId && entry.category === category);
      if (target && target.locked === true) {
        res.status(403).json({ ok: false, error: 'Item terkunci tidak dapat dihapus.' });
        return;
      }
      const next = registry.filter(
        (entry) => !(entry && entry.id === safeId && entry.category === category)
      );
      await atomicWriteJson(PERMANENT_LIBRARY_JSON_PATH, next);
      const itemAssetDir = path.resolve(LIBRARY_DIR_PATH, category, safeId);
      if (itemAssetDir.startsWith(LIBRARY_DIR_PATH + path.sep) && existsSync(itemAssetDir)) {
        await fs.rm(itemAssetDir, { recursive: true, force: true });
      }
      invalidateFile(PERMANENT_LIBRARY_JSON_PATH);
      res.json({ ok: true, persistedToSource: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal menghapus item library.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.use(
    '/assets/hair',
    express.static(HAIR_DIR_PATH, {
      etag: false,
      lastModified: false,
      setHeaders: (res) => {
        res.setHeader('Cache-Control', 'no-store');
      },
    })
  );

  app.use(
    '/assets/characters',
    express.static(CHARACTERS_DIR_PATH, {
      etag: false,
      lastModified: false,
      setHeaders: (res) => {
        res.setHeader('Cache-Control', 'no-store');
      },
    })
  );

  app.use(
    '/assets/library',
    express.static(LIBRARY_DIR_PATH, {
      etag: false,
      lastModified: false,
      setHeaders: (res) => {
        res.setHeader('Cache-Control', 'no-store');
      },
    })
  );

  if (!IS_PRODUCTION) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    viteServer = vite;
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_DIR_PATH));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(DIST_DIR_PATH, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
