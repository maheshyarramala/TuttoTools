import Papa from 'papaparse';

// ---------------------------------------------------------------------------
// Safe Browser-Local Storage Helpers
// ---------------------------------------------------------------------------

export function getLocalIsoDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIsoDate(isoDate: string, deltaDays: number): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDate;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  dt.setDate(dt.getDate() + deltaDays);
  return getLocalIsoDate(dt);
}

export function safeReadStorageJson<T>(
  key: string,
  fallback: T,
  validator?: (raw: unknown) => raw is T,
): { value: T; error?: string } {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return { value: fallback };
    const parsed: unknown = JSON.parse(raw);
    if (validator && !validator(parsed)) {
      return { value: fallback, error: 'Saved browser data was malformed; defaults loaded.' };
    }
    return { value: parsed as T };
  } catch {
    return { value: fallback, error: 'Local storage is unavailable or corrupted.' };
  }
}

export function safeWriteStorageJson(key: string, value: unknown): { ok: boolean; error?: string } {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Unable to save to browser storage (quota full or private mode active). Export a JSON backup.',
    };
  }
}

export function safeRemoveStorageKey(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage removal errors
  }
}

// ---------------------------------------------------------------------------
// 1. Study Planner Engine
// ---------------------------------------------------------------------------

export const STUDY_PLANNER_STORAGE_KEY = 'tuttotools_edu_study_planner_v1';

export type StudyPriority = 'high' | 'medium' | 'low';
export type SubjectColor = 'blue' | 'emerald' | 'amber' | 'violet' | 'rose' | 'cyan';

export interface StudySubject {
  id: string;
  name: string;
  color: SubjectColor;
  chapters: string[];
}

export interface StudyTask {
  id: string;
  title: string;
  subjectId: string;
  chapter: string;
  topic: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  durationMinutes: number;
  priority: StudyPriority;
  completed: boolean;
  order: number;
  notes?: string;
}

export interface StudyPlannerState {
  subjects: StudySubject[];
  tasks: StudyTask[];
}

export function parseTimeToMinutes(hhmm: string): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function validateStudyTaskInput(input: {
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
}): { valid: boolean; error?: string; computedDuration: number } {
  if (!input.title.trim()) {
    return { valid: false, error: 'Task title is required.', computedDuration: 0 };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
    return { valid: false, error: 'Enter a valid study date (YYYY-MM-DD).', computedDuration: 0 };
  }
  const startMin = parseTimeToMinutes(input.startTime);
  const endMin = parseTimeToMinutes(input.endTime);
  if (startMin === null || endMin === null) {
    return { valid: false, error: 'Enter valid 24-hour start and end times.', computedDuration: 0 };
  }
  if (endMin <= startMin) {
    return { valid: false, error: 'End time must be after start time.', computedDuration: 0 };
  }
  const slotSpan = endMin - startMin;
  const dur =
    Number.isFinite(input.durationMinutes) && input.durationMinutes > 0
      ? Math.min(slotSpan, Math.round(input.durationMinutes))
      : slotSpan;
  return { valid: true, computedDuration: dur };
}

export interface TaskOverlapWarning {
  date: string;
  taskAId: string;
  taskBId: string;
  taskATitle: string;
  taskBTitle: string;
}

export function detectOverlappingStudyTasks(tasks: StudyTask[]): {
  overlappingTaskIds: Set<string>;
  warnings: TaskOverlapWarning[];
} {
  const byDate = new Map<string, StudyTask[]>();
  for (const t of tasks) {
    if (!byDate.has(t.date)) byDate.set(t.date, []);
    byDate.get(t.date)!.push(t);
  }

  const overlappingTaskIds = new Set<string>();
  const warnings: TaskOverlapWarning[] = [];

  for (const [date, dayTasks] of byDate.entries()) {
    const timed = dayTasks
      .map((t) => ({
        task: t,
        start: parseTimeToMinutes(t.startTime),
        end: parseTimeToMinutes(t.endTime),
      }))
      .filter((x): x is { task: StudyTask; start: number; end: number } => x.start !== null && x.end !== null)
      .sort((a, b) => a.start - b.start);

    for (let i = 0; i < timed.length; i += 1) {
      for (let j = i + 1; j < timed.length; j += 1) {
        if (timed[j].start < timed[i].end) {
          overlappingTaskIds.add(timed[i].task.id);
          overlappingTaskIds.add(timed[j].task.id);
          warnings.push({
            date,
            taskAId: timed[i].task.id,
            taskBId: timed[j].task.id,
            taskATitle: timed[i].task.title,
            taskBTitle: timed[j].task.title,
          });
        } else {
          break;
        }
      }
    }
  }

  return { overlappingTaskIds, warnings };
}

export interface StudyProgressSummary {
  totalTasks: number;
  completedTasks: number;
  pendingTasks: number;
  totalPlannedHours: number;
  completedHours: number;
  todayTasksCount: number;
  todayCompletedCount: number;
  upcomingTasksCount: number;
  weeklyCompletionPercent: number;
  weeklyPlannedMinutes: number;
  weeklyCompletedMinutes: number;
  weekDates: Array<{
    date: string;
    label: string;
    plannedMinutes: number;
    completedMinutes: number;
    taskCount: number;
  }>;
}

export function getWeekStartIso(anchorIso: string): string {
  const parts = anchorIso.split('-').map(Number);
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  const day = dt.getDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diffToMonday);
  return getLocalIsoDate(dt);
}

