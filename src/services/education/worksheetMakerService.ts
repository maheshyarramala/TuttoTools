import { PDFDocument, StandardFonts, rgb, type PDFImage } from 'pdf-lib';

export type WorksheetDocType = 'assignment' | 'worksheet' | 'quiz';
export type WorksheetOrientation = 'portrait' | 'landscape';
export type WorksheetMarginPreset = 'narrow' | 'normal' | 'wide';
export type WorksheetSpacingPreset = 'compact' | 'comfortable' | 'spacious';
export type WorksheetDifficulty = 'easy' | 'medium' | 'hard';
export type WorksheetExportVersion = 'student' | 'teacher';

export type WorksheetQuestionType =
  | 'mcq'
  | 'true-false'
  | 'fill-blank'
  | 'short-answer'
  | 'long-answer'
  | 'match'
  | 'numbered-exercise'
  | 'math'
  | 'custom';

export interface WorksheetMatchPair {
  left: string;
  right: string;
}

export interface WorksheetQuestion {
  id: string;
  type: WorksheetQuestionType;
  prompt: string;
  marks: number;
  difficulty?: WorksheetDifficulty;
  instruction?: string;
  imageDataUrl?: string;
  // Type-specific fields
  options?: string[]; // mcq
  correctOptionIndex?: number; // mcq teacher key
  correctBoolean?: boolean; // true-false teacher key
  blankAnswers?: string[]; // fill-blank teacher key
  answerLines?: number; // short-answer, long-answer, math, custom
  showWorkBox?: boolean; // math
  matchPairs?: WorksheetMatchPair[]; // match
  subQuestions?: string[]; // numbered-exercise
  customTypeLabel?: string; // custom
  sampleAnswer?: string; // teacher key / marking guide
  explanation?: string; // teacher key explanation
}

export interface WorksheetDocument {
  id: string;
  docType: WorksheetDocType;
  title: string;
  institutionName: string;
  studentName: string;
  classCourse: string;
  subject: string;
  chapterTopic: string;
  teacherName: string;
  date: string;
  instructions: string;
  orientation: WorksheetOrientation;
  marginPreset: WorksheetMarginPreset;
  questionSpacing: WorksheetSpacingPreset;
  headerText: string;
  footerText: string;
  showPageNumbers: boolean;
  showStudentFieldsHeader: boolean;
  logoDataUrl?: string;
  questions: WorksheetQuestion[];
  updatedAt: string;
}

export interface RenderedQuestionView {
  number: number;
  id: string;
  type: WorksheetQuestionType;
  typeLabel: string;
  prompt: string;
  marks: number;
  difficulty?: WorksheetDifficulty;
  instruction?: string;
  imageDataUrl?: string;
  options?: string[];
  answerLines?: number;
  showWorkBox?: boolean;
  matchLeftColumn?: string[];
  matchRightColumn?: { letter: string; text: string }[];
  subQuestions?: string[];
  // Strictly omitted (undefined) when version === 'student'
  answerKeySummary?: string;
  correctOptionIndex?: number;
  explanation?: string;
}

export const WORKSHEET_STORAGE_KEY = 'tuttotools_edu_worksheets_v1';
export const MAX_WORKSHEET_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_IMPORT_BYTES = 8 * 1024 * 1024; // 8 MB

export const QUESTION_TYPE_LABELS: Record<WorksheetQuestionType, string> = {
  mcq: 'Multiple Choice (MCQ)',
  'true-false': 'True / False',
  'fill-blank': 'Fill in the Blanks',
  'short-answer': 'Short Answer',
  'long-answer': 'Long Answer',
  match: 'Match the Following',
  'numbered-exercise': 'Numbered Exercise',
  math: 'Math / Numerical Problem',
  custom: 'Custom Question',
};

export function getQuestionTypeLabel(q: Pick<WorksheetQuestion, 'type' | 'customTypeLabel'>): string {
  if (q.type === 'custom' && q.customTypeLabel?.trim()) {
    return q.customTypeLabel.trim();
  }
  return QUESTION_TYPE_LABELS[q.type];
}

