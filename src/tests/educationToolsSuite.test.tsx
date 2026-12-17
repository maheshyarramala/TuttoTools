import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { ThemeProvider } from '../hooks/useTheme';
import { ToastProvider } from '../hooks/useToast';
import { getToolBySlug } from '../registry/toolRegistry';
import { createCalculatorPdf } from '../services/calculators/calculatorPdfExport';
import {
  calculateAttendanceMetrics,
  calculateCgpaToPercentage,
  calculateExamMarksPercentage,
  calculateSgpaToCgpa,
  calculateStudentGrade,
  DEFAULT_GRADE_BOUNDARIES,
  validateGradeBoundaries,
} from '../services/education/academicCalculatorsService';
import {
  computeDeckStats,
  computeExamDaysRemaining,
  computeExamProgress,
  computeFocusStatistics,
  computeRemainingMsFromEpoch,
  computeStudyProgress,
  DEFAULT_FOCUS_SETTINGS,
  detectOverlappingStudyTasks,
  FOCUS_TIMER_STORAGE_KEY,
  getNextFocusPhase,
  getPhaseDurationMs,
  isCardDueToday,
  markTopicRevisionCompleted,
  parseFlashcardsCsvImport,
  parseFlashcardsJsonImport,
  parseQuizzesJsonImport,
  parseQuizQuestionsCsvImport,
  parseStudyPlanImportJson,
  prepareQuizSessionQuestions,
  reorderStudyTasks,
  scheduleFlashcardReview,
  scoreQuizAttempt,
  serializeFlashcardsCsv,
  shuffleArray,
  validateQuizQuestion,
  validateStudyTaskInput,
  type ExamRecord,
  type FlashcardDeck,
  type QuizQuestion,
  type StudyTask,
} from '../services/education/studyToolsService';
import StudyPlannerTool from '../tools/education/StudyPlannerTool';
import FlashcardMakerTool from '../tools/education/FlashcardMakerTool';
import QuizMakerTool from '../tools/education/QuizMakerTool';
import StudyFocusTimerTool from '../tools/education/StudyFocusTimerTool';
import CgpaToPercentageTool from '../tools/education/CgpaToPercentageTool';
import SgpaToCgpaTool from '../tools/education/SgpaToCgpaTool';
import StudentGradeCalculatorTool from '../tools/education/StudentGradeCalculatorTool';
import ExamMarksPercentageTool from '../tools/education/ExamMarksPercentageTool';
import AttendanceCalculatorTool from '../tools/education/AttendanceCalculatorTool';

function wrapTool(ui: React.ReactNode) {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </ToastProvider>
    </ThemeProvider>,
  );
}