export function computeStudyProgress(
  tasks: StudyTask[],
  todayIso: string,
  weekStartIso?: string,
): StudyProgressSummary {
  const startOfWeek = weekStartIso ?? getWeekStartIso(todayIso);
  const weekDayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const weekDatesList = Array.from({ length: 7 }, (_, i) => addDaysIsoDate(startOfWeek, i));
  const weekSet = new Set(weekDatesList);

  let completedTasks = 0;
  let totalMinutes = 0;
  let completedMinutes = 0;
  let todayTasksCount = 0;
  let todayCompletedCount = 0;
  let upcomingTasksCount = 0;
  let weeklyPlannedMinutes = 0;
  let weeklyCompletedMinutes = 0;

  const dayMap = new Map<string, { planned: number; done: number; count: number }>();
  for (const d of weekDatesList) {
    dayMap.set(d, { planned: 0, done: 0, count: 0 });
  }

  for (const t of tasks) {
    const dur = Math.max(0, t.durationMinutes || 0);
    totalMinutes += dur;
    if (t.completed) {
      completedTasks += 1;
      completedMinutes += dur;
    }
    if (t.date === todayIso) {
      todayTasksCount += 1;
      if (t.completed) todayCompletedCount += 1;
    } else if (t.date > todayIso && !t.completed) {
      upcomingTasksCount += 1;
    }
    if (weekSet.has(t.date)) {
      weeklyPlannedMinutes += dur;
      if (t.completed) weeklyCompletedMinutes += dur;
      const entry = dayMap.get(t.date)!;
      entry.planned += dur;
      entry.count += 1;
      if (t.completed) entry.done += dur;
    }
  }

  const weekDates = weekDatesList.map((date, idx) => {
    const d = dayMap.get(date)!;
    return {
      date,
      label: weekDayNames[idx],
      plannedMinutes: d.planned,
      completedMinutes: d.done,
      taskCount: d.count,
    };
  });

  return {
    totalTasks: tasks.length,
    completedTasks,
    pendingTasks: tasks.length - completedTasks,
    totalPlannedHours: totalMinutes / 60,
    completedHours: completedMinutes / 60,
    todayTasksCount,
    todayCompletedCount,
    upcomingTasksCount,
    weeklyCompletionPercent:
      weeklyPlannedMinutes > 0 ? Math.round((weeklyCompletedMinutes / weeklyPlannedMinutes) * 100) : 0,
    weeklyPlannedMinutes,
    weeklyCompletedMinutes,
    weekDates,
  };
}

export function reorderStudyTasks(tasks: StudyTask[], sourceId: string, targetId: string): StudyTask[] {
  if (sourceId === targetId) return tasks;
  const sorted = [...tasks].sort((a, b) => a.order - b.order);
  const srcIdx = sorted.findIndex((t) => t.id === sourceId);
  const dstIdx = sorted.findIndex((t) => t.id === targetId);
  if (srcIdx === -1 || dstIdx === -1) return tasks;
  const [moved] = sorted.splice(srcIdx, 1);
  sorted.splice(dstIdx, 0, moved);
  return sorted.map((t, idx) => ({ ...t, order: idx }));
}

export function parseStudyPlanImportJson(rawText: string): {
  ok: boolean;
  data?: StudyPlannerState;
  error?: string;
} {
  try {
    const parsed: unknown = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Imported JSON must be an object with subjects and tasks.' };
    }
    const obj = parsed as Record<string, unknown>;
    if (!Array.isArray(obj.subjects) || !Array.isArray(obj.tasks)) {
      return { ok: false, error: 'JSON must include "subjects" and "tasks" arrays.' };
    }
    const validColors: SubjectColor[] = ['blue', 'emerald', 'amber', 'violet', 'rose', 'cyan'];
    const subjects: StudySubject[] = obj.subjects
      .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
      .map((s, idx) => ({
        id: typeof s.id === 'string' && s.id.trim() ? s.id : `sub-${idx + 1}`,
        name: typeof s.name === 'string' && s.name.trim() ? s.name.trim().slice(0, 80) : `Subject ${idx + 1}`,
        color: validColors.includes(s.color as SubjectColor) ? (s.color as SubjectColor) : 'blue',
        chapters: Array.isArray(s.chapters)
          ? s.chapters.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
          : [],
      }));

    const tasks: StudyTask[] = [];
    for (let i = 0; i < obj.tasks.length; i += 1) {
      const rawTask = obj.tasks[i];
      if (!rawTask || typeof rawTask !== 'object') continue;
      const t = rawTask as Record<string, unknown>;
      const title = typeof t.title === 'string' ? t.title.trim() : '';
      const date = typeof t.date === 'string' ? t.date : '';
      const startTime = typeof t.startTime === 'string' ? t.startTime : '09:00';
      const endTime = typeof t.endTime === 'string' ? t.endTime : '10:00';
      const check = validateStudyTaskInput({
        title,
        date,
        startTime,
        endTime,
        durationMinutes: typeof t.durationMinutes === 'number' ? t.durationMinutes : 60,
      });
      if (!check.valid) continue;
      const priority: StudyPriority =
        t.priority === 'high' || t.priority === 'medium' || t.priority === 'low' ? t.priority : 'medium';
      tasks.push({
        id: typeof t.id === 'string' && t.id.trim() ? t.id : `task-${Date.now()}-${i}`,
        title: title.slice(0, 140),
        subjectId: typeof t.subjectId === 'string' ? t.subjectId : subjects[0]?.id ?? 'general',
        chapter: typeof t.chapter === 'string' ? t.chapter.slice(0, 100) : '',
        topic: typeof t.topic === 'string' ? t.topic.slice(0, 120) : '',
        date,
        startTime,
        endTime,
        durationMinutes: check.computedDuration,
        priority,
        completed: Boolean(t.completed),
        order: typeof t.order === 'number' ? t.order : i,
        notes: typeof t.notes === 'string' ? t.notes.slice(0, 500) : undefined,
      });
    }

    if (subjects.length === 0 && tasks.length === 0) {
      return { ok: false, error: 'No valid study subjects or tasks found in imported file.' };
    }

    return { ok: true, data: { subjects, tasks } };
  } catch {
    return { ok: false, error: 'Invalid JSON syntax. Please check the file and try again.' };
  }
}

