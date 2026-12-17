import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PDFDocument } from 'pdf-lib';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { ThemeProvider } from '../hooks/useTheme';
import { ToastProvider } from '../hooks/useToast';
import { getToolBySlug } from '../registry/toolRegistry';
import { renderSafeMarkdown } from '../services/developer/markdownService';
import {
  buildBibliographyList,
  createBlankAuthor,
  createBlankSource,
  exportBibliographyDocx,
  exportBibliographyPdf,
  exportBibliographyText,
  formatCitation,
  parseCitationsJsonImport,
} from '../services/education/citationGeneratorService';
import {
  analyzeEssay,
  detectScriptSuitability,
  formatEssayAnalysisReport,
} from '../services/education/essayCheckerService';
import {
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
  parseNotesJsonBackup,
  saveNotesSnapshot,
} from '../services/education/notesOrganizerService';
import {
  buildWorksheetRenderModel,
  computeWorksheetStats,
  createBlankWorksheet,
  createDefaultQuestion,
  createSampleWorksheet,
  duplicateWorksheetDocument,
  generateWorksheetPdf,
  parseWorksheetJsonImport,
  type WorksheetQuestionType,
} from '../services/education/worksheetMakerService';
import {
  clearToolHandoff,
  consumeToolHandoff,
  getHandoffDestinationsForOutput,
  stageToolHandoff,
} from '../services/toolHandoffService';
import AssignmentWorksheetMakerTool from '../tools/education/AssignmentWorksheetMakerTool';
import CitationGeneratorTool from '../tools/education/CitationGeneratorTool';
import EssayReadabilityCheckerTool from '../tools/education/EssayReadabilityCheckerTool';
import SmartNotesOrganizerTool from '../tools/education/SmartNotesOrganizerTool';

function wrapTool(ui: React.ReactNode) {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </ToastProvider>
    </ThemeProvider>,
  );
}

