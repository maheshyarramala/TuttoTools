import {
  Download,
  FileUp,
  Plus,
  Printer,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DevErrorBanner, DevSuccessBanner } from '../../components/developer/DevCodePanel';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { useToast } from '../../hooks/useToast';
import {
  ACCENT_PALETTES,
  createEmptyResume,
  createSampleResume,
  generateResumePdfBytes,
  RESUME_DRAFT_STORAGE_KEY,
  type ResumeAccentId,
  type ResumeDocumentData,
  type ResumeTemplateId,
} from '../../services/business/resumeBuilderService';
import { downloadBlob, readFileAsText, sanitizeFilename } from '../../services/fileService';
import type { ToolWorkspaceProps } from '../../types/tool';

type EditorTab = 'basics' | 'experience' | 'education' | 'projects' | 'skills';

function loadSavedDraft(): ResumeDocumentData {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(RESUME_DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ResumeDocumentData>;
        if (parsed && typeof parsed.fullName === 'string' && Array.isArray(parsed.experience)) {
          return {
            ...createEmptyResume(),
            ...parsed,
          };
        }
      }
    }
  } catch {
    // Ignore invalid storage
  }
  return createSampleResume();
}

export default function ResumeBuilderTool({ tool }: ToolWorkspaceProps) {
  const { showToast } = useToast();
  const [resume, setResume] = useState<ResumeDocumentData>(() => loadSavedDraft());
  const [activeTab, setActiveTab] = useState<EditorTab>('basics');
  const [skillInput, setSkillInput] = useState('');
  const [busyPdf, setBusyPdf] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(RESUME_DRAFT_STORAGE_KEY, JSON.stringify(resume));
    } catch {
      // Ignore quota errors
    }
  }, [resume]);

  const palette = ACCENT_PALETTES[resume.accent] ?? ACCENT_PALETTES.indigo;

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
      setStatusMsg(`Downloaded ${fileName} (ATS-readable PDF).`);
      showToast({
        title: 'Resume PDF downloaded',
        description: `${fileName} saved with selectable ATS text.`,
        variant: 'success',
      });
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
    setStatusMsg(`Saved JSON resume backup (${fileName}).`);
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
      setResume({ ...createEmptyResume(), ...parsed });
      setStatusMsg(`Loaded resume from ${file.name}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid resume JSON file.');
    }
  };

  const addSkill = () => {
    const tokens = skillInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (tokens.length === 0) return;
    setResume((prev) => ({
      ...prev,
      skills: Array.from(new Set([...prev.skills, ...tokens])),
    }));
    setSkillInput('');
  };

  return (
    <ToolWorkspace
      tool={tool}
      hideResetButton
      onReset={() => setResume(createEmptyResume())}
    >
      <div className="space-y-5">
        {/* Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setResume(createSampleResume());
                setStatusMsg('Loaded sample engineering resume.');
              }}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Sparkles className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
              Load Sample
            </button>
            <button
              type="button"
              onClick={() => {
                setResume(createEmptyResume());
                setStatusMsg('Started blank resume.');
              }}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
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
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
              Import JSON
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              Export JSON
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              Print
            </button>
            <button
              type="button"
              disabled={busyPdf}
              onClick={() => void handleDownloadPdf()}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {busyPdf ? 'Building PDF...' : 'Download ATS PDF'}
            </button>
          </div>
        </div>

        {errorMsg && <DevErrorBanner message={errorMsg} />}
        {statusMsg && <DevSuccessBanner title={statusMsg} />}

        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left Column: Structured Editor */}
          <div className="space-y-4 lg:col-span-6 print:hidden">
            {/* Template & Accent Picker */}
            <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="resume-template-select"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Template Style
                  </label>
                  <select
                    id="resume-template-select"
                    value={resume.template}
                    onChange={(e) =>
                      setResume((prev) => ({
                        ...prev,
                        template: e.target.value as ResumeTemplateId,
                      }))
                    }
                    className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="ats-classic">ATS Classic Clean</option>
                    <option value="modern-accent">Modern Accent Header</option>
                    <option value="compact-tech">Compact Technical</option>
                  </select>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Accent Color
                  </span>
                  <div className="mt-1 flex gap-2">
                    {(Object.keys(ACCENT_PALETTES) as ResumeAccentId[]).map((accentId) => (
                      <button
                        key={accentId}
                        type="button"
                        aria-label={ACCENT_PALETTES[accentId].label}
                        aria-pressed={resume.accent === accentId}
                        onClick={() => setResume((prev) => ({ ...prev, accent: accentId }))}
                        className={`flex min-h-11 flex-1 items-center justify-center rounded-lg border ${
                          resume.accent === accentId
                            ? 'border-indigo-600 ring-2 ring-indigo-500/30'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <span
                          className={`h-4 w-4 rounded-full ${ACCENT_PALETTES[accentId].badgeClass}`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* Section Tabs */}
            <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-100/70 p-1.5 dark:border-slate-800 dark:bg-slate-900">
              {(
                [
                  { id: 'basics', label: 'Basics' },
                  { id: 'experience', label: `Experience (${resume.experience.length})` },
                  { id: 'education', label: `Education (${resume.education.length})` },
                  { id: 'projects', label: `Projects (${resume.projects.length})` },
                  { id: 'skills', label: `Skills (${resume.skills.length})` },
                ] as Array<{ id: EditorTab; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-11 flex-1 rounded-lg px-2.5 text-xs font-semibold whitespace-nowrap ${
                    activeTab === tab.id
                      ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-800 dark:text-indigo-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Active Tab Form */}
            <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/70">
              {activeTab === 'basics' && (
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
                      Location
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
                      Professional Summary
                    </label>
                    <textarea
                      id="res-summary"
                      rows={4}
                      value={resume.summary}
                      onChange={(e) => setResume((p) => ({ ...p, summary: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-200 p-3 text-xs leading-relaxed dark:border-slate-700 dark:bg-slate-950"
                    />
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
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 text-xs font-semibold text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-300"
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
                        placeholder="Degree / Program"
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
                          placeholder="Institution"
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
                        placeholder="Honors / GPA / Notes"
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
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 text-xs font-semibold text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-300"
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
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 text-xs font-semibold text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-300"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add Project
                  </button>
                </div>
              )}

              {activeTab === 'skills' && (
                <div className="space-y-3">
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
                      className="min-h-11 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      Add
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {resume.skills.map((skill) => (
                      <span
                        key={skill}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      >
                        {skill}
                        <button
                          type="button"
                          aria-label={`Remove skill ${skill}`}
                          onClick={() =>
                            setResume((p) => ({
                              ...p,
                              skills: p.skills.filter((s) => s !== skill),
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
              )}
            </section>
          </div>

          {/* Right Column: Live Paper Resume Preview */}
          <div className="lg:col-span-6">
            <article
              aria-label="Live Resume Preview"
              className="rounded-xl border border-slate-200 bg-white p-6 text-slate-900 shadow-sm sm:p-8 print:border-0 print:p-0 print:shadow-none"
            >
              <header
                className="pb-4"
                style={{
                  borderBottom: `2px solid ${
                    resume.template === 'modern-accent' ? palette.hex : '#E2E8F0'
                  }`,
                }}
              >
                <h2
                  className="text-2xl font-bold tracking-tight"
                  style={{ color: resume.template === 'modern-accent' ? palette.hex : '#0F172A' }}
                >
                  {resume.fullName || 'Your Name'}
                </h2>
                {resume.headline && (
                  <p className="mt-0.5 text-sm font-semibold text-slate-600">{resume.headline}</p>
                )}
                <p className="mt-2 text-xs text-slate-500">
                  {[resume.email, resume.phone, resume.location, resume.website]
                    .map((s) => s.trim())
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </header>

              {resume.summary.trim() && (
                <section className="mt-4">
                  <h3
                    className="border-b border-slate-200 pb-1 text-[11px] font-bold tracking-wider uppercase"
                    style={{ color: palette.hex }}
                  >
                    Professional Summary
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-700">{resume.summary}</p>
                </section>
              )}

              {resume.skills.length > 0 && (
                <section className="mt-4">
                  <h3
                    className="border-b border-slate-200 pb-1 text-[11px] font-bold tracking-wider uppercase"
                    style={{ color: palette.hex }}
                  >
                    Core Skills
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-700">
                    {resume.skills.join(' · ')}
                  </p>
                </section>
              )}

              {resume.experience.some((e) => e.role.trim() || e.company.trim()) && (
                <section className="mt-4 space-y-3">
                  <h3
                    className="border-b border-slate-200 pb-1 text-[11px] font-bold tracking-wider uppercase"
                    style={{ color: palette.hex }}
                  >
                    Experience
                  </h3>
                  {resume.experience
                    .filter((e) => e.role.trim() || e.company.trim())
                    .map((exp) => (
                      <div key={exp.id}>
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="text-xs font-bold text-slate-900">
                            {[exp.role, exp.company].filter(Boolean).join(' — ')}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {[exp.location, exp.period].filter(Boolean).join(' · ')}
                          </p>
                        </div>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-slate-700">
                          {exp.highlights
                            .map((h) => h.trim())
                            .filter(Boolean)
                            .map((bullet, bIdx) => (
                              <li key={`${exp.id}-b-${bIdx}`}>{bullet}</li>
                            ))}
                        </ul>
                      </div>
                    ))}
                </section>
              )}

              {resume.projects.some((p) => p.name.trim() || p.summary.trim()) && (
                <section className="mt-4 space-y-2">
                  <h3
                    className="border-b border-slate-200 pb-1 text-[11px] font-bold tracking-wider uppercase"
                    style={{ color: palette.hex }}
                  >
                    Selected Projects
                  </h3>
                  {resume.projects
                    .filter((p) => p.name.trim() || p.summary.trim())
                    .map((proj) => (
                      <div key={proj.id}>
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="text-xs font-bold text-slate-900">{proj.name}</p>
                          {proj.linkOrStack && (
                            <p className="text-[11px] text-slate-500">{proj.linkOrStack}</p>
                          )}
                        </div>
                        {proj.summary && (
                          <p className="mt-0.5 text-xs text-slate-700">{proj.summary}</p>
                        )}
                      </div>
                    ))}
                </section>
              )}

              {resume.education.some((e) => e.degree.trim() || e.institution.trim()) && (
                <section className="mt-4 space-y-2">
                  <h3
                    className="border-b border-slate-200 pb-1 text-[11px] font-bold tracking-wider uppercase"
                    style={{ color: palette.hex }}
                  >
                    Education
                  </h3>
                  {resume.education
                    .filter((e) => e.degree.trim() || e.institution.trim())
                    .map((ed) => (
                      <div key={ed.id}>
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="text-xs font-bold text-slate-900">{ed.degree}</p>
                          <p className="text-[11px] text-slate-500">{ed.period}</p>
                        </div>
                        <p className="text-xs text-slate-600">
                          {[ed.institution, ed.details].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                    ))}
                </section>
              )}
            </article>
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
}
