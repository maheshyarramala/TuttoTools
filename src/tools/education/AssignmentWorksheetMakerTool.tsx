import {
  ArrowDown,
  ArrowUp,
  Copy,
  Download,
  Eye,
  FilePlus2,
  ImagePlus,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { SendToToolMenu } from '../../components/engine/SendToToolMenu';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { triggerSafePrint } from '../../utils/print';
import {
  buildWorksheetRenderModel,
  computeWorksheetStats,
  createBlankWorksheet,
  createDefaultQuestion,
  createSampleWorksheet,
  duplicateWorksheetDocument,
  duplicateWorksheetQuestion,
  generateWorksheetPdf,
  getQuestionTypeLabel,
  loadSavedWorksheet,
  parseWorksheetJsonImport,
  QUESTION_TYPE_LABELS,
  readValidatedImageDataUrl,
  saveWorksheetLocally,
  type WorksheetDifficulty,
  type WorksheetDocType,
  type WorksheetDocument,
  type WorksheetExportVersion,
  type WorksheetMarginPreset,
  type WorksheetOrientation,
  type WorksheetQuestion,
  type WorksheetQuestionType,
  type WorksheetSpacingPreset,
} from '../../services/education/worksheetMakerService';
import { downloadBlob, sanitizeFilename } from '../../services/fileService';
import type { ToolDefinition } from '../../types/tool';

function getInitialWorksheet(): WorksheetDocument {
  return loadSavedWorksheet() ?? createBlankWorksheet('worksheet');
}

export default function AssignmentWorksheetMakerTool({ tool }: { tool: ToolDefinition }) {
  const [doc, setDoc] = useState<WorksheetDocument>(() => getInitialWorksheet());
  const [previewVersion, setPreviewVersion] = useState<WorksheetExportVersion>('student');
  const [newQuestionType, setNewQuestionType] = useState<WorksheetQuestionType>('mcq');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [exportingVersion, setExportingVersion] = useState<WorksheetExportVersion | null>(null);
  const [lastPdfOutput, setLastPdfOutput] = useState<{ blob: Blob; fileName: string } | null>(null);
  const [activeTab, setActiveTab] = useState<'builder' | 'setup' | 'preview'>('builder');
  const [confirmReset, setConfirmReset] = useState(false);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const ok = saveWorksheetLocally(doc);
    if (!ok) {
      queueMicrotask(() => {
        if (!cancelled) {
          setErrorMessage('Browser storage quota reached. Export JSON to keep a backup.');
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [doc]);

  const stats = useMemo(() => computeWorksheetStats(doc), [doc]);
  const previewQuestions = useMemo(
    () => buildWorksheetRenderModel(doc, previewVersion),
    [doc, previewVersion],
  );

  const updateDoc = (patch: Partial<WorksheetDocument>) => {
    setDoc((prev) => ({
      ...prev,
      ...patch,
      updatedAt: new Date().toISOString(),
    }));
    setStatusMessage('');
    setErrorMessage('');
  };

  const handleAddQuestion = (type: WorksheetQuestionType = newQuestionType) => {
    const q = createDefaultQuestion(type);
    setDoc((prev) => ({
      ...prev,
      questions: [...prev.questions, q],
      updatedAt: new Date().toISOString(),
    }));
    setStatusMessage(`Added ${QUESTION_TYPE_LABELS[type]} question.`);
    setErrorMessage('');
  };

  const updateQuestion = (qId: string, patch: Partial<WorksheetQuestion>) => {
    setDoc((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => (q.id === qId ? { ...q, ...patch } : q)),
      updatedAt: new Date().toISOString(),
    }));
  };

  const moveQuestion = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= doc.questions.length) return;
    setDoc((prev) => {
      const next = [...prev.questions];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return { ...prev, questions: next, updatedAt: new Date().toISOString() };
    });
  };

  const duplicateQuestion = (index: number) => {
    const source = doc.questions[index];
    if (!source) return;
    const copy = duplicateWorksheetQuestion(source);
    setDoc((prev) => {
      const next = [...prev.questions];
      next.splice(index + 1, 0, copy);
      return { ...prev, questions: next, updatedAt: new Date().toISOString() };
    });
    setStatusMessage(`Duplicated Question ${index + 1}.`);
  };

  const deleteQuestion = (qId: string) => {
    setDoc((prev) => ({
      ...prev,
      questions: prev.questions.filter((q) => q.id !== qId),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleLogoUpload = async (file: File | undefined) => {
    if (!file) return;
    const res = await readValidatedImageDataUrl(file);
    if (!res.ok || !res.dataUrl) {
      setErrorMessage(res.error ?? 'Failed to read logo image.');
      return;
    }
    updateDoc({ logoDataUrl: res.dataUrl });
    setStatusMessage('Institution logo added for PDF & print headers.');
  };

  const handleQuestionImageUpload = async (qId: string, file: File | undefined) => {
    if (!file) return;
    const res = await readValidatedImageDataUrl(file);
    if (!res.ok || !res.dataUrl) {
      setErrorMessage(res.error ?? 'Failed to read question image.');
      return;
    }
    updateQuestion(qId, { imageDataUrl: res.dataUrl });
    setStatusMessage('Diagram / image attached to question.');
  };

  const handleExportPdf = async (version: WorksheetExportVersion) => {
    setExportingVersion(version);
    setErrorMessage('');
    try {
      const blob = await generateWorksheetPdf(doc, { version });
      const baseTitle = sanitizeFilename(doc.title || doc.subject || doc.docType, 'worksheet');
      const fileName = `${baseTitle}-${version === 'teacher' ? 'teacher-key' : 'student'}.pdf`;
      setLastPdfOutput({ blob, fileName });
      downloadBlob(blob, fileName);
      setStatusMessage(
        version === 'teacher'
          ? 'Downloaded Teacher PDF (with answer key & explanations).'
          : 'Downloaded Student PDF (answer keys excluded).',
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'PDF generation failed.');
    } finally {
      setExportingVersion(null);
    }
  };

  const handleExportJson = () => {
    const json = JSON.stringify(doc, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const baseTitle = sanitizeFilename(doc.title || doc.subject || 'worksheet', 'worksheet');
    downloadBlob(blob, `${baseTitle}.json`);
    setStatusMessage('Exported worksheet JSON template.');
  };

  const handleImportJson = async (file: File | undefined) => {
    if (!file) return;
    try {
      const raw = await file.text();
      const parsed = parseWorksheetJsonImport(raw);
      if (!parsed.ok || !parsed.document) {
        setErrorMessage(parsed.error ?? 'Unable to import worksheet JSON.');
        return;
      }
      setDoc(parsed.document);
      setLastPdfOutput(null);
      setStatusMessage('Imported worksheet template successfully.');
    } catch {
      setErrorMessage('Failed to read selected JSON file.');
    }
  };

  const handleDuplicateWorksheet = () => {
    const cloned = duplicateWorksheetDocument(doc);
    setDoc(cloned);
    setLastPdfOutput(null);
    setStatusMessage('Created a duplicate worksheet copy ready for editing.');
  };

  const handleLoadSample = () => {
    setDoc(createSampleWorksheet());
    setLastPdfOutput(null);
    setConfirmReset(false);
    setStatusMessage('Loaded sample Physics worksheet.');
  };

  const handleClearBlank = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setDoc(createBlankWorksheet(doc.docType));
    setLastPdfOutput(null);
    setConfirmReset(false);
    setStatusMessage('Started a blank worksheet.');
  };

  return (
    <ToolWorkspace tool={tool} hideResetButton>
      <div className="space-y-4">
        {/* Top Action & Export Toolbar */}
        <div className="print:hidden flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleExportPdf('student')}
              disabled={exportingVersion !== null}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>{exportingVersion === 'student' ? 'Building Student PDF...' : 'Download Student PDF'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleExportPdf('teacher')}
              disabled={exportingVersion !== null}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>
                {exportingVersion === 'teacher' ? 'Building Teacher PDF...' : 'Download Teacher PDF (Key)'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                const res = triggerSafePrint('Download PDF');
                if (res.notice) setStatusMessage(res.notice);
              }}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>Print {previewVersion === 'teacher' ? 'Teacher Key' : 'Student Copy'}</span>
            </button>
            {lastPdfOutput && (
              <SendToToolMenu
                getFilePayload={() => lastPdfOutput}
                mimeType="application/pdf"
                fileName={lastPdfOutput.fileName}
                currentSlug={tool.slug}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Sparkles className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <span>Load Sample</span>
            </button>
            <button
              type="button"
              onClick={handleDuplicateWorksheet}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Duplicate Copy</span>
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export JSON</span>
            </button>
            <input
              ref={jsonInputRef}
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
              onClick={() => jsonInputRef.current?.click()}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Import JSON</span>
            </button>
            <button
              type="button"
              onClick={handleClearBlank}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                confirmReset
                  ? 'border-red-300 bg-red-600 text-white hover:bg-red-700'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{confirmReset ? 'Confirm Clear Blank' : 'New Blank'}</span>
            </button>
          </div>
        </div>

        {(statusMessage || errorMessage) && (
          <div
            role="status"
            className={`print:hidden rounded-lg border px-3 py-2 text-xs font-medium ${
              errorMessage
                ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
            }`}
          >
            {errorMessage || statusMessage}
          </div>
        )}

        {/* Summary Strip + Mobile Tabs */}
        <div className="print:hidden flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/60">
          <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-600 dark:text-slate-300">
            <span>
              <strong className="text-zinc-900 dark:text-white">{stats.questionCount}</strong> Questions
            </span>
            <span>
              <strong className="text-zinc-900 dark:text-white">{stats.totalMarks}</strong> Total Marks
            </span>
            <span>
              Layout:{' '}
              <strong className="capitalize text-zinc-900 dark:text-white">
                A4 {doc.orientation} · {doc.marginPreset} margins
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('setup')}
              className={`min-h-10 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'setup'
                  ? 'bg-zinc-900 text-white dark:bg-blue-600'
                  : 'bg-white text-zinc-700 hover:bg-zinc-100 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              Header & Layout
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('builder')}
              className={`min-h-10 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'builder'
                  ? 'bg-zinc-900 text-white dark:bg-blue-600'
                  : 'bg-white text-zinc-700 hover:bg-zinc-100 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              Questions ({stats.questionCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('preview')}
              className={`min-h-10 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'preview'
                  ? 'bg-zinc-900 text-white dark:bg-blue-600'
                  : 'bg-white text-zinc-700 hover:bg-zinc-100 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Live A4 Preview</span>
            </button>
          </div>
        </div>

        {/* Workspace Grid */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left Editor Panel (Setup or Question Builder) */}
          <div
            className={`print:hidden space-y-4 ${
              activeTab === 'preview' ? 'hidden lg:block lg:col-span-6' : 'lg:col-span-7'
            }`}
          >
            {activeTab === 'setup' ? (
              <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                  Document Details & Print Layout
                </h2>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                    Document Type
                    <select
                      value={doc.docType}
                      onChange={(e) => updateDoc({ docType: e.target.value as WorksheetDocType })}
                      className="mt-1 w-full min-h-11 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      <option value="worksheet">Practice Worksheet</option>
                      <option value="assignment">Class Assignment</option>
                      <option value="quiz">Quiz / Unit Test</option>
                    </select>
                  </label>

                  <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                    Document Title
                    <input
                      type="text"
                      value={doc.title}
                      onChange={(e) => updateDoc({ title: e.target.value })}
                      placeholder="e.g., Chapter 4 Algebra Worksheet"
                      className="mt-1 w-full min-h-11 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </label>

                  <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                    School / College / Institution
                    <input
                      type="text"
                      value={doc.institutionName}
                      onChange={(e) => updateDoc({ institutionName: e.target.value })}
                      placeholder="Optional school or college name"
                      className="mt-1 w-full min-h-11 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </label>

                  <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                    Subject
                    <input
                      type="text"
                      value={doc.subject}
                      onChange={(e) => updateDoc({ subject: e.target.value })}
                      placeholder="e.g., Mathematics, Physics, History"
                      className="mt-1 w-full min-h-11 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </label>

                  <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                    Class / Course / Grade
                    <input
                      type="text"
                      value={doc.classCourse}
                      onChange={(e) => updateDoc({ classCourse: e.target.value })}
                      placeholder="e.g., Grade 10 / B.Sc Sem 2"
                      className="mt-1 w-full min-h-11 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </label>

                  <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                    Chapter / Topic
                    <input
                      type="text"
                      value={doc.chapterTopic}
                      onChange={(e) => updateDoc({ chapterTopic: e.target.value })}
                      placeholder="e.g., Quadratic Equations"
                      className="mt-1 w-full min-h-11 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </label>

                  <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                    Teacher / Instructor Name
                    <input
                      type="text"
                      value={doc.teacherName}
                      onChange={(e) => updateDoc({ teacherName: e.target.value })}
                      placeholder="Optional teacher name"
                      className="mt-1 w-full min-h-11 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </label>

                  <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                    Student Name (or leave blank for writable line)
                    <input
                      type="text"
                      value={doc.studentName}
                      onChange={(e) => updateDoc({ studentName: e.target.value })}
                      placeholder="Leave empty for blank Name line"
                      className="mt-1 w-full min-h-11 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </label>

                  <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                    Date
                    <input
                      type="date"
                      value={doc.date}
                      onChange={(e) => updateDoc({ date: e.target.value })}
                      className="mt-1 w-full min-h-11 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </label>

                  <div className="space-y-1">
                    <span className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                      Institution Logo (PNG / JPEG, max 2 MB)
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/png,image/jpeg"
                        className="hidden"
                        onChange={(e) => {
                          void handleLogoUpload(e.target.files?.[0]);
                          e.currentTarget.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => logoInputRef.current?.click()}
                        className="min-h-11 inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <ImagePlus className="h-4 w-4" aria-hidden="true" />
                        <span>{doc.logoDataUrl ? 'Replace Logo' : 'Upload Logo'}</span>
                      </button>
                      {doc.logoDataUrl && (
                        <button
                          type="button"
                          onClick={() => updateDoc({ logoDataUrl: undefined })}
                          className="min-h-11 rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                  General Instructions
                  <textarea
                    rows={3}
                    value={doc.instructions}
                    onChange={(e) => updateDoc({ instructions: e.target.value })}
                    placeholder="e.g., Answer all questions. Calculators are permitted for Part B."
                    className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>

                <div className="grid grid-cols-1 gap-3 border-t border-zinc-100 pt-3 sm:grid-cols-3 dark:border-slate-800">
                  <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                    Page Orientation
                    <select
                      value={doc.orientation}
                      onChange={(e) => updateDoc({ orientation: e.target.value as WorksheetOrientation })}
                      className="mt-1 w-full min-h-11 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      <option value="portrait">A4 Portrait</option>
                      <option value="landscape">A4 Landscape</option>
                    </select>
                  </label>

                  <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                    Margins
                    <select
                      value={doc.marginPreset}
                      onChange={(e) => updateDoc({ marginPreset: e.target.value as WorksheetMarginPreset })}
                      className="mt-1 w-full min-h-11 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      <option value="narrow">Narrow</option>
                      <option value="normal">Normal</option>
                      <option value="wide">Wide</option>
                    </select>
                  </label>

                  <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                    Question Spacing
                    <select
                      value={doc.questionSpacing}
                      onChange={(e) =>
                        updateDoc({ questionSpacing: e.target.value as WorksheetSpacingPreset })
                      }
                      className="mt-1 w-full min-h-11 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      <option value="compact">Compact</option>
                      <option value="comfortable">Comfortable</option>
                      <option value="spacious">Spacious</option>
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                    Running Header Text
                    <input
                      type="text"
                      value={doc.headerText}
                      onChange={(e) => updateDoc({ headerText: e.target.value })}
                      placeholder="Optional top running header"
                      className="mt-1 w-full min-h-11 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </label>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
                    Running Footer Text
                    <input
                      type="text"
                      value={doc.footerText}
                      onChange={(e) => updateDoc({ footerText: e.target.value })}
                      placeholder="Optional bottom footer text"
                      className="mt-1 w-full min-h-11 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap gap-4 pt-1">
                  <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-xs font-medium text-zinc-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={doc.showStudentFieldsHeader}
                      onChange={(e) => updateDoc({ showStudentFieldsHeader: e.target.checked })}
                      className="h-4 w-4 rounded border-zinc-300 text-blue-600"
                    />
                    <span>Show Student Name / Roll No / Score header</span>
                  </label>
                  <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-xs font-medium text-zinc-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={doc.showPageNumbers}
                      onChange={(e) => updateDoc({ showPageNumbers: e.target.checked })}
                      className="h-4 w-4 rounded border-zinc-300 text-blue-600"
                    />
                    <span>Show Page Numbers in PDF Footer</span>
                  </label>
                </div>
              </div>
            ) : (
              /* Question Builder Panel */
              <div className="space-y-4">
                <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="flex-1 min-w-52 text-xs font-medium text-zinc-700 dark:text-slate-300">
                      Add Question Type
                      <select
                        value={newQuestionType}
                        onChange={(e) => setNewQuestionType(e.target.value as WorksheetQuestionType)}
                        className="mt-1 w-full min-h-11 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      >
                        {(Object.keys(QUESTION_TYPE_LABELS) as WorksheetQuestionType[]).map((qt) => (
                          <option key={qt} value={qt}>
                            {QUESTION_TYPE_LABELS[qt]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      onClick={() => handleAddQuestion(newQuestionType)}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Add Question</span>
                    </button>
                  </div>

                  {/* Quick-insert question type buttons */}
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {(['mcq', 'true-false', 'fill-blank', 'short-answer', 'math', 'match'] as WorksheetQuestionType[]).map(
                      (quickType) => (
                        <button
                          key={quickType}
                          type="button"
                          onClick={() => handleAddQuestion(quickType)}
                          className="min-h-9 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-blue-950/40"
                        >
                          + {QUESTION_TYPE_LABELS[quickType]}
                        </button>
                      ),
                    )}
                  </div>
                </div>

                {doc.questions.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50/70 p-8 text-center dark:border-slate-700 dark:bg-slate-900/40">
                    <FilePlus2 className="mx-auto h-8 w-8 text-zinc-400" aria-hidden="true" />
                    <p className="mt-2 text-sm font-semibold text-zinc-900 dark:text-white">
                      Your worksheet has no questions yet
                    </p>
                    <p className="mt-1 text-xs text-zinc-500 dark:text-slate-400">
                      Pick any of the 9 question types above to start building, or load a sample Physics worksheet.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {doc.questions.map((q, idx) => (
                      <QuestionEditorCard
                        key={q.id}
                        question={q}
                        index={idx}
                        total={doc.questions.length}
                        onUpdate={(patch) => updateQuestion(q.id, patch)}
                        onMove={(dir) => moveQuestion(idx, dir)}
                        onDuplicate={() => duplicateQuestion(idx)}
                        onDelete={() => deleteQuestion(q.id)}
                        onImageUpload={(file) => void handleQuestionImageUpload(q.id, file)}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Live Student / Teacher Sheet Preview (Also target for window.print()) */}
          <div
            className={`${
              activeTab === 'preview' ? 'lg:col-span-6' : 'lg:col-span-5'
            } print:block print:w-full`}
          >
            <div className="rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 print:border-none print:shadow-none">
              <div className="print:hidden flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 px-4 py-2.5 dark:border-slate-800">
                <span className="text-xs font-semibold text-zinc-900 dark:text-white">
                  Live Worksheet Preview
                </span>
                <div className="flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 dark:border-slate-700 dark:bg-slate-950">
                  <button
                    type="button"
                    onClick={() => setPreviewVersion('student')}
                    className={`min-h-9 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                      previewVersion === 'student'
                        ? 'bg-blue-600 text-white'
                        : 'text-zinc-600 hover:text-zinc-900 dark:text-slate-300'
                    }`}
                  >
                    Student Copy
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewVersion('teacher')}
                    className={`min-h-9 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                      previewVersion === 'teacher'
                        ? 'bg-emerald-600 text-white'
                        : 'text-zinc-600 hover:text-zinc-900 dark:text-slate-300'
                    }`}
                  >
                    Teacher Key
                  </button>
                </div>
              </div>

              {/* Printable Sheet Surface */}
              <div
                data-testid="worksheet-preview-sheet"
                className="p-5 sm:p-6 bg-white text-zinc-900 rounded-b-xl print:p-0"
              >
                {doc.headerText && (
                  <div className="mb-2 flex items-center justify-between text-[11px] text-zinc-500">
                    <span>{doc.headerText}</span>
                    {previewVersion === 'teacher' && (
                      <span className="font-semibold text-emerald-700">TEACHER ANSWER KEY</span>
                    )}
                  </div>
                )}

                <div className="flex items-start gap-3 border-b border-zinc-200 pb-3">
                  {doc.logoDataUrl && (
                    <img
                      src={doc.logoDataUrl}
                      alt="Institution logo"
                      className="h-12 w-12 shrink-0 rounded object-contain"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    {doc.institutionName && (
                      <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                        {doc.institutionName}
                      </p>
                    )}
                    <h3 className="text-lg font-bold text-zinc-950">
                      {doc.title.trim() ||
                        `${doc.docType === 'assignment' ? 'Assignment' : doc.docType === 'quiz' ? 'Quiz' : 'Practice Worksheet'}${
                          doc.subject ? ` — ${doc.subject}` : ''
                        }`}
                    </h3>
                    {previewVersion === 'teacher' && (
                      <p className="text-xs font-semibold text-emerald-700">
                        Teacher Copy (Includes Answer Key & Explanations)
                      </p>
                    )}
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-600">
                      {doc.subject && <span>Subject: {doc.subject}</span>}
                      {doc.classCourse && <span>Class: {doc.classCourse}</span>}
                      {doc.chapterTopic && <span>Topic: {doc.chapterTopic}</span>}
                      {doc.teacherName && <span>Teacher: {doc.teacherName}</span>}
                      {doc.date && <span>Date: {doc.date}</span>}
                      <span className="font-semibold text-zinc-800">
                        Total Marks: {stats.totalMarks}
                      </span>
                    </div>
                  </div>
                </div>

                {doc.showStudentFieldsHeader && (
                  <div className="mt-3 grid grid-cols-1 gap-2 border-b border-zinc-200 pb-3 text-xs text-zinc-700 sm:grid-cols-3">
                    <div>
                      <strong>Name:</strong> {doc.studentName.trim() || '___________________'}
                    </div>
                    <div>
                      <strong>Roll / ID:</strong> _____________
                    </div>
                    <div>
                      <strong>Score:</strong> _____ / {stats.totalMarks}
                    </div>
                  </div>
                )}

                {doc.instructions.trim() && (
                  <div className="mt-3 rounded-lg bg-zinc-50 px-3 py-2 text-xs text-zinc-700 border border-zinc-200">
                    <strong>Instructions:</strong> {doc.instructions}
                  </div>
                )}

                <div
                  className={`mt-4 ${
                    doc.questionSpacing === 'compact'
                      ? 'space-y-3'
                      : doc.questionSpacing === 'spacious'
                        ? 'space-y-6'
                        : 'space-y-4'
                  }`}
                >
                  {previewQuestions.length === 0 ? (
                    <p className="py-6 text-center text-xs italic text-zinc-500">
                      Add questions to preview the formatted sheet.
                    </p>
                  ) : (
                    previewQuestions.map((rq) => (
                      <div key={rq.id} className="text-sm text-zinc-900 break-inside-avoid">
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-semibold">
                            <span>Q{rq.number}. </span>
                            <span>{rq.prompt.trim() || '(Question prompt not entered)'}</span>
                          </p>
                          <span className="shrink-0 text-xs font-semibold text-blue-700">
                            [{rq.marks} {rq.marks === 1 ? 'mark' : 'marks'}]
                          </span>
                        </div>

                        {rq.instruction && (
                          <p className="mt-0.5 pl-4 text-xs italic text-zinc-600">{rq.instruction}</p>
                        )}

                        {rq.imageDataUrl && (
                          <img
                            src={rq.imageDataUrl}
                            alt={`Diagram for question ${rq.number}`}
                            className="mt-2 max-h-40 rounded border border-zinc-200 object-contain pl-4"
                          />
                        )}

                        {rq.type === 'mcq' && rq.options && (
                          <div className="mt-1.5 grid grid-cols-1 gap-1 pl-4 text-xs sm:grid-cols-2">
                            {rq.options.map((opt, optIdx) => {
                              const letter = String.fromCharCode(65 + optIdx);
                              const isCorrect =
                                previewVersion === 'teacher' && rq.correctOptionIndex === optIdx;
                              return (
                                <div
                                  key={optIdx}
                                  className={
                                    isCorrect ? 'font-bold text-emerald-700' : 'text-zinc-800'
                                  }
                                >
                                  ({letter}) {opt.trim() || '_________'}
                                  {isCorrect ? ' [Correct]' : ''}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {rq.type === 'true-false' && (
                          <div className="mt-1.5 pl-4 text-xs text-zinc-800">
                            ( &nbsp; ) True &nbsp;&nbsp;&nbsp;&nbsp; ( &nbsp; ) False
                          </div>
                        )}

                        {rq.type === 'match' && rq.matchLeftColumn && rq.matchRightColumn && (
                          <div className="mt-2 grid grid-cols-2 gap-3 pl-4 text-xs">
                            <div className="space-y-1">
                              <div className="font-semibold text-zinc-700">Column A</div>
                              {rq.matchLeftColumn.map((left, idx) => (
                                <div key={idx}>
                                  {idx + 1}. {left || '________'}
                                </div>
                              ))}
                            </div>
                            <div className="space-y-1">
                              <div className="font-semibold text-zinc-700">Column B</div>
                              {rq.matchRightColumn.map((right, idx) => (
                                <div key={idx}>
                                  ({right.letter}) {right.text || '________'}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {rq.type === 'numbered-exercise' && rq.subQuestions && (
                          <div className="mt-1.5 space-y-2 pl-4 text-xs">
                            {rq.subQuestions.map((sub, sIdx) => (
                              <div key={sIdx}>
                                <p>
                                  {sIdx + 1}) {sub.trim() || '________'}
                                </p>
                                {previewVersion === 'student' && (
                                  <div className="mt-2 border-b border-zinc-300" />
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {(rq.type === 'short-answer' ||
                          rq.type === 'long-answer' ||
                          rq.type === 'math' ||
                          rq.type === 'custom') &&
                          previewVersion === 'student' && (
                            <div className="mt-2 pl-4">
                              {rq.type === 'math' && rq.showWorkBox ? (
                                <div
                                  className="rounded border border-zinc-300 p-2 text-[11px] italic text-zinc-400"
                                  style={{ minHeight: `${Math.max(2, rq.answerLines ?? 4) * 18}px` }}
                                >
                                  Show your work
                                </div>
                              ) : (
                                <div className="space-y-4 pt-2">
                                  {Array.from(
                                    { length: Math.max(1, Math.min(12, rq.answerLines ?? 3)) },
                                    (_, lIdx) => (
                                      <div key={lIdx} className="border-b border-zinc-300" />
                                    ),
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                        {/* Strictly Teacher-only block */}
                        {previewVersion === 'teacher' && rq.answerKeySummary && (
                          <div className="mt-2 rounded border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-900">
                            <p className="font-semibold">Answer Key: {rq.answerKeySummary}</p>
                            {rq.explanation && (
                              <p className="mt-0.5 text-emerald-800">
                                Explanation: {rq.explanation}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {doc.footerText && (
                  <div className="mt-6 border-t border-zinc-200 pt-2 text-[11px] text-zinc-500">
                    {doc.footerText}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
}

interface QuestionEditorCardProps {
  question: WorksheetQuestion;
  index: number;
  total: number;
  onUpdate: (patch: Partial<WorksheetQuestion>) => void;
  onMove: (direction: -1 | 1) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onImageUpload: (file: File | undefined) => void;
}

function QuestionEditorCard({
  question,
  index,
  total,
  onUpdate,
  onMove,
  onDuplicate,
  onDelete,
  onImageUpload,
}: QuestionEditorCardProps) {
  const imgRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-2.5 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex h-7 items-center rounded-md bg-zinc-100 px-2 text-xs font-bold text-zinc-900 dark:bg-slate-800 dark:text-white">
            Q{index + 1}
          </span>
          <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">
            {getQuestionTypeLabel(question)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <label className="inline-flex items-center gap-1 text-xs text-zinc-600 dark:text-slate-300">
            <span>Marks:</span>
            <input
              type="number"
              min={0}
              max={100}
              step="0.5"
              value={question.marks}
              onChange={(e) => onUpdate({ marks: Math.max(0, Number(e.target.value) || 0) })}
              aria-label={`Marks for question ${index + 1}`}
              className="w-16 min-h-9 rounded border border-zinc-200 bg-white px-2 py-1 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </label>
          <select
            value={question.difficulty ?? ''}
            onChange={(e) =>
              onUpdate({
                difficulty: (e.target.value || undefined) as WorksheetDifficulty | undefined,
              })
            }
            aria-label={`Difficulty for question ${index + 1}`}
            className="min-h-9 rounded border border-zinc-200 bg-white px-2 py-1 text-xs text-zinc-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="">Difficulty</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
          <button
            type="button"
            onClick={() => onMove(-1)}
            disabled={index === 0}
            aria-label={`Move question ${index + 1} up`}
            className="min-h-9 min-w-9 inline-flex items-center justify-center rounded border border-zinc-200 text-zinc-600 hover:bg-zinc-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
          >
            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onMove(1)}
            disabled={index === total - 1}
            aria-label={`Move question ${index + 1} down`}
            className="min-h-9 min-w-9 inline-flex items-center justify-center rounded border border-zinc-200 text-zinc-600 hover:bg-zinc-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
          >
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onDuplicate}
            aria-label={`Duplicate question ${index + 1}`}
            className="min-h-9 min-w-9 inline-flex items-center justify-center rounded border border-zinc-200 text-zinc-600 hover:bg-zinc-50 dark:border-slate-700 dark:text-slate-300"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label={`Delete question ${index + 1}`}
            className="min-h-9 min-w-9 inline-flex items-center justify-center rounded border border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="mt-3 space-y-3">
        {question.type === 'custom' && (
          <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
            Custom Question Label
            <input
              type="text"
              value={question.customTypeLabel ?? ''}
              onChange={(e) => onUpdate({ customTypeLabel: e.target.value })}
              placeholder="e.g., Diagram Labeling / Case Study"
              className="mt-1 w-full min-h-10 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </label>
        )}

        <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
          Question Prompt
          {question.type === 'fill-blank' && (
            <span className="ml-1 font-normal text-zinc-500">
              (Use ___ where students fill in blanks)
            </span>
          )}
          <textarea
            rows={2}
            value={question.prompt}
            onChange={(e) => onUpdate({ prompt: e.target.value })}
            placeholder={`Enter question ${index + 1} text...`}
            className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </label>

        {/* Optional Question Diagram Upload + Specific Instruction */}
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={question.instruction ?? ''}
            onChange={(e) => onUpdate({ instruction: e.target.value })}
            placeholder="Optional sub-instruction for this question"
            className="flex-1 min-w-44 min-h-10 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <input
            ref={imgRef}
            type="file"
            accept="image/png,image/jpeg"
            className="hidden"
            onChange={(e) => {
              onImageUpload(e.target.files?.[0]);
              e.currentTarget.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => imgRef.current?.click()}
            className="min-h-10 inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{question.imageDataUrl ? 'Change Image' : 'Attach Image'}</span>
          </button>
          {question.imageDataUrl && (
            <button
              type="button"
              onClick={() => onUpdate({ imageDataUrl: undefined })}
              className="min-h-10 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400"
            >
              Remove Image
            </button>
          )}
        </div>

        {/* Type-specific inputs */}
        {question.type === 'mcq' && (
          <div className="space-y-2 rounded-lg bg-zinc-50 p-3 dark:bg-slate-950/60">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-700 dark:text-slate-300">
                Options & Teacher Correct Choice
              </span>
              {(question.options?.length ?? 0) < 6 && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdate({ options: [...(question.options ?? []), ''] })
                  }
                  className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                >
                  + Add Option
                </button>
              )}
            </div>
            {(question.options ?? ['', '']).map((opt, optIdx) => {
              const letter = String.fromCharCode(65 + optIdx);
              return (
                <div key={optIdx} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name={`mcq-correct-${question.id}`}
                    checked={(question.correctOptionIndex ?? 0) === optIdx}
                    onChange={() => onUpdate({ correctOptionIndex: optIdx })}
                    aria-label={`Mark option ${letter} as correct`}
                  />
                  <span className="w-5 text-xs font-semibold text-zinc-600 dark:text-slate-400">
                    {letter}.
                  </span>
                  <input
                    type="text"
                    value={opt}
                    onChange={(e) => {
                      const next = [...(question.options ?? [])];
                      next[optIdx] = e.target.value;
                      onUpdate({ options: next });
                    }}
                    placeholder={`Option ${letter}`}
                    className="flex-1 min-h-9 rounded border border-zinc-200 bg-white px-2.5 py-1 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  {(question.options?.length ?? 0) > 2 && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = (question.options ?? []).filter((_, i) => i !== optIdx);
                        const curr = question.correctOptionIndex ?? 0;
                        onUpdate({
                          options: next,
                          correctOptionIndex: curr >= next.length ? 0 : curr,
                        });
                      }}
                      className="text-xs text-red-600 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {question.type === 'true-false' && (
          <div className="flex items-center gap-4 rounded-lg bg-zinc-50 px-3 py-2 text-xs dark:bg-slate-950/60">
            <span className="font-semibold text-zinc-700 dark:text-slate-300">
              Teacher Answer Key:
            </span>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="radio"
                name={`tf-${question.id}`}
                checked={question.correctBoolean !== false}
                onChange={() => onUpdate({ correctBoolean: true })}
              />
              <span>True</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="radio"
                name={`tf-${question.id}`}
                checked={question.correctBoolean === false}
                onChange={() => onUpdate({ correctBoolean: false })}
              />
              <span>False</span>
            </label>
          </div>
        )}

        {question.type === 'fill-blank' && (
          <div className="space-y-2 rounded-lg bg-zinc-50 p-3 dark:bg-slate-950/60">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-700 dark:text-slate-300">
                Blank Answer Key(s)
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdate({ blankAnswers: [...(question.blankAnswers ?? []), ''] })
                }
                className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
              >
                + Add Blank Answer
              </button>
            </div>
            {(question.blankAnswers ?? ['']).map((ans, bIdx) => (
              <div key={bIdx} className="flex items-center gap-2">
                <span className="text-xs text-zinc-500">Blank {bIdx + 1}:</span>
                <input
                  type="text"
                  value={ans}
                  onChange={(e) => {
                    const next = [...(question.blankAnswers ?? [])];
                    next[bIdx] = e.target.value;
                    onUpdate({ blankAnswers: next });
                  }}
                  placeholder="Expected word or phrase"
                  className="flex-1 min-h-9 rounded border border-zinc-200 bg-white px-2.5 py-1 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            ))}
          </div>
        )}

        {question.type === 'match' && (
          <div className="space-y-2 rounded-lg bg-zinc-50 p-3 dark:bg-slate-950/60">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-700 dark:text-slate-300">
                Matching Pairs (Shuffled automatically on Student sheets)
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdate({
                    matchPairs: [...(question.matchPairs ?? []), { left: '', right: '' }],
                  })
                }
                className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
              >
                + Add Pair
              </button>
            </div>
            {(question.matchPairs ?? []).map((pair, pIdx) => (
              <div key={pIdx} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={pair.left}
                  onChange={(e) => {
                    const next = [...(question.matchPairs ?? [])];
                    next[pIdx] = { ...next[pIdx], left: e.target.value };
                    onUpdate({ matchPairs: next });
                  }}
                  placeholder={`Column A item ${pIdx + 1}`}
                  className="min-h-9 rounded border border-zinc-200 bg-white px-2.5 py-1 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={pair.right}
                  onChange={(e) => {
                    const next = [...(question.matchPairs ?? [])];
                    next[pIdx] = { ...next[pIdx], right: e.target.value };
                    onUpdate({ matchPairs: next });
                  }}
                  placeholder={`Matching Column B item ${pIdx + 1}`}
                  className="min-h-9 rounded border border-zinc-200 bg-white px-2.5 py-1 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            ))}
          </div>
        )}

        {question.type === 'numbered-exercise' && (
          <div className="space-y-2 rounded-lg bg-zinc-50 p-3 dark:bg-slate-950/60">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-700 dark:text-slate-300">
                Sub-Exercise Items
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdate({ subQuestions: [...(question.subQuestions ?? []), ''] })
                }
                className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
              >
                + Add Sub-Item
              </button>
            </div>
            {(question.subQuestions ?? []).map((sub, sIdx) => (
              <div key={sIdx} className="flex items-center gap-2">
                <span className="text-xs text-zinc-500">{sIdx + 1})</span>
                <input
                  type="text"
                  value={sub}
                  onChange={(e) => {
                    const next = [...(question.subQuestions ?? [])];
                    next[sIdx] = e.target.value;
                    onUpdate({ subQuestions: next });
                  }}
                  placeholder={`Exercise sub-item ${sIdx + 1}`}
                  className="flex-1 min-h-9 rounded border border-zinc-200 bg-white px-2.5 py-1 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            ))}
          </div>
        )}

        {(question.type === 'short-answer' ||
          question.type === 'long-answer' ||
          question.type === 'math' ||
          question.type === 'custom') && (
          <div className="flex flex-wrap items-center gap-4 rounded-lg bg-zinc-50 px-3 py-2 text-xs dark:bg-slate-950/60">
            <label className="inline-flex items-center gap-2 text-zinc-700 dark:text-slate-300">
              <span>Answer Lines / Box Height:</span>
              <input
                type="number"
                min={1}
                max={14}
                value={question.answerLines ?? 3}
                onChange={(e) =>
                  onUpdate({
                    answerLines: Math.max(1, Math.min(14, Number(e.target.value) || 3)),
                  })
                }
                className="w-16 min-h-9 rounded border border-zinc-200 bg-white px-2 py-1 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </label>
            {question.type === 'math' && (
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-zinc-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={question.showWorkBox !== false}
                  onChange={(e) => onUpdate({ showWorkBox: e.target.checked })}
                />
                <span>Render "Show Your Work" box</span>
              </label>
            )}
          </div>
        )}

        {/* Teacher-only Answer Guide & Explanation */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {(question.type === 'short-answer' ||
            question.type === 'long-answer' ||
            question.type === 'numbered-exercise' ||
            question.type === 'math' ||
            question.type === 'custom') && (
            <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
              Teacher Sample Answer / Solution
              <input
                type="text"
                value={question.sampleAnswer ?? ''}
                onChange={(e) => onUpdate({ sampleAnswer: e.target.value })}
                placeholder="Shown only in Teacher Key"
                className="mt-1 w-full min-h-10 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
          )}
          <label className="block text-xs font-medium text-zinc-700 dark:text-slate-300">
            Teacher Explanation (Optional)
            <input
              type="text"
              value={question.explanation ?? ''}
              onChange={(e) => onUpdate({ explanation: e.target.value })}
              placeholder="Shown only in Teacher Key"
              className="mt-1 w-full min-h-10 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
