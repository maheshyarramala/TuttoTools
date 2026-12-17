import {
  Archive,
  ArchiveRestore,
  Bold,
  CheckSquare,
  Code2,
  Copy,
  Download,
  Edit3,
  Eye,
  FileText,
  Heading1,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Maximize2,
  Minimize2,
  Pin,
  Plus,
  Redo2,
  Search,
  Star,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { SendToToolMenu } from '../../components/engine/SendToToolMenu';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { renderSafeMarkdown } from '../../services/developer/markdownService';
import {
  countMatchesInText,
  countNoteStats,
  createBlankNote,
  createDefaultNotesSnapshot,
  duplicateStudyNote,
  exportNoteAsMarkdown,
  exportNoteAsPdf,
  exportNoteAsPlainText,
  filterAndSortNotes,
  findRelatedNotes,
  loadNotesSnapshot,
  mergeImportedNotes,
  NOTES_FALLBACK_STORAGE_KEY,
  parseNotesJsonBackup,
  sanitizeTagList,
  saveNotesSnapshot,
  type NoteColorLabel,
  type NoteSortBy,
  type NotesStoreSnapshot,
  type NoteViewFilter,
  type StudyNote,
} from '../../services/education/notesOrganizerService';
import { downloadBlob, sanitizeFilename } from '../../services/fileService';
import type { ToolDefinition } from '../../types/tool';

const COLOR_STYLES: Record<NoteColorLabel, { label: string; dot: string }> = {
  slate: { label: 'Neutral', dot: 'bg-slate-400' },
  blue: { label: 'Blue', dot: 'bg-blue-600' },
  emerald: { label: 'Green', dot: 'bg-emerald-600' },
  amber: { label: 'Amber', dot: 'bg-amber-500' },
  violet: { label: 'Violet', dot: 'bg-violet-600' },
  rose: { label: 'Rose', dot: 'bg-rose-600' },
};

function readInitialCachedNotes(): NotesStoreSnapshot {
  try {
    const raw = window.localStorage.getItem(NOTES_FALLBACK_STORAGE_KEY);
    if (raw) {
      const res = parseNotesJsonBackup(raw);
      if (res.ok && res.snapshot) return res.snapshot;
    }
  } catch {
    // Ignore localStorage failures
  }
  return createDefaultNotesSnapshot();
}

export default function SmartNotesOrganizerTool({ tool }: { tool: ToolDefinition }) {
  const [snapshot, setSnapshot] = useState<NotesStoreSnapshot>(() => readInitialCachedNotes());
  const [selectedId, setSelectedId] = useState<string>(() => snapshot.notes[0]?.id ?? '');
  const [viewFilter, setViewFilter] = useState<NoteViewFilter>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [folderFilter, setFolderFilter] = useState('all');
  const [tagFilter, setTagFilter] = useState('all');
  const [sortBy, setSortBy] = useState<NoteSortBy>('updatedAt');

  const [editorMode, setEditorMode] = useState<'edit' | 'split' | 'read'>('split');
  const [distractionFree, setDistractionFree] = useState(false);
  const [inNoteSearch, setInNoteSearch] = useState('');
  const [newTagInput, setNewTagInput] = useState('');
  const [newSubjectInput, setNewSubjectInput] = useState('');
  const [newFolderInput, setNewFolderInput] = useState('');

  // Undo / Redo per note session
  const [undoMap, setUndoMap] = useState<Record<string, string[]>>({});
  const [redoMap, setRedoMap] = useState<Record<string, string[]>>({});

  // Confirmation & notices
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  const hydratedRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  // Hydrate from IndexedDB asynchronously after mount
  useEffect(() => {
    let active = true;
    void loadNotesSnapshot().then(({ snapshot: loaded }) => {
      if (!active) return;
      hydratedRef.current = true;
      setSnapshot(loaded);
      setSelectedId((prev) =>
        loaded.notes.some((n) => n.id === prev) ? prev : loaded.notes[0]?.id ?? '',
      );
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist changes to IndexedDB + fallback localStorage
  useEffect(() => {
    if (!hydratedRef.current) return;
    let active = true;
    void saveNotesSnapshot(snapshot).then((res) => {
      if (!active) return;
      if (!res.ok && res.error) {
        setNotice({ kind: 'error', text: res.error });
      }
    });
    return () => {
      active = false;
    };
  }, [snapshot]);

  // Escape exits distraction-free mode
  useEffect(() => {
    if (!distractionFree) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDistractionFree(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [distractionFree]);

  const allSubjects = useMemo(() => {
    const s = new Set([...snapshot.subjects, ...snapshot.notes.map((n) => n.subject)]);
    return Array.from(s).filter(Boolean).sort((a, b) => a.localeCompare(b));
  }, [snapshot.subjects, snapshot.notes]);

  const allFolders = useMemo(() => {
    const f = new Set([...snapshot.folders, ...snapshot.notes.map((n) => n.folder)]);
    return Array.from(f).filter(Boolean).sort((a, b) => a.localeCompare(b));
  }, [snapshot.folders, snapshot.notes]);

  const allTags = useMemo(() => {
    const t = new Set<string>();
    for (const n of snapshot.notes) {
      for (const tag of n.tags) t.add(tag);
    }
    return Array.from(t).sort((a, b) => a.localeCompare(b));
  }, [snapshot.notes]);

  const visibleNotes = useMemo(
    () =>
      filterAndSortNotes(snapshot.notes, {
        view: viewFilter,
        query: searchQuery,
        subject: subjectFilter,
        folder: folderFilter,
        tag: tagFilter,
        sortBy,
      }),
    [snapshot.notes, viewFilter, searchQuery, subjectFilter, folderFilter, tagFilter, sortBy],
  );

  const activeNote = useMemo(
    () => snapshot.notes.find((n) => n.id === selectedId) ?? visibleNotes[0] ?? null,
    [snapshot.notes, selectedId, visibleNotes],
  );

  const renderedPreview = useMemo(() => {
    const res = renderSafeMarkdown(activeNote?.content ?? '');
    return {
      ...res,
      safeHtml: res.safeHtml
        .replace(/<h1(\b[^>]*)>/gi, '<h2$1>')
        .replace(/<\/h1>/gi, '</h2>'),
    };
  }, [activeNote?.content]);

  const noteStats = useMemo(
    () => countNoteStats(activeNote ?? { title: '', content: '' }),
    [activeNote],
  );

  const relatedNotes = useMemo(
    () => findRelatedNotes(activeNote, snapshot.notes, 4),
    [activeNote, snapshot.notes],
  );

  const inNoteMatchCount = useMemo(
    () => (activeNote ? countMatchesInText(activeNote.content, inNoteSearch) : 0),
    [activeNote, inNoteSearch],
  );

  const markHydratedAndSave = (updater: (prev: NotesStoreSnapshot) => NotesStoreSnapshot) => {
    hydratedRef.current = true;
    setSnapshot(updater);
  };

  const updateActiveNote = (patch: Partial<StudyNote>, recordUndoContent = false) => {
    if (!activeNote) return;
    if (recordUndoContent && typeof patch.content === 'string' && patch.content !== activeNote.content) {
      setUndoMap((prev) => ({
        ...prev,
        [activeNote.id]: [...(prev[activeNote.id] ?? []).slice(-39), activeNote.content],
      }));
      setRedoMap((prev) => ({ ...prev, [activeNote.id]: [] }));
    }
    const nowIso = new Date().toISOString();
    markHydratedAndSave((prev) => ({
      ...prev,
      notes: prev.notes.map((n) => (n.id === activeNote.id ? { ...n, ...patch, updatedAt: nowIso } : n)),
    }));
  };

  const handleCreateNote = () => {
    const created = createBlankNote({
      subject: subjectFilter !== 'all' ? subjectFilter : 'General',
      folder: folderFilter !== 'all' ? folderFilter : 'General',
    });
    markHydratedAndSave((prev) => ({
      ...prev,
      notes: [created, ...prev.notes],
    }));
    setSelectedId(created.id);
    if (viewFilter === 'archived') setViewFilter('active');
    setEditorMode((prev) => (prev === 'read' ? 'split' : prev));
    setConfirmDeleteId(null);
    setNotice({ kind: 'success', text: 'Created a new study note.' });
  };

  const handleDuplicateNote = (target: StudyNote) => {
    const copy = duplicateStudyNote(target);
    markHydratedAndSave((prev) => ({
      ...prev,
      notes: [copy, ...prev.notes],
    }));
    setSelectedId(copy.id);
    setNotice({ kind: 'success', text: `Duplicated "${target.title}".` });
  };

  const handleDeleteNotePermanent = (id: string) => {
    const target = snapshot.notes.find((n) => n.id === id);
    markHydratedAndSave((prev) => {
      const nextNotes = prev.notes.filter((n) => n.id !== id);
      if (selectedId === id) {
        setSelectedId(nextNotes[0]?.id ?? '');
      }
      return { ...prev, notes: nextNotes };
    });
    setConfirmDeleteId(null);
    setNotice({ kind: 'success', text: `Deleted "${target?.title ?? 'note'}" permanently.` });
  };

  const handleUndo = () => {
    if (!activeNote) return;
    const stack = undoMap[activeNote.id] ?? [];
    if (stack.length === 0) return;
    const previousContent = stack[stack.length - 1];
    setUndoMap((prev) => ({ ...prev, [activeNote.id]: stack.slice(0, -1) }));
    setRedoMap((prev) => ({
      ...prev,
      [activeNote.id]: [...(prev[activeNote.id] ?? []).slice(-39), activeNote.content],
    }));
    updateActiveNote({ content: previousContent }, false);
  };

  const handleRedo = () => {
    if (!activeNote) return;
    const stack = redoMap[activeNote.id] ?? [];
    if (stack.length === 0) return;
    const nextContent = stack[stack.length - 1];
    setRedoMap((prev) => ({ ...prev, [activeNote.id]: stack.slice(0, -1) }));
    setUndoMap((prev) => ({
      ...prev,
      [activeNote.id]: [...(prev[activeNote.id] ?? []).slice(-39), activeNote.content],
    }));
    updateActiveNote({ content: nextContent }, false);
  };

  const insertMarkdownToken = (prefix: string, suffix = '', fallbackText = 'text') => {
    if (!activeNote) return;
    const el = textareaRef.current;
    const content = activeNote.content;
    const start = el ? el.selectionStart : content.length;
    const end = el ? el.selectionEnd : content.length;
    const selected = content.slice(start, end) || fallbackText;
    const next = `${content.slice(0, start)}${prefix}${selected}${suffix}${content.slice(end)}`;
    updateActiveNote({ content: next }, true);
    requestAnimationFrame(() => {
      if (!textareaRef.current) return;
      textareaRef.current.focus();
      const cursor = start + prefix.length + selected.length + suffix.length;
      textareaRef.current.setSelectionRange(cursor, cursor);
    });
  };

  const handleAddTag = () => {
    if (!activeNote || !newTagInput.trim()) return;
    const nextTags = sanitizeTagList([...activeNote.tags, ...newTagInput.split(',')]);
    updateActiveNote({ tags: nextTags });
    setNewTagInput('');
  };

  const handleAddSubject = () => {
    const clean = newSubjectInput.trim();
    if (!clean) return;
    markHydratedAndSave((prev) => ({
      ...prev,
      subjects: prev.subjects.includes(clean) ? prev.subjects : [...prev.subjects, clean],
    }));
    if (activeNote) updateActiveNote({ subject: clean });
    setNewSubjectInput('');
  };

  const handleAddFolder = () => {
    const clean = newFolderInput.trim();
    if (!clean) return;
    markHydratedAndSave((prev) => ({
      ...prev,
      folders: prev.folders.includes(clean) ? prev.folders : [...prev.folders, clean],
    }));
    if (activeNote) updateActiveNote({ folder: clean });
    setNewFolderInput('');
  };

  const handleExportBackupJson = () => {
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    downloadBlob(blob, 'tuttotools-study-notes-backup.json');
    setNotice({ kind: 'success', text: `Exported backup of ${snapshot.notes.length} note(s).` });
  };

  const handleRestoreBackupJson = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const res = parseNotesJsonBackup(text);
    if (!res.ok || !res.snapshot) {
      setNotice({ kind: 'error', text: res.error ?? 'Invalid JSON notes backup.' });
      return;
    }
    const merged = mergeImportedNotes(snapshot, res.snapshot, importMode);
    markHydratedAndSave(() => merged);
    if (res.snapshot.notes[0]) setSelectedId(res.snapshot.notes[0].id);
    setNotice({
      kind: 'success',
      text: `${importMode === 'replace' ? 'Restored' : 'Merged'} ${res.importedCount ?? 0} note(s) cleanly.`,
    });
  };

  const handleExportNotePdf = async () => {
    if (!activeNote) return;
    setExportingPdf(true);
    try {
      const blob = await exportNoteAsPdf(activeNote);
      const base = sanitizeFilename(activeNote.title, 'study-note');
      downloadBlob(blob, `${base}.pdf`);
      setNotice({ kind: 'success', text: `Exported "${base}.pdf".` });
    } catch {
      setNotice({ kind: 'error', text: 'Unable to export PDF for this note.' });
    } finally {
      setExportingPdf(false);
    }
  };

  const canUndo = Boolean(activeNote && (undoMap[activeNote.id]?.length ?? 0) > 0);
  const canRedo = Boolean(activeNote && (redoMap[activeNote.id]?.length ?? 0) > 0);

  return (
    <ToolWorkspace
      tool={tool}
      hideResetButton
      headerActions={
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleCreateNote}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            New Note
          </button>
          <button
            type="button"
            onClick={handleExportBackupJson}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Backup JSON
          </button>
          <button
            type="button"
            onClick={() => restoreInputRef.current?.click()}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Restore JSON
          </button>
          <input
            ref={restoreInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            aria-label="Restore notes JSON backup"
            onChange={(e) => {
              void handleRestoreBackupJson(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
      }
    >
      <div className="space-y-4">
        {notice && (
          <div
            role={notice.kind === 'error' ? 'alert' : 'status'}
            className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
              notice.kind === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Filter & Navigation Bar */}
        {!distractionFree && (
          <div className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Notes folder view"
                className="inline-flex flex-wrap rounded-lg border border-zinc-200 bg-[#EFECE6] p-1 dark:border-slate-700 dark:bg-slate-950"
              >
                {(
                  [
                    { id: 'active', label: `Active (${snapshot.notes.filter((n) => !n.archived).length})` },
                    { id: 'pinned', label: `Pinned (${snapshot.notes.filter((n) => !n.archived && n.pinned).length})` },
                    { id: 'favorites', label: `Favorites (${snapshot.notes.filter((n) => !n.archived && n.favorite).length})` },
                    { id: 'archived', label: `Archived (${snapshot.notes.filter((n) => n.archived).length})` },
                    { id: 'all', label: `All (${snapshot.notes.length})` },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={viewFilter === item.id}
                    onClick={() => setViewFilter(item.id)}
                    className={`min-h-9 rounded-md px-3 text-xs font-semibold transition-colors ${
                      viewFilter === item.id
                        ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-800 dark:text-blue-300'
                        : 'text-zinc-600 hover:text-zinc-900 dark:text-slate-400'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label htmlFor="notes-import-mode" className="font-semibold text-zinc-600 dark:text-slate-300">
                  Restore mode:
                </label>
                <select
                  id="notes-import-mode"
                  value={importMode}
                  onChange={(e) => setImportMode(e.target.value as 'merge' | 'replace')}
                  className="min-h-10 rounded-lg border border-zinc-300 bg-[#FAFAF8] px-2.5 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value="merge">Merge with existing</option>
                  <option value="replace">Replace existing</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              <div className="relative lg:col-span-2">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search notes"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search title, notes, chapters, or tags..."
                  className="min-h-[44px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] pl-9 pr-3 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <select
                aria-label="Filter by subject"
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                className="min-h-[44px] rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-xs font-medium text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="all">All Subjects</option>
                {allSubjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by folder"
                value={folderFilter}
                onChange={(e) => setFolderFilter(e.target.value)}
                className="min-h-[44px] rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-xs font-medium text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="all">All Folders</option>
                {allFolders.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>

              <div className="flex gap-2">
                <select
                  aria-label="Filter by tag"
                  value={tagFilter}
                  onChange={(e) => setTagFilter(e.target.value)}
                  className="min-h-[44px] flex-1 rounded-lg border border-zinc-300 bg-[#FAFAF8] px-2.5 text-xs font-medium text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value="all">All Tags</option>
                  {allTags.map((t) => (
                    <option key={t} value={t}>
                      #{t}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Sort notes by"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as NoteSortBy)}
                  className="min-h-[44px] flex-1 rounded-lg border border-zinc-300 bg-[#FAFAF8] px-2.5 text-xs font-medium text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value="updatedAt">Last Modified</option>
                  <option value="createdAt">Creation Date</option>
                  <option value="title">Title (A–Z)</option>
                </select>
              </div>
            </div>
          </div>
        )}

        <div className={`grid grid-cols-1 gap-4 ${distractionFree ? '' : 'lg:grid-cols-12'}`}>
          {/* Sidebar Notes List */}
          {!distractionFree && (
            <aside aria-label="Notes list" className="space-y-2.5 lg:col-span-4">
              {visibleNotes.length === 0 ? (
                <div className="rounded-xl border border-zinc-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-sm font-semibold text-zinc-900 dark:text-white">No notes match this filter</p>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-slate-400">
                    Clear search filters or create a new study note.
                  </p>
                  <button
                    type="button"
                    onClick={handleCreateNote}
                    className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Create Note
                  </button>
                </div>
              ) : (
                <div className="max-h-[720px] space-y-2 overflow-y-auto pr-1">
                  {visibleNotes.map((note) => {
                    const isSelected = activeNote?.id === note.id;
                    const colorMeta = COLOR_STYLES[note.color];
                    const confirming = confirmDeleteId === note.id;
                    return (
                      <div
                        key={note.id}
                        className={`rounded-xl border p-3.5 transition-colors ${
                          isSelected
                            ? 'border-blue-500 bg-blue-50/40 dark:border-blue-500 dark:bg-blue-950/30'
                            : 'border-zinc-200 bg-white hover:border-zinc-300 dark:border-slate-800 dark:bg-slate-900/70'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedId(note.id);
                            setConfirmDeleteId(null);
                          }}
                          className="w-full text-left"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <span
                                className={`h-2.5 w-2.5 shrink-0 rounded-full ${colorMeta.dot}`}
                                aria-label={`Color label ${colorMeta.label}`}
                              />
                              <h3 className="truncate text-sm font-bold text-zinc-950 dark:text-white">
                                {note.title || 'Untitled Note'}
                              </h3>
                            </div>
                            <span className="shrink-0 text-[11px] font-medium text-zinc-500 tabular-nums dark:text-slate-400">
                              {new Date(note.updatedAt).toLocaleDateString()}
                            </span>
                          </div>
                          <p className="mt-1 truncate text-xs text-zinc-600 dark:text-slate-300">
                            {note.subject}
                            <span aria-hidden="true"> · </span>
                            {note.folder}
                            {note.pinned && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span className="font-semibold text-blue-700 dark:text-blue-400">Pinned</span>
                              </>
                            )}
                            {note.archived && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span className="font-semibold text-amber-700 dark:text-amber-400">Archived</span>
                              </>
                            )}
                          </p>
                          {note.tags.length > 0 && (
                            <p className="mt-1 truncate text-[11px] text-zinc-500 dark:text-slate-400">
                              {note.tags.map((t) => `#${t}`).join('  ')}
                            </p>
                          )}
                        </button>

                        <div className="mt-2 flex flex-wrap items-center gap-1 border-t border-zinc-100 pt-2 dark:border-slate-800">
                          <button
                            type="button"
                            aria-label={note.pinned ? `Unpin ${note.title}` : `Pin ${note.title}`}
                            onClick={() => {
                              markHydratedAndSave((prev) => ({
                                ...prev,
                                notes: prev.notes.map((n) => (n.id === note.id ? { ...n, pinned: !n.pinned } : n)),
                              }));
                            }}
                            className={`inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-xs font-medium ${
                              note.pinned ? 'text-blue-700 dark:text-blue-400' : 'text-zinc-600 dark:text-slate-400'
                            }`}
                          >
                            <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                            {note.pinned ? 'Pinned' : 'Pin'}
                          </button>

                          <button
                            type="button"
                            aria-label={note.favorite ? `Unfavorite ${note.title}` : `Favorite ${note.title}`}
                            onClick={() => {
                              markHydratedAndSave((prev) => ({
                                ...prev,
                                notes: prev.notes.map((n) => (n.id === note.id ? { ...n, favorite: !n.favorite } : n)),
                              }));
                            }}
                            className={`inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-xs font-medium ${
                              note.favorite ? 'text-amber-700 dark:text-amber-400' : 'text-zinc-600 dark:text-slate-400'
                            }`}
                          >
                            <Star className="h-3.5 w-3.5" fill={note.favorite ? 'currentColor' : 'none'} aria-hidden="true" />
                            Favorite
                          </button>

                          <button
                            type="button"
                            aria-label={`Duplicate ${note.title}`}
                            onClick={() => handleDuplicateNote(note)}
                            className="inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-xs font-medium text-zinc-600 hover:text-zinc-950 dark:text-slate-400"
                          >
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            Duplicate
                          </button>

                          <button
                            type="button"
                            aria-label={note.archived ? `Restore ${note.title}` : `Archive ${note.title}`}
                            onClick={() => {
                              markHydratedAndSave((prev) => ({
                                ...prev,
                                notes: prev.notes.map((n) => (n.id === note.id ? { ...n, archived: !n.archived } : n)),
                              }));
                            }}
                            className="inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-xs font-medium text-zinc-600 hover:text-zinc-950 dark:text-slate-400"
                          >
                            {note.archived ? (
                              <>
                                <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                                Restore
                              </>
                            ) : (
                              <>
                                <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                                Archive
                              </>
                            )}
                          </button>

                          {!confirming ? (
                            <button
                              type="button"
                              aria-label={`Delete ${note.title}`}
                              onClick={() => setConfirmDeleteId(note.id)}
                              className="inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Delete
                            </button>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleDeleteNotePermanent(note.id)}
                                className="min-h-9 rounded-md bg-rose-600 px-2.5 text-xs font-semibold text-white hover:bg-rose-700"
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-9 rounded-md border border-zinc-200 px-2 text-xs font-semibold text-zinc-700 dark:border-slate-700 dark:text-slate-300"
                              >
                                Cancel
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </aside>
          )}

          {/* Editor & Study Panel */}
          <div className={distractionFree ? 'w-full' : 'lg:col-span-8'}>
            {!activeNote ? (
              <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900/70">
                <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                  Select a note or create a new study note to begin.
                </p>
              </div>
            ) : (
              <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/70">
                {/* Note Metadata & Organization */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-100 pb-3.5 dark:border-slate-800">
                  <div className="min-w-0 flex-1 space-y-2">
                    <label htmlFor="active-note-title" className="sr-only">
                      Note Title
                    </label>
                    <input
                      id="active-note-title"
                      type="text"
                      value={activeNote.title}
                      onChange={(e) => updateActiveNote({ title: e.target.value })}
                      placeholder="Study note title..."
                      className="w-full rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 py-2 font-display text-lg font-bold text-zinc-950 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600 tabular-nums dark:text-slate-400">
                      <span>{noteStats.words.toLocaleString()} words</span>
                      <span aria-hidden="true">·</span>
                      <span>{noteStats.characters.toLocaleString()} characters</span>
                      <span aria-hidden="true">·</span>
                      <span>{noteStats.readingMinutes} min read</span>
                      <span aria-hidden="true">·</span>
                      <span>Edited {new Date(activeNote.updatedAt).toLocaleString()}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <div
                      role="tablist"
                      aria-label="Editor view mode"
                      className="inline-flex rounded-lg border border-zinc-200 bg-[#EFECE6] p-1 dark:border-slate-700 dark:bg-slate-950"
                    >
                      {(
                        [
                          { id: 'edit', label: 'Edit', icon: Edit3 },
                          { id: 'split', label: 'Split', icon: FileText },
                          { id: 'read', label: 'Reading Mode', icon: Eye },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          role="tab"
                          aria-selected={editorMode === m.id}
                          onClick={() => setEditorMode(m.id)}
                          className={`inline-flex min-h-9 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition-colors ${
                            editorMode === m.id
                              ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-800 dark:text-blue-300'
                              : 'text-zinc-600 hover:text-zinc-900 dark:text-slate-400'
                          }`}
                        >
                          <m.icon className="h-3.5 w-3.5" aria-hidden="true" />
                          {m.label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setDistractionFree((v) => !v)}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      {distractionFree ? (
                        <>
                          <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Exit Focus View
                        </>
                      ) : (
                        <>
                          <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Distraction-Free
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Subject / Folder / Chapter / Topic / Color */}
                {!distractionFree && (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                    <div>
                      <label htmlFor="note-subject" className="block text-[11px] font-semibold text-zinc-600 dark:text-slate-400">
                        Subject
                      </label>
                      <select
                        id="note-subject"
                        value={activeNote.subject}
                        onChange={(e) => updateActiveNote({ subject: e.target.value })}
                        className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      >
                        {allSubjects.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="note-folder" className="block text-[11px] font-semibold text-zinc-600 dark:text-slate-400">
                        Folder
                      </label>
                      <select
                        id="note-folder"
                        value={activeNote.folder}
                        onChange={(e) => updateActiveNote({ folder: e.target.value })}
                        className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      >
                        {allFolders.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="note-chapter" className="block text-[11px] font-semibold text-zinc-600 dark:text-slate-400">
                        Chapter
                      </label>
                      <input
                        id="note-chapter"
                        type="text"
                        value={activeNote.chapter}
                        onChange={(e) => updateActiveNote({ chapter: e.target.value })}
                        placeholder="e.g. Chapter 4"
                        className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>

                    <div>
                      <label htmlFor="note-topic" className="block text-[11px] font-semibold text-zinc-600 dark:text-slate-400">
                        Topic
                      </label>
                      <input
                        id="note-topic"
                        type="text"
                        value={activeNote.topic}
                        onChange={(e) => updateActiveNote({ topic: e.target.value })}
                        placeholder="e.g. Entropy"
                        className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>

                    <div>
                      <label htmlFor="note-color" className="block text-[11px] font-semibold text-zinc-600 dark:text-slate-400">
                        Color Label
                      </label>
                      <select
                        id="note-color"
                        value={activeNote.color}
                        onChange={(e) => updateActiveNote({ color: e.target.value as NoteColorLabel })}
                        className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      >
                        {Object.entries(COLOR_STYLES).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                {/* Quick Create Subject/Folder & Tag Editor */}
                {!distractionFree && (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        aria-label="New subject name"
                        value={newSubjectInput}
                        onChange={(e) => setNewSubjectInput(e.target.value)}
                        placeholder="Add custom subject..."
                        className="min-h-[44px] flex-1 rounded-lg border border-zinc-300 bg-[#FAFAF8] px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={handleAddSubject}
                        className="min-h-[44px] rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      >
                        Add
                      </button>
                    </div>

                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        aria-label="New folder name"
                        value={newFolderInput}
                        onChange={(e) => setNewFolderInput(e.target.value)}
                        placeholder="Add custom folder..."
                        className="min-h-[44px] flex-1 rounded-lg border border-zinc-300 bg-[#FAFAF8] px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={handleAddFolder}
                        className="min-h-[44px] rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      >
                        Add
                      </button>
                    </div>

                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        aria-label="Add note tag"
                        value={newTagInput}
                        onChange={(e) => setNewTagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddTag();
                          }
                        }}
                        placeholder="Add tag (e.g. formulas)..."
                        className="min-h-[44px] flex-1 rounded-lg border border-zinc-300 bg-[#FAFAF8] px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={handleAddTag}
                        className="min-h-[44px] rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      >
                        Tag
                      </button>
                    </div>
                  </div>
                )}

                {activeNote.tags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-zinc-500 dark:text-slate-400">Tags:</span>
                    {activeNote.tags.map((t) => (
                      <button
                        key={t}
                        type="button"
                        title={`Remove #${t}`}
                        onClick={() =>
                          updateActiveNote({ tags: activeNote.tags.filter((item) => item !== t) })
                        }
                        className="min-h-8 rounded-md border border-zinc-200 bg-[#FAFAF8] px-2 py-1 text-xs font-medium text-zinc-700 hover:border-rose-300 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        #{t} ×
                      </button>
                    ))}
                  </div>
                )}

                {/* Formatting Toolbar & In-Note Search */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-[#FAFAF8] p-2 dark:border-slate-800 dark:bg-slate-950">
                  {editorMode !== 'read' ? (
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        aria-label="Heading 1"
                        onClick={() => insertMarkdownToken('# ', '', 'Heading')}
                        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-md text-zinc-700 hover:bg-zinc-200/70 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Heading1 className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label="Heading 2"
                        onClick={() => insertMarkdownToken('## ', '', 'Subheading')}
                        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-md text-zinc-700 hover:bg-zinc-200/70 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Heading2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label="Bold"
                        onClick={() => insertMarkdownToken('**', '**', 'bold text')}
                        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-md text-zinc-700 hover:bg-zinc-200/70 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Bold className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label="Italic"
                        onClick={() => insertMarkdownToken('*', '*', 'italic text')}
                        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-md text-zinc-700 hover:bg-zinc-200/70 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Italic className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label="Bullet list"
                        onClick={() => insertMarkdownToken('- ', '', 'List item')}
                        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-md text-zinc-700 hover:bg-zinc-200/70 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <List className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label="Numbered list"
                        onClick={() => insertMarkdownToken('1. ', '', 'Ordered item')}
                        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-md text-zinc-700 hover:bg-zinc-200/70 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <ListOrdered className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label="Checklist"
                        onClick={() => insertMarkdownToken('- [ ] ', '', 'Study task')}
                        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-md text-zinc-700 hover:bg-zinc-200/70 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <CheckSquare className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label="Insert link"
                        onClick={() => insertMarkdownToken('[', '](https://example.com)', 'Reference title')}
                        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-md text-zinc-700 hover:bg-zinc-200/70 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Link2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label="Code block"
                        onClick={() => insertMarkdownToken('\n```\n', '\n```\n', 'code snippet')}
                        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-md text-zinc-700 hover:bg-zinc-200/70 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Code2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <span aria-hidden="true" className="mx-1 h-5 w-px bg-zinc-300 dark:bg-slate-700" />
                      <button
                        type="button"
                        aria-label="Undo edit"
                        disabled={!canUndo}
                        onClick={handleUndo}
                        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-md text-zinc-700 hover:bg-zinc-200/70 disabled:opacity-35 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Undo2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label="Redo edit"
                        disabled={!canRedo}
                        onClick={handleRedo}
                        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-md text-zinc-700 hover:bg-zinc-200/70 disabled:opacity-35 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Redo2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <span className="px-2 text-xs font-semibold text-zinc-600 dark:text-slate-300">
                      Reading Mode (DOMPurify XSS Sanitized)
                    </span>
                  )}

                  <div className="flex items-center gap-2">
                    <input
                      type="search"
                      aria-label="Find within current note"
                      value={inNoteSearch}
                      onChange={(e) => setInNoteSearch(e.target.value)}
                      placeholder="Find inside note..."
                      className="min-h-10 w-40 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    {inNoteSearch.trim() && (
                      <span className="text-xs font-semibold text-blue-700 tabular-nums dark:text-blue-400">
                        {inNoteMatchCount} {inNoteMatchCount === 1 ? 'match' : 'matches'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Editor / Live Sanitized Preview */}
                <div
                  className={`grid grid-cols-1 gap-4 ${
                    editorMode === 'split' ? 'lg:grid-cols-2' : ''
                  }`}
                >
                  {editorMode !== 'read' && (
                    <div>
                      <label htmlFor="note-markdown-editor" className="sr-only">
                        Markdown note content
                      </label>
                      <textarea
                        ref={textareaRef}
                        id="note-markdown-editor"
                        rows={16}
                        value={activeNote.content}
                        onChange={(e) => updateActiveNote({ content: e.target.value }, true)}
                        placeholder="Write structured study notes in Markdown (# Heading, **bold**, - [ ] checklist, ```code```)..."
                        className="w-full rounded-xl border border-zinc-200 bg-[#FAFAF8] p-4 font-mono text-sm leading-relaxed text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                  )}

                  {editorMode !== 'edit' && (
                    <article
                      aria-label="Sanitized note reading preview"
                      className="prose prose-sm max-w-none overflow-auto rounded-xl border border-zinc-200 bg-white p-5 text-zinc-900 dark:prose-invert dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
                      dangerouslySetInnerHTML={{
                        __html:
                          renderedPreview.safeHtml ||
                          '<p class="text-zinc-400">Start typing Markdown to preview formatted notes.</p>',
                      }}
                    />
                  )}
                </div>

                {/* Export & Cross-Tool Handoff */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3.5 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        downloadBlob(
                          new Blob([exportNoteAsMarkdown(activeNote)], {
                            type: 'text/markdown;charset=utf-8',
                          }),
                          `${sanitizeFilename(activeNote.title, 'note')}.md`,
                        )
                      }
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Export .md
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadBlob(
                          new Blob([exportNoteAsPlainText(activeNote)], {
                            type: 'text/plain;charset=utf-8',
                          }),
                          `${sanitizeFilename(activeNote.title, 'note')}.txt`,
                        )
                      }
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Export .txt
                    </button>
                    <button
                      type="button"
                      disabled={exportingPdf}
                      onClick={() => void handleExportNotePdf()}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      {exportingPdf ? 'Exporting PDF…' : 'Export PDF'}
                    </button>
                  </div>

                  <SendToToolMenu
                    mimeType="text/markdown"
                    fileName={`${sanitizeFilename(activeNote.title, 'study-note')}.md`}
                    getFilePayload={() => ({
                      blob: new Blob([exportNoteAsMarkdown(activeNote)], {
                        type: 'text/markdown;charset=utf-8',
                      }),
                      fileName: `${sanitizeFilename(activeNote.title, 'study-note')}.md`,
                      mimeType: 'text/markdown',
                    })}
                    buttonLabel="Send Note to…"
                  />
                </div>

                {/* Related Notes Suggestions */}
                {relatedNotes.length > 0 && !distractionFree && (
                  <div className="border-t border-zinc-100 pt-3.5 dark:border-slate-800">
                    <h3 className="text-xs font-bold text-zinc-700 dark:text-slate-300">
                      Related Study Notes (shared subject or tags)
                    </h3>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {relatedNotes.map((rel) => (
                        <button
                          key={rel.id}
                          type="button"
                          onClick={() => setSelectedId(rel.id)}
                          className="min-h-[44px] rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 py-2 text-left transition-colors hover:border-blue-400 dark:border-slate-800 dark:bg-slate-950"
                        >
                          <p className="truncate text-xs font-bold text-zinc-900 dark:text-white">{rel.title}</p>
                          <p className="mt-0.5 truncate text-[11px] text-zinc-500 dark:text-slate-400">
                            {rel.subject}
                            {rel.tags.length > 0 ? ` · #${rel.tags.slice(0, 3).join(' #')}` : ''}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
}
