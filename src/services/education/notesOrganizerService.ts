import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export type NoteColorLabel = 'slate' | 'blue' | 'emerald' | 'amber' | 'violet' | 'rose';
export type NoteSortBy = 'updatedAt' | 'createdAt' | 'title';
export type NoteViewFilter = 'active' | 'pinned' | 'favorites' | 'archived' | 'all';

export interface StudyNote {
  id: string;
  title: string;
  content: string;
  subject: string;
  chapter: string;
  topic: string;
  folder: string;
  tags: string[];
  color: NoteColorLabel;
  pinned: boolean;
  favorite: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NotesFilterOptions {
  view: NoteViewFilter;
  query: string;
  subject: string; // 'all' or subject name
  folder: string; // 'all' or folder name
  tag: string; // 'all' or tag name
  sortBy: NoteSortBy;
  sortDir?: 'asc' | 'desc';
}

export interface NotesStoreSnapshot {
  notes: StudyNote[];
  folders: string[];
  subjects: string[];
}

export const NOTES_DB_NAME = 'tuttotools_edu_notes_db_v1';
export const NOTES_STORE_NAME = 'notes_collections';
export const NOTES_COLLECTION_KEY = 'primary';
export const NOTES_FALLBACK_STORAGE_KEY = 'tuttotools_edu_notes_fallback_v1';
const NOTES_MAX_IMPORT_BYTES = 5 * 1024 * 1024; // 5 MB safety cap

const VALID_COLORS = new Set<NoteColorLabel>([
  'slate',
  'blue',
  'emerald',
  'amber',
  'violet',
  'rose',
]);

export function createStarterNotes(nowIso: string = new Date().toISOString()): StudyNote[] {
  return [
    {
      id: 'note-starter-thermo',
      title: 'Laws of Thermodynamics — Quick Revision Sheet',
      content: `# Laws of Thermodynamics

## Key Principles
- **Zeroth Law:** Defines thermal equilibrium and temperature scales.
- **First Law:** Conservation of energy (\`dQ = dU + dW\`).
- **Second Law:** Entropy of an isolated system never decreases.

## Exam Checklist
- [ ] Practice Carnot efficiency numericals
- [ ] Review isothermal vs adiabatic PV curves
- [ ] Compare heat pump COP vs refrigerator COP`,
      subject: 'Physics',
      chapter: 'Thermal Physics',
      topic: 'Thermodynamics',
      folder: 'Exam Revision',
      tags: ['physics', 'formulas', 'midterm'],
      color: 'blue',
      pinned: true,
      favorite: true,
      archived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'note-starter-essay-outline',
      title: 'Research Paper Structuring Notes',
      content: `## Academic Paragraph Structure

1. **Topic Sentence:** State the paragraph's single analytical claim clearly.
2. **Evidence:** Cite primary data, case studies, or peer-reviewed sources.
3. **Synthesis:** Explain how the evidence supports your broader thesis.

> Remember to verify formatting against your department's citation style guide before submission.`,
      subject: 'Academic Writing',
      chapter: 'Composition',
      topic: 'Essay Structure',
      folder: 'Assignments',
      tags: ['writing', 'research', 'midterm'],
      color: 'emerald',
      pinned: false,
      favorite: false,
      archived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

export function createDefaultNotesSnapshot(): NotesStoreSnapshot {
  const notes = createStarterNotes();
  return {
    notes,
    folders: ['General', 'Exam Revision', 'Assignments', 'Lecture Notes'],
    subjects: ['Physics', 'Academic Writing', 'Mathematics', 'Computer Science', 'General'],
  };
}

export function sanitizeTagList(rawTags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of rawTags) {
    const clean = raw.trim().toLowerCase().replace(/^#+/, '').slice(0, 40);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out.slice(0, 20);
}

export function normalizeStudyNote(raw: unknown): StudyNote | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : null;
  if (!id) return null;
  const title = typeof obj.title === 'string' ? obj.title.slice(0, 240) : 'Untitled Note';
  const content = typeof obj.content === 'string' ? obj.content.slice(0, 500_000) : '';
  const subject =
    typeof obj.subject === 'string' && obj.subject.trim() ? obj.subject.trim().slice(0, 80) : 'General';
  const chapter = typeof obj.chapter === 'string' ? obj.chapter.trim().slice(0, 120) : '';
  const topic = typeof obj.topic === 'string' ? obj.topic.trim().slice(0, 120) : '';
  const folder =
    typeof obj.folder === 'string' && obj.folder.trim() ? obj.folder.trim().slice(0, 80) : 'General';
  const tags = Array.isArray(obj.tags)
    ? sanitizeTagList(obj.tags.filter((t): t is string => typeof t === 'string'))
    : [];
  const color: NoteColorLabel =
    typeof obj.color === 'string' && VALID_COLORS.has(obj.color as NoteColorLabel)
      ? (obj.color as NoteColorLabel)
      : 'slate';
  const nowIso = new Date().toISOString();
  const createdAt =
    typeof obj.createdAt === 'string' && !Number.isNaN(Date.parse(obj.createdAt))
      ? obj.createdAt
      : nowIso;
  const updatedAt =
    typeof obj.updatedAt === 'string' && !Number.isNaN(Date.parse(obj.updatedAt))
      ? obj.updatedAt
      : createdAt;

  return {
    id,
    title: title || 'Untitled Note',
    content,
    subject,
    chapter,
    topic,
    folder,
    tags,
    color,
    pinned: Boolean(obj.pinned),
    favorite: Boolean(obj.favorite),
    archived: Boolean(obj.archived),
    createdAt,
    updatedAt,
  };
}

export function isValidNotesSnapshot(raw: unknown): raw is NotesStoreSnapshot {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.notes)) return false;
  const validNotes = obj.notes.map(normalizeStudyNote).filter((n): n is StudyNote => n !== null);
  return obj.notes.length === 0 || validNotes.length > 0;
}

export function createBlankNote(partial?: Partial<StudyNote>): StudyNote {
  const nowIso = new Date().toISOString();
  return {
    id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: partial?.title?.trim() || 'Untitled Study Note',
    content: partial?.content ?? '',
    subject: partial?.subject?.trim() || 'General',
    chapter: partial?.chapter?.trim() || '',
    topic: partial?.topic?.trim() || '',
    folder: partial?.folder?.trim() || 'General',
    tags: sanitizeTagList(partial?.tags ?? []),
    color: partial?.color ?? 'blue',
    pinned: Boolean(partial?.pinned),
    favorite: Boolean(partial?.favorite),
    archived: Boolean(partial?.archived),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function duplicateStudyNote(source: StudyNote): StudyNote {
  const nowIso = new Date().toISOString();
  return {
    ...source,
    id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: `${source.title} (Copy)`,
    pinned: false,
    archived: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function filterAndSortNotes(notes: StudyNote[], options: NotesFilterOptions): StudyNote[] {
  const q = options.query.trim().toLowerCase();
  const sortDir = options.sortDir ?? (options.sortBy === 'title' ? 'asc' : 'desc');

  const filtered = notes.filter((note) => {
    if (options.view === 'active' && note.archived) return false;
    if (options.view === 'pinned' && (note.archived || !note.pinned)) return false;
    if (options.view === 'favorites' && (note.archived || !note.favorite)) return false;
    if (options.view === 'archived' && !note.archived) return false;

    if (options.subject !== 'all' && note.subject !== options.subject) return false;
    if (options.folder !== 'all' && note.folder !== options.folder) return false;
    if (options.tag !== 'all' && !note.tags.includes(options.tag)) return false;

    if (q) {
      const hay = `${note.title} ${note.content} ${note.subject} ${note.chapter} ${note.topic} ${note.folder} ${note.tags.join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    // Always keep pinned notes on top within active view
    if (options.view === 'active' && a.pinned !== b.pinned) {
      return a.pinned ? -1 : 1;
    }

    let cmp: number;
    if (options.sortBy === 'title') {
      cmp = a.title.localeCompare(b.title);
    } else if (options.sortBy === 'createdAt') {
      cmp = a.createdAt.localeCompare(b.createdAt);
    } else {
      cmp = a.updatedAt.localeCompare(b.updatedAt);
    }

    return sortDir === 'asc' ? cmp : -cmp;
  });
}

export function findRelatedNotes(
  target: StudyNote | null,
  allNotes: StudyNote[],
  limit = 4,
): StudyNote[] {
  if (!target) return [];
  const targetTags = new Set(target.tags);

  return allNotes
    .filter((n) => n.id !== target.id && !n.archived)
    .map((candidate) => {
      let score = 0;
      if (candidate.subject && candidate.subject === target.subject) score += 2;
      if (candidate.chapter && target.chapter && candidate.chapter === target.chapter) score += 2;
      for (const t of candidate.tags) {
        if (targetTags.has(t)) score += 3;
      }
      return { candidate, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || b.candidate.updatedAt.localeCompare(a.candidate.updatedAt))
    .slice(0, limit)
    .map((item) => item.candidate);
}

export function countNoteStats(note: Pick<StudyNote, 'title' | 'content'>): {
  words: number;
  characters: number;
  lines: number;
  readingMinutes: number;
} {
  const plain = `${note.title}\n${note.content}`
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[.*?\]\(.*?\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .trim();

  const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
  const characters = note.content.length;
  const lines = note.content ? note.content.split(/\r?\n/).length : 0;
  const readingMinutes = words > 0 ? Math.max(1, Math.ceil(words / 200)) : 0;

  return { words, characters, lines, readingMinutes };
}

export function countMatchesInText(text: string, needle: string): number {
  const q = needle.trim().toLowerCase();
  if (!q || !text) return 0;
  const hay = text.toLowerCase();
  let count = 0;
  let idx = 0;
  while (idx <= hay.length - q.length) {
    const found = hay.indexOf(q, idx);
    if (found === -1) break;
    count += 1;
    idx = found + q.length;
  }
  return count;
}

export function exportNoteAsMarkdown(note: StudyNote): string {
  const meta: string[] = [];
  if (note.subject) meta.push(`Subject: ${note.subject}`);
  if (note.chapter) meta.push(`Chapter: ${note.chapter}`);
  if (note.topic) meta.push(`Topic: ${note.topic}`);
  if (note.folder) meta.push(`Folder: ${note.folder}`);
  if (note.tags.length > 0) meta.push(`Tags: ${note.tags.join(', ')}`);

  return [
    `# ${note.title}`,
    meta.length > 0 ? `> ${meta.join(' · ')}` : '',
    note.content,
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function exportNoteAsPlainText(note: StudyNote): string {
  const stripped = note.content
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/_(.*?)_/g, '$1')
    .replace(/`{1,3}([^`]+)`{1,3}/g, '$1');

  return [
    note.title,
    `Subject: ${note.subject}${note.chapter ? ` | Chapter: ${note.chapter}` : ''}${note.topic ? ` | Topic: ${note.topic}` : ''}`,
    `Folder: ${note.folder}${note.tags.length ? ` | Tags: ${note.tags.join(', ')}` : ''}`,
    '----------------------------------------',
    stripped,
  ].join('\n');
}

export function parseNotesJsonBackup(
  rawJson: string,
): { ok: boolean; snapshot?: NotesStoreSnapshot; importedCount?: number; error?: string } {
  if (!rawJson || !rawJson.trim()) {
    return { ok: false, error: 'Backup file is empty.' };
  }
  if (rawJson.length > NOTES_MAX_IMPORT_BYTES) {
    return { ok: false, error: 'Backup file exceeds the 5 MB safety limit.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'File is not valid JSON.' };
  }

  let candidateNotes: unknown[];
  let candidateFolders: string[] = [];
  let candidateSubjects: string[] = [];

  if (Array.isArray(parsed)) {
    candidateNotes = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (!Array.isArray(obj.notes)) {
      return { ok: false, error: 'JSON backup must contain a "notes" array.' };
    }
    candidateNotes = obj.notes;
    if (Array.isArray(obj.folders)) {
      candidateFolders = obj.folders.filter((f): f is string => typeof f === 'string' && f.trim().length > 0);
    }
    if (Array.isArray(obj.subjects)) {
      candidateSubjects = obj.subjects.filter((s): s is string => typeof s === 'string' && s.trim().length > 0);
    }
  } else {
    return { ok: false, error: 'Unrecognized JSON backup structure.' };
  }

  const normalized = candidateNotes
    .map(normalizeStudyNote)
    .filter((n): n is StudyNote => n !== null);

  if (candidateNotes.length > 0 && normalized.length === 0) {
    return { ok: false, error: 'No valid study notes found in backup file.' };
  }

  const folderSet = new Set(['General', ...candidateFolders, ...normalized.map((n) => n.folder)]);
  const subjectSet = new Set(['General', ...candidateSubjects, ...normalized.map((n) => n.subject)]);

  return {
    ok: true,
    importedCount: normalized.length,
    snapshot: {
      notes: normalized,
      folders: Array.from(folderSet),
      subjects: Array.from(subjectSet),
    },
  };
}

export function mergeImportedNotes(
  existing: NotesStoreSnapshot,
  incoming: NotesStoreSnapshot,
  mode: 'merge' | 'replace',
): NotesStoreSnapshot {
  if (mode === 'replace') {
    return {
      notes: incoming.notes,
      folders: Array.from(new Set(['General', ...incoming.folders])),
      subjects: Array.from(new Set(['General', ...incoming.subjects])),
    };
  }

  const existingIds = new Set(existing.notes.map((n) => n.id));
  const appended: StudyNote[] = [];
  for (const note of incoming.notes) {
    if (existingIds.has(note.id)) {
      const copy: StudyNote = {
        ...note,
        id: `note-imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      appended.push(copy);
    } else {
      appended.push(note);
    }
  }

  return {
    notes: [...appended, ...existing.notes],
    folders: Array.from(new Set([...existing.folders, ...incoming.folders])),
    subjects: Array.from(new Set([...existing.subjects, ...incoming.subjects])),
  };
}

function cleanPdfLine(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00B7/g, ' | ')
    .replace(/\u2022/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
}

function wrapTextToLines(text: string, maxChars: number): string[] {
  const cleaned = cleanPdfLine(text).trim();
  if (!cleaned) return [''];
  const words = cleaned.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ` ${w}`;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function exportNoteAsPdf(note: StudyNote): Promise<Blob> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(cleanPdfLine(note.title));
  pdf.setAuthor('TuttoTools Smart Notes Organizer');
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const pageW = 595.28;
  const pageH = 841.89;
  const margin = 48;
  const navy = rgb(0.06, 0.13, 0.25);
  const blue = rgb(0.15, 0.38, 0.78);
  const muted = rgb(0.38, 0.44, 0.52);

  let page = pdf.addPage([pageW, pageH]);
  let y = pageH - 54;

  const ensureSpace = (needed: number) => {
    if (y - needed < 56) {
      page = pdf.addPage([pageW, pageH]);
      y = pageH - 54;
    }
  };

  for (const tLine of wrapTextToLines(note.title || 'Study Note', 52)) {
    ensureSpace(24);
    page.drawText(tLine, { x: margin, y, size: 17, font: bold, color: navy });
    y -= 22;
  }

  const metaLine = [
    `Subject: ${note.subject}`,
    note.chapter ? `Chapter: ${note.chapter}` : '',
    note.topic ? `Topic: ${note.topic}` : '',
    `Folder: ${note.folder}`,
  ]
    .filter(Boolean)
    .join('  |  ');

  for (const mLine of wrapTextToLines(metaLine, 84)) {
    ensureSpace(14);
    page.drawText(mLine, { x: margin, y, size: 8.5, font: regular, color: muted });
    y -= 13;
  }

  y -= 6;
  page.drawLine({
    start: { x: margin, y },
    end: { x: pageW - margin, y },
    thickness: 0.7,
    color: rgb(0.84, 0.88, 0.93),
  });
  y -= 18;

  const contentLines = note.content.replace(/\r\n?/g, '\n').split('\n');
  for (const rawLine of contentLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      y -= 8;
      continue;
    }
    const isH1 = trimmed.startsWith('# ');
    const isH2 = trimmed.startsWith('## ') || trimmed.startsWith('### ');
    const isCheck = /^- \[[ xX]\]\s+/.test(trimmed);
    const plain = trimmed
      .replace(/^#{1,6}\s+/, '')
      .replace(/^- \[[ xX]\]\s+/, trimmed.startsWith('- [x]') || trimmed.startsWith('- [X]') ? '[Done] ' : '[ ] ')
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1');

    const fontSize = isH1 ? 13 : isH2 ? 11.5 : 10;
    const fontToUse = isH1 || isH2 ? bold : regular;
    const colorToUse = isH1 ? blue : isH2 ? navy : rgb(0.14, 0.17, 0.22);
    const wrapLimit = isH1 ? 66 : isH2 ? 74 : 86;

    if (isH1 || isH2) y -= 4;
    for (const wrapped of wrapTextToLines(plain, wrapLimit)) {
      ensureSpace(fontSize + 6);
      page.drawText(wrapped, { x: margin + (isCheck ? 6 : 0), y, size: fontSize, font: fontToUse, color: colorToUse });
      y -= fontSize + 5;
    }
  }

  const pages = pdf.getPages();
  pages.forEach((p, idx) => {
    p.drawText(`TuttoTools Smart Notes  |  Page ${idx + 1} of ${pages.length}`, {
      x: margin,
      y: 26,
      size: 7.5,
      font: regular,
      color: muted,
    });
  });

  const bytes = await pdf.save();
  const buf = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buf).set(bytes);
  return new Blob([buf], { type: 'application/pdf' });
}

// ---------------------------------------------------------------------------
// Hybrid IndexedDB + localStorage Persistence
// ---------------------------------------------------------------------------

export function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openNotesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbAvailable()) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(NOTES_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(NOTES_STORE_NAME)) {
        db.createObjectStore(NOTES_STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Unable to open notes database.'));
  });
}

function readNotesFromLocalFallback(): NotesStoreSnapshot | null {
  try {
    const raw = window.localStorage.getItem(NOTES_FALLBACK_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isValidNotesSnapshot(parsed)) return null;
    return {
      notes: parsed.notes.map(normalizeStudyNote).filter((n): n is StudyNote => n !== null),
      folders: Array.isArray(parsed.folders) && parsed.folders.length ? parsed.folders : ['General'],
      subjects: Array.isArray(parsed.subjects) && parsed.subjects.length ? parsed.subjects : ['General'],
    };
  } catch {
    return null;
  }
}

export async function loadNotesSnapshot(): Promise<{
  snapshot: NotesStoreSnapshot;
  backend: 'indexeddb' | 'localStorage';
  warning?: string;
}> {
  if (isIndexedDbAvailable()) {
    try {
      const db = await openNotesDb();
      try {
        const stored = await new Promise<{ id: string; snapshot: NotesStoreSnapshot } | undefined>(
          (resolve, reject) => {
            const tx = db.transaction(NOTES_STORE_NAME, 'readonly');
            const store = tx.objectStore(NOTES_STORE_NAME);
            const req = store.get(NOTES_COLLECTION_KEY);
            req.onsuccess = () =>
              resolve(req.result as { id: string; snapshot: NotesStoreSnapshot } | undefined);
            req.onerror = () => reject(req.error ?? new Error('Failed to read IndexedDB notes.'));
          },
        );
        if (stored && isValidNotesSnapshot(stored.snapshot)) {
          return {
            snapshot: {
              notes: stored.snapshot.notes
                .map(normalizeStudyNote)
                .filter((n): n is StudyNote => n !== null),
              folders: stored.snapshot.folders?.length ? stored.snapshot.folders : ['General'],
              subjects: stored.snapshot.subjects?.length ? stored.snapshot.subjects : ['General'],
            },
            backend: 'indexeddb',
          };
        }
      } finally {
        db.close();
      }
    } catch {
      // Fallback below
    }
  }

  const localSnap = readNotesFromLocalFallback();
  if (localSnap) {
    return { snapshot: localSnap, backend: 'localStorage' };
  }

  return {
    snapshot: createDefaultNotesSnapshot(),
    backend: isIndexedDbAvailable() ? 'indexeddb' : 'localStorage',
  };
}

export async function saveNotesSnapshot(
  snapshot: NotesStoreSnapshot,
): Promise<{ ok: boolean; backend: 'indexeddb' | 'localStorage'; error?: string }> {
  let idbOk = false;
  if (isIndexedDbAvailable()) {
    try {
      const db = await openNotesDb();
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(NOTES_STORE_NAME, 'readwrite');
          tx.objectStore(NOTES_STORE_NAME).put({ id: NOTES_COLLECTION_KEY, snapshot });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed.'));
        });
        idbOk = true;
      } finally {
        db.close();
      }
    } catch {
      idbOk = false;
    }
  }

  // Always mirror compact backup in localStorage if within quota so synchronous fallbacks succeed
  try {
    window.localStorage.setItem(NOTES_FALLBACK_STORAGE_KEY, JSON.stringify(snapshot));
    return { ok: true, backend: idbOk ? 'indexeddb' : 'localStorage' };
  } catch {
    if (idbOk) {
      return { ok: true, backend: 'indexeddb' };
    }
    return {
      ok: false,
      backend: 'localStorage',
      error: 'Browser storage quota reached or private browsing blocked saving. Export a JSON backup.',
    };
  }
}