export function createDefaultStudyPlannerState(todayIso: string): StudyPlannerState {
  const tomorrow = addDaysIsoDate(todayIso, 1);
  return {
    subjects: [
      { id: 'sub-math', name: 'Mathematics', color: 'blue', chapters: ['Calculus', 'Linear Algebra'] },
      { id: 'sub-phys', name: 'Physics', color: 'emerald', chapters: ['Mechanics', 'Optics'] },
      { id: 'sub-cs', name: 'Computer Science', color: 'violet', chapters: ['Data Structures'] },
    ],
    tasks: [
      {
        id: 'task-seed-1',
        title: 'Solve Definite Integrals Practice Set',
        subjectId: 'sub-math',
        chapter: 'Calculus',
        topic: 'Definite Integrals',
        date: todayIso,
        startTime: '09:00',
        endTime: '10:30',
        durationMinutes: 90,
        priority: 'high',
        completed: false,
        order: 0,
      },
      {
        id: 'task-seed-2',
        title: 'Review Rotational Dynamics Formulas',
        subjectId: 'sub-phys',
        chapter: 'Mechanics',
        topic: 'Moment of Inertia',
        date: tomorrow,
        startTime: '16:00',
        endTime: '17:00',
        durationMinutes: 60,
        priority: 'medium',
        completed: false,
        order: 1,
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// 2. Flashcard Maker & Spaced Repetition Engine
// ---------------------------------------------------------------------------

export const FLASHCARD_STORAGE_KEY = 'tuttotools_edu_flashcards_v1';

export type FlashcardRating = 'again' | 'hard' | 'good' | 'easy';

export interface FlashcardItem {
  id: string;
  front: string;
  back: string;
  tags: string[];
  reps: number;
  intervalDays: number;
  easeFactor: number;
  dueDate: string; // YYYY-MM-DD
  lastReviewedAt?: string;
  correctCount: number;
  hardCount: number;
}

export interface FlashcardDeck {
  id: string;
  name: string;
  description: string;
  category: string;
  tags: string[];
  cards: FlashcardItem[];
  updatedAt: string;
}

export function scheduleFlashcardReview(
  card: FlashcardItem,
  rating: FlashcardRating,
  todayIso: string,
): FlashcardItem {
  let reps = card.reps || 0;
  let intervalDays = card.intervalDays || 0;
  let easeFactor = card.easeFactor || 2.5;
  let correctCount = card.correctCount || 0;
  let hardCount = card.hardCount || 0;

  if (rating === 'again') {
    reps = 0;
    intervalDays = 0; // Due immediately again today
    easeFactor = Math.max(1.3, easeFactor - 0.2);
    hardCount += 1;
  } else if (rating === 'hard') {
    reps = Math.max(1, reps + 1);
    intervalDays = intervalDays === 0 ? 1 : Math.max(1, Math.round(intervalDays * 1.2));
    easeFactor = Math.max(1.3, easeFactor - 0.15);
    hardCount += 1;
  } else if (rating === 'good') {
    reps += 1;
    if (reps === 1) intervalDays = 1;
    else if (reps === 2) intervalDays = 6;
    else intervalDays = Math.max(2, Math.round(intervalDays * easeFactor));
    correctCount += 1;
  } else {
    // easy
    reps += 1;
    if (reps === 1) intervalDays = 4;
    else if (reps === 2) intervalDays = 8;
    else intervalDays = Math.max(4, Math.round(intervalDays * easeFactor * 1.3));
    easeFactor = Math.min(3.2, easeFactor + 0.15);
    correctCount += 1;
  }

  return {
    ...card,
    reps,
    intervalDays,
    easeFactor: Number(easeFactor.toFixed(2)),
    dueDate: addDaysIsoDate(todayIso, intervalDays),
    lastReviewedAt: todayIso,
    correctCount,
    hardCount,
  };
}

export function isCardDueToday(card: FlashcardItem, todayIso: string): boolean {
  return !card.dueDate || card.dueDate <= todayIso;
}

export function shuffleArray<T>(items: T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function computeDeckStats(deck: FlashcardDeck, todayIso: string) {
  const total = deck.cards.length;
  const dueToday = deck.cards.filter((c) => isCardDueToday(c, todayIso)).length;
  const studied = deck.cards.filter((c) => Boolean(c.lastReviewedAt)).length;
  const mastered = deck.cards.filter((c) => c.reps >= 2 && c.intervalDays >= 6).length;
  const totalCorrect = deck.cards.reduce((s, c) => s + (c.correctCount || 0), 0);
  const totalDifficult = deck.cards.reduce((s, c) => s + (c.hardCount || 0), 0);
  const completionPct = total > 0 ? Math.round((studied / total) * 100) : 0;
  return { total, dueToday, studied, mastered, totalCorrect, totalDifficult, completionPct };
}

export function parseFlashcardsJsonImport(
  rawText: string,
  todayIso: string,
): { ok: boolean; decks?: FlashcardDeck[]; error?: string } {
  try {
    const parsed: unknown = JSON.parse(rawText);
    const arr = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { decks?: unknown }).decks)
        ? (parsed as { decks: unknown[] }).decks
        : parsed && typeof parsed === 'object' && typeof (parsed as { name?: unknown }).name === 'string'
          ? [parsed]
          : null;
    if (!arr) {
      return { ok: false, error: 'JSON must be a flashcard deck object or array of decks.' };
    }

    const decks: FlashcardDeck[] = [];
    for (let i = 0; i < arr.length; i += 1) {
      const item = arr[i];
      if (!item || typeof item !== 'object') continue;
      const d = item as Record<string, unknown>;
      const name = typeof d.name === 'string' ? d.name.trim() : '';
      if (!name || !Array.isArray(d.cards)) continue;

      const cards: FlashcardItem[] = [];
      for (let j = 0; j < d.cards.length; j += 1) {
        const rawCard = d.cards[j];
        if (!rawCard || typeof rawCard !== 'object') continue;
        const c = rawCard as Record<string, unknown>;
        const front = typeof c.front === 'string' ? c.front.trim() : '';
        const back = typeof c.back === 'string' ? c.back.trim() : '';
        if (!front || !back) continue;
        cards.push({
          id: typeof c.id === 'string' && c.id ? c.id : `card-${Date.now()}-${i}-${j}`,
          front,
          back,
          tags: Array.isArray(c.tags)
            ? c.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
            : [],
          reps: typeof c.reps === 'number' && c.reps >= 0 ? c.reps : 0,
          intervalDays: typeof c.intervalDays === 'number' && c.intervalDays >= 0 ? c.intervalDays : 0,
          easeFactor: typeof c.easeFactor === 'number' && c.easeFactor >= 1.3 ? c.easeFactor : 2.5,
          dueDate: typeof c.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.dueDate) ? c.dueDate : todayIso,
          lastReviewedAt: typeof c.lastReviewedAt === 'string' ? c.lastReviewedAt : undefined,
          correctCount: typeof c.correctCount === 'number' ? Math.max(0, c.correctCount) : 0,
          hardCount: typeof c.hardCount === 'number' ? Math.max(0, c.hardCount) : 0,
        });
      }
      if (cards.length === 0) continue;
      decks.push({
        id: typeof d.id === 'string' && d.id ? d.id : `deck-${Date.now()}-${i}`,
        name: name.slice(0, 100),
        description: typeof d.description === 'string' ? d.description.slice(0, 300) : '',
        category: typeof d.category === 'string' ? d.category.slice(0, 60) : 'General',
        tags: Array.isArray(d.tags)
          ? d.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
          : [],
        cards,
        updatedAt: todayIso,
      });
    }

    if (decks.length === 0) {
      return { ok: false, error: 'No valid decks with non-empty front/back flashcards were found.' };
    }
    return { ok: true, decks };
  } catch {
    return { ok: false, error: 'Malformed JSON file.' };
  }
}

export function serializeFlashcardsCsv(deck: FlashcardDeck): string {
  return Papa.unparse(
    deck.cards.map((c) => ({
      Front: c.front,
      Back: c.back,
      Tags: c.tags.join('; '),
      DueDate: c.dueDate,
    })),
  );
}

export function parseFlashcardsCsvImport(
  csvText: string,
  todayIso: string,
): { ok: boolean; cards?: FlashcardItem[]; error?: string } {
  const res = Papa.parse<Record<string, string>>(csvText.trim(), {
    header: true,
    skipEmptyLines: true,
  });
  if (res.errors.length > 0 && res.data.length === 0) {
    return { ok: false, error: 'Could not parse CSV. Ensure columns Front, Back exist.' };
  }
  const cards: FlashcardItem[] = [];
  res.data.forEach((row, idx) => {
    const front = (row.Front ?? row.front ?? row.Question ?? row.question ?? '').trim();
    const back = (row.Back ?? row.back ?? row.Answer ?? row.answer ?? '').trim();
    const rawTags = (row.Tags ?? row.tags ?? '').trim();
    if (!front || !back) return;
    cards.push({
      id: `csv-card-${Date.now()}-${idx}`,
      front,
      back,
      tags: rawTags ? rawTags.split(/[;,]/).map((s) => s.trim()).filter(Boolean) : [],
      reps: 0,
      intervalDays: 0,
      easeFactor: 2.5,
      dueDate: todayIso,
      correctCount: 0,
      hardCount: 0,
    });
  });
  if (cards.length === 0) {
    return { ok: false, error: 'No valid flashcards found. Include "Front" and "Back" columns.' };
  }
  return { ok: true, cards };
}

export function createDefaultFlashcardDecks(todayIso: string): FlashcardDeck[] {
  return [
    {
      id: 'deck-physics-constants',
      name: 'Physics & Calculus Essentials',
      description: 'Core formulas, physical constants, and derivatives for exam quick revision.',
      category: 'STEM',
      tags: ['Physics', 'Calculus'],
      updatedAt: todayIso,
      cards: [
        {
          id: 'fc-1',
          front: 'State Newton’s Second Law of Motion in differential form.',
          back: '**F = dp / dt** — Net external force equals the time rate of change of linear momentum (`F = ma` when mass is constant).',
          tags: ['Mechanics'],
          reps: 0,
          intervalDays: 0,
          easeFactor: 2.5,
          dueDate: todayIso,
          correctCount: 0,
          hardCount: 0,
        },
        {
          id: 'fc-2',
          front: 'What is the derivative of `ln(x)` with respect to `x`?',
          back: '`d/dx [ln(x)] = 1 / x` for `x > 0`.',
          tags: ['Calculus'],
          reps: 0,
          intervalDays: 0,
          easeFactor: 2.5,
          dueDate: todayIso,
          correctCount: 0,
          hardCount: 0,
        },
        {
          id: 'fc-3',
          front: 'What is the Ideal Gas Law equation?',
          back: '**PV = nRT** where `R = 8.314 J·mol⁻¹·K⁻¹`.',
          tags: ['Thermodynamics'],
          reps: 0,
          intervalDays: 0,
          easeFactor: 2.5,
          dueDate: todayIso,
          correctCount: 0,
          hardCount: 0,
        },
      ],
    },
  ];
}

// ---------------------------------------------------------------------------
// 3. Quiz & MCQ Maker Engine
// ---------------------------------------------------------------------------

export const QUIZ_MAKER_STORAGE_KEY = 'tuttotools_edu_quizzes_v1';

export type QuizDifficulty = 'easy' | 'medium' | 'hard';
export type QuizMode = 'practice' | 'exam';
export type QuizFeedbackTiming = 'instant' | 'end';

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  difficulty: QuizDifficulty;
  subject: string;
  topic: string;
}

export interface QuizDefinition {
  id: string;
  title: string;
  description: string;
  passThresholdPercent: number;
  questions: QuizQuestion[];
}

export interface QuizAttemptRecord {
  id: string;
  quizId: string;
  quizTitle: string;
  completedAt: string;
  mode: QuizMode;
  totalQuestions: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  scorePercent: number;
  passed: boolean;
  timeTakenSeconds: number;
}

export interface PreparedQuizQuestion extends QuizQuestion {
  originalOptionIndices: number[];
}

export function validateQuizQuestion(q: {
  prompt: string;
  options: string[];
  correctIndex: number;
}): { valid: boolean; error?: string } {
  if (!q.prompt.trim()) return { valid: false, error: 'Question prompt is required.' };
  const cleanedOptions = q.options.map((o) => o.trim()).filter(Boolean);
  if (cleanedOptions.length < 2 || cleanedOptions.length > 6) {
    return { valid: false, error: 'Provide between 2 and 6 non-empty answer options.' };
  }
  if (
    !Number.isInteger(q.correctIndex) ||
    q.correctIndex < 0 ||
    q.correctIndex >= q.options.length ||
    !q.options[q.correctIndex]?.trim()
  ) {
    return { valid: false, error: 'Select a valid non-empty correct option.' };
  }
  return { valid: true };
}

export function prepareQuizSessionQuestions(
  questions: QuizQuestion[],
  config: {
    questionCount: number;
    shuffleQuestions: boolean;
    shuffleOptions: boolean;
  },
  rng: () => number = Math.random,
): PreparedQuizQuestion[] {
  const pool = config.shuffleQuestions ? shuffleArray(questions, rng) : [...questions];
  const capped = pool.slice(0, Math.max(1, Math.min(pool.length, config.questionCount || pool.length)));

  return capped.map((q) => {
    const idxList = q.options.map((_, i) => i);
    const orderedIdx = config.shuffleOptions ? shuffleArray(idxList, rng) : idxList;
    const newCorrectIndex = orderedIdx.indexOf(q.correctIndex);
    return {
      ...q,
      options: orderedIdx.map((i) => q.options[i]),
      correctIndex: newCorrectIndex >= 0 ? newCorrectIndex : 0,
      originalOptionIndices: orderedIdx,
    };
  });
}

export interface QuizQuestionReview {
  questionId: string;
  prompt: string;
  options: string[];
  selectedIndex: number | null;
  correctIndex: number;
  explanation: string;
  status: 'correct' | 'incorrect' | 'unanswered';
}

export interface QuizScoreReport {
  totalQuestions: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  scorePercent: number;
  passed: boolean;
  reviews: QuizQuestionReview[];
}

export function scoreQuizAttempt(
  questions: QuizQuestion[],
  answers: Record<string, number | null | undefined>,
  passThresholdPercent: number,
): QuizScoreReport {
  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;

  const reviews: QuizQuestionReview[] = questions.map((q) => {
    const selected = answers[q.id];
    let status: QuizQuestionReview['status'] = 'unanswered';
    if (typeof selected !== 'number' || selected < 0 || selected >= q.options.length) {
      unansweredCount += 1;
    } else if (selected === q.correctIndex) {
      correctCount += 1;
      status = 'correct';
    } else {
      incorrectCount += 1;
      status = 'incorrect';
    }
    return {
      questionId: q.id,
      prompt: q.prompt,
      options: q.options,
      selectedIndex: typeof selected === 'number' ? selected : null,
      correctIndex: q.correctIndex,
      explanation: q.explanation,
      status,
    };
  });

  const totalQuestions = questions.length;
  const scorePercent = totalQuestions > 0 ? Number(((correctCount / totalQuestions) * 100).toFixed(2)) : 0;
  const passed = scorePercent >= Math.max(0, Math.min(100, passThresholdPercent));

  return {
    totalQuestions,
    correctCount,
    incorrectCount,
    unansweredCount,
    scorePercent,
    passed,
    reviews,
  };
}

export function parseQuizzesJsonImport(rawText: string): {
  ok: boolean;
  quizzes?: QuizDefinition[];
  error?: string;
} {
  try {
    const parsed: unknown = JSON.parse(rawText);
    const list = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { quizzes?: unknown }).quizzes)
        ? (parsed as { quizzes: unknown[] }).quizzes
        : parsed && typeof parsed === 'object' && typeof (parsed as { title?: unknown }).title === 'string'
          ? [parsed]
          : null;
    if (!list) return { ok: false, error: 'JSON must be a quiz object or array of quizzes.' };

    const quizzes: QuizDefinition[] = [];
    for (let i = 0; i < list.length; i += 1) {
      const item = list[i];
      if (!item || typeof item !== 'object') continue;
      const qz = item as Record<string, unknown>;
      const title = typeof qz.title === 'string' ? qz.title.trim() : '';
      if (!title || !Array.isArray(qz.questions)) continue;

      const validQuestions: QuizQuestion[] = [];
      for (let j = 0; j < qz.questions.length; j += 1) {
        const rawQ = qz.questions[j];
        if (!rawQ || typeof rawQ !== 'object') continue;
        const rq = rawQ as Record<string, unknown>;
        const prompt = typeof rq.prompt === 'string' ? rq.prompt.trim() : '';
        const options = Array.isArray(rq.options)
          ? rq.options.filter((o): o is string => typeof o === 'string').map((o) => o.trim()).filter(Boolean)
          : [];
        const correctIndex = typeof rq.correctIndex === 'number' ? rq.correctIndex : 0;
        const check = validateQuizQuestion({ prompt, options, correctIndex });
        if (!check.valid) continue;
        const diff: QuizDifficulty =
          rq.difficulty === 'easy' || rq.difficulty === 'medium' || rq.difficulty === 'hard'
            ? rq.difficulty
            : 'medium';
        validQuestions.push({
          id: typeof rq.id === 'string' && rq.id ? rq.id : `q-${Date.now()}-${i}-${j}`,
          prompt,
          options: options.slice(0, 6),
          correctIndex,
          explanation: typeof rq.explanation === 'string' ? rq.explanation : '',
          difficulty: diff,
          subject: typeof rq.subject === 'string' ? rq.subject : 'General',
          topic: typeof rq.topic === 'string' ? rq.topic : '',
        });
      }
      if (validQuestions.length === 0) continue;
      quizzes.push({
        id: typeof qz.id === 'string' && qz.id ? qz.id : `quiz-${Date.now()}-${i}`,
        title: title.slice(0, 120),
        description: typeof qz.description === 'string' ? qz.description.slice(0, 300) : '',
        passThresholdPercent:
          typeof qz.passThresholdPercent === 'number'
            ? Math.max(0, Math.min(100, qz.passThresholdPercent))
            : 40,
        questions: validQuestions,
      });
    }

    if (quizzes.length === 0) {
      return { ok: false, error: 'No valid quizzes with valid multiple-choice questions found.' };
    }
    return { ok: true, quizzes };
  } catch {
    return { ok: false, error: 'Malformed JSON quiz file.' };
  }
}

