import { useMemo, useState, type ReactNode } from 'react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { downloadBlob } from '../../services/fileService';
import {
  calculateReportCard,
  createLessonPlan,
  createSeatingPlan,
  findTimetableConflicts,
  parseStudentCsv,
  pickRandomStudents,
  sumQuestionMarks,
  type PaperSection,
  type QuestionKind,
  type Seat,
  type StudentRecord,
  type TimetableSlot,
} from '../../services/education/teacherToolsService';
import type { ToolDefinition } from '../../types/tool';

const fieldClass =
  'w-full min-h-11 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white';
const btnPrimary =
  'inline-flex min-h-11 items-center justify-center rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50';
const btnSecondary =
  'inline-flex min-h-11 items-center justify-center rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-800 transition-colors hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800';
const btnDanger =
  'inline-flex min-h-11 items-center justify-center rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50 dark:border-red-900/60 dark:bg-slate-900 dark:text-red-400 dark:hover:bg-red-950/40';

const saveLocal = (key: string, value: unknown): boolean => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
};

const readLocal = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function downloadJson(name: string, value: unknown): void {
  const blob = new Blob([typeof value === 'string' ? value : JSON.stringify(value, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  downloadBlob(blob, name);
}

function printDocumentViaIframe(
  title: string,
  safeBodyHtml: string,
  onUnavailable: (message: string) => void,
): void {
  const safeTitle = escapeHtml(title);
  const html =
    '<!doctype html><html><head><meta charset="utf-8"><title>' +
    safeTitle +
    '</title><style>body{font:14px/1.55 Arial,sans-serif;padding:32px;color:#111}h1,h2{text-align:center;margin:0 0 8px}h3{margin:18px 0 8px}p{margin:6px 0}ul,ol{margin:4px 0 10px 20px}table{width:100%;border-collapse:collapse;margin:16px 0}td,th{border:1px solid #999;padding:8px;text-align:left}@media print{button{display:none}}</style></head><body>' +
    safeBodyHtml +
    '</body></html>';

  const existing = document.getElementById('tuttotools-teacher-print-frame');
  if (existing) existing.remove();

  const iframe = document.createElement('iframe');
  iframe.id = 'tuttotools-teacher-print-frame';
  iframe.title = 'Print document preview';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';

  let cleanedUp = false;
  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    iframe.remove();
  };

  iframe.onload = () => {
    try {
      const win = iframe.contentWindow;
      if (!win) {
        cleanup();
        onUnavailable('Print frame is unavailable in this browser view. Use JSON export instead.');
        return;
      }
      win.addEventListener('afterprint', cleanup, { once: true });
      win.focus();
      win.print();
      window.setTimeout(cleanup, 15000);
    } catch {
      cleanup();
      onUnavailable('Printing is blocked in this browser view. Use JSON export instead.');
    }
  };

  iframe.srcdoc = html;
  document.body.appendChild(iframe);
}

const uid = () => Math.random().toString(36).slice(2, 10);

function LabeledField({
  label,
  children,
  className = '',
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block space-y-1 text-xs font-semibold text-zinc-700 dark:text-slate-300 ${className}`}>
      <span>{label}</span>
      {children}
    </label>
  );
}

export default function TeacherClassroomTool({ tool }: { tool: ToolDefinition }) {
  const slug = tool.slug;

  // Question Paper Generator state
  const [sections, setSections] = useState<PaperSection[]>(() =>
    readLocal('tuttotools_edu_paper_v1', [
      {
        id: 's1',
        title: 'Section A',
        questions: [
          {
            id: 'q1',
            text: '',
            kind: 'mcq',
            options: ['', '', '', ''],
            answer: '',
            marks: 1,
            topic: '',
            difficulty: 'easy',
          },
        ],
      },
    ]),
  );
  const [maximum, setMaximum] = useState('1');
  const [school, setSchool] = useState('');
  const [exam, setExam] = useState('');
  const [duration, setDuration] = useState('60');

  // Report Card Generator state
  const [students, setStudents] = useState<StudentRecord[]>(() =>
    readLocal('tuttotools_edu_reports_v1', []),
  );
  const [studentName, setStudentName] = useState('');
  const [roll, setRoll] = useState('');
  const [reportClassName, setReportClassName] = useState('Class 8');
  const [subjectName, setSubjectName] = useState('Mathematics');
  const [marks, setMarks] = useState('');
  const [maxMarks, setMaxMarks] = useState('100');
  const [passMarks, setPassMarks] = useState('35');
  const [editingStudentIndex, setEditingStudentIndex] = useState<number | null>(null);
  const [extraSubject, setExtraSubject] = useState('Science');
  const [extraMarks, setExtraMarks] = useState('');
  const [extraMaxMarks, setExtraMaxMarks] = useState('100');
  const [extraPassMarks, setExtraPassMarks] = useState('35');

  // Seating & Random Picker state
  const [names, setNames] = useState('Aarav\nDiya\nIshaan\nMeera');
  const [rows, setRows] = useState('4');
  const [cols, setCols] = useState('4');
  const [seats, setSeats] = useState<Seat[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [pickCount, setPickCount] = useState('1');

  // Lesson Plan Generator state
  const [topic, setTopic] = useState('');
  const [subject, setSubject] = useState('Science');
  const [lessonClassName, setLessonClassName] = useState('Class 8');
  const [lessonDuration, setLessonDuration] = useState('40');
  const [objectives, setObjectives] = useState('');
  const [materials, setMaterials] = useState('');
  const [activities, setActivities] = useState('');
  const [assessment, setAssessment] = useState('');
  const [homework, setHomework] = useState('');

  // Class Timetable Maker state
  const [days, setDays] = useState('Monday,Tuesday,Wednesday,Thursday,Friday');
  const [periodCount, setPeriodCount] = useState('6');
  const [slots, setSlots] = useState<TimetableSlot[]>(() =>
    readLocal('tuttotools_edu_timetable_v1', []),
  );
  const [day, setDay] = useState('Monday');
  const [period, setPeriod] = useState('1');
  const [slotSubject, setSlotSubject] = useState('');
  const [teacher, setTeacher] = useState('');
  const [room, setRoom] = useState('');

  const [notice, setNotice] = useState('');

  const classNames = useMemo(
    () =>
      names
        .split(/\r?\n|,/)
        .map((x) => x.trim())
        .filter(Boolean),
    [names],
  );

  const dayList = useMemo(
    () =>
      days
        .split(',')
        .map((d) => d.trim())
        .filter(Boolean),
    [days],
  );

  const maxPeriods = useMemo(() => {
    const parsed = Math.floor(Number(periodCount));
    return Number.isFinite(parsed) && parsed >= 1 ? Math.min(12, parsed) : 6;
  }, [periodCount]);

  const conflicts = useMemo(() => findTimetableConflicts(slots), [slots]);

  const conflictSlotKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const c of conflicts) {
      keys.add(`${c.day.trim().toLowerCase()}|${c.period}`);
    }
    return keys;
  }, [conflicts]);

  const lessonPreview = useMemo(() => {
    if (!topic.trim() || !subject.trim()) return null;
    const dur = Number(lessonDuration);
    if (!Number.isFinite(dur) || dur < 1) return null;
    try {
      return createLessonPlan({
        topic,
        subject,
        className: lessonClassName,
        duration: dur,
        objectives,
        materials,
        activities,
        assessment,
        homework,
      });
    } catch {
      return null;
    }
  }, [
    topic,
    subject,
    lessonClassName,
    lessonDuration,
    objectives,
    materials,
    activities,
    assessment,
    homework,
  ]);

  const save = (key: string, value: unknown) => {
    setNotice(
      saveLocal(key, value)
        ? 'Saved on this device.'
        : 'Could not save. Browser storage may be full or disabled.',
    );
  };

  const importCsv = async (file?: File) => {
    if (!file) return;
    try {
      const parsed = parseStudentCsv(await file.text());
      const next = [...students, ...parsed];
      setStudents(next);
      saveLocal('tuttotools_edu_reports_v1', next);
      setNotice(
        `Imported ${parsed.length} student record(s). Use "Edit Subjects" on each student to enter marks before printing.`,
      );
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'CSV import failed.');
    }
  };

  const addSection = () =>
    setSections((s) => [...s, { id: uid(), title: `Section ${String.fromCharCode(65 + s.length)}`, questions: [] }]);

  const addStudent = () => {
    if (!studentName.trim() || !roll.trim()) {
      setNotice('Enter student name and roll number.');
      return;
    }
    const parsedMarks = Number(marks);
    const parsedMax = Number(maxMarks);
    const parsedPass = Number(passMarks);
    if (
      marks.trim() === '' ||
      !Number.isFinite(parsedMarks) ||
      !Number.isFinite(parsedMax) ||
      parsedMax <= 0
    ) {
      setNotice('Enter valid marks and maximum marks for the subject.');
      return;
    }
    const next: StudentRecord[] = [
      ...students,
      {
        name: studentName.trim(),
        roll: roll.trim(),
        className: reportClassName.trim(),
        section: '',
        subjects: [
          {
            name: subjectName.trim() || 'Subject',
            max: parsedMax,
            marks: parsedMarks,
            pass: Number.isFinite(parsedPass) ? parsedPass : 0,
          },
        ],
        attendance: 0,
        remarks: '',
      },
    ];
    setStudents(next);
    save('tuttotools_edu_reports_v1', next);
    setStudentName('');
    setRoll('');
    setMarks('');
  };

  const addSubjectToStudent = (studentIndex: number) => {
    const parsedMarks = Number(extraMarks);
    const parsedMax = Number(extraMaxMarks);
    const parsedPass = Number(extraPassMarks);
    if (
      !extraSubject.trim() ||
      extraMarks.trim() === '' ||
      !Number.isFinite(parsedMarks) ||
      !Number.isFinite(parsedMax) ||
      parsedMax <= 0
    ) {
      setNotice('Enter a valid subject name, marks obtained, and maximum marks.');
      return;
    }
    const next = students.map((st, idx) =>
      idx === studentIndex
        ? {
            ...st,
            subjects: [
              ...st.subjects,
              {
                name: extraSubject.trim(),
                marks: parsedMarks,
                max: parsedMax,
                pass: Number.isFinite(parsedPass) ? parsedPass : 0,
              },
            ],
          }
        : st,
    );
    setStudents(next);
    save('tuttotools_edu_reports_v1', next);
    setExtraMarks('');
  };

  const heading = (
    <div className="space-y-1">
      <h2 className="text-lg font-bold text-zinc-900 dark:text-white">{tool.name}</h2>
      <p className="text-sm text-zinc-500 dark:text-slate-400">
        Private, browser-based workspace. Your records stay on this device.
      </p>
    </div>
  );

  let content: ReactNode;

  if (slug === 'question-paper-generator') {
    content = (
      <div className="space-y-4">
        {heading}
        <div className="grid gap-3 sm:grid-cols-2">
          <LabeledField label="School / Institution">
            <input
              className={fieldClass}
              placeholder="School / institution"
              value={school}
              onChange={(e) => setSchool(e.target.value)}
            />
          </LabeledField>
          <LabeledField label="Exam Title">
            <input
              className={fieldClass}
              placeholder="Exam title"
              value={exam}
              onChange={(e) => setExam(e.target.value)}
            />
          </LabeledField>
          <LabeledField label="Duration (minutes)">
            <input
              className={fieldClass}
              placeholder="Duration (minutes)"
              type="number"
              min="1"
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
            />
          </LabeledField>
          <LabeledField label="Maximum Marks">
            <input
              className={fieldClass}
              placeholder="Maximum marks"
              type="number"
              min="1"
              value={maximum}
              onChange={(e) => setMaximum(e.target.value)}
            />
          </LabeledField>
        </div>

        {sections.map((s, si) => (
          <section
            className="space-y-3 rounded-2xl border border-zinc-200 p-4 dark:border-slate-700"
            key={s.id}
          >
            <div className="flex flex-wrap items-end gap-2">
              <LabeledField label={`Section #${si + 1} Title`} className="flex-1 min-w-48">
                <input
                  className={fieldClass}
                  value={s.title}
                  onChange={(e) =>
                    setSections((old) =>
                      old.map((v, i) => (i === si ? { ...v, title: e.target.value } : v)),
                    )
                  }
                />
              </LabeledField>
              {sections.length > 1 && (
                <button
                  type="button"
                  className={btnDanger}
                  onClick={() => setSections((old) => old.filter((_, i) => i !== si))}
                >
                  Remove Section
                </button>
              )}
            </div>

            {s.questions.map((q, qi) => (
              <div
                className="space-y-2 rounded-xl border border-zinc-100 bg-zinc-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50"
                key={q.id}
              >
                <div className="grid gap-2 sm:grid-cols-2">
                  <LabeledField label={`Question #${qi + 1} Text`} className="sm:col-span-2">
                    <input
                      className={fieldClass}
                      placeholder="Question text"
                      value={q.text}
                      onChange={(e) =>
                        setSections((old) =>
                          old.map((v, i) =>
                            i === si
                              ? {
                                  ...v,
                                  questions: v.questions.map((x, j) =>
                                    j === qi ? { ...x, text: e.target.value } : x,
                                  ),
                                }
                              : v,
                          ),
                        )
                      }
                    />
                  </LabeledField>
                  <LabeledField label="Question Type">
                    <select
                      className={fieldClass}
                      value={q.kind}
                      onChange={(e) => {
                        const nextKind = e.target.value as QuestionKind;
                        setSections((old) =>
                          old.map((v, i) =>
                            i === si
                              ? {
                                  ...v,
                                  questions: v.questions.map((x, j) =>
                                    j === qi
                                      ? {
                                          ...x,
                                          kind: nextKind,
                                          options:
                                            (nextKind === 'mcq' ||
                                              nextKind === 'multiple-select') &&
                                            x.options.length === 0
                                              ? ['', '', '', '']
                                              : x.options,
                                        }
                                      : x,
                                  ),
                                }
                              : v,
                          ),
                        );
                      }}
                    >
                      <option value="mcq">MCQ</option>
                      <option value="multiple-select">Multiple select</option>
                      <option value="true-false">True / False</option>
                      <option value="fill-blank">Fill blank</option>
                      <option value="short">Short answer</option>
                      <option value="long">Long answer</option>
                    </select>
                  </LabeledField>
                  <LabeledField label="Marks">
                    <input
                      className={fieldClass}
                      type="number"
                      min="1"
                      value={q.marks}
                      onChange={(e) =>
                        setSections((old) =>
                          old.map((v, i) =>
                            i === si
                              ? {
                                  ...v,
                                  questions: v.questions.map((x, j) =>
                                    j === qi ? { ...x, marks: Number(e.target.value) } : x,
                                  ),
                                }
                              : v,
                          ),
                        )
                      }
                    />
                  </LabeledField>
                  <LabeledField label="Teacher Answer Key (Private)" className="sm:col-span-2">
                    <input
                      className={fieldClass}
                      placeholder="Teacher answer key (private)"
                      value={q.answer}
                      onChange={(e) =>
                        setSections((old) =>
                          old.map((v, i) =>
                            i === si
                              ? {
                                  ...v,
                                  questions: v.questions.map((x, j) =>
                                    j === qi ? { ...x, answer: e.target.value } : x,
                                  ),
                                }
                              : v,
                          ),
                        )
                      }
                    />
                  </LabeledField>
                </div>

                {(q.kind === 'mcq' || q.kind === 'multiple-select') && (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-600 dark:text-slate-400">
                        Answer Choices
                      </span>
                      <button
                        type="button"
                        className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                        onClick={() =>
                          setSections((old) =>
                            old.map((v, i) =>
                              i === si
                                ? {
                                    ...v,
                                    questions: v.questions.map((x, j) =>
                                      j === qi ? { ...x, options: [...x.options, ''] } : x,
                                    ),
                                  }
                                : v,
                            ),
                          )
                        }
                      >
                        + Add Option
                      </button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {q.options.map((opt, oi) => (
                        <LabeledField key={oi} label={`Option ${String.fromCharCode(65 + oi)}`}>
                          <input
                            className={fieldClass}
                            placeholder={`Choice ${String.fromCharCode(65 + oi)}`}
                            value={opt}
                            onChange={(e) =>
                              setSections((old) =>
                                old.map((v, i) =>
                                  i === si
                                    ? {
                                        ...v,
                                        questions: v.questions.map((x, j) =>
                                          j === qi
                                            ? {
                                                ...x,
                                                options: x.options.map((ov, ok) =>
                                                  ok === oi ? e.target.value : ov,
                                                ),
                                              }
                                            : x,
                                        ),
                                      }
                                    : v,
                                ),
                              )
                            }
                          />
                        </LabeledField>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    className={btnDanger}
                    onClick={() =>
                      setSections((old) =>
                        old.map((v, i) =>
                          i === si
                            ? { ...v, questions: v.questions.filter((_, j) => j !== qi) }
                            : v,
                        ),
                      )
                    }
                  >
                    Remove Question
                  </button>
                </div>
              </div>
            ))}

            <button
              type="button"
              className={btnPrimary}
              onClick={() =>
                setSections((old) =>
                  old.map((v, i) =>
                    i === si
                      ? {
                          ...v,
                          questions: [
                            ...v.questions,
                            {
                              id: uid(),
                              text: '',
                              kind: 'short',
                              options: ['', '', '', ''],
                              answer: '',
                              marks: 1,
                              topic: '',
                              difficulty: 'medium',
                            },
                          ],
                        }
                      : v,
                  ),
                )
              }
            >
              Add question
            </button>
          </section>
        ))}

        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnSecondary} onClick={addSection}>
            Add section
          </button>
          <button
            type="button"
            className={btnPrimary}
            onClick={() => save('tuttotools_edu_paper_v1', sections)}
          >
            Save draft
          </button>
          <button
            type="button"
            className={btnPrimary}
            onClick={() => {
              const paperHtml =
                `<h1>${escapeHtml(school || 'Examination Paper')}</h1>` +
                `<h2>${escapeHtml(exam || 'Question Paper')}</h2>` +
                `<p>Duration: ${escapeHtml(duration)} minutes | Maximum marks: ${escapeHtml(maximum)}</p>` +
                sections
                  .map(
                    (s) =>
                      `<h3>${escapeHtml(s.title)}</h3>` +
                      s.questions
                        .map((q, i) => {
                          const opts =
                            q.kind === 'mcq' || q.kind === 'multiple-select'
                              ? q.options.filter((o) => o.trim())
                              : [];
                          const optsHtml = opts.length
                            ? '<ul>' +
                              opts
                                .map(
                                  (opt, idx) =>
                                    `<li>${String.fromCharCode(65 + idx)}) ${escapeHtml(opt)}</li>`,
                                )
                                .join('') +
                              '</ul>'
                            : '';
                          return `<p>${i + 1}. ${escapeHtml(q.text || '(Untitled question)')} (${q.marks})</p>${optsHtml}`;
                        })
                        .join(''),
                  )
                  .join('');
              printDocumentViaIframe(exam || 'Question paper', paperHtml, setNotice);
            }}
          >
            Print student paper
          </button>
          <button
            type="button"
            className={btnSecondary}
            onClick={() => {
              const keyHtml =
                '<h1>Teacher answer key</h1>' +
                sections
                  .map(
                    (s) =>
                      `<h3>${escapeHtml(s.title)}</h3>` +
                      s.questions
                        .map(
                          (q, i) =>
                            `<p>${i + 1}. ${escapeHtml(q.answer || '(No answer specified)')}</p>`,
                        )
                        .join(''),
                  )
                  .join('');
              printDocumentViaIframe('Teacher answer key', keyHtml, setNotice);
            }}
          >
            Print answer key
          </button>
        </div>

        <p className="text-sm text-zinc-600 dark:text-slate-400">
          Marks total: {sumQuestionMarks(sections)} / {maximum}. Answer key is only included when you
          explicitly print the separate teacher copy.
        </p>
      </div>
    );
  } else if (slug === 'report-card-generator') {
    content = (
      <div className="space-y-4">
        {heading}
        <div className="grid gap-3 sm:grid-cols-2">
          <LabeledField label="Student Name">
            <input
              className={fieldClass}
              placeholder="Student name"
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
            />
          </LabeledField>
          <LabeledField label="Roll Number">
            <input
              className={fieldClass}
              placeholder="Roll number"
              value={roll}
              onChange={(e) => setRoll(e.target.value)}
            />
          </LabeledField>
          <LabeledField label="Class">
            <input
              className={fieldClass}
              placeholder="Class"
              value={reportClassName}
              onChange={(e) => setReportClassName(e.target.value)}
            />
          </LabeledField>
          <LabeledField label="Subject">
            <input
              className={fieldClass}
              placeholder="Subject"
              value={subjectName}
              onChange={(e) => setSubjectName(e.target.value)}
            />
          </LabeledField>
          <LabeledField label="Marks Obtained">
            <input
              className={fieldClass}
              type="number"
              placeholder="Marks obtained"
              value={marks}
              onChange={(e) => setMarks(e.target.value)}
            />
          </LabeledField>
          <LabeledField label="Maximum Marks">
            <input
              className={fieldClass}
              type="number"
              placeholder="Maximum marks"
              value={maxMarks}
              onChange={(e) => setMaxMarks(e.target.value)}
            />
          </LabeledField>
          <LabeledField label="Pass Marks">
            <input
              className={fieldClass}
              type="number"
              placeholder="Pass marks"
              value={passMarks}
              onChange={(e) => setPassMarks(e.target.value)}
            />
          </LabeledField>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={btnPrimary} onClick={addStudent}>
            Add student record
          </button>
          <button
            type="button"
            className={btnSecondary}
            onClick={() => downloadJson('student-records.json', students)}
          >
            Export records JSON
          </button>
        </div>

        <LabeledField label="Import CSV (name,roll,class,section)">
          <input
            className="mt-1 block min-h-11 text-sm text-zinc-700 dark:text-slate-300"
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => void importCsv(e.target.files?.[0])}
          />
        </LabeledField>

        <div className="space-y-3">
          {students.map((s, i) => {
            const r = calculateReportCard(s);
            const isEditing = editingStudentIndex === i;
            return (
              <div
                key={`${s.roll}-${i}`}
                className="space-y-2 rounded-xl border border-zinc-200 p-3 dark:border-slate-700"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <strong className="text-sm text-zinc-900 dark:text-white">
                      {s.name} · Roll {s.roll}
                    </strong>
                    {s.className && (
                      <span className="ml-2 text-xs text-zinc-500 dark:text-slate-400">
                        ({s.className})
                      </span>
                    )}
                    <p className="text-xs text-zinc-600 dark:text-slate-300">
                      {r.marks}/{r.max} · {r.percentage.toFixed(1)}% · {r.result} (
                      {s.subjects.length} subject{s.subjects.length === 1 ? '' : 's'})
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={btnSecondary}
                      onClick={() => setEditingStudentIndex(isEditing ? null : i)}
                    >
                      {isEditing ? 'Close Subjects' : 'Edit Subjects'}
                    </button>
                    <button
                      type="button"
                      className={btnPrimary}
                      onClick={() => {
                        const rowsHtml = r.subjects.length
                          ? r.subjects
                              .map(
                                (x) =>
                                  `<tr><td>${escapeHtml(x.name)}</td><td>${x.marks}</td><td>${x.max}</td><td>${escapeHtml(x.grade)}</td></tr>`,
                              )
                              .join('')
                          : '<tr><td colspan="4">No subject marks added yet.</td></tr>';
                        const reportHtml =
                          `<h1>Report Card</h1>` +
                          `<h2>${escapeHtml(s.name)}</h2>` +
                          `<p>Roll: ${escapeHtml(s.roll)} | ${escapeHtml(s.className)}</p>` +
                          `<table><tr><th>Subject</th><th>Marks</th><th>Max</th><th>Grade</th></tr>${rowsHtml}</table>` +
                          `<h3>${r.percentage.toFixed(1)}% · ${escapeHtml(r.result)}</h3>`;
                        printDocumentViaIframe(`Report Card - ${s.name}`, reportHtml, setNotice);
                      }}
                    >
                      Print report
                    </button>
                    <button
                      type="button"
                      className={btnDanger}
                      onClick={() => {
                        const next = students.filter((_, idx) => idx !== i);
                        setStudents(next);
                        save('tuttotools_edu_reports_v1', next);
                        if (editingStudentIndex === i) setEditingStudentIndex(null);
                      }}
                    >
                      Remove
                    </button>
                  </div>
                </div>

                {isEditing && (
                  <div className="space-y-3 border-t border-zinc-200 pt-3 dark:border-slate-800">
                    {s.subjects.length > 0 && (
                      <div className="space-y-1.5">
                        {s.subjects.map((sub, si) => (
                          <div
                            key={`${sub.name}-${si}`}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-zinc-50 px-3 py-1.5 text-xs dark:bg-slate-950"
                          >
                            <span>
                              <strong>{sub.name}</strong>: {sub.marks} / {sub.max} (Pass {sub.pass})
                            </span>
                            <button
                              type="button"
                              className="font-semibold text-red-600 hover:underline dark:text-red-400"
                              onClick={() => {
                                const next = students.map((st, idx) =>
                                  idx === i
                                    ? {
                                        ...st,
                                        subjects: st.subjects.filter((_, sIdx) => sIdx !== si),
                                      }
                                    : st,
                                );
                                setStudents(next);
                                save('tuttotools_edu_reports_v1', next);
                              }}
                            >
                              Delete subject
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="grid gap-2 sm:grid-cols-4">
                      <LabeledField label="Add Subject Name">
                        <input
                          className={fieldClass}
                          value={extraSubject}
                          onChange={(e) => setExtraSubject(e.target.value)}
                          placeholder="Subject"
                        />
                      </LabeledField>
                      <LabeledField label="Marks">
                        <input
                          className={fieldClass}
                          type="number"
                          value={extraMarks}
                          onChange={(e) => setExtraMarks(e.target.value)}
                          placeholder="Marks"
                        />
                      </LabeledField>
                      <LabeledField label="Max Marks">
                        <input
                          className={fieldClass}
                          type="number"
                          value={extraMaxMarks}
                          onChange={(e) => setExtraMaxMarks(e.target.value)}
                          placeholder="Max"
                        />
                      </LabeledField>
                      <LabeledField label="Pass Marks">
                        <input
                          className={fieldClass}
                          type="number"
                          value={extraPassMarks}
                          onChange={(e) => setExtraPassMarks(e.target.value)}
                          placeholder="Pass"
                        />
                      </LabeledField>
                    </div>
                    <button
                      type="button"
                      className={btnSecondary}
                      onClick={() => addSubjectToStudent(i)}
                    >
                      Add subject marks
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  } else if (slug === 'classroom-seating-planner') {
    const colCount = Math.max(1, Math.min(20, Number(cols) || 1));
    content = (
      <div className="space-y-4">
        {heading}
        <LabeledField label="Student Names (one per line or comma-separated)">
          <textarea
            className={`${fieldClass} min-h-28`}
            value={names}
            onChange={(e) => setNames(e.target.value)}
            placeholder="One student per line"
          />
        </LabeledField>
        <div className="grid grid-cols-2 gap-3">
          <LabeledField label="Rows">
            <input
              className={fieldClass}
              type="number"
              min="1"
              max="20"
              value={rows}
              onChange={(e) => setRows(e.target.value)}
            />
          </LabeledField>
          <LabeledField label="Columns">
            <input
              className={fieldClass}
              type="number"
              min="1"
              max="20"
              value={cols}
              onChange={(e) => setCols(e.target.value)}
            />
          </LabeledField>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={btnPrimary}
            onClick={() => {
              try {
                setSeats(createSeatingPlan(classNames, Number(rows), Number(cols)));
                setNotice('Seating arrangement generated.');
              } catch (e) {
                setNotice(e instanceof Error ? e.message : 'Could not arrange seats.');
              }
            }}
          >
            Randomize seating
          </button>
          <button
            type="button"
            className={btnSecondary}
            disabled={seats.length === 0}
            onClick={() => {
              save('tuttotools_edu_seats_v1', seats);
              const tableRows: string[] = [];
              for (let r = 0; r < seats.length; r += colCount) {
                const rowCells = seats
                  .slice(r, r + colCount)
                  .map((s) => `<td>${escapeHtml(s.student ?? 'Empty')}</td>`)
                  .join('');
                tableRows.push(`<tr>${rowCells}</tr>`);
              }
              printDocumentViaIframe(
                'Seating plan',
                `<h1>Classroom seating plan</h1><table>${tableRows.join('')}</table>`,
                setNotice,
              );
            }}
          >
            Save &amp; print layout
          </button>
        </div>

        <div
          className="grid gap-2"
          style={{ gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))` }}
        >
          {seats.map((s) => (
            <div
              key={`${s.row}-${s.col}`}
              className="rounded-lg border border-zinc-200 p-2 text-center text-xs dark:border-slate-700"
            >
              {s.student ?? 'Empty'}
              <small className="block text-zinc-400">
                {s.row + 1}-{s.col + 1}
              </small>
            </div>
          ))}
        </div>
      </div>
    );
  } else if (slug === 'random-student-picker') {
    content = (
      <div className="space-y-4">
        {heading}
        <LabeledField label="Student List (one per line or comma-separated)">
          <textarea
            className={`${fieldClass} min-h-36`}
            value={names}
            onChange={(e) => setNames(e.target.value)}
          />
        </LabeledField>
        <LabeledField label="Number of Students to Select">
          <input
            className={fieldClass}
            type="number"
            min="1"
            value={pickCount}
            onChange={(e) => setPickCount(e.target.value)}
          />
        </LabeledField>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={btnPrimary}
            onClick={() => {
              try {
                const random = () => {
                  const a = new Uint32Array(1);
                  crypto.getRandomValues(a);
                  return a[0] / 4294967296;
                };
                const result = pickRandomStudents(classNames, Number(pickCount), picked, random);
                setPicked((old) => [...old, ...result]);
                setNotice(`Selected: ${result.join(', ')}`);
              } catch (e) {
                setNotice(e instanceof Error ? e.message : 'Selection failed.');
              }
            }}
          >
            Pick student(s)
          </button>
          <button type="button" className={btnSecondary} onClick={() => setPicked([])}>
            Reset selection history
          </button>
          <button
            type="button"
            className={btnSecondary}
            onClick={() => downloadJson('selection-history.json', picked)}
          >
            Export history
          </button>
        </div>
        <p className="text-sm text-zinc-700 dark:text-slate-300">
          Previously selected: {picked.join(', ') || 'None'}
        </p>
      </div>
    );
  } else if (slug === 'lesson-plan-generator') {
    content = (
      <div className="space-y-4">
        {heading}
        <div className="grid gap-3 sm:grid-cols-2">
          <LabeledField label="Topic">
            <input
              className={fieldClass}
              placeholder="Topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
            />
          </LabeledField>
          <LabeledField label="Subject">
            <input
              className={fieldClass}
              placeholder="Subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </LabeledField>
          <LabeledField label="Class / Grade">
            <input
              className={fieldClass}
              placeholder="Class"
              value={lessonClassName}
              onChange={(e) => setLessonClassName(e.target.value)}
            />
          </LabeledField>
          <LabeledField label="Duration (minutes)">
            <input
              className={fieldClass}
              type="number"
              min="1"
              value={lessonDuration}
              onChange={(e) => setLessonDuration(e.target.value)}
              placeholder="Duration minutes"
            />
          </LabeledField>
        </div>

        {(
          [
            ['Learning objectives', objectives, setObjectives],
            ['Teaching materials', materials, setMaterials],
            ['Activities', activities, setActivities],
            ['Assessment', assessment, setAssessment],
            ['Homework', homework, setHomework],
          ] as const
        ).map(([label, value, setter]) => (
          <LabeledField key={label} label={label}>
            <textarea
              className={`${fieldClass} min-h-20`}
              value={value}
              onChange={(e) => setter(e.target.value)}
            />
          </LabeledField>
        ))}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={btnPrimary}
            onClick={() => {
              try {
                const plan = createLessonPlan({
                  topic,
                  subject,
                  className: lessonClassName,
                  duration: Number(lessonDuration),
                  objectives,
                  materials,
                  activities,
                  assessment,
                  homework,
                });
                save('tuttotools_edu_lesson_v1', plan);
                downloadJson('lesson-plan.json', plan);
              } catch (e) {
                setNotice(e instanceof Error ? e.message : 'Could not create plan.');
              }
            }}
          >
            Save &amp; export lesson plan
          </button>
          <button
            type="button"
            className={btnSecondary}
            onClick={() => {
              try {
                const plan = createLessonPlan({
                  topic,
                  subject,
                  className: lessonClassName,
                  duration: Number(lessonDuration),
                  objectives,
                  materials,
                  activities,
                  assessment,
                  homework,
                });
                const lessonHtml =
                  `<h1>${escapeHtml(plan.topic)}</h1>` +
                  `<h2>${escapeHtml(plan.subject)} · ${escapeHtml(plan.className)} (${plan.duration} min)</h2>` +
                  `<h3>Time Breakdown</h3><ul>${plan.timeBlocks
                    .map((b) => `<li>${escapeHtml(b.label)}: ${b.minutes} min</li>`)
                    .join('')}</ul>` +
                  `<h3>Learning Objectives</h3><p>${escapeHtml(plan.objectives || '—')}</p>` +
                  `<h3>Teaching Materials</h3><p>${escapeHtml(plan.materials || '—')}</p>` +
                  `<h3>Activities</h3><p>${escapeHtml(plan.activities || '—')}</p>` +
                  `<h3>Assessment</h3><p>${escapeHtml(plan.assessment || '—')}</p>` +
                  `<h3>Homework</h3><p>${escapeHtml(plan.homework || '—')}</p>`;
                printDocumentViaIframe(`Lesson Plan - ${plan.topic}`, lessonHtml, setNotice);
              } catch (e) {
                setNotice(e instanceof Error ? e.message : 'Enter topic, subject, and valid duration first.');
              }
            }}
          >
            Print lesson plan
          </button>
        </div>

        {lessonPreview && (
          <div className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm dark:border-slate-700 dark:bg-slate-950/60">
            <h3 className="font-bold text-zinc-900 dark:text-white">
              Lesson Plan Preview — {lessonPreview.topic} ({lessonPreview.duration} min)
            </h3>
            <p className="text-xs text-zinc-600 dark:text-slate-400">
              {lessonPreview.subject} · {lessonPreview.className}
            </p>
            <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-4">
              {lessonPreview.timeBlocks.map((block) => (
                <div
                  key={block.label}
                  className="rounded-lg border border-zinc-200 bg-white p-2 text-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="font-semibold text-zinc-800 dark:text-slate-200">
                    {block.label}
                  </div>
                  <div className="text-blue-600 dark:text-blue-400">{block.minutes} min</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  } else {
    content = (
      <div className="space-y-4">
        {heading}
        <div className="grid gap-3 sm:grid-cols-2">
          <LabeledField label="School Days (comma-separated)">
            <input
              className={fieldClass}
              value={days}
              onChange={(e) => setDays(e.target.value)}
              placeholder="Monday,Tuesday,Wednesday,Thursday,Friday"
            />
          </LabeledField>
          <LabeledField label="Periods per Day (1–12)">
            <input
              className={fieldClass}
              type="number"
              min="1"
              max="12"
              value={periodCount}
              onChange={(e) => setPeriodCount(e.target.value)}
            />
          </LabeledField>
          <LabeledField label="Slot Day">
            <input
              className={fieldClass}
              value={day}
              onChange={(e) => setDay(e.target.value)}
              placeholder="Day"
            />
          </LabeledField>
          <LabeledField label="Period Number">
            <input
              className={fieldClass}
              type="number"
              min="1"
              max={maxPeriods}
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              placeholder="Period"
            />
          </LabeledField>
          <LabeledField label="Subject">
            <input
              className={fieldClass}
              value={slotSubject}
              onChange={(e) => setSlotSubject(e.target.value)}
              placeholder="Subject"
            />
          </LabeledField>
          <LabeledField label="Teacher">
            <input
              className={fieldClass}
              value={teacher}
              onChange={(e) => setTeacher(e.target.value)}
              placeholder="Teacher"
            />
          </LabeledField>
          <LabeledField label="Classroom">
            <input
              className={fieldClass}
              value={room}
              onChange={(e) => setRoom(e.target.value)}
              placeholder="Classroom"
            />
          </LabeledField>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={btnPrimary}
            onClick={() => {
              const pNum = Number(period);
              if (!day.trim() || !slotSubject.trim() || !Number.isInteger(pNum) || pNum < 1 || pNum > maxPeriods) {
                setNotice(`Enter a valid day, subject, and period between 1 and ${maxPeriods}.`);
                return;
              }
              const next: TimetableSlot[] = [
                ...slots,
                {
                  day: day.trim(),
                  period: pNum,
                  subject: slotSubject.trim(),
                  teacher: teacher.trim(),
                  room: room.trim(),
                },
              ];
              setSlots(next);
              save('tuttotools_edu_timetable_v1', next);
              setSlotSubject('');
            }}
          >
            Add timetable slot
          </button>
          <button
            type="button"
            className={btnSecondary}
            onClick={() => downloadJson('class-timetable.json', slots)}
          >
            Export timetable
          </button>
          <button
            type="button"
            className={btnSecondary}
            onClick={() => {
              const timetableHtml =
                '<h1>Class timetable</h1><table><tr><th>Day</th><th>Period</th><th>Subject</th><th>Teacher</th><th>Room</th></tr>' +
                slots
                  .map(
                    (s) =>
                      `<tr><td>${escapeHtml(s.day)}</td><td>${s.period}</td><td>${escapeHtml(s.subject)}</td><td>${escapeHtml(s.teacher)}</td><td>${escapeHtml(s.room)}</td></tr>`,
                  )
                  .join('') +
                '</table>';
              printDocumentViaIframe('Class timetable', timetableHtml, setNotice);
            }}
          >
            Print timetable
          </button>
        </div>

        <p
          role="status"
          className={
            conflicts.length
              ? 'text-sm font-semibold text-red-600 dark:text-red-400'
              : 'text-sm font-semibold text-emerald-600 dark:text-emerald-400'
          }
        >
          {conflicts.length
            ? `${conflicts.length} scheduling conflict(s) detected: ${conflicts
                .map((c) => `${c.type} "${c.value}" on ${c.day} Period ${c.period}`)
                .join('; ')}.`
            : 'No teacher or room conflicts detected.'}
        </p>

        {dayList.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-slate-700">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-zinc-50 dark:bg-slate-900">
                <tr>
                  <th className="border-b border-r border-zinc-200 p-2 font-semibold dark:border-slate-700">
                    Period
                  </th>
                  {dayList.map((d) => (
                    <th
                      key={d}
                      className="border-b border-r border-zinc-200 p-2 font-semibold last:border-r-0 dark:border-slate-700"
                    >
                      {d}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: maxPeriods }, (_, pi) => pi + 1).map((pNum) => (
                  <tr key={pNum} className="border-b border-zinc-200 last:border-b-0 dark:border-slate-800">
                    <td className="border-r border-zinc-200 p-2 font-semibold dark:border-slate-700">
                      P{pNum}
                    </td>
                    {dayList.map((d) => {
                      const cellSlots = slots.filter(
                        (s) => s.day.trim().toLowerCase() === d.toLowerCase() && s.period === pNum,
                      );
                      const hasConflict = conflictSlotKeys.has(`${d.toLowerCase()}|${pNum}`);
                      return (
                        <td
                          key={d}
                          className={`border-r border-zinc-200 p-2 align-top last:border-r-0 dark:border-slate-800 ${
                            hasConflict ? 'bg-red-50 dark:bg-red-950/30' : ''
                          }`}
                        >
                          {cellSlots.length === 0 ? (
                            <span className="text-zinc-400">—</span>
                          ) : (
                            <div className="space-y-1">
                              {cellSlots.map((cs, cIdx) => (
                                <div key={cIdx}>
                                  <div className="font-semibold">{cs.subject}</div>
                                  {(cs.teacher || cs.room) && (
                                    <div className="text-[11px] text-zinc-500 dark:text-slate-400">
                                      {[cs.teacher, cs.room].filter(Boolean).join(' · ')}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="space-y-2">
          {slots.map((s, i) => (
            <div
              key={`${s.day}-${s.period}-${i}`}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 p-2 text-sm dark:border-slate-700"
            >
              <span>
                {s.day} · Period {s.period}: <strong>{s.subject}</strong>
                {s.teacher ? ` — ${s.teacher}` : ''}
                {s.room ? ` (${s.room})` : ''}
              </span>
              <button
                type="button"
                className={btnDanger}
                onClick={() => {
                  const next = slots.filter((_, idx) => idx !== i);
                  setSlots(next);
                  save('tuttotools_edu_timetable_v1', next);
                }}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <ToolWorkspace tool={tool} onReset={() => setNotice('')}>
      <div className="space-y-4">
        {content}
        {notice && (
          <div
            role="status"
            className="rounded-xl bg-blue-50 p-3 text-sm text-blue-900 dark:bg-blue-950/50 dark:text-blue-200"
          >
            {notice}
          </div>
        )}
      </div>
    </ToolWorkspace>
  );
}
