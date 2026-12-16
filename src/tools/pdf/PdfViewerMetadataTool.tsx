import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  FileSearch,
  Info,
  ListTree,
  Maximize2,
  RotateCw,
  Save,
  ScrollText,
  Search,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { PdfInlineUnlockBanner } from '../../components/pdf/PdfInlineUnlockBanner';
import { PdfPageCanvas, type PdfFitMode } from '../../components/pdf/PdfPageCanvas';
import { PdfThumbnailGrid, type PdfThumbnailItem } from '../../components/pdf/PdfThumbnailGrid';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import { useSinglePdfSource } from '../../hooks/useSinglePdfSource';
import {
  downloadBlob,
  formatFileSize,
  generateOutputFilename,
} from '../../services/fileService';
import {
  extractPdfOutline,
  findPdfTextMatchBoxes,
  type PdfNormalizedTextBox,
  type PdfOutlineNode,
} from '../../services/pdf/pdfJsCache';
import {
  destroyPdfJsDocument,
  loadPdfJsDocument,
  searchPdfDocumentText,
  type PdfTextSearchMatch,
} from '../../services/pdf/pdfJsService';
import {
  updatePdfMetadata,
  type PdfEditableMetadata,
} from '../../services/pdf/pdfManipulationService';
import { SINGLE_PDF_VALIDATION } from '../../services/pdf/pdfValidationPreset';
import type { ToolDefinition } from '../../types/tool';

type ActiveTab = 'viewer' | 'metadata';
type ViewLayout = 'single' | 'continuous';

const EMPTY_EDIT_META: PdfEditableMetadata = {
  title: '',
  author: '',
  subject: '',
  keywords: '',
  creator: '',
  producer: '',
};