export function parseQuizQuestionsCsvImport(csvText: string): {
  ok: boolean;
  questions?: QuizQuestion[];
  error?: string;
} {
  const res = Papa.parse<Record<string, string>>(csvText.trim(), {
    header: true,
    skipEmptyLines: true,
  });
  if (res.errors.length > 0 && res.data.length === 0) {
    return { ok: false, error: 'Could not parse CSV.' };
  }
  const questions: QuizQuestion[] = [];
  res.data.forEach((row, idx) => {
    const prompt = (row.Question ?? row.question ?? row.Prompt ?? row.prompt ?? '').trim();
    const rawOpts = [
      row.OptionA ?? row.optionA ?? row.Option1 ?? '',
      row.OptionB ?? row.optionB ?? row.Option2 ?? '',
      row.OptionC ?? row.optionC ?? row.Option3 ?? '',
      row.OptionD ?? row.optionD ?? row.Option4 ?? '',
      row.OptionE ?? row.optionE ?? row.Option5 ?? '',
      row.OptionF ?? row.optionF ?? row.Option6 ?? '',
    ]
      .map((s) => s.trim())
      .filter(Boolean);

    const rawCorrect = (row.Correct ?? row.correct ?? row.Answer ?? row.answer ?? '1').trim();
    let correctIndex = 0;
    const upper = rawCorrect.toUpperCase();
    if (/^[A-F]$/.test(upper)) {
      correctIndex = upper.charCodeAt(0) - 65;
    } else if (/^[1-6]$/.test(rawCorrect)) {
      correctIndex = Number(rawCorrect) - 1;
    } else {
      const matched = rawOpts.findIndex((o) => o.toLowerCase() === rawCorrect.toLowerCase());
      if (matched >= 0) correctIndex = matched;
    }

    const check = validateQuizQuestion({ prompt, options: rawOpts, correctIndex });
    if (!check.valid) return;

    const rawDiff = (row.Difficulty ?? row.difficulty ?? 'medium').trim().toLowerCase();
    const difficulty: QuizDifficulty =
      rawDiff === 'easy' || rawDiff === 'hard' || rawDiff === 'medium' ? rawDiff : 'medium';

    questions.push({
      id: `csv-q-${Date.now()}-${idx}`,
      prompt,
      options: rawOpts,
      correctIndex,
      explanation: (row.Explanation ?? row.explanation ?? '').trim(),
      difficulty,
      subject: (row.Subject ?? row.subject ?? 'General').trim(),
      topic: (row.Topic ?? row.topic ?? '').trim(),
    });
  });

  if (questions.length === 0) {
    return {
      ok: false,
      error: 'No valid questions found. Expected columns: Question, OptionA, OptionB, [OptionC..F], Correct (A/B/1/2), Explanation.',
    };
  }
  return { ok: true, questions };
}

