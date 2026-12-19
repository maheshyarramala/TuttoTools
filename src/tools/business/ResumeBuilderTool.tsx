import {
  Camera,
  Download,
  FileUp,
  ImageOff,
  Plus,
  Printer,
  RotateCcw,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ResumePreviewPaper } from '../../components/business/ResumePreviewPaper';
import { DevErrorBanner, DevSuccessBanner } from '../../components/developer/DevCodePanel';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { useToast } from '../../hooks/useToast';
import { triggerSafePrint } from '../../utils/print';
import {
  ACCENT_PALETTES,
  createEmptyResume,
  createSampleResume,
  generateResumePdfBytes,
  processResumePhotoFile,
  RESUME_DRAFT_STORAGE_KEY,
  RESUME_TEMPLATE_CATALOG,
  syncSkillItems,
  type ResumeAccentId,
  type ResumeDocumentData,
  type ResumePhotoShape,
  type ResumeSkillItem,
  type ResumeTemplateId,
} from '../../services/business/resumeBuilderService';
import { downloadBlob, readFileAsText, sanitizeFilename } from '../../services/fileService';
import { detectInAppBrowser } from '../../services/inAppBrowserService';
import type { ToolWorkspaceProps } from '../../types/tool';

type EditorTab = 'basics' | 'experience' | 'education' | 'projects' | 'skills' | 'extras';

const QUICK_SUGGESTED_SKILLS = [
  'MS Word',
  'MS Excel',
  'Communication',
  'TypeScript',
  'React',
  'Python',
  'SQL',
  'Digital Marketing',
  'Photoshop',
  'Project Management',
  'Team Leadership',
  'Data Analysis',
];

function resolveTemplateId(raw?: string): ResumeTemplateId {
  if (raw && RESUME_TEMPLATE_CATALOG.some((t) => t.id === raw)) {
    return raw as ResumeTemplateId;
  }
  if (raw === 'modern-accent') return 'executive-curve';
  if (raw === 'compact-tech') return 'swiss-two-column';
  return 'ats-classic';
}

function normalizeResumeDraft(parsed: Partial<ResumeDocumentData>): ResumeDocumentData {
  const base = createEmptyResume();
  const template = resolveTemplateId(parsed.template);
  const accent: ResumeAccentId =
    parsed.accent && parsed.accent in ACCENT_PALETTES ? parsed.accent : 'indigo';
  const merged: ResumeDocumentData = {
    ...base,
    ...parsed,
    template,
    accent,
    personalDetails: {
      fatherName: parsed.personalDetails?.fatherName ?? '',
      dateOfBirth: parsed.personalDetails?.dateOfBirth ?? '',
      availability: parsed.personalDetails?.availability ?? '',
      strengths: parsed.personalDetails?.strengths ?? '',
    },
    declaration: {
      enabled: parsed.declaration?.enabled ?? false,
      text:
        parsed.declaration?.text ??
        'I hereby declare that the above information is true to the best of my knowledge and belief.',
      place: parsed.declaration?.place ?? '',
      date: parsed.declaration?.date ?? '',
      signatureName: parsed.declaration?.signatureName ?? '',
    },
    languages: Array.isArray(parsed.languages) ? parsed.languages : [],
    interests: Array.isArray(parsed.interests) ? parsed.interests : [],
    references: Array.isArray(parsed.references) ? parsed.references : [],
    experience: Array.isArray(parsed.experience) ? parsed.experience : base.experience,
    education: Array.isArray(parsed.education) ? parsed.education : base.education,
    projects: Array.isArray(parsed.projects) ? parsed.projects : [],
    skills: Array.isArray(parsed.skills) ? parsed.skills : [],
  };
  const syncedItems = syncSkillItems(merged);
  return {
    ...merged,
    skillItems: syncedItems,
    skills: syncedItems.map((s) => s.name),
  };
}

function loadSavedDraft(): ResumeDocumentData {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(RESUME_DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ResumeDocumentData>;
        if (parsed && typeof parsed.fullName === 'string' && Array.isArray(parsed.experience)) {
          return normalizeResumeDraft(parsed);
        }
      }
    }
  } catch {
    // Ignore invalid storage
  }
  return createSampleResume('ats-classic');
}

