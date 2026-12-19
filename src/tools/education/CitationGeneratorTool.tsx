import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Building2,
  Check,
  Copy,
  Download,
  Edit3,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { SendToToolMenu } from '../../components/engine/SendToToolMenu';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  buildBibliographyList,
  CITATION_STYLE_META,
  createBlankAuthor,
  createBlankSource,
  createSampleSources,
  exportBibliographyDocx,
  exportBibliographyPdf,
  exportBibliographyText,
  formatCitation,
  loadSavedCitations,
  parseCitationsJsonImport,
  saveCitationsLocally,
  SOURCE_TYPE_META,
  type CitationSourceEntry,
  type CitationSourceType,
  type CitationStyleId,
} from '../../services/education/citationGeneratorService';
import { DOCX_MIME } from '../../services/documents/docxService';
import { downloadBlob } from '../../services/fileService';
import type { ToolDefinition } from '../../types/tool';

export default function CitationGeneratorTool({ tool }: { tool: ToolDefinition }) {
  const [style, setStyle] = useState<CitationStyleId>('apa7');
  const [draft, setDraft] = useState<CitationSourceEntry>(() => createBlankSource('journal'));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sources, setSources] = useState<CitationSourceEntry[]>(() => loadSavedCitations());
  const [sortMode, setSortMode] = useState<'style-default' | 'alphabetical' | 'insertion'>(
    'style-default',
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [isExporting, setIsExporting] = useState(false);

  const jsonImportRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    saveCitationsLocally(sources);
  }, [sources]);

  const livePreview = useMemo(
    () => formatCitation(draft, style, editingId ? Math.max(1, sources.findIndex((s) => s.id === editingId) + 1) : sources.length + 1),
    [draft, style, editingId, sources],
  );

  const bibliography = useMemo(
    () => buildBibliographyList(sources, style, sortMode),
    [sources, style, sortMode],
  );

  const sourceMeta = SOURCE_TYPE_META[draft.sourceType];

  const handleCopy = async (text: string, key: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      setErrorMessage('Clipboard access was denied in this browser context.');
    }
  };

  const handleAddOrSaveSource = () => {
    if (!draft.title.trim() && draft.authors.every((a) => !a.lastName.trim() && !a.firstName.trim() && !a.organizationName.trim())) {
      setErrorMessage('Enter at least a title or author before adding to the bibliography.');
      return;
    }

    if (editingId) {
      setSources((prev) =>
        prev.map((s) => (s.id === editingId ? { ...draft, id: editingId } : s)),
      );
      setEditingId(null);
      setDraft(createBlankSource(draft.sourceType));
      setStatusMessage('Updated source in bibliography.');
    } else {
      setSources((prev) => [...prev, { ...draft, id: `cit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }]);
      setDraft(createBlankSource(draft.sourceType));
      setStatusMessage('Added source to bibliography.');
    }
    setErrorMessage('');
  };

  const handleEditSource = (entry: CitationSourceEntry) => {
    setEditingId(entry.id);
    setDraft({
      ...entry,
      authors: entry.authors.map((a) => ({ ...a })),
    });
    setStatusMessage('Editing source in the form.');
    setErrorMessage('');
  };

  const handleMoveSource = (id: string, dir: -1 | 1) => {
    const idx = sources.findIndex((s) => s.id === id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= sources.length) return;
    setSources((prev) => {
      const next = [...prev];
      const tmp = next[idx];
      next[idx] = next[target];
      next[target] = tmp;
      return next;
    });
    setSortMode('insertion');
  };

  const handleExportTxt = () => {
    const text = exportBibliographyText(sources, style);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    downloadBlob(blob, `bibliography-${style}.txt`);
    setStatusMessage('Downloaded bibliography as .txt.');
  };

  const handleExportDocx = async () => {
    setIsExporting(true);
    try {
      const blob = await exportBibliographyDocx(sources, style);
      downloadBlob(blob, `bibliography-${style}.docx`);
      setStatusMessage('Downloaded formatted Word (.docx) reference list.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'DOCX export failed.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportPdf = async () => {
    setIsExporting(true);
    try {
      const blob = await exportBibliographyPdf(sources, style);
      downloadBlob(blob, `bibliography-${style}.pdf`);
      setStatusMessage('Downloaded bibliography as PDF.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'PDF export failed.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportJson = () => {
    const json = JSON.stringify({ style, sources }, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    downloadBlob(blob, 'citations-backup.json');
    setStatusMessage('Exported citations JSON backup.');
  };

  const handleImportJson = async (file: File | undefined) => {
    if (!file) return;
    try {
      const raw = await file.text();
      const parsed = parseCitationsJsonImport(raw);
      if (!parsed.ok || !parsed.entries) {
        setErrorMessage(parsed.error ?? 'Unable to import JSON.');
        return;
      }
      setSources(parsed.entries);
      setStatusMessage(`Imported ${parsed.entries.length} sources from JSON.`);
      setErrorMessage('');
    } catch {
      setErrorMessage('Failed to read selected JSON file.');
    }
  };

  return (
    <ToolWorkspace tool={tool} hideResetButton>
      <div className="space-y-4">
        {/* Style Switcher Bar */}
        <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(CITATION_STYLE_META) as CitationStyleId[]).map((sId) => (
                <button
                  key={sId}
                  type="button"
                  onClick={() => setStyle(sId)}
                  className={`min-h-10 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    style === sId
                      ? 'bg-blue-600 text-white'
                      : 'border border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {CITATION_STYLE_META[sId].label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSources(createSampleSources());
                  setStatusMessage('Loaded 2 sample academic sources.');
                  setErrorMessage('');
                }}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <Sparkles className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                <span>Load Sample Sources</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraft(createBlankSource(draft.sourceType));
                  setEditingId(null);
                }}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear Form</span>
              </button>
            </div>
          </div>
          <p className="mt-2 text-xs text-zinc-500 dark:text-slate-400">
            <strong>{CITATION_STYLE_META[style].label}:</strong> {CITATION_STYLE_META[style].note}
          </p>
        </div>

        {(statusMessage || errorMessage) && (
          <div
            role="status"
            className={`rounded-lg border px-3 py-2 text-xs font-medium ${
              errorMessage
                ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
            }`}
          >
            {errorMessage || statusMessage}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left Source Entry Form */}
          <div className="lg:col-span-6 space-y-4 rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                {editingId ? 'Edit Saved Source' : 'Source Details'}
              </h2>
              <select
                aria-label="Source Type"
                value={draft.sourceType}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    sourceType: e.target.value as CitationSourceType,
                  }))
                }
                className="min-h-10 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {(Object.keys(SOURCE_TYPE_META) as CitationSourceType[]).map((st) => (
                  <option key={st} value={st}>
                    {SOURCE_TYPE_META[st].label}
                  </option>
                ))}
              </select>
            </div>

            {/* Authors List */}
            <div className="space-y-2 rounded-lg border border-zinc-100 bg-zinc-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-800 dark:text-slate-200">
                  Authors / Creators ({draft.authors.length})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      authors: [...prev.authors, createBlankAuthor()],
                    }))
                  }
                  className="inline-flex min-h-9 items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add Author</span>
                </button>
              </div>

              {draft.authors.map((author, aIdx) => (
                <div
                  key={author.id}
                  className="space-y-2 rounded-lg border border-zinc-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          authors: prev.authors.map((a) =>
                            a.id === author.id ? { ...a, isOrganization: !a.isOrganization } : a,
                          ),
                        }))
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      <Building2 className="h-3 w-3" aria-hidden="true" />
                      <span>
                        {author.isOrganization ? 'Switch to Individual' : 'Corporate / Org Author'}
                      </span>
                    </button>
                    {draft.authors.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            authors: prev.authors.filter((a) => a.id !== author.id),
                          }))
                        }
                        className="text-[11px] font-medium text-red-600 hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>

                  {author.isOrganization ? (
                    <input
                      type="text"
                      value={author.organizationName}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          authors: prev.authors.map((a) =>
                            a.id === author.id ? { ...a, organizationName: e.target.value } : a,
                          ),
                        }))
                      }
                      placeholder="Organization or government body name"
                      className="w-full min-h-10 rounded border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <input
                        type="text"
                        value={author.firstName}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            authors: prev.authors.map((a) =>
                              a.id === author.id ? { ...a, firstName: e.target.value } : a,
                            ),
                          }))
                        }
                        placeholder={`First name #${aIdx + 1}`}
                        className="min-h-10 rounded border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                      <input
                        type="text"
                        value={author.middleName}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            authors: prev.authors.map((a) =>
                              a.id === author.id ? { ...a, middleName: e.target.value } : a,
                            ),
                          }))
                        }
                        placeholder="Middle (optional)"
                        className="min-h-10 rounded border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                      <input
                        type="text"
                        value={author.lastName}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            authors: prev.authors.map((a) =>
                              a.id === author.id ? { ...a, lastName: e.target.value } : a,
                            ),
                          }))
                        }
                        placeholder={`Last / Surname #${aIdx + 1}`}
                        className="min-h-10 rounded border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Core Metadata */}
            <div className="space-y-3">
              <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                Title
                <input
                  type="text"
                  value={draft.title}
                  onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="Title of article, book, webpage, report, or video"
                  className="mt-1 w-full min-h-11 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                  {sourceMeta.containerLabel}
                  <input
                    type="text"
                    value={draft.containerTitle}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, containerTitle: e.target.value }))
                    }
                    placeholder="Journal, website, proceedings..."
                    className="mt-1 w-full min-h-10 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>

                <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                  {sourceMeta.publisherLabel}
                  <input
                    type="text"
                    value={draft.publisher}
                    onChange={(e) => setDraft((prev) => ({ ...prev, publisher: e.target.value }))}
                    placeholder="Publisher or university"
                    className="mt-1 w-full min-h-10 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>

                <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                  Publication Year
                  <input
                    type="text"
                    value={draft.year}
                    onChange={(e) => setDraft((prev) => ({ ...prev, year: e.target.value }))}
                    placeholder="e.g., 2024"
                    className="mt-1 w-full min-h-10 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>

                <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                  Month / Day (Optional)
                  <input
                    type="text"
                    value={draft.monthDay}
                    onChange={(e) => setDraft((prev) => ({ ...prev, monthDay: e.target.value }))}
                    placeholder="e.g., May 14"
                    className="mt-1 w-full min-h-10 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                  Volume
                  <input
                    type="text"
                    value={draft.volume}
                    onChange={(e) => setDraft((prev) => ({ ...prev, volume: e.target.value }))}
                    placeholder="18"
                    className="mt-1 w-full min-h-10 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>
                <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                  Issue
                  <input
                    type="text"
                    value={draft.issue}
                    onChange={(e) => setDraft((prev) => ({ ...prev, issue: e.target.value }))}
                    placeholder="2"
                    className="mt-1 w-full min-h-10 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>
                <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                  Pages
                  <input
                    type="text"
                    value={draft.pages}
                    onChange={(e) => setDraft((prev) => ({ ...prev, pages: e.target.value }))}
                    placeholder="12-28"
                    className="mt-1 w-full min-h-10 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>
                <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                  Edition / City
                  <input
                    type="text"
                    value={draft.edition}
                    onChange={(e) => setDraft((prev) => ({ ...prev, edition: e.target.value }))}
                    placeholder="2nd"
                    className="mt-1 w-full min-h-10 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>
              </div>

              {draft.sourceType === 'thesis' && (
                <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                  Degree / Thesis Type
                  <input
                    type="text"
                    value={draft.thesisType}
                    onChange={(e) => setDraft((prev) => ({ ...prev, thesisType: e.target.value }))}
                    placeholder="Doctoral dissertation or Master's thesis"
                    className="mt-1 w-full min-h-10 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>
              )}

              {(draft.sourceType === 'report' || draft.sourceType === 'government') && (
                <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                  Report / Publication Number
                  <input
                    type="text"
                    value={draft.reportNumber}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, reportNumber: e.target.value }))
                    }
                    placeholder="e.g., Technical Report TR-2024-09"
                    className="mt-1 w-full min-h-10 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                  DOI
                  <input
                    type="text"
                    value={draft.doi}
                    onChange={(e) => setDraft((prev) => ({ ...prev, doi: e.target.value }))}
                    placeholder="10.1000/xyz123"
                    className="mt-1 w-full min-h-10 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>
                <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                  URL
                  <input
                    type="url"
                    value={draft.url}
                    onChange={(e) => setDraft((prev) => ({ ...prev, url: e.target.value }))}
                    placeholder="https://example.org/article"
                    className="mt-1 w-full min-h-10 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>
                <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                  Access Date (Optional)
                  <input
                    type="text"
                    value={draft.accessDate}
                    onChange={(e) => setDraft((prev) => ({ ...prev, accessDate: e.target.value }))}
                    placeholder="12 Oct 2025"
                    className="mt-1 w-full min-h-10 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleAddOrSaveSource}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{editingId ? 'Save Changes to Bibliography' : 'Add to Bibliography'}</span>
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setDraft(createBlankSource(draft.sourceType));
                  }}
                  className="inline-flex min-h-11 items-center rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 dark:border-slate-700 dark:text-slate-300"
                >
                  Cancel Edit
                </button>
              )}
            </div>
          </div>

          {/* Right Live Preview & Saved Bibliography */}
          <div className="lg:col-span-6 space-y-4">
            {/* Live Formatted Output Card */}
            <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                  Live {CITATION_STYLE_META[style].shortLabel} Preview
                </h2>
                <button
                  type="button"
                  onClick={() => void handleCopy(livePreview.fullReference, 'live-ref')}
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  {copiedKey === 'live-ref' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{copiedKey === 'live-ref' ? 'Copied' : 'Copy Reference'}</span>
                </button>
              </div>

              <div className="mt-3 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-sm leading-relaxed text-zinc-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100">
                {livePreview.fullReference || (
                  <span className="italic text-zinc-400">
                    Enter source fields on the left to preview the formatted citation...
                  </span>
                )}
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded-lg border border-zinc-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                      Parenthetical In-Text
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopy(livePreview.parentheticalCitation, 'live-par')}
                      className="text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      {copiedKey === 'live-par' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <p className="mt-1 text-xs font-medium text-zinc-900 dark:text-slate-100">
                    {livePreview.parentheticalCitation}
                  </p>
                </div>

                <div className="rounded-lg border border-zinc-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                      Narrative In-Text
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopy(livePreview.narrativeCitation, 'live-nar')}
                      className="text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      {copiedKey === 'live-nar' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <p className="mt-1 text-xs font-medium text-zinc-900 dark:text-slate-100">
                    {livePreview.narrativeCitation}
                  </p>
                </div>
              </div>

              {livePreview.footnoteCitation && (
                <div className="mt-2 rounded-lg border border-zinc-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                      Footnote / Endnote Format
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopy(livePreview.footnoteCitation ?? '', 'live-fn')}
                      className="text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      {copiedKey === 'live-fn' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <p className="mt-1 text-xs text-zinc-900 dark:text-slate-100">
                    {livePreview.footnoteCitation}
                  </p>
                </div>
              )}

              {livePreview.missingWarnings.length > 0 && (
                <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Missing Field Notices (never auto-fabricated)</span>
                  </div>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {livePreview.missingWarnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Bibliography Manager */}
            <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3 dark:border-slate-800">
                <div>
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                    {style === 'mla9' ? 'Works Cited' : 'Bibliography'} ({sources.length})
                  </h2>
                  <p className="text-[11px] text-zinc-500 dark:text-slate-400">
                    {style === 'ieee'
                      ? 'IEEE uses numbered insertion sequence [1], [2]...'
                      : 'Sorted alphabetically by default (or switch to manual order).'}
                  </p>
                </div>

                <select
                  aria-label="Bibliography Sort Order"
                  value={sortMode}
                  onChange={(e) =>
                    setSortMode(e.target.value as 'style-default' | 'alphabetical' | 'insertion')
                  }
                  className="min-h-9 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs text-zinc-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                >
                  <option value="style-default">Style Default Order</option>
                  <option value="alphabetical">Alphabetical (A–Z)</option>
                  <option value="insertion">Manual Sequence</option>
                </select>
              </div>

              {sources.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopy(exportBibliographyText(sources, style), 'copy-all')}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-blue-600 dark:hover:bg-blue-700"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{copiedKey === 'copy-all' ? 'Copied All!' : 'Copy All'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportTxt}
                    className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>.TXT</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExportDocx()}
                    disabled={isExporting}
                    className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>.DOCX</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExportPdf()}
                    disabled={isExporting}
                    className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>.PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>JSON</span>
                  </button>
                  <SendToToolMenu
                    getFilePayload={() => ({
                      blob: new Blob([exportBibliographyText(sources, style)], {
                        type: 'text/plain;charset=utf-8',
                      }),
                      fileName: `bibliography-${style}.txt`,
                      mimeType: 'text/plain',
                    })}
                    mimeType="text/plain"
                    fileName={`bibliography-${style}.txt`}
                    currentSlug={tool.slug}
                    compact
                  />
                  <SendToToolMenu
                    getFilePayload={async () => {
                      const blob = await exportBibliographyDocx(sources, style);
                      return {
                        blob,
                        fileName: `bibliography-${style}.docx`,
                        mimeType: DOCX_MIME,
                      };
                    }}
                    mimeType={DOCX_MIME}
                    fileName={`bibliography-${style}.docx`}
                    currentSlug={tool.slug}
                    buttonLabel="Send DOCX…"
                    compact
                  />
                </div>
              )}

              <div className="mt-3 flex items-center gap-2">
                <input
                  ref={jsonImportRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    void handleImportJson(e.target.files?.[0]);
                    e.currentTarget.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => jsonImportRef.current?.click()}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Import JSON Bibliography</span>
                </button>
                {sources.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSources([]);
                      setStatusMessage('Cleared bibliography list.');
                    }}
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Clear All</span>
                  </button>
                )}
              </div>

              {bibliography.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-zinc-300 bg-zinc-50/70 p-6 text-center dark:border-slate-700 dark:bg-slate-950/40">
                  <BookOpen className="mx-auto h-7 w-7 text-zinc-400" aria-hidden="true" />
                  <p className="mt-2 text-xs font-semibold text-zinc-800 dark:text-slate-200">
                    No saved references yet
                  </p>
                  <p className="mt-1 text-[11px] text-zinc-500 dark:text-slate-400">
                    Fill in a source on the left and click Add to Bibliography to build a reference list.
                  </p>
                </div>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {bibliography.map(({ entry, formatted }) => (
                    <li
                      key={entry.id}
                      className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs leading-relaxed text-zinc-900 dark:text-slate-100">
                          {formatted.fullReference}
                        </p>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleMoveSource(entry.id, -1)}
                            aria-label="Move source up"
                            className="min-h-8 min-w-8 inline-flex items-center justify-center rounded border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                          >
                            <ArrowUp className="h-3 w-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveSource(entry.id, 1)}
                            aria-label="Move source down"
                            className="min-h-8 min-w-8 inline-flex items-center justify-center rounded border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                          >
                            <ArrowDown className="h-3 w-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCopy(formatted.fullReference, entry.id)}
                            aria-label="Copy citation"
                            className="min-h-8 min-w-8 inline-flex items-center justify-center rounded border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                          >
                            {copiedKey === entry.id ? (
                              <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                            ) : (
                              <Copy className="h-3 w-3" aria-hidden="true" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEditSource(entry)}
                            aria-label="Edit source"
                            className="min-h-8 min-w-8 inline-flex items-center justify-center rounded border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                          >
                            <Edit3 className="h-3 w-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSources((prev) => prev.filter((item) => item.id !== entry.id))
                            }
                            aria-label="Delete source"
                            className="min-h-8 min-w-8 inline-flex items-center justify-center rounded border border-red-200 bg-white text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:bg-slate-900 dark:text-red-400"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-zinc-500 dark:text-slate-400">
                        <span>In-text: {formatted.parentheticalCitation}</span>
                        <span>· {SOURCE_TYPE_META[entry.sourceType].label}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
}