export function createDefaultQuizzes(): QuizDefinition[] {
  return [
    {
      id: 'quiz-science-aptitude',
      title: 'STEM & Quantitative Aptitude Quick Check',
      description: 'Sample quiz covering physics, computer science, and quantitative math.',
      passThresholdPercent: 50,
      questions: [
        {
          id: 'sq-1',
          prompt: 'What is the SI unit of electrical resistance?',
          options: ['Volt', 'Ampere', 'Ohm', 'Watt'],
          correctIndex: 2,
          explanation: 'Resistance R = V / I is measured in Ohms (Ω).',
          difficulty: 'easy',
          subject: 'Physics',
          topic: 'Current Electricity',
        },
        {
          id: 'sq-2',
          prompt: 'What is the worst-case time complexity of binary search on a sorted array of size n?',
          options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
          correctIndex: 1,
          explanation: 'Each comparison halves the remaining search interval, giving O(log n).',
          difficulty: 'easy',
          subject: 'Computer Science',
          topic: 'Algorithms',
        },
        {
          id: 'sq-3',
          prompt: 'If 20% of a number is 45, what is the number?',
          options: ['180', '200', '225', '250'],
          correctIndex: 2,
          explanation: '0.20 × N = 45 → N = 45 / 0.2 = 225.',
          difficulty: 'medium',
          subject: 'Mathematics',
          topic: 'Percentages',
        },
      ],
    },
  ];
}

