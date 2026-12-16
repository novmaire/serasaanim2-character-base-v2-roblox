import { useState } from 'react';
import {
  BookmarkCheck,
  Check,
  Copy,
  Download,
  Lock,
  Pencil,
  Plus,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import {
  MODULAR_CATEGORY_META,
  type ModularCategory,
  type ModularLibraryItem,
} from '../studio/modularLibraryModels';

interface ModularCategoryLibraryBarProps {
  category: ModularCategory;
  items: ModularLibraryItem[];
  busy: boolean;
  allowQuickSaveCurrent?: boolean;
  onSaveCurrent?: (category: ModularCategory, name: string) => void;
  onApplyItem: (item: ModularLibraryItem) => void;
  onExportItemZip: (item: ModularLibraryItem) => void;
  onExportCollectionZip: (category: ModularCategory) => void;
  onImportCategoryZip: (category: ModularCategory, file: File) => void;
  onRenameItem: (item: ModularLibraryItem, nextName: string) => void;
  onDuplicateItem: (item: ModularLibraryItem) => void;
  onDeleteItem: (item: ModularLibraryItem) => void;
  onToggleLockItem: (item: ModularLibraryItem) => void;
  onCommitSourceItem: (item: ModularLibraryItem) => void;
}

export function ModularCategoryLibraryBar({
  category,
  items,
  busy,
  allowQuickSaveCurrent = true,
  onSaveCurrent,
  onApplyItem,
  onExportItemZip,
  onExportCollectionZip,
  onImportCategoryZip,
  onRenameItem,
  onDuplicateItem,
  onDeleteItem,
  onToggleLockItem,
  onCommitSourceItem,
}: ModularCategoryLibraryBarProps) {
  const meta = MODULAR_CATEGORY_META[category];
  const categoryItems = items.filter((item) => item.category === category);

  const [saveName, setSaveName] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmLockId, setConfirmLockId] = useState<string | null>(null);

  return (
    <section className="p-3 rounded-xl border border-zinc-900/15 bg-zinc-50 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-xs font-bold text-zinc-900 truncate">{meta.label}</h4>
          <p className="text-[11px] text-zinc-500">
            {categoryItems.length} item · Ekspor/Impor ZIP mandiri (impor tidak mengubah karakter aktif)
          </p>
        </div>
      </div>

      {/* Category Collection ZIP Export & Import */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          disabled={busy || categoryItems.length === 0}
          onClick={() => onExportCollectionZip(category)}
          className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold bg-white border border-zinc-900/15 text-zinc-800 hover:bg-zinc-100 disabled:opacity-45 whitespace-nowrap cursor-pointer"
        >
          <Download className="w-3 h-3" />
          <span>Export Koleksi .zip</span>
        </button>

        <label className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold bg-white border border-zinc-900/15 text-zinc-800 hover:bg-zinc-100 whitespace-nowrap cursor-pointer">
          <Upload className="w-3 h-3" />
          <span>Import ke Library .zip</span>
          <input
            type="file"
            accept=".zip,application/zip"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportCategoryZip(category, f);
              e.target.value = '';
            }}
            className="sr-only"
          />
        </label>
      </div>

      {/* Quick Save Current Active Setting to Library */}
      {allowQuickSaveCurrent && onSaveCurrent && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = saveName.trim();
            if (!trimmed) return;
            onSaveCurrent(category, trimmed);
            setSaveName('');
            setSavedNotice(true);
            window.setTimeout(() => setSavedNotice(false), 1600);
          }}
          className="flex items-center gap-1.5"
        >
          <input
            type="text"
            value={saveName}
            onChange={(e) => setSaveName(e.target.value)}
            placeholder={`Simpan ${meta.singularLabel.toLowerCase()} aktif ke library...`}
            maxLength={36}
            className="flex-1 min-w-0 px-2.5 py-1.5 text-[11px] bg-white border border-zinc-900/15 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900"
          />
          <button
            type="submit"
            disabled={!saveName.trim() || busy}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-zinc-900 text-white hover:bg-zinc-800 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {savedNotice ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
            <span>{savedNotice ? 'Tersimpan' : 'Simpan'}</span>
          </button>
        </form>
      )}

      {/* Items List */}
      {categoryItems.length > 0 && (
        <div className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
          {categoryItems.map((item) => {
            const isRenaming = renamingId === item.id;
            const isConfirmDelete = confirmDeleteId === item.id;
            const isConfirmLock = confirmLockId === item.id;

            return (
              <div
                key={`${item.category}:${item.id}`}
                className="p-2 rounded-lg border border-zinc-900/12 bg-white space-y-1.5"
              >
                {isRenaming ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const trimmed = renameDraft.trim();
                      if (trimmed) onRenameItem(item, trimmed);
                      setRenamingId(null);
                    }}
                    className="flex items-center gap-1"
                  >
                    <input
                      type="text"
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      maxLength={40}
                      autoFocus
                      className="flex-1 min-w-0 px-2 py-1 text-[11px] bg-zinc-50 border border-zinc-900/25 rounded focus:outline-none focus:border-zinc-900"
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
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="text-[11px] font-semibold text-zinc-900 truncate">
                          {item.name}
                        </span>
                        {item.locked && (
                          <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-zinc-200/80 text-[9px] font-semibold text-zinc-700 shrink-0">
                            <Lock className="w-2.5 h-2.5" />
                            Kunci
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-zinc-500 truncate">
                        {item.source === 'builtin'
                          ? 'Bawaan'
                          : item.source === 'imported'
                          ? 'Impor ZIP'
                          : 'Tersimpan'}
                        {item.subtitle ? ` · ${item.subtitle}` : ''}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onApplyItem(item)}
                      className="px-2 py-1 rounded text-[10px] font-semibold bg-zinc-900 text-white hover:bg-zinc-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Pakai
                    </button>
                  </div>
                )}

                {isConfirmDelete ? (
                  <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-rose-200/70">
                    <span className="text-[10px] font-medium text-rose-700 truncate">
                      Hapus &ldquo;{item.name}&rdquo;?
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteItem(item);
                          setConfirmDeleteId(null);
                        }}
                        className="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
                      >
                        Ya, Hapus
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-0.5 rounded text-[10px] font-medium bg-zinc-100 text-zinc-700 hover:bg-zinc-200 cursor-pointer"
                      >
                        Batal
                      </button>
                    </div>
                  </div>
                ) : isConfirmLock ? (
                  <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-zinc-900/10">
                    <span className="text-[10px] font-medium text-zinc-700 truncate">
                      {item.locked ? 'Buka kunci item ini?' : 'Kunci item ini dari perubahan?'}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onToggleLockItem(item);
                          setConfirmLockId(null);
                        }}
                        className="px-2 py-0.5 rounded text-[10px] font-semibold bg-zinc-900 text-white hover:bg-zinc-800 cursor-pointer"
                      >
                        {item.locked ? 'Ya, Buka' : 'Ya, Kunci'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmLockId(null)}
                        className="px-2 py-0.5 rounded text-[10px] font-medium bg-zinc-100 text-zinc-700 hover:bg-zinc-200 cursor-pointer"
                      >
                        Batal
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center flex-wrap gap-1 pt-0.5">
                    <button
                      type="button"
                      disabled={busy}
                      title="Export Item .zip"
                      onClick={() => onExportItemZip(item)}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-zinc-100 text-zinc-700 hover:bg-zinc-200 cursor-pointer"
                    >
                      <Download className="w-2.5 h-2.5" />
                      <span>ZIP</span>
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      title="Duplikat"
                      onClick={() => onDuplicateItem(item)}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-zinc-100 text-zinc-700 hover:bg-zinc-200 cursor-pointer"
                    >
                      <Copy className="w-2.5 h-2.5" />
                      <span>Duplikat</span>
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      title={item.locked ? 'Buka Kunci' : 'Kunci Item'}
                      onClick={() => {
                        setConfirmLockId(item.id);
                        setConfirmDeleteId(null);
                      }}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-zinc-100 text-zinc-700 hover:bg-zinc-200 cursor-pointer"
                    >
                      {item.locked ? (
                        <Unlock className="w-2.5 h-2.5" />
                      ) : (
                        <Lock className="w-2.5 h-2.5" />
                      )}
                      <span>{item.locked ? 'Buka' : 'Kunci'}</span>
                    </button>

                    {!item.locked && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          title="Ubah Nama"
                          onClick={() => {
                            setRenamingId(item.id);
                            setRenameDraft(item.name);
                            setConfirmDeleteId(null);
                            setConfirmLockId(null);
                          }}
                          className="p-1 rounded bg-white border border-zinc-900/12 text-zinc-600 hover:bg-zinc-100 cursor-pointer"
                        >
                          <Pencil className="w-2.5 h-2.5" />
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          title="Simpan Permanen ke Source Code"
                          onClick={() => onCommitSourceItem(item)}
                          className="p-1 rounded bg-white border border-zinc-900/12 text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                        >
                          <BookmarkCheck className="w-2.5 h-2.5" />
                        </button>

                        {item.source !== 'builtin' && (
                          <button
                            type="button"
                            disabled={busy}
                            title="Hapus Item"
                            onClick={() => {
                              setConfirmDeleteId(item.id);
                              setRenamingId(null);
                              setConfirmLockId(null);
                            }}
                            className="p-1 rounded bg-white border border-zinc-900/12 text-zinc-500 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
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
      )}
    </section>
  );
}