describe('Education Tools Batch C — Academic Writing, Notes & Assignment Suite', () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearToolHandoff();
  });

  // =========================================================================
  // 1. Smart Notes Organizer
  // =========================================================================
  describe('Smart Notes Organizer', () => {
    it('supports note CRUD, duplication, filtering, tags, archive/restore, and related notes', async () => {
      const n1 = createBlankNote({
        title: 'Organic Chemistry Mechanisms',
        content: '# SN1 vs SN2\nCarbocation stability matters.',
        subject: 'Chemistry',
        chapter: 'Halides',
        folder: 'Exam Revision',
        tags: ['chemistry', 'mechanisms'],
        pinned: true,
      });
      const n2 = createBlankNote({
        title: 'Linear Algebra Eigenvalues',
        content: 'Characteristic polynomial det(A - lambda I) = 0.',
        subject: 'Mathematics',
        folder: 'Lecture Notes',
        tags: ['math'],
      });
      const n3 = createBlankNote({
        title: 'Chemistry Lab Safety',
        content: 'Always wear goggles.',
        subject: 'Chemistry',
        folder: 'General',
        tags: ['chemistry'],
        archived: true,
      });

      const dup = duplicateStudyNote(n1);
      expect(dup.title).toContain('(Copy)');
      expect(dup.pinned).toBe(false);

      const active = filterAndSortNotes([n2, n1, n3], {
        view: 'active',
        query: '',
        subject: 'all',
        folder: 'all',
        tag: 'all',
        sortBy: 'updatedAt',
      });
      expect(active.map((n) => n.id)).toEqual([n1.id, n2.id]); // pinned first

      const tagMatched = filterAndSortNotes([n1, n2, n3], {
        view: 'all',
        query: '',
        subject: 'all',
        folder: 'all',
        tag: 'chemistry',
        sortBy: 'title',
      });
      expect(tagMatched).toHaveLength(2);

      const archivedOnly = filterAndSortNotes([n1, n2, n3], {
        view: 'archived',
        query: '',
        subject: 'all',
        folder: 'all',
        tag: 'all',
        sortBy: 'updatedAt',
      });
      expect(archivedOnly.map((n) => n.id)).toEqual([n3.id]);

      const related = findRelatedNotes(n1, [n1, dup, n2, n3]);
      expect(related[0]?.id).toBe(dup.id);
    });

    it('sanitizes XSS payloads in Markdown preview and exports clean Markdown, TXT, JSON, and PDF', async () => {
      const unsafeNote = createBlankNote({
        title: 'Security Check Note',
        content:
          '# Heading\n<script>window.__xss=1</script><img src="x" onerror="alert(1)">\n[Bad Link](javascript:alert(2))',
      });

      const { safeHtml } = renderSafeMarkdown(unsafeNote.content);
      expect(safeHtml).not.toContain('<script');
      expect(safeHtml).not.toContain('onerror=');
      expect(safeHtml).not.toContain('javascript:');

      const md = exportNoteAsMarkdown(unsafeNote);
      expect(md).toContain('# Security Check Note');
      const txt = exportNoteAsPlainText(unsafeNote);
      expect(txt).toContain('Security Check Note');
      const stats = countNoteStats(unsafeNote);
      expect(stats.words).toBeGreaterThan(2);

      const pdfBlob = await exportNoteAsPdf(unsafeNote);
      expect(pdfBlob.type).toBe('application/pdf');
      const header = new TextDecoder().decode(new Uint8Array(await pdfBlob.arrayBuffer()).slice(0, 5));
      expect(header).toBe('%PDF-');
    });

    it('validates JSON backups, rejects malformed JSON, and persists to localStorage fallback', async () => {
      const snap = createDefaultNotesSnapshot();
      const saveRes = await saveNotesSnapshot(snap);
      expect(saveRes.ok).toBe(true);

      const loaded = await loadNotesSnapshot();
      expect(loaded.snapshot.notes.length).toBeGreaterThanOrEqual(2);

      const badJson = parseNotesJsonBackup('{not valid json');
      expect(badJson.ok).toBe(false);

      const wrongSchema = parseNotesJsonBackup('{"foo": 123}');
      expect(wrongSchema.ok).toBe(false);

      const validJson = parseNotesJsonBackup(JSON.stringify(snap));
      expect(validJson.ok).toBe(true);
      expect(validJson.snapshot?.notes.length).toBe(snap.notes.length);

      const merged = mergeImportedNotes(snap, validJson.snapshot!, 'merge');
      expect(merged.notes.length).toBe(snap.notes.length * 2);
    });

    it('renders SmartNotesOrganizerTool and creates/searches notes interactively', async () => {
      const user = userEvent.setup();
      const tool = getToolBySlug('smart-notes-organizer')!;
      wrapTool(<SmartNotesOrganizerTool tool={tool} />);

      const newBtn = await screen.findByRole('button', { name: /New Note/i });
      await user.click(newBtn);

      const titleInput = screen.getByLabelText(/Note title/i);
      await user.clear(titleInput);
      await user.type(titleInput, 'Quantum Mechanics Cheat Sheet');

      const searchInput = screen.getByLabelText(/Search notes/i);
      await user.type(searchInput, 'Quantum Mechanics');
      expect(screen.getAllByText(/Quantum Mechanics Cheat Sheet/i).length).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // 2. Assignment & Worksheet Maker
  // =========================================================================
  describe('Assignment & Worksheet Maker', () => {
    it('supports all 9 question types, computes total marks, duplicates, and imports/exports JSON', () => {
      const allTypes: WorksheetQuestionType[] = [
        'mcq',
        'true-false',
        'fill-blank',
        'short-answer',
        'long-answer',
        'match',
        'numbered-exercise',
        'math',
        'custom',
      ];
      const doc = createBlankWorksheet('assignment');
      doc.title = 'Midterm Diagnostic';
      doc.questions = allTypes.map((t, idx) => ({
        ...createDefaultQuestion(t),
        prompt: `Prompt ${idx + 1}`,
        marks: idx + 1,
      }));

      const stats = computeWorksheetStats(doc);
      expect(stats.questionCount).toBe(9);
      expect(stats.totalMarks).toBe(45);

      const copy = duplicateWorksheetDocument(doc);
      expect(copy.title).toContain('(Copy)');
      expect(copy.questions).toHaveLength(9);

      const parsed = parseWorksheetJsonImport(JSON.stringify(doc));
      expect(parsed.ok).toBe(true);
      expect(parsed.document?.questions).toHaveLength(9);

      expect(parseWorksheetJsonImport('{"bad":true}').ok).toBe(false);
    });

    it('strictly excludes all answer keys and explanations from Student view and Student PDF', async () => {
      const doc = createSampleWorksheet();
      const studentModel = buildWorksheetRenderModel(doc, 'student');
      const teacherModel = buildWorksheetRenderModel(doc, 'teacher');

      for (const q of studentModel) {
        expect(q.answerKeySummary).toBeUndefined();
        expect(q.correctOptionIndex).toBeUndefined();
        expect(q.explanation).toBeUndefined();
      }
      expect(teacherModel[0]?.answerKeySummary).toContain('Newton');
      expect(teacherModel[0]?.explanation).toContain('mass times acceleration');

      // Ensure PDFs generate cleanly without compression mismatch or leaking keys
      const studentPdfBlob = await generateWorksheetPdf(doc, { version: 'student' });
      const teacherPdfBlob = await generateWorksheetPdf(doc, { version: 'teacher' });

      const studentPdfDoc = await PDFDocument.load(await studentPdfBlob.arrayBuffer());
      const teacherPdfDoc = await PDFDocument.load(await teacherPdfBlob.arrayBuffer());
      expect(studentPdfDoc.getPageCount()).toBeGreaterThanOrEqual(1);
      expect(teacherPdfDoc.getPageCount()).toBeGreaterThanOrEqual(1);
      expect(teacherPdfDoc.getTitle()).toContain('Teacher Answer Key');
      expect(studentPdfDoc.getTitle()).not.toContain('Teacher Answer Key');

      // Inspect raw PDF bytes text — student PDF never contains teacher-only key marker
      const studentRaw = new TextDecoder('latin1').decode(new Uint8Array(await studentPdfBlob.arrayBuffer()));
      expect(studentRaw).not.toContain('TEACHER COPY');
      expect(studentRaw).not.toContain('TEACHER ANSWER KEY');
    });

    it('paginates multi-page worksheets and honors A4 landscape orientation', async () => {
      const doc = createBlankWorksheet('quiz');
      doc.orientation = 'landscape';
      doc.questions = Array.from({ length: 22 }, (_, i) => ({
        ...createDefaultQuestion('short-answer'),
        prompt: `Explain thermodynamic concept number ${i + 1} with an engineering example.`,
        answerLines: 4,
        marks: 2,
      }));

      const blob = await generateWorksheetPdf(doc, { version: 'student' });
      const pdfDoc = await PDFDocument.load(await blob.arrayBuffer());
      expect(pdfDoc.getPageCount()).toBeGreaterThanOrEqual(2);
      const firstPageSize = pdfDoc.getPage(0).getSize();
      expect(firstPageSize.width).toBeGreaterThan(firstPageSize.height);
    });

    it('renders AssignmentWorksheetMakerTool and toggles Student Copy vs Teacher Key preview', async () => {
      const user = userEvent.setup();
      const tool = getToolBySlug('assignment-worksheet-maker')!;
      wrapTool(<AssignmentWorksheetMakerTool tool={tool} />);

      await user.click(screen.getByRole('button', { name: /Load Sample/i }));
      expect(screen.getByText(/Sample Science Practice Worksheet/i)).toBeInTheDocument();

      const previewSheet = screen.getByTestId('worksheet-preview-sheet');
      // Student Copy preview must NOT show Answer Key labels
      expect(within(previewSheet).queryByText(/Answer Key:/i)).not.toBeInTheDocument();

      // Switch to Teacher Key preview
      await user.click(screen.getByRole('button', { name: /^Teacher Key$/i }));
      expect(within(previewSheet).getAllByText(/Answer Key:/i).length).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // 3. Citation & Reference Generator
  // =========================================================================
  describe('Citation & Reference Generator', () => {
    it('formats APA 7, MLA 9, Chicago Author-Date & N&B, IEEE, and Harvard accurately across multi-authors', () => {
      const entry = createBlankSource('journal');
      entry.authors = [
        createBlankAuthor({ firstName: 'Ananya', middleName: 'R.', lastName: 'Sharma' }),
        createBlankAuthor({ firstName: 'David', middleName: '', lastName: 'Kim' }),
        createBlankAuthor({ firstName: 'Elena', middleName: '', lastName: 'Vargas' }),
      ];
      entry.title = 'Machine Learning Methods in Curriculum Analytics';
      entry.containerTitle = 'IEEE Transactions on Learning Technologies';
      entry.year = '2024';
      entry.volume = '17';
      entry.issue = '3';
      entry.pages = '45-59';
      entry.doi = 'https://doi.org/10.1109/TLT.2024.1001';

      const apa = formatCitation(entry, 'apa7');
      expect(apa.fullReference).toContain('Sharma, A. R., Kim, D., & Vargas, E. (2024).');
      expect(apa.fullReference).toContain('https://doi.org/10.1109/TLT.2024.1001');
      expect(apa.parentheticalCitation).toBe('(Sharma et al., 2024)');
      expect(apa.narrativeCitation).toBe('Sharma et al. (2024)');

      const mla = formatCitation(entry, 'mla9');
      expect(mla.fullReference).toContain('Sharma, Ananya R., et al.');
      expect(mla.parentheticalCitation).toBe('(Sharma et al. 45-59)');

      const chicAd = formatCitation(entry, 'chicago-ad');
      expect(chicAd.fullReference).toContain('Sharma, Ananya R., David Kim, and Elena Vargas.');
      expect(chicAd.parentheticalCitation).toBe('(Sharma, Kim, and Vargas 2024)');

      const chicNb = formatCitation(entry, 'chicago-nb');
      expect(chicNb.footnoteCitation).toContain('Ananya R. Sharma, David Kim, and Elena Vargas,');

      const ieee = formatCitation(entry, 'ieee', 2);
      expect(ieee.fullReference).toContain('[2] A. R. Sharma, D. Kim, and E. Vargas,');
      expect(ieee.fullReference).toContain('doi: 10.1109/TLT.2024.1001');
      expect(ieee.parentheticalCitation).toBe('[2]');

      const harvard = formatCitation(entry, 'harvard');
      expect(harvard.fullReference).toContain('Sharma, A.R., Kim, D. and Vargas, E. (2024)');
    });

    it('never invents missing fields and emits clear missing-field notices', () => {
      const incomplete = createBlankSource('website');
      incomplete.title = 'Open Curriculum Guide';
      const formatted = formatCitation(incomplete, 'apa7');

      expect(formatted.missingWarnings.some((w) => /Author/i.test(w))).toBe(true);
      expect(formatted.missingWarnings.some((w) => /Publication year/i.test(w))).toBe(true);
      expect(formatted.missingWarnings.some((w) => /URL/i.test(w))).toBe(true);
      expect(formatted.fullReference).toContain('(n.d.)');
      expect(formatted.fullReference).not.toContain('John Doe');
    });

    it('sorts bibliography, exports TXT, DOCX, PDF, and validates JSON imports', async () => {
      const s1 = createBlankSource('book');
      s1.authors = [createBlankAuthor({ firstName: 'Zoe', lastName: 'Zimmerman' })];
      s1.title = 'Zoology Fundamentals';
      s1.publisher = 'Science House';
      s1.year = '2021';

      const s2 = createBlankSource('book');
      s2.authors = [createBlankAuthor({ firstName: 'Aarav', lastName: 'Adhikari' })];
      s2.title = 'Astrophysics Primer';
      s2.publisher = 'Cosmos Press';
      s2.year = '2023';

      const apaList = buildBibliographyList([s1, s2], 'apa7');
      expect(apaList[0]?.entry.id).toBe(s2.id); // Alphabetical Adhikari before Zimmerman

      const ieeeList = buildBibliographyList([s1, s2], 'ieee');
      expect(ieeeList[0]?.entry.id).toBe(s1.id); // Insertion sequence [1] = s1

      const txt = exportBibliographyText([s1, s2], 'apa7');
      expect(txt).toContain('References (APA 7th Edition)');

      const docxBlob = await exportBibliographyDocx([s1, s2], 'apa7');
      const docxBytes = new Uint8Array(await docxBlob.arrayBuffer());
      expect(docxBytes[0]).toBe(0x50); // P
      expect(docxBytes[1]).toBe(0x4b); // K (ZIP container)

      const pdfBlob = await exportBibliographyPdf([s1, s2], 'apa7');
      expect(pdfBlob.type).toBe('application/pdf');

      const imported = parseCitationsJsonImport(JSON.stringify([s1, s2]));
      expect(imported.ok).toBe(true);
      expect(imported.entries).toHaveLength(2);
    });

    it('renders CitationGeneratorTool and adds a source cleanly', async () => {
      const user = userEvent.setup();
      const tool = getToolBySlug('citation-generator')!;
      wrapTool(<CitationGeneratorTool tool={tool} />);

      const titleInput = screen.getByPlaceholderText(/Title of article, book/i);
      await user.type(titleInput, 'Modern Compiler Construction');
      await user.click(screen.getByRole('button', { name: /Add to Bibliography/i }));

      expect(screen.getByText(/Added source to bibliography/i)).toBeInTheDocument();
      expect(screen.getByText(/Bibliography \(1\)/i)).toBeInTheDocument();
    });
  });

  // =========================================================================
  // 4. Essay & Readability Checker
  // =========================================================================
  describe('Essay & Readability Checker', () => {
    it('computes accurate statistics, English readability scores, and conservative diagnostics without rewriting', () => {
      const essay = `Solar energy adoption has accelerated globally. However, storage costs remain an important factor for grid operators in order to balance evening demand.\n\nGrid planners must verify the the transformer capacity carefully before connecting rural feeders to regional substations during peak agricultural pumping cycles across distant districts.`;

      const result = analyzeEssay(essay);
      expect(result.wordStats.words).toBeGreaterThan(40);
      expect(result.wordStats.paragraphs).toBe(2);
      expect(result.script.englishReadabilityApplicable).toBe(true);
      expect(result.readability).not.toBeNull();
      expect(result.readability!.fleschReadingEase).toBeGreaterThanOrEqual(0);
      expect(result.readability!.fleschKincaidGrade).toBeGreaterThanOrEqual(0);
      expect(result.readability!.gunningFogIndex).toBeGreaterThanOrEqual(0);
      expect(result.diagnostics.some((d) => d.category === 'consecutive-repeat')).toBe(true);
      expect(result.diagnostics.some((d) => d.category === 'filler-phrase')).toBe(true);

      const report = formatEssayAnalysisReport(result, 100);
      expect(report).toContain('Target Word Count:');
      expect(report).toContain('Gunning Fog Index:');
    });

    it('detects non-Latin Telugu script and hides English readability formulas cleanly', () => {
      const teluguEssay =
        'తెలుగు సాహిత్యం అత్యంత ప్రాచీనమైనది మరియు సుసంపన్నమైనది. విద్యార్థులు మాతృభాషలో ఆలోచనా శక్తిని పెంపొందించుకోవాలి.';
      const script = detectScriptSuitability(teluguEssay);
      expect(script.englishReadabilityApplicable).toBe(false);
      expect(script.detectedScripts).toContain('Telugu');

      const result = analyzeEssay(teluguEssay);
      expect(result.wordStats.words).toBeGreaterThan(8);
      expect(result.readability).toBeNull();
      expect(result.script.limitationReason).toContain('Telugu');
    });

    it('handles empty text gracefully and transfers drafts via cross-tool handoff', async () => {
      const emptyResult = analyzeEssay('   ');
      expect(emptyResult.wordStats.words).toBe(0);
      expect(emptyResult.readability).toBeNull();
      expect(emptyResult.diagnostics).toHaveLength(0);

      const handoffDestinations = getHandoffDestinationsForOutput(
        'text/plain',
        'notes.txt',
        'smart-notes-organizer',
      );
      expect(handoffDestinations.some((d) => d.slug === 'essay-readability-checker')).toBe(true);
      expect(handoffDestinations.some((d) => d.slug === 'word-counter')).toBe(true);

      const tool = getToolBySlug('essay-readability-checker')!;
      stageToolHandoff(
        'essay-readability-checker',
        new Blob(['This essay demonstrates clean browser-local handoff between academic tools.'], {
          type: 'text/plain',
        }),
        'draft.txt',
        'smart-notes-organizer',
      );

      wrapTool(<EssayReadabilityCheckerTool tool={tool} />);

      await waitFor(() => {
        const textarea = screen.getByLabelText(/Your Essay or Assignment Draft/i) as HTMLTextAreaElement;
        expect(textarea.value).toContain('clean browser-local handoff');
      });

      // Set target word count and verify progress feedback
      const targetInput = screen.getByPlaceholderText(/Optional \(e\.g\. 500\)/i);
      fireEvent.change(targetInput, { target: { value: '50' } });
      expect(screen.getByText(/Target Progress:/i)).toBeInTheDocument();

      // Verify Telugu UI notice
      const textarea = screen.getByLabelText(/Your Essay or Assignment Draft/i);
      fireEvent.change(textarea, {
        target: { value: 'తెలుగు భాష చాలా మధురమైనది మరియు ప్రాచీనమైనది.' },
      });
      expect(
        screen.getByText(/English Readability Formulas Disabled for Non-Latin Script/i),
      ).toBeInTheDocument();
      expect(consumeToolHandoff('essay-readability-checker')).toBeNull();
    });
  });
});
