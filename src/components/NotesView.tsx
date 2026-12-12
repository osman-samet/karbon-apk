import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  NotebookPen,
  Pin,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { KarbonNote } from '../types/karbon';
import { generateId } from '../utils/formatters';

interface NotesViewProps {
  notes: KarbonNote[];
  openCreateSignal?: number;
  onSaveNote: (note: KarbonNote) => void;
  onDeleteNote: (noteId: string) => void;
}

const DEFAULT_CATEGORIES = ['Kişisel', 'İş', 'Fikir', 'Oyun', 'Finans', 'Liste'];

export const NotesView: React.FC<NotesViewProps> = ({
  notes,
  openCreateSignal,
  onSaveNote,
  onDeleteNote,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);

  // Editor state with auto-save
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState('Kişisel');
  const [customCategory, setCustomCategory] = useState('');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const openEditorForNote = (note: KarbonNote) => {
    setActiveNoteId(note.id);
    setTitle(note.title);
    setContent(note.content);
    if (DEFAULT_CATEGORIES.includes(note.category)) {
      setCategory(note.category);
      setCustomCategory('');
    } else {
      setCategory('__custom');
      setCustomCategory(note.category);
    }
    setSaveState('idle');
  };

  const createNewNote = () => {
    const now = Date.now();
    const newNote: KarbonNote = {
      id: generateId('note'),
      title: 'Yeni Not',
      content: '',
      category: categoryFilter !== 'all' ? categoryFilter : 'Kişisel',
      pinned: false,
      createdAt: now,
      updatedAt: now,
    };
    onSaveNote(newNote);
    openEditorForNote(newNote);
  };

  useEffect(() => {
    if (openCreateSignal && openCreateSignal > 0) {
      createNewNote();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCreateSignal]);

  const activeNote = notes.find((n) => n.id === activeNoteId) || null;

  // Trigger debounced auto-save whenever title, content, or category changes for an open note
  const scheduleAutoSave = (
    nextTitle: string,
    nextContent: string,
    nextCategory: string,
    nextCustomCat: string
  ) => {
    if (!activeNote) return;
    setSaveState('saving');
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
    }
    const targetNote = activeNote;
    autoSaveTimerRef.current = setTimeout(() => {
      const resolvedCat =
        nextCategory === '__custom'
          ? nextCustomCat.trim() || 'Kişisel'
          : nextCategory;
      onSaveNote({
        ...targetNote,
        title: nextTitle.trim() || 'Başlıksız Not',
        content: nextContent,
        category: resolvedCat,
        updatedAt: Date.now(),
      });
      setSaveState('saved');
    }, 350);
  };

  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, []);

  const allCategories = Array.from(
    new Set([...DEFAULT_CATEGORIES, ...notes.map((n) => n.category)])
  );

  const filteredNotes = notes
    .filter((n) => {
      if (categoryFilter !== 'all' && n.category !== categoryFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          n.title.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q) ||
          n.category.toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => {
      const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
      if (pinDiff !== 0) return pinDiff;
      return b.updatedAt - a.updatedAt;
    });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Notlar
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Anında arama, kategoriler ve otomatik yerel kayıt
          </p>
        </div>
        <button
          type="button"
          onClick={createNewNote}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-blue-600/30 transition hover:bg-blue-500 active:scale-[0.98] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Yeni Not
        </button>
      </div>

      {/* Search & Category Filter */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Not başlığı, içerik veya kategori ara..."
            className="w-full min-h-[44px] rounded-2xl border border-slate-300 bg-white/80 pl-10 pr-4 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700/80 dark:bg-slate-900/70 dark:text-white"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Not kategorisi"
          className="min-h-[44px] rounded-2xl border border-slate-300 bg-white/80 px-4 text-xs font-semibold text-slate-800 dark:border-slate-700/80 dark:bg-slate-900/70 dark:text-slate-200"
        >
          <option value="all">Tüm Kategoriler</option>
          {allCategories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Split Layout on Desktop / List+Sheet on Mobile */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Notes List */}
        <div className="space-y-3 lg:col-span-5">
          {filteredNotes.length === 0 ? (
            <div className="karbon-glass rounded-3xl py-12 text-center">
              <NotebookPen className="mx-auto h-9 w-9 text-slate-400" />
              <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                Aramanızla eşleşen not bulunamadı.
              </p>
              <button
                type="button"
                onClick={createNewNote}
                className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
              >
                <Plus className="h-4 w-4" />
                Not Oluştur
              </button>
            </div>
          ) : (
            filteredNotes.map((note) => {
              const isSelected = note.id === activeNoteId;
              return (
                <div
                  key={note.id}
                  className={`karbon-glass rounded-2xl p-4 transition ${
                    isSelected ? 'karbon-neon-ring' : 'hover:border-blue-500/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => openEditorForNote(note)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        {note.pinned && (
                          <Pin className="h-3.5 w-3.5 shrink-0 text-blue-500 dark:text-sky-400" />
                        )}
                        <h3 className="truncate font-display text-sm font-bold text-slate-900 dark:text-white">
                          {note.title}
                        </h3>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                        {note.content || 'Boş not...'}
                      </p>
                      <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                        {note.category} ·{' '}
                        <span className="font-mono-num">
                          {new Date(note.updatedAt).toLocaleDateString('tr-TR')}
                        </span>
                      </p>
                    </button>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          onSaveNote({
                            ...note,
                            pinned: !note.pinned,
                            updatedAt: Date.now(),
                          })
                        }
                        aria-label={note.pinned ? 'Sabitlemeyi kaldır' : 'Notu sabitle'}
                        className={`flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl transition ${
                          note.pinned
                            ? 'text-blue-600 dark:text-sky-400'
                            : 'text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Pin className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (activeNoteId === note.id) setActiveNoteId(null);
                          onDeleteNote(note.id);
                        }}
                        aria-label="Notu sil"
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Auto-Saving Editor Panel */}
        <div className="lg:col-span-7">
          {activeNote ? (
            <div className="karbon-glass flex flex-col rounded-3xl p-5">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 pb-3 dark:border-slate-800">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                  {saveState === 'saving' && <span>Kaydediliyor...</span>}
                  {saveState === 'saved' && (
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                      <Check className="h-3.5 w-3.5" />
                      Otomatik kaydedildi
                    </span>
                  )}
                  {saveState === 'idle' && <span>Otomatik kayıt aktif</span>}
                </div>
                <button
                  type="button"
                  onClick={() => setActiveNoteId(null)}
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-200/60 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <input
                type="text"
                value={title}
                onChange={(e) => {
                  const val = e.target.value;
                  setTitle(val);
                  scheduleAutoSave(val, content, category, customCategory);
                }}
                placeholder="Not başlığı..."
                className="mt-4 w-full bg-transparent font-display text-xl font-bold text-slate-900 outline-none placeholder:text-slate-400 dark:text-white"
              />

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <select
                  value={category}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCategory(val);
                    scheduleAutoSave(title, content, val, customCategory);
                  }}
                  className="min-h-[40px] rounded-xl border border-slate-300 bg-white/80 px-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  {DEFAULT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value="__custom">Özel Kategori...</option>
                </select>

                {category === '__custom' && (
                  <input
                    type="text"
                    value={customCategory}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomCategory(val);
                      scheduleAutoSave(title, content, category, val);
                    }}
                    placeholder="Kategori adı..."
                    className="min-h-[40px] rounded-xl border border-slate-300 bg-white/80 px-3 text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                )}
              </div>

              <textarea
                rows={11}
                value={content}
                onChange={(e) => {
                  const val = e.target.value;
                  setContent(val);
                  scheduleAutoSave(title, val, category, customCategory);
                }}
                placeholder="Notlarını yazmaya başla... Yazdıkların cihazına otomatik olarak kaydedilir."
                className="mt-4 w-full resize-y rounded-2xl border border-slate-200/80 bg-white/50 p-4 text-sm leading-relaxed text-slate-800 outline-none focus:border-blue-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-100"
              />
            </div>
          ) : (
            <div className="karbon-glass hidden h-full min-h-[340px] flex-col items-center justify-center rounded-3xl p-8 text-center lg:flex">
              <NotebookPen className="h-10 w-10 text-slate-400" />
              <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-300">
                Düzenlemek için soldan bir not seçin veya yeni not oluşturun
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Yapılan her değişiklik otomatik olarak çevrimdışı hafızaya kaydedilir.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