// ---------------------------------------------------------------------------
// 4. Exam Preparation Tracker Engine
// ---------------------------------------------------------------------------

export const EXAM_TRACKER_STORAGE_KEY = 'tuttotools_edu_exam_tracker_v1';

export type TopicCompletionStatus = 'not-started' | 'in-progress' | 'completed' | 'needs-revision';
export type TopicImportance = 'critical' | 'high' | 'medium' | 'low';

export interface ExamTopic {
  id: string;
  title: string;
  status: TopicCompletionStatus;
  importance: TopicImportance;
  nextRevisionDate?: string; // YYYY-MM-DD
  revisionRepeatDays?: number;
  revisionsCompleted: number;
  lastUpdated?: string;
}

export interface ExamChapter {
  id: string;
  name: string;
  topics: ExamTopic[];
}

export interface ExamSubject {
  id: string;
  name: string;
  chapters: ExamChapter[];
}

export interface ExamRecord {
  id: string;
  name: string;
  examDate: string; // YYYY-MM-DD
  subjects: ExamSubject[];
  dailyLog: Record<string, number>; // date -> actions/topics completed
}

export interface ExamDateCountdown {
  valid: boolean;
  daysRemaining: number | null;
  status: 'invalid' | 'expired' | 'today' | 'upcoming';
  label: string;
}

export function computeExamDaysRemaining(examDateStr: string, todayIso: string): ExamDateCountdown {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(examDateStr.trim());
  const todayMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(todayIso.trim());
  if (!match || !todayMatch) {
    return { valid: false, daysRemaining: null, status: 'invalid', label: 'Invalid exam date' };
  }
  const examDt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const todayDt = new Date(Number(todayMatch[1]), Number(todayMatch[2]) - 1, Number(todayMatch[3]));
  if (
    examDt.getFullYear() !== Number(match[1]) ||
    examDt.getMonth() !== Number(match[2]) - 1 ||
    examDt.getDate() !== Number(match[3])
  ) {
    return { valid: false, daysRemaining: null, status: 'invalid', label: 'Invalid calendar date' };
  }

  const diffDays = Math.round((examDt.getTime() - todayDt.getTime()) / 86_400_000);
  if (diffDays < 0) {
    return {
      valid: true,
      daysRemaining: diffDays,
      status: 'expired',
      label: `Exam date passed (${Math.abs(diffDays)}d ago)`,
    };
  }
  if (diffDays === 0) {
    return { valid: true, daysRemaining: 0, status: 'today', label: 'Exam is today' };
  }
  return {
    valid: true,
    daysRemaining: diffDays,
    status: 'upcoming',
    label: `${diffDays} day${diffDays === 1 ? '' : 's'} remaining`,
  };
}

export interface RevisionTaskView {
  subjectId: string;
  subjectName: string;
  chapterId: string;
  chapterName: string;
  topic: ExamTopic;
  overdue: boolean;
}

export interface ExamProgressSummary {
  totalTopics: number;
  completedTopics: number;
  inProgressTopics: number;
  needsRevisionTopics: number;
  notStartedTopics: number;
  overallCompletionPercent: number;
  totalChapters: number;
  completedChapters: number;
  pendingChapters: Array<{ subjectName: string; chapterName: string; completionPercent: number }>;
  topicsRequiringRevision: RevisionTaskView[];
  overdueRevisions: RevisionTaskView[];
  upcomingRevisions: RevisionTaskView[];
  totalRevisionsCompleted: number;
  subjectProgress: Array<{
    subjectId: string;
    name: string;
    totalTopics: number;
    completedTopics: number;
    completionPercent: number;
    chapters: Array<{
      chapterId: string;
      name: string;
      totalTopics: number;
      completedTopics: number;
      completionPercent: number;
    }>;
  }>;
}