function TemplateMiniSchematic({ id }: { id: ResumeTemplateId }) {
  if (id === 'biodata-formal') {
    return (
      <div className="flex h-16 w-full flex-col justify-between rounded border border-slate-200 bg-white p-1.5">
        <div className="mx-auto h-1.5 w-8 rounded-sm bg-[#1B3358]" />
        <div className="flex items-start justify-between gap-1">
          <div className="flex-1 space-y-1">
            <div className="h-1 w-full rounded-sm bg-[#1B3358]/80" />
            <div className="h-1 w-4/5 rounded-sm bg-slate-200" />
            <div className="h-1 w-3/5 rounded-sm bg-slate-200" />
          </div>
          <div className="h-5 w-4 shrink-0 border border-[#1B3358] bg-slate-100" />
        </div>
        <div className="h-2.5 w-full rounded-sm border border-slate-300 bg-[#EEF2F7]" />
      </div>
    );
  }
  if (id === 'swiss-two-column') {
    return (
      <div className="flex h-16 w-full flex-col gap-1.5 rounded border border-slate-200 bg-white p-1.5">
        <div className="mx-auto h-2 w-10 rounded-sm bg-slate-800" />
        <div className="h-0.5 w-full bg-blue-700" />
        <div className="grid flex-1 grid-cols-3 gap-1">
          <div className="space-y-1 border-r border-blue-600 pr-1">
            <div className="h-1 w-full bg-blue-600" />
            <div className="h-1 w-4/5 bg-slate-200" />
            <div className="h-1 w-full bg-slate-200" />
          </div>
          <div className="col-span-2 space-y-1">
            <div className="h-1 w-2/3 bg-blue-600" />
            <div className="h-1 w-full bg-slate-200" />
            <div className="h-1 w-5/6 bg-slate-200" />
          </div>
        </div>
      </div>
    );
  }
  if (id === 'sage-modern') {
    return (
      <div className="flex h-16 w-full flex-col gap-1 rounded border border-slate-200 bg-[#F8FAF9] p-1.5">
        <div className="flex items-center gap-1.5">
          <div className="h-4 w-4 shrink-0 rounded-full bg-[#335C67]/30" />
          <div className="h-2 flex-1 rounded-sm bg-[#335C67]" />
        </div>
        <div className="h-1.5 w-full rounded bg-[#D8E5E3]" />
        <div className="grid flex-1 grid-cols-2 gap-1">
          <div className="space-y-1">
            <div className="h-1.5 w-full rounded bg-[#D8E5E3]" />
            <div className="h-1 w-4/5 bg-slate-300" />
          </div>
          <div className="space-y-1">
            <div className="h-1.5 w-full rounded bg-[#D8E5E3]" />
            <div className="h-1 w-full bg-slate-300" />
          </div>
        </div>
      </div>
    );
  }
  if (id === 'creative-spotlight') {
    return (
      <div className="grid h-16 w-full grid-cols-3 overflow-hidden rounded border border-slate-200 bg-white">
        <div className="flex flex-col items-center bg-slate-100 px-1 pb-1">
          <div className="flex h-6 w-6 items-center justify-center rounded-b-full bg-yellow-400">
            <div className="h-3.5 w-3.5 rounded-full bg-white" />
          </div>
          <div className="mt-1.5 h-1 w-full bg-slate-300" />
          <div className="mt-1 h-1 w-4/5 bg-slate-300" />
        </div>
        <div className="col-span-2 space-y-1 p-1.5">
          <div className="h-2 w-4/5 bg-slate-800" />
          <div className="h-0.5 w-full bg-yellow-400" />
          <div className="h-1 w-full bg-slate-200" />
          <div className="flex gap-1 pt-0.5">
            <span className="h-1.5 w-1.5 rounded-full bg-yellow-400" />
            <span className="h-1.5 w-1.5 rounded-full bg-yellow-400" />
            <span className="h-1.5 w-1.5 rounded-full bg-slate-200" />
          </div>
        </div>
      </div>
    );
  }
  if (id === 'executive-curve') {
    return (
      <div className="grid h-16 w-full grid-cols-5 overflow-hidden rounded border border-slate-200 bg-white">
        <div className="col-span-2 flex flex-col justify-end p-1">
          <div className="mb-1 h-2 w-4/5 bg-[#1B3358]" />
          <div className="h-9 w-full rounded-t-xl bg-[#1B3358]" />
        </div>
        <div className="col-span-3 flex flex-col gap-1 p-1 pt-0">
          <div className="ml-auto flex h-6 w-7 items-center justify-center rounded-bl-xl bg-[#1B3358]">
            <div className="h-3.5 w-3.5 rounded-full bg-white" />
          </div>
          <div className="h-1.5 w-10 rounded-full border border-[#1B3358]" />
          <div className="h-1 w-full bg-slate-200" />
          <div className="h-1 w-4/5 bg-slate-200" />
        </div>
      </div>
    );
  }
  if (id === 'dark-geometric') {
    return (
      <div className="flex h-16 w-full flex-col overflow-hidden rounded border border-slate-200 bg-white">
        <div className="flex items-center justify-between bg-[#262626] px-1.5 py-1">
          <div className="h-1.5 w-10 bg-[#EA580C]" />
          <div className="h-3.5 w-3.5 rounded-full bg-white" />
        </div>
        <div className="grid flex-1 grid-cols-5">
          <div className="col-span-2 space-y-1 bg-[#262626] p-1">
            <div className="h-1 w-full bg-[#EA580C]" />
            <div className="h-1 w-3/4 bg-slate-400" />
          </div>
          <div className="col-span-3 space-y-1 p-1.5">
            <div className="h-1 w-1/2 bg-[#EA580C]" />
            <div className="h-1 w-full bg-slate-200" />
            <div className="h-1 w-5/6 bg-slate-200" />
          </div>
        </div>
      </div>
    );
  }
  if (id === 'burgundy-timeline') {
    return (
      <div className="grid h-16 w-full grid-cols-5 overflow-hidden rounded border border-slate-200 bg-white">
        <div className="col-span-2 flex flex-col items-center gap-1 bg-[#581C24] p-1.5">
          <div className="h-4 w-4 rounded-full bg-white" />
          <div className="h-1.5 w-full rounded-full bg-white" />
          <div className="h-1 w-4/5 rounded bg-white/60" />
        </div>
        <div className="col-span-3 flex flex-col gap-1">
          <div className="h-4 w-full bg-[#581C24]/80" />
          <div className="space-y-1 px-1.5">
            <div className="h-1 w-2/3 rounded-full bg-[#581C24]" />
            <div className="h-1 w-full bg-slate-200" />
            <div className="h-1 w-4/5 bg-slate-200" />
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="flex h-16 w-full flex-col justify-between rounded border border-slate-200 bg-white p-1.5">
      <div>
        <div className="h-2 w-1/2 bg-slate-800" />
        <div className="mt-1 h-1 w-3/4 bg-slate-300" />
      </div>
      <div className="h-0.5 w-full bg-indigo-600" />
      <div className="space-y-1">
        <div className="h-1 w-full bg-slate-200" />
        <div className="h-1 w-5/6 bg-slate-200" />
        <div className="h-1 w-2/3 bg-slate-200" />
      </div>
    </div>
  );
}

export default function ResumeBuilderTool({ tool }: ToolWorkspaceProps) {
  const { showToast } = useToast();
  const [resume, setResume] = useState<ResumeDocumentData>(() => loadSavedDraft());
  const [activeTab, setActiveTab] = useState<EditorTab>('basics');
  const [skillInput, setSkillInput] = useState('');
  const [interestInput, setInterestInput] = useState('');
  const [busyPdf, setBusyPdf] = useState(false);
  const [busyPhoto, setBusyPhoto] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(RESUME_DRAFT_STORAGE_KEY, JSON.stringify(resume));
    } catch {
      // Ignore quota errors
    }
  }, [resume]);

  const skillItems = syncSkillItems(resume);

  const applySkills = (nextItems: ResumeSkillItem[]) => {
    setResume((prev) => ({
      ...prev,
      skillItems: nextItems,
      skills: nextItems.map((s) => s.name),
    }));
  };

  const addSkillTokens = (rawValue: string) => {
    const tokens = rawValue
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (tokens.length === 0) return;
    const existingLower = new Set(skillItems.map((s) => s.name.toLowerCase()));
    const added: ResumeSkillItem[] = [];
    for (const token of tokens) {
      if (!existingLower.has(token.toLowerCase())) {
        existingLower.add(token.toLowerCase());
        added.push({
          id: `sk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: token,
          level: 4,
        });
      }
    }
    if (added.length > 0) {
      applySkills([...skillItems, ...added]);
    }
  };

  const addSkill = () => {
    if (!skillInput.trim()) return;
    addSkillTokens(skillInput);
    setSkillInput('');
  };

  const addInterests = () => {
    const tokens = interestInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (tokens.length === 0) return;
    setResume((prev) => ({
      ...prev,
      interests: Array.from(new Set([...(prev.interests ?? []), ...tokens])),
    }));
    setInterestInput('');
  };

  const handlePhotoUpload = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setBusyPhoto(true);
    try {
      const normalizedUrl = await processResumePhotoFile(file);
      setResume((prev) => ({ ...prev, photoDataUrl: normalizedUrl }));
      setStatusMsg(`Added profile photo (${file.name}).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to process photo.');
    } finally {
      setBusyPhoto(false);
    }
  };

  const handleSelectTemplate = (templateId: ResumeTemplateId) => {
    const meta = RESUME_TEMPLATE_CATALOG.find((t) => t.id === templateId);
    if (!meta) return;
    setResume((prev) => ({
      ...prev,
      template: meta.id,
      accent: meta.defaultAccent,
      photoShape: meta.defaultPhotoShape,
      declaration:
        meta.id === 'biodata-formal' || meta.id === 'sage-modern'
          ? {
              enabled: true,
              text:
                prev.declaration?.text ||
                'I hereby declare that the above information is true to the best of my knowledge and belief.',
              place: prev.declaration?.place ?? '',
              date: prev.declaration?.date ?? '',
              signatureName: prev.declaration?.signatureName || prev.fullName,
            }
          : prev.declaration,
    }));
  };

  const handleDownloadPdf = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setBusyPdf(true);
    try {
      const bytes = await generateResumePdfBytes(resume);
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const blob = new Blob([copy.buffer], { type: 'application/pdf' });
      const fileName = sanitizeFilename(
        `${resume.fullName || 'resume'}-resume.pdf`,
        'resume.pdf',
      );
      downloadBlob(blob, fileName);
      if (detectInAppBrowser().isInApp) {
        setStatusMsg(`Prepared ${fileName}. Use the save or open-in-browser prompt to keep your PDF.`);
      } else {
        setStatusMsg(`Downloaded ${fileName} (ATS-readable PDF).`);
        showToast({
          title: 'Resume PDF downloaded',
          description: `${fileName} saved with selectable ATS text.`,
          variant: 'success',
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate Resume PDF.');
    } finally {
      setBusyPdf(false);
    }
  };

  const handleExportJson = () => {
    const fileName = sanitizeFilename(`${resume.fullName || 'resume'}-backup.json`, 'resume.json');
    const blob = new Blob([JSON.stringify(resume, null, 2)], { type: 'application/json' });
    downloadBlob(blob, fileName);
    setStatusMsg(
      detectInAppBrowser().isInApp
        ? `Prepared ${fileName}. Use the save or open-in-browser prompt.`
        : `Saved JSON resume backup (${fileName}).`,
    );
  };

  const handleImportJson = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const raw = await readFileAsText(file);
      const parsed = JSON.parse(raw) as Partial<ResumeDocumentData>;
      if (!parsed || typeof parsed.fullName !== 'string' || !Array.isArray(parsed.experience)) {
        throw new Error('Selected JSON does not match TuttoTools Resume Builder format.');
      }
      setResume(normalizeResumeDraft(parsed));
      setStatusMsg(`Loaded resume from ${file.name}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid resume JSON file.');
    }
  };

  const activeTemplateMeta =
    RESUME_TEMPLATE_CATALOG.find((t) => t.id === resume.template) ?? RESUME_TEMPLATE_CATALOG[0];

  return (
    <ToolWorkspace
      tool={tool}
      hideResetButton
      onReset={() => setResume(createEmptyResume())}
    >
      <div className="space-y-5">
        {/* Top Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white p-3 shadow-[0_1px_2px_rgba(24,24,27,0.04)] dark:border-slate-800 dark:bg-slate-900/70 dark:shadow-none print:hidden">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setResume((prev) => ({
                  ...createSampleResume(prev.template === 'biodata-formal' ? 'ats-classic' : prev.template),
                  photoDataUrl: prev.photoDataUrl,
                }));
                setStatusMsg('Loaded sample engineering resume.');
              }}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold whitespace-nowrap text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Sparkles className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
              Load Sample
            </button>
            <button
              type="button"
              onClick={() => {
                setResume((prev) => ({
                  ...createSampleResume('biodata-formal'),
                  photoDataUrl: prev.photoDataUrl,
                }));
                setStatusMsg('Loaded Classic Biodata resume example.');
              }}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold whitespace-nowrap text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              Biodata Example
            </button>
            <button
              type="button"
              onClick={() => {
                setResume(createEmptyResume());
                setStatusMsg('Started blank resume.');
              }}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold whitespace-nowrap text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Start Blank
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                void handleImportJson(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold whitespace-nowrap text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
              Import JSON
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold whitespace-nowrap text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              Export JSON
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const res = triggerSafePrint('Download ATS PDF');
                if (res.notice) setStatusMsg(res.notice);
              }}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold whitespace-nowrap text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              Print
            </button>
            <button
              type="button"
              disabled={busyPdf}
              onClick={() => void handleDownloadPdf()}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-blue-600 px-4 text-xs font-semibold whitespace-nowrap text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {busyPdf ? 'Building PDF...' : 'Download ATS PDF'}
            </button>
          </div>
        </div>

        {errorMsg && <DevErrorBanner message={errorMsg} />}
        {statusMsg && <DevSuccessBanner title={statusMsg} />}

        {/* Template Gallery */}
        <section
          aria-label="Resume Templates"
          className="rounded-xl border border-zinc-200 bg-white p-4 shadow-[0_1px_2px_rgba(24,24,27,0.04)] dark:border-slate-800 dark:bg-slate-900/70 dark:shadow-none print:hidden"
        >
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-zinc-900 dark:text-slate-100">
                Choose Resume Template
              </h2>
              <p className="text-xs text-zinc-500 dark:text-slate-400">
                {activeTemplateMeta.name} · {activeTemplateMeta.description}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
            {RESUME_TEMPLATE_CATALOG.map((tpl) => {
              const selected = resume.template === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handleSelectTemplate(tpl.id)}
                  className={`flex min-h-11 flex-col items-start gap-1.5 rounded-lg border p-2 text-left transition-colors ${
                    selected
                      ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-500/20 dark:border-blue-400 dark:bg-blue-950/40'
                      : 'border-zinc-200 bg-[#FAF9F6] hover:border-zinc-300 dark:border-slate-800 dark:bg-slate-950/50 dark:hover:border-slate-700'
                  }`}
                >
                  <TemplateMiniSchematic id={tpl.id} />
                  <div className="w-full min-w-0">
                    <p className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                      {tpl.name}
                    </p>
                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {tpl.tag}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left Column: Photo, Accent & Structured Editor */}
          <div className="min-w-0 space-y-4 lg:col-span-6 print:hidden">
            {/* Profile Photo + Accent & Photo Shape Strip */}
            <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-[0_1px_2px_rgba(24,24,27,0.04)] dark:border-slate-800 dark:bg-slate-900/70 dark:shadow-none">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100 dark:border-slate-700 dark:bg-slate-800">
                    {resume.photoDataUrl ? (
                      <img
                        src={resume.photoDataUrl}
                        alt="Uploaded profile preview"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <User className="h-6 w-6 text-zinc-400" aria-hidden="true" />
                    )}
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-zinc-800 dark:text-slate-200">
                      Profile Photo
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={photoInputRef}
                        type="file"
                        aria-label="Upload Profile Photo"
                        accept="image/png,image/jpeg,image/webp,image/*"
                        className="hidden"
                        onChange={(e) => {
                          void handlePhotoUpload(e.target.files);
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        disabled={busyPhoto}
                        onClick={() => photoInputRef.current?.click()}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold whitespace-nowrap text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                      >
                        <Camera className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                        {busyPhoto
                          ? 'Processing...'
                          : resume.photoDataUrl
                            ? 'Change Photo'
                            : 'Upload Photo'}
                      </button>
                      {resume.photoDataUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setResume((prev) => ({ ...prev, photoDataUrl: undefined }))
                          }
                          className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-rose-200 px-2.5 text-xs font-semibold whitespace-nowrap text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950/40"
                        >
                          <ImageOff className="h-3.5 w-3.5" aria-hidden="true" />
                          Remove Photo
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Photo Shape Selector */}
                <div>
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Photo Frame
                  </span>
                  <div className="mt-1 flex gap-1">
                    {(
                      [
                        { id: 'circle', label: 'Circle' },
                        { id: 'rounded', label: 'Rounded' },
                        { id: 'square', label: 'Square' },
                      ] as Array<{ id: ResumePhotoShape; label: string }>
                    ).map((shape) => (
                      <button
                        key={shape.id}
                        type="button"
                        aria-pressed={(resume.photoShape ?? 'circle') === shape.id}
                        onClick={() => setResume((prev) => ({ ...prev, photoShape: shape.id }))}
                        className={`min-h-11 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap ${
                          (resume.photoShape ?? 'circle') === shape.id
                            ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                            : 'border-zinc-200 text-zinc-600 dark:border-slate-700 dark:text-slate-400'
                        }`}
                      >
                        {shape.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Accent Swatches */}
              <div className="mt-4 border-t border-zinc-100 pt-3 dark:border-slate-800">
                <span className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Accent Color
                </span>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {(Object.keys(ACCENT_PALETTES) as ResumeAccentId[]).map((accentId) => (
                    <button
                      key={accentId}
                      type="button"
                      aria-label={ACCENT_PALETTES[accentId].label}
                      aria-pressed={resume.accent === accentId}
                      onClick={() => setResume((prev) => ({ ...prev, accent: accentId }))}
                      className={`flex min-h-11 min-w-11 flex-1 items-center justify-center rounded-lg border ${
                        resume.accent === accentId
                          ? 'border-blue-600 ring-2 ring-blue-500/25'
                          : 'border-zinc-200 dark:border-slate-700'
                      }`}
                    >
                      <span
                        className={`h-4 w-4 rounded-full ${ACCENT_PALETTES[accentId].badgeClass}`}
                      />
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Section Tabs */}
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-zinc-200 bg-[#EFECE6] p-1.5 sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-900">
              {(
                [
                  { id: 'basics', label: 'Basics' },
                  { id: 'experience', label: `Experience (${resume.experience.length})` },
                  { id: 'education', label: `Education (${resume.education.length})` },
                  { id: 'projects', label: `Projects (${resume.projects.length})` },
                  { id: 'skills', label: `Skills (${skillItems.length})` },
                  { id: 'extras', label: 'Languages & More' },
                ] as Array<{ id: EditorTab; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-11 w-full min-w-0 truncate rounded-lg px-2.5 text-center text-xs font-semibold whitespace-nowrap transition-colors ${
                    activeTab === tab.id
                      ? 'bg-white text-blue-700 shadow-xs ring-1 ring-zinc-200/80 dark:bg-slate-800 dark:text-blue-300 dark:ring-slate-700'
                      : 'text-zinc-600 hover:bg-white/60 hover:text-zinc-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Active Tab Form */}
            <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-[0_1px_2px_rgba(24,24,27,0.04)] sm:p-5 dark:border-slate-800 dark:bg-slate-900/70 dark:shadow-none">
              {activeTab === 'basics' && (
                <div className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label htmlFor="res-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Full Name
                      </label>
                      <input
                        id="res-name"
                        type="text"
                        value={resume.fullName}
                        onChange={(e) => setResume((p) => ({ ...p, fullName: e.target.value }))}
                        className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="res-headline" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Target Role / Headline
                      </label>
                      <input
                        id="res-headline"
                        type="text"
                        value={resume.headline}
                        onChange={(e) => setResume((p) => ({ ...p, headline: e.target.value }))}
                        className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label htmlFor="res-email" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Email
                      </label>
                      <input
                        id="res-email"
                        type="email"
                        value={resume.email}
                        onChange={(e) => setResume((p) => ({ ...p, email: e.target.value }))}
                        className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label htmlFor="res-phone" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Phone
                      </label>
                      <input
                        id="res-phone"
                        type="text"
                        value={resume.phone}
                        onChange={(e) => setResume((p) => ({ ...p, phone: e.target.value }))}
                        className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label htmlFor="res-location" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Location / Address
                      </label>
                      <input
                        id="res-location"
                        type="text"
                        value={resume.location}
                        onChange={(e) => setResume((p) => ({ ...p, location: e.target.value }))}
                        className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label htmlFor="res-website" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        LinkedIn / Portfolio / GitHub
                      </label>
                      <input
                        id="res-website"
                        type="text"
                        value={resume.website}
                        onChange={(e) => setResume((p) => ({ ...p, website: e.target.value }))}
                        className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="res-summary" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Professional Summary / Career Objective
                      </label>
                      <textarea
                        id="res-summary"
                        rows={3}
                        value={resume.summary}
                        onChange={(e) => setResume((p) => ({ ...p, summary: e.target.value }))}
                        className="mt-1 w-full rounded-lg border border-slate-200 p-3 text-xs leading-relaxed dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                  </div>

                  {/* Personal / Biodata Details */}
                  <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
                    <h3 className="mb-2.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                      Biodata & Additional Details (Optional)
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="res-father" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                          Father&apos;s / Guardian Name
                        </label>
                        <input
                          id="res-father"
                          type="text"
                          value={resume.personalDetails?.fatherName ?? ''}
                          onChange={(e) =>
                            setResume((p) => ({
                              ...p,
                              personalDetails: {
                                fatherName: e.target.value,
                                dateOfBirth: p.personalDetails?.dateOfBirth ?? '',
                                availability: p.personalDetails?.availability ?? '',
                                strengths: p.personalDetails?.strengths ?? '',
                              },
                            }))
                          }
                          className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                      </div>
                      <div>
                        <label htmlFor="res-dob" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                          Date of Birth
                        </label>
                        <input
                          id="res-dob"
                          type="text"
                          placeholder="e.g. 12 January 2004"
                          value={resume.personalDetails?.dateOfBirth ?? ''}
                          onChange={(e) =>
                            setResume((p) => ({
                              ...p,
                              personalDetails: {
                                fatherName: p.personalDetails?.fatherName ?? '',
                                dateOfBirth: e.target.value,
                                availability: p.personalDetails?.availability ?? '',
                                strengths: p.personalDetails?.strengths ?? '',
                              },
                            }))
                          }
                          className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                      </div>
                      <div>
                        <label htmlFor="res-avail" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                          Availability / Notice
                        </label>
                        <input
                          id="res-avail"
                          type="text"
                          placeholder="e.g. Immediate"
                          value={resume.personalDetails?.availability ?? ''}
                          onChange={(e) =>
                            setResume((p) => ({
                              ...p,
                              personalDetails: {
                                fatherName: p.personalDetails?.fatherName ?? '',
                                dateOfBirth: p.personalDetails?.dateOfBirth ?? '',
                                availability: e.target.value,
                                strengths: p.personalDetails?.strengths ?? '',
                              },
                            }))
                          }
                          className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                      </div>
                      <div>
                        <label htmlFor="res-strengths" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                          Key Strengths
                        </label>
                        <input
                          id="res-strengths"
                          type="text"
                          placeholder="e.g. Organized, punctual"
                          value={resume.personalDetails?.strengths ?? ''}
                          onChange={(e) =>
                            setResume((p) => ({
                              ...p,
                              personalDetails: {
                                fatherName: p.personalDetails?.fatherName ?? '',
                                dateOfBirth: p.personalDetails?.dateOfBirth ?? '',
                                availability: p.personalDetails?.availability ?? '',
                                strengths: e.target.value,
                              },
                            }))
                          }
                          className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'experience' && (
                <div className="space-y-4">
                  {resume.experience.map((exp, idx) => (
                    <div
                      key={exp.id}
                      className="space-y-2.5 rounded-lg border border-slate-200 p-3 dark:border-slate-800"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                          Role #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setResume((p) => ({
                              ...p,
                              experience: p.experience.filter((item) => item.id !== exp.id),
                            }))
                          }
                          className="inline-flex min-h-11 items-center gap-1 px-2 text-xs text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Remove
                        </button>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          placeholder="Job Title"
                          value={exp.role}
                          onChange={(e) =>
                            setResume((p) => ({
                              ...p,
                              experience: p.experience.map((it) =>
                                it.id === exp.id ? { ...it, role: e.target.value } : it,
                              ),
                            }))
                          }
                          className="min-h-11 rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                        <input
                          type="text"
                          placeholder="Company"
                          value={exp.company}
                          onChange={(e) =>
                            setResume((p) => ({
                              ...p,
                              experience: p.experience.map((it) =>
                                it.id === exp.id ? { ...it, company: e.target.value } : it,
                              ),
                            }))
                          }
                          className="min-h-11 rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                        <input
                          type="text"
                          placeholder="Location"
                          value={exp.location}
                          onChange={(e) =>
                            setResume((p) => ({
                              ...p,
                              experience: p.experience.map((it) =>
                                it.id === exp.id ? { ...it, location: e.target.value } : it,
                              ),
                            }))
                          }
                          className="min-h-11 rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                        <input
                          type="text"
                          placeholder="Period (e.g. 2022 - Present)"
                          value={exp.period}
                          onChange={(e) =>
                            setResume((p) => ({
                              ...p,
                              experience: p.experience.map((it) =>
                                it.id === exp.id ? { ...it, period: e.target.value } : it,
                              ),
                            }))
                          }
                          className="min-h-11 rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                      </div>
                      <textarea
                        rows={3}
                        placeholder="One achievement bullet per line..."
                        value={exp.highlights.join('\n')}
                        onChange={(e) =>
                          setResume((p) => ({
                            ...p,
                            experience: p.experience.map((it) =>
                              it.id === exp.id
                                ? { ...it, highlights: e.target.value.split('\n') }
                                : it,
                            ),
                          }))
                        }
                        className="w-full rounded-lg border border-slate-200 p-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setResume((p) => ({
                        ...p,
                        experience: [
                          ...p.experience,
                          {
                            id: `exp-${Date.now()}`,
                            role: '',
                            company: '',
                            location: '',
                            period: '',
                            highlights: [''],
                          },
                        ],
                      }))
                    }
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 text-xs font-semibold text-blue-700 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add Experience
                  </button>
                </div>
              )}

              {activeTab === 'education' && (
                <div className="space-y-4">
                  {resume.education.map((ed, idx) => (
                    <div
                      key={ed.id}
                      className="space-y-2.5 rounded-lg border border-slate-200 p-3 dark:border-slate-800"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                          Education #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setResume((p) => ({
                              ...p,
                              education: p.education.filter((item) => item.id !== ed.id),
                            }))
                          }
                          className="inline-flex min-h-11 items-center gap-1 px-2 text-xs text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Remove
                        </button>
                      </div>
                      <input
                        type="text"
                        placeholder="Degree / Qualification (e.g. B.Tech or 12th Arts)"
                        value={ed.degree}
                        onChange={(e) =>
                          setResume((p) => ({
                            ...p,
                            education: p.education.map((it) =>
                              it.id === ed.id ? { ...it, degree: e.target.value } : it,
                            ),
                          }))
                        }
                        className="min-h-11 w-full rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                      />
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          placeholder="Board / University / Institution"
                          value={ed.institution}
                          onChange={(e) =>
                            setResume((p) => ({
                              ...p,
                              education: p.education.map((it) =>
                                it.id === ed.id ? { ...it, institution: e.target.value } : it,
                              ),
                            }))
                          }
                          className="min-h-11 rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                        <input
                          type="text"
                          placeholder="Years (e.g. 2018 - 2022)"
                          value={ed.period}
                          onChange={(e) =>
                            setResume((p) => ({
                              ...p,
                              education: p.education.map((it) =>
                                it.id === ed.id ? { ...it, period: e.target.value } : it,
                              ),
                            }))
                          }
                          className="min-h-11 rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                      </div>
                      <input
                        type="text"
                        placeholder="Percentage / GPA / Honors"
                        value={ed.details}
                        onChange={(e) =>
                          setResume((p) => ({
                            ...p,
                            education: p.education.map((it) =>
                              it.id === ed.id ? { ...it, details: e.target.value } : it,
                            ),
                          }))
                        }
                        className="min-h-11 w-full rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setResume((p) => ({
                        ...p,
                        education: [
                          ...p.education,
                          {
                            id: `edu-${Date.now()}`,
                            degree: '',
                            institution: '',
                            period: '',
                            details: '',
                          },
                        ],
                      }))
                    }
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 text-xs font-semibold text-blue-700 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add Education
                  </button>
                </div>
              )}

              {activeTab === 'projects' && (
                <div className="space-y-4">
                  {resume.projects.map((proj, idx) => (
                    <div
                      key={proj.id}
                      className="space-y-2.5 rounded-lg border border-slate-200 p-3 dark:border-slate-800"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                          Project #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setResume((p) => ({
                              ...p,
                              projects: p.projects.filter((item) => item.id !== proj.id),
                            }))
                          }
                          className="inline-flex min-h-11 items-center gap-1 px-2 text-xs text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Remove
                        </button>
                      </div>
                      <input
                        type="text"
                        placeholder="Project Name"
                        value={proj.name}
                        onChange={(e) =>
                          setResume((p) => ({
                            ...p,
                            projects: p.projects.map((it) =>
                              it.id === proj.id ? { ...it, name: e.target.value } : it,
                            ),
                          }))
                        }
                        className="min-h-11 w-full rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                      />
                      <input
                        type="text"
                        placeholder="Tech Stack or URL"
                        value={proj.linkOrStack}
                        onChange={(e) =>
                          setResume((p) => ({
                            ...p,
                            projects: p.projects.map((it) =>
                              it.id === proj.id ? { ...it, linkOrStack: e.target.value } : it,
                            ),
                          }))
                        }
                        className="min-h-11 w-full rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                      />
                      <textarea
                        rows={2}
                        placeholder="Brief impact & outcomes..."
                        value={proj.summary}
                        onChange={(e) =>
                          setResume((p) => ({
                            ...p,
                            projects: p.projects.map((it) =>
                              it.id === proj.id ? { ...it, summary: e.target.value } : it,
                            ),
                          }))
                        }
                        className="w-full rounded-lg border border-slate-200 p-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setResume((p) => ({
                        ...p,
                        projects: [
                          ...p.projects,
                          {
                            id: `proj-${Date.now()}`,
                            name: '',
                            linkOrStack: '',
                            summary: '',
                          },
                        ],
                      }))
                    }
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 text-xs font-semibold text-blue-700 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add Project
                  </button>
                </div>
              )}

              {activeTab === 'skills' && (
                <div className="space-y-4">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Add comma-separated skills (e.g. React, Python, SQL)"
                      value={skillInput}
                      onChange={(e) => setSkillInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addSkill();
                        }
                      }}
                      className="min-h-11 flex-1 rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      onClick={addSkill}
                      className="min-h-11 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Add
                    </button>
                  </div>

                  {/* Quick-Add Suggestions */}
                  <div>
                    <p className="mb-1.5 text-[11px] font-medium text-zinc-500 dark:text-slate-400">
                      Quick add common skills:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_SUGGESTED_SKILLS.filter(
                        (s) => !skillItems.some((item) => item.name.toLowerCase() === s.toLowerCase()),
                      )
                        .slice(0, 8)
                        .map((suggestion) => (
                          <button
                            key={suggestion}
                            type="button"
                            onClick={() => addSkillTokens(suggestion)}
                            className="min-h-9 rounded-lg border border-zinc-200 bg-[#FAF9F6] px-2.5 text-[11px] font-medium text-zinc-700 hover:border-blue-300 hover:bg-blue-50/60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            + {suggestion}
                          </button>
                        ))}
                    </div>
                  </div>

                  {/* Skill List with 1–5 Proficiency Selector */}
                  <div className="space-y-2">
                    {skillItems.map((sk) => (
                      <div
                        key={sk.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/60"
                      >
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                          {sk.name}
                        </span>
                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-1" role="group" aria-label={`${sk.name} level`}>
                            {[1, 2, 3, 4, 5].map((lvl) => (
                              <button
                                key={lvl}
                                type="button"
                                aria-label={`Set ${sk.name} level ${lvl}`}
                                aria-pressed={sk.level === lvl}
                                onClick={() =>
                                  applySkills(
                                    skillItems.map((item) =>
                                      item.id === sk.id ? { ...item, level: lvl } : item,
                                    ),
                                  )
                                }
                                className={`h-7 w-7 rounded text-[11px] font-semibold tabular-nums ${
                                  lvl <= sk.level
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-zinc-200 text-zinc-600 dark:bg-slate-800 dark:text-slate-400'
                                }`}
                              >
                                {lvl}
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            aria-label={`Remove skill ${sk.name}`}
                            onClick={() =>
                              applySkills(skillItems.filter((item) => item.id !== sk.id))
                            }
                            className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'extras' && (
                <div className="space-y-6">
                  {/* Languages Known */}
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Languages Known & Proficiency (%)
                    </h3>
                    {(resume.languages ?? []).map((lang) => (
                      <div
                        key={lang.id}
                        className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 p-2.5 dark:border-slate-800"
                      >
                        <input
                          type="text"
                          placeholder="Language (e.g. English)"
                          value={lang.name}
                          onChange={(e) =>
                            setResume((p) => ({
                              ...p,
                              languages: (p.languages ?? []).map((it) =>
                                it.id === lang.id ? { ...it, name: e.target.value } : it,
                              ),
                            }))
                          }
                          className="min-h-11 min-w-28 flex-1 rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={10}
                            max={100}
                            step={5}
                            aria-label={`${lang.name || 'Language'} proficiency`}
                            value={lang.proficiency}
                            onChange={(e) =>
                              setResume((p) => ({
                                ...p,
                                languages: (p.languages ?? []).map((it) =>
                                  it.id === lang.id
                                    ? { ...it, proficiency: Number(e.target.value) }
                                    : it,
                                ),
                              }))
                            }
                            className="w-24 accent-blue-600"
                          />
                          <span className="w-10 text-right text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                            {lang.proficiency}%
                          </span>
                          <button
                            type="button"
                            aria-label={`Remove language ${lang.name || lang.id}`}
                            onClick={() =>
                              setResume((p) => ({
                                ...p,
                                languages: (p.languages ?? []).filter((it) => it.id !== lang.id),
                              }))
                            }
                            className="min-h-11 px-2 text-xs text-rose-600"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setResume((p) => ({
                          ...p,
                          languages: [
                            ...(p.languages ?? []),
                            { id: `lang-${Date.now()}`, name: '', proficiency: 85 },
                          ],
                        }))
                      }
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 text-xs font-semibold text-blue-700 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Add Language
                    </button>
                  </div>

                  {/* Interests */}
                  <div className="space-y-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Interests & Hobbies
                    </h3>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Add interests (e.g. Travelling, Photography)"
                        value={interestInput}
                        onChange={(e) => setInterestInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addInterests();
                          }
                        }}
                        className="min-h-11 flex-1 rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                      />
                      <button
                        type="button"
                        onClick={addInterests}
                        className="min-h-11 rounded-lg bg-slate-800 px-4 text-xs font-semibold text-white hover:bg-slate-700 dark:bg-slate-700"
                      >
                        Add
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {(resume.interests ?? []).map((interest) => (
                        <span
                          key={interest}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        >
                          {interest}
                          <button
                            type="button"
                            aria-label={`Remove interest ${interest}`}
                            onClick={() =>
                              setResume((p) => ({
                                ...p,
                                interests: (p.interests ?? []).filter((i) => i !== interest),
                              }))
                            }
                            className="text-slate-400 hover:text-rose-600"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* References */}
                  <div className="space-y-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      References
                    </h3>
                    {(resume.references ?? []).map((refItem) => (
                      <div
                        key={refItem.id}
                        className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800"
                      >
                        <div className="grid gap-2 sm:grid-cols-2">
                          <input
                            type="text"
                            placeholder="Reference Name"
                            value={refItem.name}
                            onChange={(e) =>
                              setResume((p) => ({
                                ...p,
                                references: (p.references ?? []).map((it) =>
                                  it.id === refItem.id ? { ...it, name: e.target.value } : it,
                                ),
                              }))
                            }
                            className="min-h-11 rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                          />
                          <input
                            type="text"
                            placeholder="Title / Company"
                            value={refItem.title}
                            onChange={(e) =>
                              setResume((p) => ({
                                ...p,
                                references: (p.references ?? []).map((it) =>
                                  it.id === refItem.id ? { ...it, title: e.target.value } : it,
                                ),
                              }))
                            }
                            className="min-h-11 rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                          />
                          <input
                            type="text"
                            placeholder="Phone"
                            value={refItem.phone}
                            onChange={(e) =>
                              setResume((p) => ({
                                ...p,
                                references: (p.references ?? []).map((it) =>
                                  it.id === refItem.id ? { ...it, phone: e.target.value } : it,
                                ),
                              }))
                            }
                            className="min-h-11 rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                          />
                          <input
                            type="text"
                            placeholder="Email"
                            value={refItem.email}
                            onChange={(e) =>
                              setResume((p) => ({
                                ...p,
                                references: (p.references ?? []).map((it) =>
                                  it.id === refItem.id ? { ...it, email: e.target.value } : it,
                                ),
                              }))
                            }
                            className="min-h-11 rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setResume((p) => ({
                              ...p,
                              references: (p.references ?? []).filter((it) => it.id !== refItem.id),
                            }))
                          }
                          className="min-h-11 text-xs font-medium text-rose-600"
                        >
                          Remove Reference
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setResume((p) => ({
                          ...p,
                          references: [
                            ...(p.references ?? []),
                            { id: `ref-${Date.now()}`, name: '', title: '', phone: '', email: '' },
                          ],
                        }))
                      }
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 text-xs font-semibold text-blue-700 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Add Reference
                    </button>
                  </div>

                  {/* Declaration Footer */}
                  <div className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={Boolean(resume.declaration?.enabled)}
                        onChange={(e) =>
                          setResume((p) => ({
                            ...p,
                            declaration: {
                              enabled: e.target.checked,
                              text:
                                p.declaration?.text ??
                                'I hereby declare that the above information is true to the best of my knowledge and belief.',
                              place: p.declaration?.place ?? '',
                              date: p.declaration?.date ?? '',
                              signatureName: p.declaration?.signatureName ?? p.fullName,
                            },
                          }))
                        }
                        className="h-4 w-4 rounded accent-blue-600"
                      />
                      Include Declaration & Signature Footer
                    </label>
                    {resume.declaration?.enabled && (
                      <div className="grid gap-2 sm:grid-cols-3">
                        <textarea
                          rows={2}
                          value={resume.declaration.text}
                          onChange={(e) =>
                            setResume((p) => ({
                              ...p,
                              declaration: { ...p.declaration!, text: e.target.value },
                            }))
                          }
                          className="sm:col-span-3 rounded-lg border border-slate-200 p-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                        <input
                          type="text"
                          placeholder="Place"
                          value={resume.declaration.place}
                          onChange={(e) =>
                            setResume((p) => ({
                              ...p,
                              declaration: { ...p.declaration!, place: e.target.value },
                            }))
                          }
                          className="min-h-11 rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                        <input
                          type="text"
                          placeholder="Date"
                          value={resume.declaration.date}
                          onChange={(e) =>
                            setResume((p) => ({
                              ...p,
                              declaration: { ...p.declaration!, date: e.target.value },
                            }))
                          }
                          className="min-h-11 rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                        <input
                          type="text"
                          placeholder="Signature Name"
                          value={resume.declaration.signatureName}
                          onChange={(e) =>
                            setResume((p) => ({
                              ...p,
                              declaration: { ...p.declaration!, signatureName: e.target.value },
                            }))
                          }
                          className="min-h-11 rounded-lg border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Live Paper Resume Preview */}
          <div className="min-w-0 lg:col-span-6">
            <div className="lg:sticky lg:top-20">
              <ResumePreviewPaper resume={resume} />
            </div>
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
}