export function createBlankWorksheet(docType: WorksheetDocType = 'worksheet'): WorksheetDocument {
  return {
    id: `ws-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    docType,
    title: '',
    institutionName: '',
    studentName: '',
    classCourse: '',
    subject: '',
    chapterTopic: '',
    teacherName: '',
    date: new Date().toISOString().slice(0, 10),
    instructions: '',
    orientation: 'portrait',
    marginPreset: 'normal',
    questionSpacing: 'comfortable',
    headerText: '',
    footerText: '',
    showPageNumbers: true,
    showStudentFieldsHeader: true,
    questions: [],
    updatedAt: new Date().toISOString(),
  };
}

export function createDefaultQuestion(type: WorksheetQuestionType): WorksheetQuestion {
  const id = `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  switch (type) {
    case 'mcq':
      return {
        id,
        type,
        prompt: '',
        marks: 1,
        options: ['', '', '', ''],
        correctOptionIndex: 0,
        explanation: '',
      };
    case 'true-false':
      return {
        id,
        type,
        prompt: '',
        marks: 1,
        correctBoolean: true,
        explanation: '',
      };
    case 'fill-blank':
      return {
        id,
        type,
        prompt: '',
        marks: 1,
        blankAnswers: [''],
        explanation: '',
      };
    case 'short-answer':
      return {
        id,
        type,
        prompt: '',
        marks: 2,
        answerLines: 3,
        sampleAnswer: '',
      };
    case 'long-answer':
      return {
        id,
        type,
        prompt: '',
        marks: 5,
        answerLines: 7,
        sampleAnswer: '',
      };
    case 'match':
      return {
        id,
        type,
        prompt: 'Match the items in Column A with the correct items in Column B.',
        marks: 4,
        matchPairs: [
          { left: '', right: '' },
          { left: '', right: '' },
          { left: '', right: '' },
        ],
      };
    case 'numbered-exercise':
      return {
        id,
        type,
        prompt: '',
        marks: 4,
        subQuestions: ['', ''],
        sampleAnswer: '',
      };
    case 'math':
      return {
        id,
        type,
        prompt: '',
        marks: 4,
        answerLines: 5,
        showWorkBox: true,
        sampleAnswer: '',
        explanation: '',
      };
    case 'custom':
      return {
        id,
        type,
        customTypeLabel: 'Custom Task',
        prompt: '',
        marks: 2,
        answerLines: 3,
        sampleAnswer: '',
      };
  }
}

export function createSampleWorksheet(): WorksheetDocument {
  const nowIso = new Date().toISOString();
  return {
    id: `ws-sample-${Date.now()}`,
    docType: 'worksheet',
    title: 'Sample Science Practice Worksheet — Motion & Force',
    institutionName: 'Model Academy',
    studentName: '',
    classCourse: 'Grade 9 — Section A',
    subject: 'Physics',
    chapterTopic: 'Laws of Motion',
    teacherName: 'Prof. R. Verma',
    date: nowIso.slice(0, 10),
    instructions: 'Answer all questions clearly. Show working steps for numerical problems.',
    orientation: 'portrait',
    marginPreset: 'normal',
    questionSpacing: 'comfortable',
    headerText: 'Physics Practice Sheet',
    footerText: 'Student Copy',
    showPageNumbers: true,
    showStudentFieldsHeader: true,
    updatedAt: nowIso,
    questions: [
      {
        id: 'sample-q-1',
        type: 'mcq',
        prompt: 'Which SI unit is used to measure force?',
        marks: 1,
        difficulty: 'easy',
        options: ['Joule', 'Newton', 'Watt', 'Pascal'],
        correctOptionIndex: 1,
        explanation: 'Force equals mass times acceleration (kg * m/s^2), defined as 1 Newton (N).',
      },
      {
        id: 'sample-q-2',
        type: 'true-false',
        prompt: 'An object moving at constant velocity in a straight line has zero net force acting on it.',
        marks: 1,
        difficulty: 'easy',
        correctBoolean: true,
        explanation: "By Newton's First Law, zero acceleration implies zero net external force.",
      },
      {
        id: 'sample-q-3',
        type: 'fill-blank',
        prompt: "Newton's second law states that force equals ___ multiplied by ___.",
        marks: 2,
        difficulty: 'easy',
        blankAnswers: ['mass', 'acceleration'],
      },
      {
        id: 'sample-q-4',
        type: 'match',
        prompt: 'Match each physical quantity with its SI unit.',
        marks: 3,
        difficulty: 'medium',
        matchPairs: [
          { left: 'Velocity', right: 'm/s' },
          { left: 'Acceleration', right: 'm/s^2' },
          { left: 'Momentum', right: 'kg*m/s' },
        ],
      },
      {
        id: 'sample-q-5',
        type: 'math',
        prompt: 'A 4 kg cart accelerates at 2.5 m/s^2. Calculate the net force acting on the cart.',
        marks: 3,
        difficulty: 'medium',
        answerLines: 4,
        showWorkBox: true,
        sampleAnswer: 'F = m * a = 4 kg * 2.5 m/s^2 = 10 N.',
        explanation: 'Substitute m = 4 kg and a = 2.5 m/s^2 directly into F = ma.',
      },
    ],
  };
}

export function computeWorksheetStats(doc: WorksheetDocument): {
  questionCount: number;
  totalMarks: number;
  byType: Record<WorksheetQuestionType, number>;
} {
  const byType: Record<WorksheetQuestionType, number> = {
    mcq: 0,
    'true-false': 0,
    'fill-blank': 0,
    'short-answer': 0,
    'long-answer': 0,
    match: 0,
    'numbered-exercise': 0,
    math: 0,
    custom: 0,
  };
  let totalMarks = 0;
  for (const q of doc.questions) {
    byType[q.type] += 1;
    const m = Number.isFinite(q.marks) && q.marks >= 0 ? q.marks : 0;
    totalMarks += m;
  }
  return {
    questionCount: doc.questions.length,
    totalMarks: Math.round(totalMarks * 100) / 100,
    byType,
  };
}

/**
 * Deterministically permutes Column B items for matching questions in the Student version
 * so answers do not sit directly opposite their corresponding Column A row.
 */
function buildStudentRightColumn(pairs: WorksheetMatchPair[]): {
  rightColumn: { letter: string; text: string }[];
  teacherKey: string;
} {
  const n = pairs.length;
  if (n === 0) return { rightColumn: [], teacherKey: '' };

  // Deterministic cyclic + parity permutation seeded by lengths so it differs from 0..n-1 when n >= 2
  const indices = Array.from({ length: n }, (_, i) => i);
  if (n >= 2) {
    const shifted = [...indices.slice(1), indices[0]];
    if (n >= 4) {
      const tmp = shifted[1];
      shifted[1] = shifted[n - 1];
      shifted[n - 1] = tmp;
    }
    for (let i = 0; i < n; i += 1) indices[i] = shifted[i];
  }

  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const rightColumn = indices.map((origIdx, pos) => ({
    letter: letters[pos % letters.length],
    text: pairs[origIdx]?.right ?? '',
  }));

  const keyParts = pairs.map((pair, origIdx) => {
    const pos = indices.indexOf(origIdx);
    const letter = letters[pos % letters.length];
    return `${origIdx + 1} -> (${letter}) ${pair.right}`;
  });

  return {
    rightColumn,
    teacherKey: keyParts.join(' | '),
  };
}

export function buildTeacherAnswerKeySummary(q: WorksheetQuestion): string {
  switch (q.type) {
    case 'mcq': {
      const idx = q.correctOptionIndex ?? 0;
      const optText = q.options?.[idx]?.trim();
      const letter = String.fromCharCode(65 + idx);
      return optText ? `Option ${letter}: ${optText}` : `Option ${letter}`;
    }
    case 'true-false':
      return q.correctBoolean === false ? 'False' : 'True';
    case 'fill-blank': {
      const answers = (q.blankAnswers ?? []).map((a) => a.trim()).filter(Boolean);
      return answers.length > 0 ? answers.join(' | ') : 'No blank answers entered';
    }
    case 'match': {
      const pairs = q.matchPairs ?? [];
      const { teacherKey } = buildStudentRightColumn(pairs);
      return teacherKey || 'No matching pairs entered';
    }
    case 'short-answer':
    case 'long-answer':
    case 'numbered-exercise':
    case 'math':
    case 'custom':
      return q.sampleAnswer?.trim() || 'No sample answer / marking guide entered';
  }
}

/**
 * Produces a clean view model strictly separating Student vs Teacher content.
 * Student mode guarantees zero answer keys, solutions, or explanations are present.
 */
export function buildWorksheetRenderModel(
  doc: WorksheetDocument,
  version: WorksheetExportVersion,
): RenderedQuestionView[] {
  return doc.questions.map((q, idx) => {
    const base: RenderedQuestionView = {
      number: idx + 1,
      id: q.id,
      type: q.type,
      typeLabel: getQuestionTypeLabel(q),
      prompt: q.prompt,
      marks: Number.isFinite(q.marks) && q.marks >= 0 ? q.marks : 0,
      difficulty: q.difficulty,
      instruction: q.instruction?.trim() || undefined,
      imageDataUrl: q.imageDataUrl,
      options: q.type === 'mcq' ? q.options : undefined,
      answerLines: q.answerLines,
      showWorkBox: q.showWorkBox,
      subQuestions: q.type === 'numbered-exercise' ? q.subQuestions : undefined,
    };

    if (q.type === 'match') {
      const pairs = q.matchPairs ?? [];
      const { rightColumn } = buildStudentRightColumn(pairs);
      base.matchLeftColumn = pairs.map((p) => p.left);
      base.matchRightColumn = rightColumn;
    }

    if (version === 'teacher') {
      base.answerKeySummary = buildTeacherAnswerKeySummary(q);
      base.correctOptionIndex = q.type === 'mcq' ? q.correctOptionIndex : undefined;
      base.explanation = q.explanation?.trim() || undefined;
    }

    return base;
  });
}

export function duplicateWorksheetQuestion(source: WorksheetQuestion): WorksheetQuestion {
  return {
    ...source,
    id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    options: source.options ? [...source.options] : undefined,
    blankAnswers: source.blankAnswers ? [...source.blankAnswers] : undefined,
    matchPairs: source.matchPairs ? source.matchPairs.map((p) => ({ ...p })) : undefined,
    subQuestions: source.subQuestions ? [...source.subQuestions] : undefined,
  };
}

export function duplicateWorksheetDocument(doc: WorksheetDocument): WorksheetDocument {
  return {
    ...doc,
    id: `ws-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: doc.title ? `${doc.title} (Copy)` : 'Untitled Worksheet (Copy)',
    questions: doc.questions.map((q) => duplicateWorksheetQuestion(q)),
    updatedAt: new Date().toISOString(),
  };
}

export function sanitizeWorksheetDocument(raw: unknown): WorksheetDocument | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.questions)) return null;

  const validTypes = new Set<WorksheetQuestionType>(Object.keys(QUESTION_TYPE_LABELS) as WorksheetQuestionType[]);
  const questions: WorksheetQuestion[] = [];
  for (const item of obj.questions) {
    if (!item || typeof item !== 'object') continue;
    const q = item as Record<string, unknown>;
    const type: WorksheetQuestionType =
      typeof q.type === 'string' && validTypes.has(q.type as WorksheetQuestionType)
        ? (q.type as WorksheetQuestionType)
        : 'short-answer';
    const marks = typeof q.marks === 'number' && Number.isFinite(q.marks) && q.marks >= 0 ? q.marks : 1;
    questions.push({
      id: typeof q.id === 'string' && q.id.trim() ? q.id : `q-${questions.length + 1}`,
      type,
      prompt: typeof q.prompt === 'string' ? q.prompt.slice(0, 5000) : '',
      marks,
      difficulty:
        q.difficulty === 'easy' || q.difficulty === 'medium' || q.difficulty === 'hard'
          ? q.difficulty
          : undefined,
      instruction: typeof q.instruction === 'string' ? q.instruction.slice(0, 600) : undefined,
      imageDataUrl: isSafeImageDataUrl(q.imageDataUrl) ? q.imageDataUrl : undefined,
      options: Array.isArray(q.options)
        ? q.options.filter((o): o is string => typeof o === 'string').slice(0, 8)
        : undefined,
      correctOptionIndex:
        typeof q.correctOptionIndex === 'number' && Number.isInteger(q.correctOptionIndex)
          ? Math.max(0, q.correctOptionIndex)
          : undefined,
      correctBoolean: typeof q.correctBoolean === 'boolean' ? q.correctBoolean : undefined,
      blankAnswers: Array.isArray(q.blankAnswers)
        ? q.blankAnswers.filter((a): a is string => typeof a === 'string').slice(0, 12)
        : undefined,
      answerLines:
        typeof q.answerLines === 'number' && Number.isFinite(q.answerLines)
          ? Math.max(1, Math.min(20, Math.round(q.answerLines)))
          : undefined,
      showWorkBox: typeof q.showWorkBox === 'boolean' ? q.showWorkBox : undefined,
      matchPairs: Array.isArray(q.matchPairs)
        ? q.matchPairs
            .filter(
              (p): p is WorksheetMatchPair =>
                Boolean(p) &&
                typeof p === 'object' &&
                typeof (p as WorksheetMatchPair).left === 'string' &&
                typeof (p as WorksheetMatchPair).right === 'string',
            )
            .slice(0, 15)
        : undefined,
      subQuestions: Array.isArray(q.subQuestions)
        ? q.subQuestions.filter((s): s is string => typeof s === 'string').slice(0, 15)
        : undefined,
      customTypeLabel: typeof q.customTypeLabel === 'string' ? q.customTypeLabel.slice(0, 80) : undefined,
      sampleAnswer: typeof q.sampleAnswer === 'string' ? q.sampleAnswer.slice(0, 4000) : undefined,
      explanation: typeof q.explanation === 'string' ? q.explanation.slice(0, 2000) : undefined,
    });
  }

  return {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : `ws-${Date.now()}`,
    docType:
      obj.docType === 'assignment' || obj.docType === 'quiz' || obj.docType === 'worksheet'
        ? obj.docType
        : 'worksheet',
    title: typeof obj.title === 'string' ? obj.title.slice(0, 240) : '',
    institutionName: typeof obj.institutionName === 'string' ? obj.institutionName.slice(0, 200) : '',
    studentName: typeof obj.studentName === 'string' ? obj.studentName.slice(0, 160) : '',
    classCourse: typeof obj.classCourse === 'string' ? obj.classCourse.slice(0, 120) : '',
    subject: typeof obj.subject === 'string' ? obj.subject.slice(0, 120) : '',
    chapterTopic: typeof obj.chapterTopic === 'string' ? obj.chapterTopic.slice(0, 160) : '',
    teacherName: typeof obj.teacherName === 'string' ? obj.teacherName.slice(0, 160) : '',
    date: typeof obj.date === 'string' ? obj.date.slice(0, 40) : '',
    instructions: typeof obj.instructions === 'string' ? obj.instructions.slice(0, 2000) : '',
    orientation: obj.orientation === 'landscape' ? 'landscape' : 'portrait',
    marginPreset:
      obj.marginPreset === 'narrow' || obj.marginPreset === 'wide' ? obj.marginPreset : 'normal',
    questionSpacing:
      obj.questionSpacing === 'compact' || obj.questionSpacing === 'spacious'
        ? obj.questionSpacing
        : 'comfortable',
    headerText: typeof obj.headerText === 'string' ? obj.headerText.slice(0, 160) : '',
    footerText: typeof obj.footerText === 'string' ? obj.footerText.slice(0, 160) : '',
    showPageNumbers: obj.showPageNumbers !== false,
    showStudentFieldsHeader: obj.showStudentFieldsHeader !== false,
    logoDataUrl: isSafeImageDataUrl(obj.logoDataUrl) ? obj.logoDataUrl : undefined,
    questions,
    updatedAt:
      typeof obj.updatedAt === 'string' && !Number.isNaN(Date.parse(obj.updatedAt))
        ? obj.updatedAt
        : new Date().toISOString(),
  };
}

export function isSafeImageDataUrl(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  return (
    val.startsWith('data:image/png;base64,') ||
    val.startsWith('data:image/jpeg;base64,') ||
    val.startsWith('data:image/jpg;base64,')
  );
}

export async function readValidatedImageDataUrl(file: File): Promise<{
  ok: boolean;
  dataUrl?: string;
  error?: string;
}> {
  if (file.size > MAX_WORKSHEET_IMAGE_BYTES) {
    return { ok: false, error: 'Image file exceeds the 2 MB size limit.' };
  }
  const lowerName = file.name.toLowerCase();
  const isPngMime = file.type === 'image/png' || lowerName.endsWith('.png');
  const isJpegMime =
    file.type === 'image/jpeg' ||
    file.type === 'image/jpg' ||
    lowerName.endsWith('.jpg') ||
    lowerName.endsWith('.jpeg');

  if (!isPngMime && !isJpegMime) {
    return { ok: false, error: 'Only PNG and JPEG images are supported for PDF embedding.' };
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const looksPng =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47;
  const looksJpeg =
    bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

  if (!looksPng && !looksJpeg) {
    return { ok: false, error: 'File header does not match a valid PNG or JPEG image.' };
  }

  const mime = looksPng ? 'image/png' : 'image/jpeg';
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return {
    ok: true,
    dataUrl: `data:${mime};base64,${btoa(binary)}`,
  };
}

export function loadSavedWorksheet(): WorksheetDocument | null {
  try {
    const raw = window.localStorage.getItem(WORKSHEET_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return sanitizeWorksheetDocument(parsed);
  } catch {
    return null;
  }
}

export function saveWorksheetLocally(doc: WorksheetDocument): boolean {
  try {
    window.localStorage.setItem(WORKSHEET_STORAGE_KEY, JSON.stringify(doc));
    return true;
  } catch {
    return false;
  }
}

export function parseWorksheetJsonImport(rawJson: string): {
  ok: boolean;
  document?: WorksheetDocument;
  error?: string;
} {
  if (!rawJson || !rawJson.trim()) {
    return { ok: false, error: 'Worksheet JSON file is empty.' };
  }
  if (rawJson.length > MAX_IMPORT_BYTES) {
    return { ok: false, error: 'Worksheet JSON file exceeds the 8 MB safety limit.' };
  }
  try {
    const parsed: unknown = JSON.parse(rawJson);
    const sanitized = sanitizeWorksheetDocument(parsed);
    if (!sanitized) {
      return { ok: false, error: 'JSON file does not match the TuttoTools worksheet format.' };
    }
    return { ok: true, document: sanitized };
  } catch {
    return { ok: false, error: 'Invalid JSON syntax in imported file.' };
  }
}

// ---------------------------------------------------------------------------
// PDF Engine (A4 Portrait & Landscape, Multi-Page Pagination, Student/Teacher)
// ---------------------------------------------------------------------------

function cleanPdfText(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00B7/g, ' | ')
    .replace(/\u2022/g, '-')
    .replace(/\u2192/g, '->')
    .replace(/\u00D7/g, 'x')
    .replace(/\u00F7/g, '/')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
}

function wrapTextByChars(text: string, maxChars: number): string[] {
  const safeMax = Math.max(20, maxChars);
  const paragraphs = text.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];

  for (const para of paragraphs) {
    const cleaned = cleanPdfText(para).trim();
    if (!cleaned) {
      out.push('');
      continue;
    }
    const words = cleaned.split(/\s+/);
    let line = '';
    for (const word of words) {
      if (!line) {
        line = word;
      } else if (line.length + 1 + word.length <= safeMax) {
        line += ` ${word}`;
      } else {
        out.push(line);
        line = word;
      }
    }
    if (line) out.push(line);
  }
  return out.length > 0 ? out : [''];
}

function dataUrlToUint8Array(dataUrl: string): { mime: 'png' | 'jpeg'; bytes: Uint8Array } | null {
  const match = /^data:image\/(png|jpeg|jpg);base64,(.+)$/i.exec(dataUrl);
  if (!match) return null;
  try {
    const bin = atob(match[2]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
    return {
      mime: match[1].toLowerCase() === 'png' ? 'png' : 'jpeg',
      bytes,
    };
  } catch {
    return null;
  }
}

async function tryEmbedImage(pdf: PDFDocument, dataUrl?: string): Promise<PDFImage | null> {
  if (!dataUrl) return null;
  const decoded = dataUrlToUint8Array(dataUrl);
  if (!decoded) return null;
  try {
    return decoded.mime === 'png'
      ? await pdf.embedPng(decoded.bytes)
      : await pdf.embedJpg(decoded.bytes);
  } catch {
    return null;
  }
}

export async function generateWorksheetPdf(
  doc: WorksheetDocument,
  options: { version: WorksheetExportVersion },
): Promise<Blob> {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const oblique = await pdf.embedFont(StandardFonts.HelveticaOblique);

  const isTeacher = options.version === 'teacher';
  const docLabel =
    doc.docType === 'assignment' ? 'Assignment' : doc.docType === 'quiz' ? 'Quiz' : 'Worksheet';
  const resolvedTitle = doc.title.trim() || `${docLabel}${doc.subject ? ` - ${doc.subject}` : ''}`;

  pdf.setTitle(cleanPdfText(`${resolvedTitle}${isTeacher ? ' (Teacher Answer Key)' : ''}`));
  pdf.setAuthor(cleanPdfText(doc.teacherName || doc.institutionName || 'TuttoTools'));

  const isLandscape = doc.orientation === 'landscape';
  const pageW = isLandscape ? 841.89 : 595.28;
  const pageH = isLandscape ? 595.28 : 841.89;
  const margin = doc.marginPreset === 'narrow' ? 34 : doc.marginPreset === 'wide' ? 62 : 46;
  const contentW = pageW - margin * 2;
  const bottomLimit = 46;
  const spacingGap =
    doc.questionSpacing === 'compact' ? 12 : doc.questionSpacing === 'spacious' ? 24 : 18;
  const charsPerLine = Math.floor(contentW / 5.4);

  const navy = rgb(0.06, 0.14, 0.28);
  const blue = rgb(0.14, 0.36, 0.76);
  const emerald = rgb(0.04, 0.48, 0.34);
  const dark = rgb(0.12, 0.16, 0.22);
  const muted = rgb(0.42, 0.47, 0.54);
  const lineColor = rgb(0.82, 0.86, 0.91);

  let page = pdf.addPage([pageW, pageH]);
  let y = pageH - margin;

  const drawPageHeader = () => {
    if (!doc.headerText.trim() && !isTeacher) return;
    const headerLabel = doc.headerText.trim()
      ? cleanPdfText(doc.headerText)
      : 'TEACHER EDITION - ANSWER KEY';
    page.drawText(headerLabel, {
      x: margin,
      y: pageH - 22,
      size: 8,
      font: oblique,
      color: isTeacher ? emerald : muted,
    });
    if (doc.headerText.trim() && isTeacher) {
      page.drawText('TEACHER ANSWER KEY', {
        x: pageW - margin - 110,
        y: pageH - 22,
        size: 8,
        font: bold,
        color: emerald,
      });
    }
  };

  drawPageHeader();

  const ensureSpace = (needed: number) => {
    if (y - needed < bottomLimit) {
      page = pdf.addPage([pageW, pageH]);
      y = pageH - margin - (doc.headerText.trim() || isTeacher ? 10 : 0);
      drawPageHeader();
    }
  };

  // Optional Institution Logo
  const logoImage = await tryEmbedImage(pdf, doc.logoDataUrl);
  let headerTextX = margin;
  if (logoImage) {
    const dims = logoImage.scaleToFit(56, 44);
    page.drawImage(logoImage, {
      x: margin,
      y: y - dims.height + 6,
      width: dims.width,
      height: dims.height,
    });
    headerTextX = margin + dims.width + 12;
  }

  if (doc.institutionName.trim()) {
    page.drawText(cleanPdfText(doc.institutionName.trim()), {
      x: headerTextX,
      y,
      size: 11,
      font: bold,
      color: blue,
    });
    y -= 16;
  }

  const titleLines = wrapTextByChars(resolvedTitle, Math.floor((pageW - headerTextX - margin) / 8.5));
  for (const tLine of titleLines) {
    page.drawText(tLine, {
      x: headerTextX,
      y,
      size: 16,
      font: bold,
      color: navy,
    });
    y -= 20;
  }

  if (isTeacher) {
    page.drawText('TEACHER COPY (INCLUDES ANSWER KEY & EXPLANATIONS)', {
      x: headerTextX,
      y,
      size: 8.5,
      font: bold,
      color: emerald,
    });
    y -= 14;
  }

  if (logoImage) {
    y = Math.min(y, pageH - margin - 46);
  }

  const stats = computeWorksheetStats(doc);
  const metaParts: string[] = [
    `Type: ${docLabel}`,
    doc.subject.trim() ? `Subject: ${doc.subject.trim()}` : '',
    doc.classCourse.trim() ? `Class: ${doc.classCourse.trim()}` : '',
    doc.chapterTopic.trim() ? `Topic: ${doc.chapterTopic.trim()}` : '',
    doc.teacherName.trim() ? `Teacher: ${doc.teacherName.trim()}` : '',
    doc.date.trim() ? `Date: ${doc.date.trim()}` : '',
    `Total Marks: ${stats.totalMarks}`,
  ].filter(Boolean);

  if (metaParts.length > 0) {
    for (const mLine of wrapTextByChars(metaParts.join('  |  '), charsPerLine + 10)) {
      ensureSpace(14);
      page.drawText(mLine, { x: margin, y, size: 8.5, font: regular, color: muted });
      y -= 13;
    }
  }

  if (doc.showStudentFieldsHeader) {
    ensureSpace(26);
    y -= 4;
    const studentNameValue = doc.studentName.trim()
      ? `Student Name: ${cleanPdfText(doc.studentName.trim())}`
      : 'Student Name: ______________________________';
    page.drawText(studentNameValue, { x: margin, y, size: 9.5, font: bold, color: dark });
    page.drawText('Roll / ID: _______________   Score: ____ / ' + stats.totalMarks, {
      x: Math.max(margin + 250, pageW - margin - 210),
      y,
      size: 9.5,
      font: regular,
      color: dark,
    });
    y -= 16;
  }

  page.drawLine({
    start: { x: margin, y },
    end: { x: pageW - margin, y },
    thickness: 0.9,
    color: lineColor,
  });
  y -= 14;

  if (doc.instructions.trim()) {
    ensureSpace(26);
    page.drawText('Instructions:', { x: margin, y, size: 9.5, font: bold, color: navy });
    y -= 13;
    for (const iLine of wrapTextByChars(doc.instructions, charsPerLine)) {
      ensureSpace(14);
      page.drawText(iLine, { x: margin, y, size: 9, font: oblique, color: dark });
      y -= 12;
    }
    y -= 6;
  }

  const renderQuestions = buildWorksheetRenderModel(doc, options.version);
  if (renderQuestions.length === 0) {
    ensureSpace(24);
    page.drawText('No questions added to this worksheet yet.', {
      x: margin,
      y,
      size: 10,
      font: oblique,
      color: muted,
    });
    y -= 18;
  }

  for (const rq of renderQuestions) {
    ensureSpace(44);
    const marksBadge = `[${rq.marks} ${rq.marks === 1 ? 'mark' : 'marks'}]`;
    const headerStr = `Q${rq.number}. ${rq.prompt.trim() || '(Question prompt not entered)'}`;
    const qLines = wrapTextByChars(headerStr, charsPerLine - 10);

    // Draw question prompt with marks aligned right on first line
    for (let i = 0; i < qLines.length; i += 1) {
      ensureSpace(15);
      page.drawText(qLines[i], { x: margin, y, size: 10.5, font: bold, color: dark });
      if (i === 0) {
        page.drawText(marksBadge, {
          x: pageW - margin - 60,
          y,
          size: 9,
          font: bold,
          color: blue,
        });
      }
      y -= 14;
    }

    if (rq.instruction) {
      for (const line of wrapTextByChars(rq.instruction, charsPerLine)) {
        ensureSpace(13);
        page.drawText(line, { x: margin + 10, y, size: 8.5, font: oblique, color: muted });
        y -= 12;
      }
    }

    const qImage = await tryEmbedImage(pdf, rq.imageDataUrl);
    if (qImage) {
      const dims = qImage.scaleToFit(Math.min(260, contentW - 20), 150);
      ensureSpace(dims.height + 12);
      page.drawImage(qImage, {
        x: margin + 12,
        y: y - dims.height,
        width: dims.width,
        height: dims.height,
      });
      y -= dims.height + 10;
    }

    if (rq.type === 'mcq' && rq.options) {
      rq.options.forEach((opt, optIdx) => {
        const letter = String.fromCharCode(65 + optIdx);
        const text = `(${letter}) ${opt.trim() || '_________'}`;
        const isCorrect = isTeacher && rq.correctOptionIndex === optIdx;
        const wrapped = wrapTextByChars(isCorrect ? `${text}  [CORRECT]` : text, charsPerLine - 4);
        for (const w of wrapped) {
          ensureSpace(14);
          page.drawText(w, {
            x: margin + 14,
            y,
            size: 9.5,
            font: isCorrect ? bold : regular,
            color: isCorrect ? emerald : dark,
          });
          y -= 13;
        }
      });
    } else if (rq.type === 'true-false') {
      ensureSpace(18);
      page.drawText('(  ) True     (  ) False', {
        x: margin + 14,
        y,
        size: 9.5,
        font: regular,
        color: dark,
      });
      y -= 14;
    } else if (rq.type === 'fill-blank') {
      // Blank underscores are inside the prompt itself
      y -= 2;
    } else if (rq.type === 'match' && rq.matchLeftColumn && rq.matchRightColumn) {
      const rowCount = Math.max(rq.matchLeftColumn.length, rq.matchRightColumn.length);
      const colBStartX = margin + contentW * 0.52;
      for (let r = 0; r < rowCount; r += 1) {
        ensureSpace(16);
        const leftText = `${r + 1}. ${cleanPdfText(rq.matchLeftColumn[r] ?? '')}`;
        const rightItem = rq.matchRightColumn[r];
        const rightText = rightItem ? `(${rightItem.letter}) ${cleanPdfText(rightItem.text)}` : '';
        page.drawText(leftText.slice(0, 42), { x: margin + 12, y, size: 9.5, font: regular, color: dark });
        page.drawText(rightText.slice(0, 42), { x: colBStartX, y, size: 9.5, font: regular, color: dark });
        y -= 14;
      }
    } else if (rq.type === 'numbered-exercise' && rq.subQuestions) {
      rq.subQuestions.forEach((sub, sIdx) => {
        const subLines = wrapTextByChars(`${sIdx + 1}) ${sub.trim() || '________'}`, charsPerLine - 6);
        for (const sl of subLines) {
          ensureSpace(15);
          page.drawText(sl, { x: margin + 14, y, size: 9.5, font: regular, color: dark });
          y -= 13;
        }
        if (!isTeacher) {
          ensureSpace(18);
          page.drawLine({
            start: { x: margin + 20, y: y - 4 },
            end: { x: pageW - margin, y: y - 4 },
            thickness: 0.45,
            color: lineColor,
          });
          y -= 16;
        }
      });
    } else if (
      (rq.type === 'short-answer' ||
        rq.type === 'long-answer' ||
        rq.type === 'math' ||
        rq.type === 'custom') &&
      !isTeacher
    ) {
      const linesCount = Math.max(1, Math.min(14, rq.answerLines ?? 3));
      if (rq.type === 'math' && rq.showWorkBox) {
        const boxHeight = linesCount * 16 + 10;
        ensureSpace(boxHeight + 8);
        page.drawRectangle({
          x: margin + 12,
          y: y - boxHeight,
          width: contentW - 12,
          height: boxHeight,
          borderColor: lineColor,
          borderWidth: 0.7,
        });
        page.drawText('Show your work:', {
          x: margin + 18,
          y: y - 12,
          size: 7.5,
          font: oblique,
          color: muted,
        });
        y -= boxHeight + 6;
      } else {
        for (let l = 0; l < linesCount; l += 1) {
          ensureSpace(18);
          page.drawLine({
            start: { x: margin + 12, y: y - 6 },
            end: { x: pageW - margin, y: y - 6 },
            thickness: 0.5,
            color: lineColor,
          });
          y -= 16;
        }
      }
    }

    // Teacher-only block — NEVER executed when options.version === 'student'
    if (isTeacher && rq.answerKeySummary) {
      for (const aLine of wrapTextByChars(`Answer Key: ${rq.answerKeySummary}`, charsPerLine - 4)) {
        ensureSpace(14);
        page.drawText(aLine, { x: margin + 12, y, size: 9, font: bold, color: emerald });
        y -= 13;
      }
      if (rq.explanation) {
        for (const eLine of wrapTextByChars(`Explanation: ${rq.explanation}`, charsPerLine - 4)) {
          ensureSpace(13);
          page.drawText(eLine, { x: margin + 12, y, size: 8.5, font: oblique, color: muted });
          y -= 12;
        }
      }
    }

    y -= spacingGap;
  }

  const allPages = pdf.getPages();
  allPages.forEach((p, idx) => {
    const footerLeft = doc.footerText.trim()
      ? cleanPdfText(doc.footerText.trim())
      : isTeacher
        ? 'Teacher Answer Key'
        : docLabel;
    p.drawText(footerLeft, {
      x: margin,
      y: 22,
      size: 8,
      font: regular,
      color: muted,
    });
    if (doc.showPageNumbers) {
      p.drawText(`Page ${idx + 1} of ${allPages.length}`, {
        x: pageW - margin - 62,
        y: 22,
        size: 8,
        font: regular,
        color: muted,
      });
    }
  });

  const savedBytes = await pdf.save();
  const buf = new ArrayBuffer(savedBytes.byteLength);
  new Uint8Array(buf).set(savedBytes);
  return new Blob([buf], { type: 'application/pdf' });
}