export function computeExamProgress(exam: ExamRecord, todayIso: string): ExamProgressSummary {
  let totalTopics = 0;
  let completedTopics = 0;
  let inProgressTopics = 0;
  let needsRevisionTopics = 0;
  let notStartedTopics = 0;
  let totalChapters = 0;
  let completedChapters = 0;
  let totalRevisionsCompleted = 0;

  const pendingChapters: ExamProgressSummary['pendingChapters'] = [];
  const topicsRequiringRevision: RevisionTaskView[] = [];
  const overdueRevisions: RevisionTaskView[] = [];
  const upcomingRevisions: RevisionTaskView[] = [];

  const subjectProgress = exam.subjects.map((sub) => {
    let subTotal = 0;
    let subCompleted = 0;

    const chapters = sub.chapters.map((ch) => {
      totalChapters += 1;
      let chTotal = 0;
      let chCompleted = 0;

      for (const topic of ch.topics) {
        totalTopics += 1;
        subTotal += 1;
        chTotal += 1;
        totalRevisionsCompleted += topic.revisionsCompleted || 0;

        if (topic.status === 'completed') {
          completedTopics += 1;
          subCompleted += 1;
          chCompleted += 1;
        } else if (topic.status === 'in-progress') {
          inProgressTopics += 1;
        } else if (topic.status === 'needs-revision') {
          needsRevisionTopics += 1;
        } else {
          notStartedTopics += 1;
        }

        const isOverdue = Boolean(topic.nextRevisionDate && topic.nextRevisionDate < todayIso);
        const revView: RevisionTaskView = {
          subjectId: sub.id,
          subjectName: sub.name,
          chapterId: ch.id,
          chapterName: ch.name,
          topic,
          overdue: isOverdue,
        };

        if (topic.status === 'needs-revision') {
          topicsRequiringRevision.push(revView);
        }
        if (topic.nextRevisionDate) {
          if (isOverdue) overdueRevisions.push(revView);
          else upcomingRevisions.push(revView);
        }
      }

      const chPct = chTotal > 0 ? Math.round((chCompleted / chTotal) * 100) : 0;
      if (chTotal > 0 && chCompleted === chTotal) {
        completedChapters += 1;
      } else {
        pendingChapters.push({ subjectName: sub.name, chapterName: ch.name, completionPercent: chPct });
      }

      return {
        chapterId: ch.id,
        name: ch.name,
        totalTopics: chTotal,
        completedTopics: chCompleted,
        completionPercent: chPct,
      };
    });

    return {
      subjectId: sub.id,
      name: sub.name,
      totalTopics: subTotal,
      completedTopics: subCompleted,
      completionPercent: subTotal > 0 ? Math.round((subCompleted / subTotal) * 100) : 0,
      chapters,
    };
  });

  upcomingRevisions.sort((a, b) =>
    (a.topic.nextRevisionDate ?? '').localeCompare(b.topic.nextRevisionDate ?? ''),
  );

  return {
    totalTopics,
    completedTopics,
    inProgressTopics,
    needsRevisionTopics,
    notStartedTopics,
    overallCompletionPercent: totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 100) : 0,
    totalChapters,
    completedChapters,
    pendingChapters,
    topicsRequiringRevision,
    overdueRevisions,
    upcomingRevisions,
    totalRevisionsCompleted,
    subjectProgress,
  };
}

export function markTopicRevisionCompleted(topic: ExamTopic, todayIso: string): ExamTopic {
  const repeat = topic.revisionRepeatDays && topic.revisionRepeatDays > 0 ? topic.revisionRepeatDays : 0;
  return {
    ...topic,
    revisionsCompleted: (topic.revisionsCompleted || 0) + 1,
    status: topic.status === 'needs-revision' ? 'completed' : topic.status,
    nextRevisionDate: repeat > 0 ? addDaysIsoDate(todayIso, repeat) : undefined,
    lastUpdated: todayIso,
  };
}

export function parseExamTrackerImportJson(rawText: string): {
  ok: boolean;
  exams?: ExamRecord[];
  error?: string;
} {
  try {
    const parsed: unknown = JSON.parse(rawText);
    const list = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { exams?: unknown }).exams)
        ? (parsed as { exams: unknown[] }).exams
        : null;
    if (!list) return { ok: false, error: 'JSON must include an "exams" array.' };

    const exams: ExamRecord[] = [];
    for (let i = 0; i < list.length; i += 1) {
      const e = list[i];
      if (!e || typeof e !== 'object') continue;
      const ex = e as Record<string, unknown>;
      const name = typeof ex.name === 'string' ? ex.name.trim() : '';
      const examDate = typeof ex.examDate === 'string' ? ex.examDate : '';
      if (!name) continue;
      const subjects: ExamSubject[] = Array.isArray(ex.subjects)
        ? ex.subjects
            .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
            .map((s, sIdx) => ({
              id: typeof s.id === 'string' && s.id ? s.id : `es-${i}-${sIdx}`,
              name: typeof s.name === 'string' && s.name.trim() ? s.name.trim() : `Subject ${sIdx + 1}`,
              chapters: Array.isArray(s.chapters)
                ? s.chapters
                    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
                    .map((c, cIdx) => ({
                      id: typeof c.id === 'string' && c.id ? c.id : `ec-${i}-${sIdx}-${cIdx}`,
                      name: typeof c.name === 'string' && c.name.trim() ? c.name.trim() : `Chapter ${cIdx + 1}`,
                      topics: Array.isArray(c.topics)
                        ? c.topics
                            .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
                            .map((t, tIdx) => ({
                              id: typeof t.id === 'string' && t.id ? t.id : `et-${i}-${sIdx}-${cIdx}-${tIdx}`,
                              title: typeof t.title === 'string' && t.title.trim() ? t.title.trim() : `Topic ${tIdx + 1}`,
                              status:
                                t.status === 'not-started' ||
                                t.status === 'in-progress' ||
                                t.status === 'completed' ||
                                t.status === 'needs-revision'
                                  ? t.status
                                  : 'not-started',
                              importance:
                                t.importance === 'critical' ||
                                t.importance === 'high' ||
                                t.importance === 'medium' ||
                                t.importance === 'low'
                                  ? t.importance
                                  : 'medium',
                              nextRevisionDate: typeof t.nextRevisionDate === 'string' ? t.nextRevisionDate : undefined,
                              revisionRepeatDays:
                                typeof t.revisionRepeatDays === 'number' ? t.revisionRepeatDays : undefined,
                              revisionsCompleted:
                                typeof t.revisionsCompleted === 'number' ? Math.max(0, t.revisionsCompleted) : 0,
                              lastUpdated: typeof t.lastUpdated === 'string' ? t.lastUpdated : undefined,
                            }))
                        : [],
                    }))
                : [],
            }))
        : [];
      exams.push({
        id: typeof ex.id === 'string' && ex.id ? ex.id : `exam-${Date.now()}-${i}`,
        name,
        examDate,
        subjects,
        dailyLog:
          ex.dailyLog && typeof ex.dailyLog === 'object'
            ? (ex.dailyLog as Record<string, number>)
            : {},
      });
    }
    if (exams.length === 0) return { ok: false, error: 'No valid exam records found in JSON.' };
    return { ok: true, exams };
  } catch {
    return { ok: false, error: 'Malformed JSON file.' };
  }
}