export default function PdfViewerMetadataTool({ tool }: { tool: ToolDefinition }) {
  const [activeTab, setActiveTab] = useState<ActiveTab>('viewer');
  const [viewLayout, setViewLayout] = useState<ViewLayout>('single');
  const [loadedPdf, setLoadedPdf] = useState<{
    bytes: Uint8Array;
    doc: PDFDocumentProxy;
    outline: PdfOutlineNode[];
  } | null>(null);
  const [showBookmarks, setShowBookmarks] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [scale, setScale] = useState(1.1);
  const [fitMode, setFitMode] = useState<PdfFitMode>('width');
  const [rotationOffset, setRotationOffset] = useState(0);
  const [selectableText, setSelectableText] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PdfTextSearchMatch[]>([]);
  const [highlightBoxes, setHighlightBoxes] = useState<PdfNormalizedTextBox[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Editable metadata draft keyed to the loaded metadata object
  const [metaDraft, setMetaDraft] = useState<{
    source: unknown;
    values: PdfEditableMetadata;
    dirty: boolean;
  } | null>(null);
  const [metaSavedMessage, setMetaSavedMessage] = useState<string | null>(null);
  const [isSavingMeta, setIsSavingMeta] = useState(false);

  const searchAbortRef = useRef<AbortController | null>(null);

  const lifecycle = useProcessingLifecycle({
    validation: SINGLE_PDF_VALIDATION,
    multiple: false,
  });

  const activeFile = lifecycle.files[0];
  const pdfSource = useSinglePdfSource(activeFile, { includeMetadata: true });

  const baseMeta = useMemo<PdfEditableMetadata>(() => {
    if (!pdfSource.metadata) return EMPTY_EDIT_META;
    return {
      title: pdfSource.metadata.title ?? '',
      author: pdfSource.metadata.author ?? '',
      subject: pdfSource.metadata.subject ?? '',
      keywords: pdfSource.metadata.keywords ?? '',
      creator: pdfSource.metadata.creator ?? '',
      producer: pdfSource.metadata.producer ?? '',
    };
  }, [pdfSource.metadata]);

  const editMeta =
    metaDraft && metaDraft.source === pdfSource.metadata ? metaDraft.values : baseMeta;
  const metaDirty =
    metaDraft && metaDraft.source === pdfSource.metadata ? metaDraft.dirty : false;

  const pdfDoc =
    loadedPdf && pdfSource.bytes && loadedPdf.bytes === pdfSource.bytes ? loadedPdf.doc : null;
  const outline =
    loadedPdf && pdfSource.bytes && loadedPdf.bytes === pdfSource.bytes ? loadedPdf.outline : [];

  // Open persistent PDF.js document proxy + extract bookmarks outline
  useEffect(() => {
    const bytes = pdfSource.bytes;
    if (!bytes) return;

    let cancelled = false;
    let opened: PDFDocumentProxy | null = null;

    const open = async () => {
      try {
        opened = await loadPdfJsDocument(bytes);
        if (cancelled) {
          await destroyPdfJsDocument(opened);
          return;
        }
        setLoadedPdf({ bytes, doc: opened, outline: [] });
        const extractedOutline = await extractPdfOutline(opened);
        if (!cancelled) {
          setLoadedPdf({ bytes, doc: opened, outline: extractedOutline });
          if (extractedOutline.length > 0) setShowBookmarks(true);
        }
      } catch {
        // Metadata view still works even if PDF.js rendering is unavailable
      }
    };

    void open();

    return () => {
      cancelled = true;
      if (opened) {
        void destroyPdfJsDocument(opened);
      }
    };
  }, [pdfSource.bytes]);

  const totalPages = pdfDoc?.numPages || pdfSource.metadata?.pageCount || pdfSource.pageCount;
  const safePage = Math.max(1, Math.min(Math.max(1, totalPages), currentPage));

  // Keyboard shortcuts (ArrowLeft / ArrowRight / + / -)
  useEffect(() => {
    if (!pdfDoc || activeTab !== 'viewer') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.key === 'ArrowRight') {
        setCurrentPage((p) => Math.min(totalPages, p + 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentPage((p) => Math.max(1, p - 1));
      } else if (e.key === '+' || e.key === '=') {
        setFitMode('custom');
        setScale((s) => Math.min(2.6, Math.round((s + 0.15) * 100) / 100));
      } else if (e.key === '-') {
        setFitMode('custom');
        setScale((s) => Math.max(0.5, Math.round((s - 0.15) * 100) / 100));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pdfDoc, activeTab, totalPages]);

  const thumbItems = useMemo<PdfThumbnailItem[]>(() => {
    return Array.from({ length: totalPages }, (_, i) => ({
      id: `viewer-page-${i + 1}`,
      sourcePageNumber: i + 1,
    }));
  }, [totalPages]);

  const currentPageHighlights = useMemo(
    () => highlightBoxes.filter((b) => b.pageNumber === safePage),
    [highlightBoxes, safePage],
  );

  const handleSearch = async () => {
    if (!pdfDoc || !searchQuery.trim()) {
      setSearchResults([]);
      setHighlightBoxes([]);
      return;
    }
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;
    setIsSearching(true);
    try {
      const [results, boxes] = await Promise.all([
        searchPdfDocumentText(pdfDoc, searchQuery, controller.signal),
        findPdfTextMatchBoxes(pdfDoc, searchQuery, { signal: controller.signal }).catch(() => []),
      ]);
      if (!controller.signal.aborted) {
        setSearchResults(results);
        setHighlightBoxes(boxes);
        if (results.length > 0) {
          setCurrentPage(results[0].pageNumber);
        }
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsSearching(false);
      }
    }
  };

  const handleSaveMetadata = async (scrubAll = false) => {
    if (!pdfSource.bytes || !activeFile) return;
    setIsSavingMeta(true);
    setMetaSavedMessage(null);
    const payload = scrubAll ? EMPTY_EDIT_META : editMeta;
    try {
      const result = await updatePdfMetadata(pdfSource.bytes, payload);
      downloadBlob(
        new Blob([result.bytes.slice().buffer], { type: 'application/pdf' }),
        generateOutputFilename(activeFile.name, scrubAll ? 'metadata-cleared' : 'metadata-updated', '.pdf'),
      );
      if (scrubAll) {
        setMetaDraft({ source: pdfSource.metadata, values: EMPTY_EDIT_META, dirty: false });
      } else {
        setMetaDraft({ source: pdfSource.metadata, values: payload, dirty: false });
      }
      setMetaSavedMessage(
        scrubAll
          ? 'All standard metadata fields scrubbed and exported as a clean PDF.'
          : 'Updated metadata saved and downloaded as a new PDF.',
      );
    } catch {
      setMetaSavedMessage('Could not update metadata for this PDF.');
    } finally {
      setIsSavingMeta(false);
    }
  };

  const handleReset = () => {
    searchAbortRef.current?.abort();
    lifecycle.resetWorkspace();
    setCurrentPage(1);
    setSearchQuery('');
    setSearchResults([]);
    setHighlightBoxes([]);
    setRotationOffset(0);
    setFitMode('width');
    setScale(1.1);
    setMetaSavedMessage(null);
  };

  const renderOutlineNodes = (nodes: PdfOutlineNode[], depth = 0) => (
    <ul className={depth > 0 ? 'ml-3 border-l border-slate-200 pl-2 dark:border-slate-800' : 'space-y-1'}>
      {nodes.map((node, idx) => (
        <li key={`${node.title}-${idx}`}>
          <button
            type="button"
            disabled={!node.pageNumber}
            onClick={() => {
              if (node.pageNumber) {
                setCurrentPage(node.pageNumber);
                setViewLayout('single');
              }
            }}
            className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-xs text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-300"
          >
            <span className="truncate">{node.title}</span>
            {node.pageNumber && (
              <span className="shrink-0 font-mono text-[10px] text-slate-400">p.{node.pageNumber}</span>
            )}
          </button>
          {node.children.length > 0 && renderOutlineNodes(node.children, depth + 1)}
        </li>
      ))}
    </ul>
  );

  const continuousPages = useMemo(() => {
    const cap = Math.min(totalPages, 25);
    return Array.from({ length: cap }, (_, i) => i + 1);
  }, [totalPages]);

  const inputPanel = (
    <div className="space-y-5">
      <FileUploader
        files={lifecycle.files}
        onFilesSelected={(incoming) => {
          setCurrentPage(1);
          setSearchResults([]);
          setHighlightBoxes([]);
          setRotationOffset(0);
          void lifecycle.addFiles(incoming);
        }}
        onRemoveFile={(id) => {
          lifecycle.removeFile(id);
          setSearchResults([]);
          setHighlightBoxes([]);
        }}
        onClearAll={handleReset}
        validationRules={SINGLE_PDF_VALIDATION}
        validationErrors={lifecycle.validationErrors}
        validationWarnings={lifecycle.validationWarnings}
        multiple={false}
        isValidating={lifecycle.status === 'validating'}
        title="Select a PDF file to view or edit metadata"
      />

      <PdfInlineUnlockBanner source={pdfSource} />

      {pdfSource.metadata && activeFile && (
        <div className="space-y-4">
          {/* Header summary bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-950 dark:text-white">
                {pdfSource.metadata.title || activeFile.name}
              </p>
              <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                {totalPages} {totalPages === 1 ? 'page' : 'pages'} · {formatFileSize(activeFile.size)}
                {outline.length > 0 ? ` · ${outline.length} bookmarks` : ''}
              </p>
            </div>

            <div role="tablist" aria-label="PDF Inspector View" className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'viewer'}
                onClick={() => setActiveTab('viewer')}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                  activeTab === 'viewer'
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/40 dark:text-indigo-300'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400'
                }`}
              >
                <FileSearch className="h-3.5 w-3.5" aria-hidden="true" />
                Document Viewer
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'metadata'}
                onClick={() => setActiveTab('metadata')}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                  activeTab === 'metadata'
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/40 dark:text-indigo-300'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400'
                }`}
              >
                <Info className="h-3.5 w-3.5" aria-hidden="true" />
                Metadata &amp; Dimensions
              </button>
            </div>
          </div>

          {activeTab === 'viewer' ? (
            <div className="space-y-4">
              {/* Viewer Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="flex items-center gap-1.5 text-xs tabular-nums">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    aria-label="Previous page"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="px-1.5 font-medium text-slate-700 dark:text-slate-300">
                    Page {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    aria-label="Next page"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setViewLayout((v) => (v === 'single' ? 'continuous' : 'single'))
                    }
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                  >
                    {viewLayout === 'single' ? (
                      <>
                        <ScrollText className="h-3.5 w-3.5" /> Scroll All
                      </>
                    ) : (
                      <>
                        <BookOpen className="h-3.5 w-3.5" /> Single Page
                      </>
                    )}
                  </button>

                  {outline.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowBookmarks((v) => !v)}
                      className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium ${
                        showBookmarks
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300'
                          : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <ListTree className="h-3.5 w-3.5" /> Bookmarks
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setSelectableText((v) => !v)}
                    className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium ${
                      selectableText
                        ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300'
                        : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200'
                    }`}
                  >
                    Select Text
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setFitMode('custom');
                      setScale((s) => Math.max(0.5, Math.round((s - 0.2) * 100) / 100));
                    }}
                    aria-label="Zoom out"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                  >
                    <ZoomOut className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFitMode('custom');
                      setScale((s) => Math.min(2.6, Math.round((s + 0.2) * 100) / 100));
                    }}
                    aria-label="Zoom in"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                  >
                    <ZoomIn className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setFitMode((m) => (m === 'width' ? 'page' : 'width'))}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                  >
                    <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {fitMode === 'width' ? 'Fit Page' : 'Fit Width'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRotationOffset((r) => (r + 90) % 360)}
                    aria-label="Rotate preview 90 degrees"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                  >
                    <RotateCw className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Search bar */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleSearch();
                    }}
                    placeholder="Search text inside PDF (highlights matches on page)..."
                    aria-label="Search text inside PDF"
                    className="w-full rounded-lg border border-slate-300 bg-white pr-3 pl-9 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <button
                  type="button"
                  disabled={!pdfDoc || isSearching}
                  onClick={() => void handleSearch()}
                  className="min-h-[36px] rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-40"
                >
                  {isSearching ? 'Searching...' : 'Find'}
                </button>
              </div>

              {searchResults.length > 0 && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 dark:border-indigo-900/50 dark:bg-indigo-950/20">
                  <p className="mb-2 text-xs font-semibold text-indigo-900 dark:text-indigo-200">
                    Found matches on {searchResults.length} page(s):
                  </p>
                  <div className="flex max-h-36 flex-col gap-1.5 overflow-y-auto">
                    {searchResults.map((match) => (
                      <button
                        key={match.pageNumber}
                        type="button"
                        onClick={() => {
                          setCurrentPage(match.pageNumber);
                          setViewLayout('single');
                        }}
                        className="rounded-lg border border-indigo-200/70 bg-white px-3 py-1.5 text-left text-xs transition-colors hover:border-indigo-400 dark:border-indigo-900/50 dark:bg-slate-900"
                      >
                        <span className="font-semibold text-indigo-700 dark:text-indigo-400">
                          Page {match.pageNumber} ({match.matchCount})
                        </span>
                        <span className="ml-2 text-slate-600 dark:text-slate-400">
                          {match.snippet}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Sidebar (Bookmarks / Thumbnails) + Main Canvas */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-[200px_1fr]">
                <aside className="max-h-[620px] space-y-4 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900/70">
                  {showBookmarks && outline.length > 0 && (
                    <div className="border-b border-slate-200 pb-3 dark:border-slate-800">
                      <p className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                        Bookmarks
                      </p>
                      {renderOutlineNodes(outline)}
                    </div>
                  )}

                  <div>
                    <p className="mb-2 px-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      Pages ({totalPages})
                    </p>
                    <PdfThumbnailGrid
                      pdfDoc={pdfDoc}
                      items={thumbItems}
                      compact
                      activePageNumber={safePage}
                      onPageClick={(p) => {
                        setCurrentPage(p);
                        setViewLayout('single');
                      }}
                    />
                  </div>
                </aside>

                <div className="space-y-4">
                  {viewLayout === 'single' ? (
                    <PdfPageCanvas
                      pdfDoc={pdfDoc}
                      pageNumber={safePage}
                      scale={scale}
                      fitMode={fitMode}
                      rotationOffset={rotationOffset}
                      maxWidthPx={760}
                      maxHeightPx={680}
                      selectableText={selectableText}
                      highlightRects={currentPageHighlights}
                    />
                  ) : (
                    <div className="max-h-[700px] space-y-4 overflow-y-auto pr-1">
                      {continuousPages.map((p) => (
                        <div key={p} className="space-y-1">
                          <p className="text-[11px] font-semibold text-slate-500">Page {p}</p>
                          <PdfPageCanvas
                            pdfDoc={pdfDoc}
                            pageNumber={p}
                            scale={scale}
                            fitMode={fitMode}
                            rotationOffset={rotationOffset}
                            maxWidthPx={760}
                            selectableText={selectableText}
                            highlightRects={highlightBoxes.filter((b) => b.pageNumber === p)}
                          />
                        </div>
                      ))}
                      {totalPages > continuousPages.length && (
                        <p className="rounded-lg bg-slate-100 p-3 text-center text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-400">
                          Showing first {continuousPages.length} of {totalPages} pages in continuous scroll. Switch to Single Page mode to jump to any page.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Document Properties & Inline Metadata Editor */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                    Document Properties
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={!pdfSource.bytes || isSavingMeta}
                      onClick={() => void handleSaveMetadata(true)}
                      className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-40 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300"
                    >
                      <Eraser className="h-3.5 w-3.5" />
                      Scrub All Metadata
                    </button>
                    <button
                      type="button"
                      disabled={!pdfSource.bytes || !metaDirty || isSavingMeta}
                      onClick={() => void handleSaveMetadata(false)}
                      className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
                    >
                      {isSavingMeta ? (
                        'Saving…'
                      ) : (
                        <>
                          <Save className="h-3.5 w-3.5" /> Save &amp; Download PDF
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {metaSavedMessage && (
                  <p
                    role="status"
                    className="mb-3 flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {metaSavedMessage}
                  </p>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {(
                    [
                      ['title', 'Title'],
                      ['author', 'Author'],
                      ['subject', 'Subject'],
                      ['keywords', 'Keywords (comma-separated)'],
                      ['creator', 'Creator'],
                      ['producer', 'Producer'],
                    ] as const
                  ).map(([field, label]) => (
                    <div key={field}>
                      <label
                        htmlFor={`meta-${field}`}
                        className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
                      >
                        {label}
                      </label>
                      <input
                        id={`meta-${field}`}
                        type="text"
                        value={editMeta[field]}
                        onChange={(e) => {
                          const nextValue = e.target.value;
                          setMetaDraft({
                            source: pdfSource.metadata,
                            values: { ...editMeta, [field]: nextValue },
                            dirty: true,
                          });
                          setMetaSavedMessage(null);
                        }}
                        placeholder="Not set"
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                  ))}
                </div>

                <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-200 pt-3 text-xs sm:grid-cols-3 dark:border-slate-800">
                  <div>
                    <dt className="font-medium text-slate-500 dark:text-slate-400">Created</dt>
                    <dd className="mt-0.5 text-slate-900 dark:text-slate-100">
                      {pdfSource.metadata.creationDate
                        ? new Date(pdfSource.metadata.creationDate).toLocaleString()
                        : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-medium text-slate-500 dark:text-slate-400">Modified</dt>
                    <dd className="mt-0.5 text-slate-900 dark:text-slate-100">
                      {pdfSource.metadata.modificationDate
                        ? new Date(pdfSource.metadata.modificationDate).toLocaleString()
                        : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-medium text-slate-500 dark:text-slate-400">Encryption</dt>
                    <dd className="mt-0.5 text-slate-900 dark:text-slate-100">
                      {pdfSource.metadata.isEncrypted ? 'Encrypted' : 'Unencrypted'}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
                <h3 className="mb-3 font-display text-sm font-bold text-slate-950 dark:text-white">
                  Page Dimensions ({pdfSource.metadata.pages.length})
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <th className="py-2 pr-4 font-semibold">Page</th>
                        <th className="py-2 pr-4 font-semibold">Points (pt)</th>
                        <th className="py-2 pr-4 font-semibold">Millimeters (mm)</th>
                        <th className="py-2 font-semibold">Rotation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {pdfSource.metadata.pages.map((p) => (
                        <tr key={p.pageNumber}>
                          <td className="py-2 pr-4 font-semibold text-slate-900 dark:text-slate-100">
                            {p.pageNumber}
                          </td>
                          <td className="py-2 pr-4 text-slate-700 dark:text-slate-300">
                            {p.widthPt} × {p.heightPt} pt
                          </td>
                          <td className="py-2 pr-4 text-slate-700 dark:text-slate-300">
                            {Math.round((p.widthPt * 25.4) / 72)} ×{' '}
                            {Math.round((p.heightPt * 25.4) / 72)} mm
                          </td>
                          <td className="py-2 text-slate-700 dark:text-slate-300">{p.rotation}°</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <ToolWorkspace
      tool={tool}
      inputPanel={inputPanel}
      status={lifecycle.status}
      progress={lifecycle.progress}
      error={lifecycle.error}
      outputs={lifecycle.outputs}
      primaryActionLabel=""
      onReset={handleReset}
      onRemoveOutput={lifecycle.removeOutput}
    />
  );
}