describe('Education Tools Suite — Batch A & Batch B Engines + UI', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  // -------------------------------------------------------------------------
  // 1. Study Planner
  // -------------------------------------------------------------------------
  it('validates study tasks, detects schedule overlaps, computes progress, reorders, and validates JSON import', () => {
    expect(
      validateStudyTaskInput({
        title: 'Linear Algebra',
        date: '2026-04-10',
        startTime: '11:00',
        endTime: '10:00',
        durationMinutes: 60,
      }).valid,
    ).toBe(false);

    const tasks: StudyTask[] = [
      {
        id: 't1',
        title: 'Calculus',
        subjectId: 'sub1',
        chapter: 'Ch 1',
        topic: 'Limits',
        date: '2026-04-10',
        startTime: '09:00',
        endTime: '10:30',
        durationMinutes: 90,
        priority: 'high',
        completed: true,
        order: 0,
      },
      {
        id: 't2',
        title: 'Physics Overlap',
        subjectId: 'sub2',
        chapter: 'Ch 2',
        topic: 'Kinematics',
        date: '2026-04-10',
        startTime: '10:00',
        endTime: '11:00',
        durationMinutes: 60,
        priority: 'medium',
        completed: false,
        order: 1,
      },
    ];

    const overlaps = detectOverlappingStudyTasks(tasks);
    expect(overlaps.warnings).toHaveLength(1);
    expect(overlaps.overlappingTaskIds.has('t1')).toBe(true);
    expect(overlaps.overlappingTaskIds.has('t2')).toBe(true);

    const summary = computeStudyProgress(tasks, '2026-04-10');
    expect(summary.completedTasks).toBe(1);
    expect(summary.pendingTasks).toBe(1);
    expect(summary.weeklyCompletionPercent).toBe(60);

    const reordered = reorderStudyTasks(tasks, 't2', 't1');
    expect(reordered[0].id).toBe('t2');

    expect(parseStudyPlanImportJson('{"bad": true}').ok).toBe(false);
    const validImport = parseStudyPlanImportJson(
      JSON.stringify({
        subjects: [{ id: 's1', name: 'Math', color: 'blue', chapters: ['Algebra'] }],
        tasks,
      }),
    );
    expect(validImport.ok).toBe(true);
    expect(validImport.data?.tasks).toHaveLength(2);
  });

  // -------------------------------------------------------------------------
  // 2. Flashcard Maker
  // -------------------------------------------------------------------------
  it('supports spaced repetition intervals, due-today filter, shuffle, and JSON/CSV roundtrip', () => {
    const today = '2026-04-10';
    const deck: FlashcardDeck = {
      id: 'd1',
      name: 'Bio Deck',
      description: 'Cell biology',
      category: 'Biology',
      tags: ['Cells'],
      updatedAt: today,
      cards: [
        {
          id: 'c1',
          front: 'Powerhouse of the cell?',
          back: 'Mitochondria',
          tags: ['Organelles'],
          reps: 0,
          intervalDays: 0,
          easeFactor: 2.5,
          dueDate: today,
          correctCount: 0,
          hardCount: 0,
        },
        {
          id: 'c2',
          front: 'DNA Sugar?',
          back: 'Deoxyribose',
          tags: [],
          reps: 2,
          intervalDays: 6,
          easeFactor: 2.5,
          dueDate: '2026-04-20',
          lastReviewedAt: '2026-04-09',
          correctCount: 2,
          hardCount: 0,
        },
      ],
    };

    expect(isCardDueToday(deck.cards[0], today)).toBe(true);
    expect(isCardDueToday(deck.cards[1], today)).toBe(false);

    const reviewedGood = scheduleFlashcardReview(deck.cards[0], 'good', today);
    expect(reviewedGood.reps).toBe(1);
    expect(reviewedGood.intervalDays).toBe(1);
    expect(reviewedGood.dueDate).toBe('2026-04-11');

    const reviewedAgain = scheduleFlashcardReview(reviewedGood, 'again', today);
    expect(reviewedAgain.reps).toBe(0);
    expect(reviewedAgain.dueDate).toBe(today);

    const stats = computeDeckStats(deck, today);
    expect(stats.total).toBe(2);
    expect(stats.dueToday).toBe(1);
    expect(stats.mastered).toBe(1);

    const shuffled = shuffleArray([1, 2, 3, 4], () => 0.25);
    expect(shuffled).toHaveLength(4);

    const csv = serializeFlashcardsCsv(deck);
    const parsedCsv = parseFlashcardsCsvImport(csv, today);
    expect(parsedCsv.ok).toBe(true);
    expect(parsedCsv.cards).toHaveLength(2);

    expect(parseFlashcardsJsonImport('[]', today).ok).toBe(false);
    expect(parseFlashcardsJsonImport(JSON.stringify([deck]), today).ok).toBe(true);
  });

  // -------------------------------------------------------------------------
  // 3. Quiz & MCQ Maker
  // -------------------------------------------------------------------------
  it('validates MCQs, preserves correct option after shuffling, scores accurately, and parses CSV/JSON', () => {
    expect(validateQuizQuestion({ prompt: 'Q1', options: ['Only One'], correctIndex: 0 }).valid).toBe(false);

    const questions: QuizQuestion[] = [
      {
        id: 'q1',
        prompt: 'Capital of India?',
        options: ['Mumbai', 'New Delhi', 'Kolkata', 'Chennai'],
        correctIndex: 1,
        explanation: 'New Delhi is the capital.',
        difficulty: 'easy',
        subject: 'Geography',
        topic: 'Capitals',
      },
      {
        id: 'q2',
        prompt: '2 + 2 = ?',
        options: ['3', '4', '5'],
        correctIndex: 1,
        explanation: '2 + 2 equals 4.',
        difficulty: 'easy',
        subject: 'Math',
        topic: 'Arithmetic',
      },
    ];

    const prepared = prepareQuizSessionQuestions(
      questions,
      { questionCount: 2, shuffleQuestions: true, shuffleOptions: true },
      () => 0.1,
    );
    expect(prepared).toHaveLength(2);
    const capitalQ = prepared.find((q) => q.id === 'q1')!;
    expect(capitalQ.options[capitalQ.correctIndex]).toBe('New Delhi');

    const report = scoreQuizAttempt(
      prepared,
      { [capitalQ.id]: capitalQ.correctIndex },
      50,
    );
    expect(report.correctCount).toBe(1);
    expect(report.unansweredCount).toBe(1);
    expect(report.scorePercent).toBe(50);
    expect(report.passed).toBe(true);

    const csvText = 'Question,OptionA,OptionB,OptionC,Correct,Explanation\n"2*3?","5","6","7","B","Six"';
    const csvRes = parseQuizQuestionsCsvImport(csvText);
    expect(csvRes.ok).toBe(true);
    expect(csvRes.questions?.[0].correctIndex).toBe(1);
    expect(parseQuizzesJsonImport('{"broken":true}').ok).toBe(false);
  });

  // -------------------------------------------------------------------------
  // 4. Exam Preparation Tracker
  // -------------------------------------------------------------------------
  it('computes countdowns (upcoming/today/expired), syllabus breakdown, and repeat revision schedules', () => {
    expect(computeExamDaysRemaining('2026-04-20', '2026-04-10')).toMatchObject({
      valid: true,
      daysRemaining: 10,
      status: 'upcoming',
    });
    expect(computeExamDaysRemaining('2026-04-10', '2026-04-10')).toMatchObject({
      valid: true,
      daysRemaining: 0,
      status: 'today',
    });
    expect(computeExamDaysRemaining('2026-04-05', '2026-04-10')).toMatchObject({
      valid: true,
      daysRemaining: -5,
      status: 'expired',
    });
    expect(computeExamDaysRemaining('2026-02-31', '2026-04-10').valid).toBe(false);

    const exam: ExamRecord = {
      id: 'ex1',
      name: 'JEE Main',
      examDate: '2026-05-01',
      dailyLog: {},
      subjects: [
        {
          id: 's1',
          name: 'Physics',
          chapters: [
            {
              id: 'c1',
              name: 'Optics',
              topics: [
                {
                  id: 'tp1',
                  title: 'Snell Law',
                  status: 'completed',
                  importance: 'high',
                  revisionsCompleted: 1,
                },
                {
                  id: 'tp2',
                  title: 'Wave Optics',
                  status: 'needs-revision',
                  importance: 'critical',
                  nextRevisionDate: '2026-04-08',
                  revisionRepeatDays: 5,
                  revisionsCompleted: 0,
                },
              ],
            },
          ],
        },
      ],
    };

    const progress = computeExamProgress(exam, '2026-04-10');
    expect(progress.overallCompletionPercent).toBe(50);
    expect(progress.overdueRevisions).toHaveLength(1);
    expect(progress.topicsRequiringRevision).toHaveLength(1);

    const revised = markTopicRevisionCompleted(exam.subjects[0].chapters[0].topics[1], '2026-04-10');
    expect(revised.revisionsCompleted).toBe(1);
    expect(revised.status).toBe('completed');
    expect(revised.nextRevisionDate).toBe('2026-04-15');
  });

  // -------------------------------------------------------------------------
  // 5. Study Focus Timer
  // -------------------------------------------------------------------------
  it('computes timestamp-based remaining time, cycle transitions, and focus statistics accurately', () => {
    expect(getPhaseDurationMs('focus', DEFAULT_FOCUS_SETTINGS)).toBe(25 * 60_000);
    expect(computeRemainingMsFromEpoch(1_000_000 + 65_000, 1_000_000)).toBe(65_000);
    expect(computeRemainingMsFromEpoch(900_000, 1_000_000)).toBe(0);

    expect(getNextFocusPhase('focus', 0, 4)).toEqual({
      nextPhase: 'short-break',
      nextCompletedFocusInCycle: 1,
    });
    expect(getNextFocusPhase('focus', 3, 4)).toEqual({
      nextPhase: 'long-break',
      nextCompletedFocusInCycle: 0,
    });
    expect(getNextFocusPhase('long-break', 0, 4)).toEqual({
      nextPhase: 'focus',
      nextCompletedFocusInCycle: 0,
    });

    const stats = computeFocusStatistics(
      [
        {
          id: '1',
          subject: 'Math',
          goal: 'Integrals',
          phase: 'focus',
          minutes: 25,
          completedAt: '2026-04-10T10:00:00.000Z',
          date: '2026-04-10',
        },
        {
          id: '2',
          subject: 'Math',
          goal: '',
          phase: 'short-break',
          minutes: 5,
          completedAt: '2026-04-10T10:05:00.000Z',
          date: '2026-04-10',
        },
      ],
      '2026-04-10',
    );
    expect(stats.completedFocusSessions).toBe(1);
    expect(stats.todayFocusMinutes).toBe(25);
  });

  // -------------------------------------------------------------------------
  // 6. CGPA to Percentage
  // -------------------------------------------------------------------------
  it('converts CGPA accurately across CBSE 9.5, linear, offsets, and custom multiplier+offset', () => {
    const cbse = calculateCgpaToPercentage({ cgpa: 9.2, maxScale: 10, mode: 'cbse-9.5' });
    expect(cbse.valid).toBe(true);
    expect(cbse.percentage).toBe(87.4);

    const linear4 = calculateCgpaToPercentage({ cgpa: 3.6, maxScale: 4, mode: 'linear' });
    expect(linear4.valid).toBe(true);
    expect(linear4.percentage).toBe(90);

    const custom = calculateCgpaToPercentage({
      cgpa: 8.25,
      maxScale: 10,
      mode: 'custom',
      customMultiplier: 10,
      customOffset: -7.5,
    });
    expect(custom.valid).toBe(true);
    expect(custom.percentage).toBe(75);

    const invalidOver = calculateCgpaToPercentage({ cgpa: 10.5, maxScale: 10, mode: 'cbse-9.5' });
    expect(invalidOver.valid).toBe(false);
  });

  // -------------------------------------------------------------------------
  // 7. SGPA to CGPA
  // -------------------------------------------------------------------------
  it('computes credit-weighted CGPA and rejects missing credits strictly', () => {
    const weighted = calculateSgpaToCgpa({
      semesters: [
        { id: '1', name: 'Sem 1', sgpa: '8.0', credits: '20' },
        { id: '2', name: 'Sem 2', sgpa: '9.0', credits: '30' },
      ],
      maxScale: 10,
      method: 'weighted',
    });
    expect(weighted.valid).toBe(true);
    expect(weighted.overallCgpa).toBe(8.6);
    expect(weighted.convertedPercentage).toBeNull();

    const simple = calculateSgpaToCgpa({
      semesters: [
        { id: '1', name: 'Sem 1', sgpa: '8.0', credits: '' },
        { id: '2', name: 'Sem 2', sgpa: '9.0', credits: '' },
      ],
      maxScale: 10,
      method: 'simple',
      percentageMultiplier: 9.5,
      percentageOffset: 0,
    });
    expect(simple.valid).toBe(true);
    expect(simple.overallCgpa).toBe(8.5);
    expect(simple.convertedPercentage).toBe(80.75);

    const missingCredits = calculateSgpaToCgpa({
      semesters: [{ id: '1', name: 'Sem 1', sgpa: '8.0', credits: '' }],
      maxScale: 10,
      method: 'weighted',
    });
    expect(missingCredits.valid).toBe(false);
  });

  // -------------------------------------------------------------------------
  // 8. Student Grade Calculator
  // -------------------------------------------------------------------------
  it('computes weighted vs total grades, target shortfall, and rejects overlapping grade boundaries', () => {
    const weighted = calculateStudentGrade({
      assessments: [
        { id: '1', name: 'Midterm', category: 'Midterm', obtainedMarks: '24', maxMarks: '30', weightPercent: '40' },
        { id: '2', name: 'Final', category: 'Final Exam', obtainedMarks: '54', maxMarks: '60', weightPercent: '60' },
      ],
      mode: 'weighted',
      boundaries: DEFAULT_GRADE_BOUNDARIES,
      targetGradeId: 'gb-ap',
    });
    expect(weighted.valid).toBe(true);
    expect(weighted.percentage).toBe(86);
    expect(weighted.finalGrade).toBe('A');
    expect(weighted.targetDeltaPercent).toBe(4);

    const overlapCheck = validateGradeBoundaries([
      { id: '1', label: 'A', minPercent: 75, maxPercent: 100 },
      { id: '2', label: 'B', minPercent: 50, maxPercent: 80 },
      { id: '3', label: 'C', minPercent: 0, maxPercent: 49.99 },
    ]);
    expect(overlapCheck.valid).toBe(false);

    const wrongWeightSum = calculateStudentGrade({
      assessments: [
        { id: '1', name: 'Only', category: 'Midterm', obtainedMarks: '20', maxMarks: '30', weightPercent: '50' },
      ],
      mode: 'weighted',
      boundaries: DEFAULT_GRADE_BOUNDARIES,
    });
    expect(wrongWeightSum.valid).toBe(false);
  });

  // -------------------------------------------------------------------------
  // 9. Exam Marks Percentage Calculator
  // -------------------------------------------------------------------------
  it('computes exam marks across single & theory+practical splits, flags invalid marks, and handles blank rows', () => {
    const marksRes = calculateExamMarksPercentage({
      subjects: [
        {
          id: '1',
          name: 'English',
          useTheoryPractical: false,
          obtainedMarks: '80',
          maxMarks: '100',
          theoryObtained: '',
          theoryMax: '',
          practicalObtained: '',
          practicalMax: '',
          weight: '1',
        },
        {
          id: '2',
          name: 'Physics',
          useTheoryPractical: true,
          obtainedMarks: '',
          maxMarks: '',
          theoryObtained: '60',
          theoryMax: '70',
          practicalObtained: '25',
          practicalMax: '30',
          weight: '1',
        },
        {
          id: '3',
          name: 'Chemistry',
          useTheoryPractical: false,
          obtainedMarks: '120',
          maxMarks: '100',
          theoryObtained: '',
          theoryMax: '',
          practicalObtained: '',
          practicalMax: '',
          weight: '1',
        },
        {
          id: '4',
          name: '',
          useTheoryPractical: false,
          obtainedMarks: '',
          maxMarks: '100',
          theoryObtained: '',
          theoryMax: '',
          practicalObtained: '',
          practicalMax: '',
          weight: '1',
        },
      ],
      overallPassPercent: 35,
      requireSubjectPass: true,
      subjectPassPercent: 33,
      useWeights: false,
    });

    expect(marksRes.valid).toBe(true);
    expect(marksRes.invalidSubjectNames).toEqual(['Chemistry']);
    expect(marksRes.totalObtained).toBe(165);
    expect(marksRes.totalMax).toBe(200);
    expect(marksRes.overallPercentage).toBe(82.5);
    expect(marksRes.overallPassed).toBe(true);
  });

  // -------------------------------------------------------------------------
  // 10. Attendance Percentage Calculator
  // -------------------------------------------------------------------------
  it('computes exact classes needed below 75%, safe absences above 75%, and handles edge cases', () => {
    const below = calculateAttendanceMetrics({ totalClasses: 40, attendedClasses: 26, requiredPercent: 75 });
    expect(below.valid).toBe(true);
    expect(below.currentPercent).toBe(65);
    expect(below.meetsTarget).toBe(false);
    // (26 + 16) / (40 + 16) = 42 / 56 = 75.00%
    expect(below.classesNeededToReachTarget).toBe(16);

    const above = calculateAttendanceMetrics({ totalClasses: 40, attendedClasses: 35, requiredPercent: 75 });
    expect(above.valid).toBe(true);
    expect(above.meetsTarget).toBe(true);
    // 35 / (40 + 6) = 35 / 46 = 76.09% >= 75%, 35 / 47 = 74.47%
    expect(above.maxAdditionalAbsences).toBe(6);

    const zero = calculateAttendanceMetrics({ totalClasses: 0, attendedClasses: 0, requiredPercent: 75 });
    expect(zero.valid).toBe(true);
    expect(zero.isZeroClasses).toBe(true);

    const impossible100 = calculateAttendanceMetrics({ totalClasses: 10, attendedClasses: 9, requiredPercent: 100 });
    expect(impossible100.valid).toBe(true);
    expect(impossible100.classesNeededToReachTarget).toBeNull();

    const invalidAtt = calculateAttendanceMetrics({ totalClasses: 10, attendedClasses: 12, requiredPercent: 75 });
    expect(invalidAtt.valid).toBe(false);
  });

  // -------------------------------------------------------------------------
  // UI Integration Tests & Enhanced PDF Export Test
  // -------------------------------------------------------------------------
  it('renders Study Planner, Flashcard Maker (flip), Quiz Maker, Focus Timer recovery, and Batch B calculators cleanly', async () => {
    const user = userEvent.setup();

    // Study Planner
    const spTool = getToolBySlug('study-planner')!;
    const r1 = wrapTool(<StudyPlannerTool tool={spTool} />);
    expect(await screen.findByRole('heading', { name: 'Study Planner', level: 1 })).toBeInTheDocument();
    r1.unmount();

    // Flashcard Maker flip interaction
    const fcTool = getToolBySlug('flashcard-maker')!;
    const r2 = wrapTool(<FlashcardMakerTool tool={fcTool} />);
    const flipCardBtn = screen.getByRole('button', { name: /Click or press Space to reveal answer/i });
    expect(screen.getAllByText(/^Question$/i).length).toBeGreaterThanOrEqual(1);
    await user.click(flipCardBtn);
    expect(screen.getByRole('button', { name: /Showing answer\. Click or press Space to flip to question/i })).toBeInTheDocument();
    r2.unmount();

    // Quiz & MCQ Maker
    const qzTool = getToolBySlug('quiz-mcq-maker')!;
    const r3 = wrapTool(<QuizMakerTool tool={qzTool} />);
    await user.click(screen.getByRole('button', { name: /Start Quiz/i }));
    expect(screen.getByText(/Question 1 of /i)).toBeInTheDocument();
    r3.unmount();

    // Focus Timer timestamp recovery after simulated background reload
    window.localStorage.setItem(
      FOCUS_TIMER_STORAGE_KEY,
      JSON.stringify({
        settings: DEFAULT_FOCUS_SETTINGS,
        subjects: ['Mathematics'],
        selectedSubject: 'Mathematics',
        studyGoal: 'Practice',
        phase: 'focus',
        isRunning: true,
        endEpochMs: Date.now() + 125_000,
        remainingMs: 25 * 60_000,
        completedFocusInCycle: 0,
        history: [],
      }),
    );
    const ftTool = getToolBySlug('study-focus-timer')!;
    const r4 = wrapTool(<StudyFocusTimerTool tool={ftTool} />);
    const timerDisplay = screen.getByTestId('focus-timer-display');
    expect(timerDisplay.textContent).toMatch(/02:0[456]/);
    r4.unmount();

    // CGPA to Percentage interactive
    const cgpaTool = getToolBySlug('cgpa-to-percentage')!;
    const r5 = wrapTool(<CgpaToPercentageTool tool={cgpaTool} />);
    expect(screen.getByTestId('cgpa-percentage-output')).toHaveTextContent('81.70%');
    r5.unmount();

    // SGPA to CGPA interactive
    const sgpaTool = getToolBySlug('sgpa-to-cgpa')!;
    const r6 = wrapTool(<SgpaToCgpaTool tool={sgpaTool} />);
    expect(screen.getByTestId('sgpa-overall-cgpa')).toHaveTextContent('8.80');
    r6.unmount();

    // Student Grade Calculator interactive
    const gradeTool = getToolBySlug('student-grade-calculator')!;
    const r7 = wrapTool(<StudentGradeCalculatorTool tool={gradeTool} />);
    expect(screen.getByTestId('grade-percent-output')).toBeInTheDocument();
    r7.unmount();

    // Exam Marks Percentage interactive
    const marksTool = getToolBySlug('exam-percentage-calculator')!;
    const r8 = wrapTool(<ExamMarksPercentageTool tool={marksTool} />);
    expect(screen.getByTestId('exam-overall-percentage')).toHaveTextContent('87.60%');
    r8.unmount();

    // Attendance interactive
    const attTool = getToolBySlug('attendance-calculator')!;
    const r9 = wrapTool(<AttendanceCalculatorTool tool={attTool} />);
    expect(screen.getByTestId('attendance-percent-output')).toHaveTextContent('65.00%');
    expect(screen.getByTestId('attendance-projection-output')).toHaveTextContent(/16 consecutive classes/);
    r9.unmount();
  });

  it('generates valid paginated PDF output with custom subtitle, formula, disclaimer, and tables', async () => {
    const rows = Array.from({ length: 42 }, (_, idx) => [
      `Semester ${idx + 1}`,
      '8.75',
      '22',
      '192.50',
    ]);
    const pdfBlob = await createCalculatorPdf(
      'SGPA to CGPA Academic Report',
      ['Overall CGPA: 8.75 / 10', 'Total Credits: 924'],
      {
        subtitle: 'ACADEMIC TRANSCRIPT SUMMARY',
        formula: 'Sigma(SGPA x Credits) / Sigma(Credits)',
        disclaimer: 'Indicative calculation only. Verify against official university guidelines.',
        tables: [
          {
            title: 'Semester Breakdown',
            headers: ['Semester', 'SGPA', 'Credits', 'Points'],
            rows,
          },
        ],
      },
    );

    expect(pdfBlob.size).toBeGreaterThan(1500);
    const header = await pdfBlob.slice(0, 5).text();
    expect(header).toBe('%PDF-');
  });
});