export function createDefaultExamRecords(todayIso: string): ExamRecord[] {
  return [
    {
      id: 'exam-semester-finals',
      name: 'Semester Final Examinations',
      examDate: addDaysIsoDate(todayIso, 35),
      dailyLog: {},
      subjects: [
        {
          id: 'es-1',
          name: 'Engineering Mathematics',
          chapters: [
            {
              id: 'ec-1',
              name: 'Differential Equations',
              topics: [
                {
                  id: 'et-1',
                  title: 'First-Order Linear ODEs',
                  status: 'completed',
                  importance: 'high',
                  revisionsCompleted: 1,
                  nextRevisionDate: addDaysIsoDate(todayIso, 4),
                  revisionRepeatDays: 7,
                  lastUpdated: todayIso,
                },
                {
                  id: 'et-2',
                  title: 'Laplace Transforms',
                  status: 'needs-revision',
                  importance: 'critical',
                  revisionsCompleted: 0,
                  nextRevisionDate: addDaysIsoDate(todayIso, -1),
                  revisionRepeatDays: 3,
                },
              ],
            },
            {
              id: 'ec-2',
              name: 'Vector Calculus',
              topics: [
                {
                  id: 'et-3',
                  title: 'Stokes & Divergence Theorems',
                  status: 'in-progress',
                  importance: 'high',
                  revisionsCompleted: 0,
                },
              ],
            },
          ],
        },
        {
          id: 'es-2',
          name: 'Computer Networks',
          chapters: [
            {
              id: 'ec-3',
              name: 'Transport Layer',
              topics: [
                {
                  id: 'et-4',
                  title: 'TCP Congestion Control',
                  status: 'not-started',
                  importance: 'medium',
                  revisionsCompleted: 0,
                },
              ],
            },
          ],
        },
      ],
    },
  ];
}

// ---------------------------------------------------------------------------
// 5. Study Focus Timer (Pomodoro + Timestamp-Accurate Engine)
// ---------------------------------------------------------------------------

export const FOCUS_TIMER_STORAGE_KEY = 'tuttotools_edu_focus_timer_v1';

export type FocusPhase = 'focus' | 'short-break' | 'long-break';

export interface FocusTimerSettings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  sessionsBeforeLongBreak: number;
  autoAdvance: boolean;
  soundEnabled: boolean;
  notificationsEnabled: boolean;
}

export interface FocusSessionEntry {
  id: string;
  subject: string;
  goal: string;
  phase: FocusPhase;
  minutes: number;
  completedAt: string; // ISO datetime or YYYY-MM-DDTHH:mm:ss
  date: string; // YYYY-MM-DD
}

export interface FocusTimerPersistedState {
  settings: FocusTimerSettings;
  subjects: string[];
  selectedSubject: string;
  studyGoal: string;
  phase: FocusPhase;
  isRunning: boolean;
  endEpochMs: number | null;
  remainingMs: number;
  completedFocusInCycle: number;
  history: FocusSessionEntry[];
}

export const DEFAULT_FOCUS_SETTINGS: FocusTimerSettings = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  sessionsBeforeLongBreak: 4,
  autoAdvance: false,
  soundEnabled: true,
  notificationsEnabled: false,
};

export function getPhaseDurationMs(phase: FocusPhase, settings: FocusTimerSettings): number {
  const mins =
    phase === 'focus'
      ? settings.focusMinutes
      : phase === 'short-break'
        ? settings.shortBreakMinutes
        : settings.longBreakMinutes;
  return Math.max(1, Math.min(180, Math.round(mins || 1))) * 60_000;
}

export function computeRemainingMsFromEpoch(endEpochMs: number | null, nowEpochMs: number): number {
  if (endEpochMs === null || !Number.isFinite(endEpochMs)) return 0;
  return Math.max(0, endEpochMs - nowEpochMs);
}

export function getNextFocusPhase(
  currentPhase: FocusPhase,
  completedFocusInCycle: number,
  sessionsBeforeLongBreak: number,
): { nextPhase: FocusPhase; nextCompletedFocusInCycle: number } {
  const cycleTarget = Math.max(1, Math.round(sessionsBeforeLongBreak || 4));
  if (currentPhase === 'focus') {
    const nextCount = completedFocusInCycle + 1;
    if (nextCount >= cycleTarget) {
      return { nextPhase: 'long-break', nextCompletedFocusInCycle: 0 };
    }
    return { nextPhase: 'short-break', nextCompletedFocusInCycle: nextCount };
  }
  return { nextPhase: 'focus', nextCompletedFocusInCycle: completedFocusInCycle };
}

export function computeFocusStatistics(history: FocusSessionEntry[], todayIso: string) {
  const focusEntries = history.filter((h) => h.phase === 'focus');
  const completedFocusSessions = focusEntries.length;
  const totalFocusMinutes = focusEntries.reduce((s, h) => s + h.minutes, 0);
  const todayFocusMinutes = focusEntries
    .filter((h) => h.date === todayIso)
    .reduce((s, h) => s + h.minutes, 0);
  const todaySessions = focusEntries.filter((h) => h.date === todayIso).length;

  const weekDays = Array.from({ length: 7 }, (_, i) => addDaysIsoDate(todayIso, i - 6));
  const weeklySeries = weekDays.map((date) => {
    const mins = focusEntries.filter((h) => h.date === date).reduce((s, h) => s + h.minutes, 0);
    return { date, label: date.slice(5), minutes: mins };
  });
  const weekFocusMinutes = weeklySeries.reduce((s, d) => s + d.minutes, 0);

  return {
    completedFocusSessions,
    totalFocusMinutes,
    todayFocusMinutes,
    todaySessions,
    weekFocusMinutes,
    weeklySeries,
  };
}
