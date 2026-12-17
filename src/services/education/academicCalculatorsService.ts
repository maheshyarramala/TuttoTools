// ---------------------------------------------------------------------------
// Academic Calculators Service — India-Focused & Configurable Standards
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// 1. CGPA to Percentage Converter
// ---------------------------------------------------------------------------

export type CgpaScalePreset = '10' | '4' | '5' | '7' | 'custom';
export type CgpaFormulaMode =
  | 'cbse-9.5'
  | 'linear'
  | 'minus-0.5'
  | 'minus-0.75'
  | 'custom';

export type ClassificationScheme = 'none' | 'ugc-india' | 'cbse-grade';

export interface CgpaConversionResult {
  valid: boolean;
  error?: string;
  warning?: string;
  cgpa: number;
  maxScale: number;
  multiplier: number;
  offset: number;
  percentage: number;
  formulaLabel: string;
  classification?: string;
}

export function calculateCgpaToPercentage(params: {
  cgpa: number;
  maxScale: number;
  mode: CgpaFormulaMode;
  customMultiplier?: number;
  customOffset?: number;
  classificationScheme?: ClassificationScheme;
}): CgpaConversionResult {
  const { cgpa, maxScale, mode, customMultiplier = 10, customOffset = 0, classificationScheme = 'none' } = params;

  if (!Number.isFinite(maxScale) || maxScale <= 0 || maxScale > 100) {
    return {
      valid: false,
      error: 'Maximum CGPA scale must be greater than 0 and at most 100.',
      cgpa: 0,
      maxScale: 10,
      multiplier: 0,
      offset: 0,
      percentage: 0,
      formulaLabel: '—',
    };
  }
  if (!Number.isFinite(cgpa) || cgpa < 0) {
    return {
      valid: false,
      error: 'CGPA cannot be negative.',
      cgpa: 0,
      maxScale,
      multiplier: 0,
      offset: 0,
      percentage: 0,
      formulaLabel: '—',
    };
  }
  if (cgpa > maxScale) {
    return {
      valid: false,
      error: `CGPA (${cgpa}) cannot exceed the selected maximum scale (${maxScale}).`,
      cgpa,
      maxScale,
      multiplier: 0,
      offset: 0,
      percentage: 0,
      formulaLabel: '—',
    };
  }

  let multiplier = 100 / maxScale;
  let offset = 0;
  let formulaLabel = `(${cgpa} / ${maxScale}) × 100`;
  let warning: string | undefined;

  if (mode === 'cbse-9.5') {
    if (Math.abs(maxScale - 10) > 1e-6) {
      return {
        valid: false,
        error: 'CBSE-style CGPA × 9.5 conversion applies only to a 10.0 CGPA scale.',
        cgpa,
        maxScale,
        multiplier: 9.5,
        offset: 0,
        percentage: 0,
        formulaLabel: 'CGPA × 9.5',
      };
    }
    multiplier = 9.5;
    offset = 0;
    formulaLabel = `CGPA × 9.5`;
  } else if (mode === 'minus-0.5') {
    if (Math.abs(maxScale - 10) > 1e-6) {
      return {
        valid: false,
        error: '(CGPA − 0.5) × 10 applies only to a 10.0 CGPA scale.',
        cgpa,
        maxScale,
        multiplier: 10,
        offset: -5,
        percentage: 0,
        formulaLabel: '(CGPA − 0.5) × 10',
      };
    }
    multiplier = 10;
    offset = -5;
    formulaLabel = `(CGPA − 0.5) × 10`;
  } else if (mode === 'minus-0.75') {
    if (Math.abs(maxScale - 10) > 1e-6) {
      return {
        valid: false,
        error: '(CGPA − 0.75) × 10 applies only to a 10.0 CGPA scale.',
        cgpa,
        maxScale,
        multiplier: 10,
        offset: -7.5,
        percentage: 0,
        formulaLabel: '(CGPA − 0.75) × 10',
      };
    }
    multiplier = 10;
    offset = -7.5;
    formulaLabel = `(CGPA − 0.75) × 10`;
  } else if (mode === 'custom') {
    if (!Number.isFinite(customMultiplier) || customMultiplier <= 0 || customMultiplier > 100) {
      return {
        valid: false,
        error: 'Custom multiplier must be a positive number up to 100.',
        cgpa,
        maxScale,
        multiplier: 0,
        offset: 0,
        percentage: 0,
        formulaLabel: '—',
      };
    }
    if (!Number.isFinite(customOffset) || customOffset < -100 || customOffset > 100) {
      return {
        valid: false,
        error: 'Custom offset must be between -100 and +100.',
        cgpa,
        maxScale,
        multiplier: customMultiplier,
        offset: 0,
        percentage: 0,
        formulaLabel: '—',
      };
    }
    multiplier = customMultiplier;
    offset = customOffset;
    const signStr = offset >= 0 ? `+ ${offset}` : `− ${Math.abs(offset)}`;
    formulaLabel = offset === 0 ? `CGPA × ${multiplier}` : `CGPA × ${multiplier} ${signStr}`;
  }

  const rawPercentage = cgpa * multiplier + offset;
  const clamped = Math.max(0, Math.min(100, rawPercentage));
  if (rawPercentage < 0 || rawPercentage > 100) {
    warning = `Raw formula yielded ${rawPercentage.toFixed(2)}%, clamped to [0%, 100%]. Check formula/offset.`;
  }

  let classification: string | undefined;
  if (classificationScheme === 'ugc-india') {
    if (clamped >= 75) classification = 'First Class with Distinction (≥ 75%)';
    else if (clamped >= 60) classification = 'First Class (60% – 74.99%)';
    else if (clamped >= 50) classification = 'Second Class (50% – 59.99%)';
    else if (clamped >= 40) classification = 'Pass Class (40% – 49.99%)';
    else classification = 'Below 40%';
  } else if (classificationScheme === 'cbse-grade') {
    if (clamped >= 91) classification = 'A1 Band (91% – 100%)';
    else if (clamped >= 81) classification = 'A2 Band (81% – 90.99%)';
    else if (clamped >= 71) classification = 'B1 Band (71% – 80.99%)';
    else if (clamped >= 61) classification = 'B2 Band (61% – 70.99%)';
    else if (clamped >= 51) classification = 'C1 Band (51% – 60.99%)';
    else if (clamped >= 41) classification = 'C2 Band (41% – 50.99%)';
    else if (clamped >= 33) classification = 'D Band (33% – 40.99%)';
    else classification = 'Needs Improvement (< 33%)';
  }

  return {
    valid: true,
    warning,
    cgpa,
    maxScale,
    multiplier,
    offset,
    percentage: Number(clamped.toFixed(2)),
    formulaLabel,
    classification,
  };
}

// ---------------------------------------------------------------------------
// 2. SGPA to CGPA Calculator
// ---------------------------------------------------------------------------

export interface SemesterEntry {
  id: string;
  name: string;
  sgpa: string;
  credits: string;
}

export type SgpaMethod = 'weighted' | 'simple';

export interface SgpaToCgpaResult {
  valid: boolean;
  error?: string;
  overallCgpa: number;
  totalSemesters: number;
  totalCredits: number;
  highestSgpa: { name: string; sgpa: number } | null;
  lowestSgpa: { name: string; sgpa: number } | null;
  convertedPercentage: number | null;
  formulaDescription: string;
  semesterBreakdown: Array<{
    id: string;
    name: string;
    sgpa: number;
    credits: number | null;
    weightedPoints: number | null;
  }>;
}

export function calculateSgpaToCgpa(params: {
  semesters: SemesterEntry[];
  maxScale: number;
  method: SgpaMethod;
  percentageMultiplier?: number | null;
  percentageOffset?: number;
}): SgpaToCgpaResult {
  const { semesters, maxScale, method, percentageMultiplier = null, percentageOffset = 0 } = params;

  if (!Number.isFinite(maxScale) || maxScale <= 0) {
    return {
      valid: false,
      error: 'Maximum grading scale must be greater than 0.',
      overallCgpa: 0,
      totalSemesters: 0,
      totalCredits: 0,
      highestSgpa: null,
      lowestSgpa: null,
      convertedPercentage: null,
      formulaDescription: '—',
      semesterBreakdown: [],
    };
  }

  if (semesters.length === 0) {
    return {
      valid: false,
      error: 'Add at least one semester to compute CGPA.',
      overallCgpa: 0,
      totalSemesters: 0,
      totalCredits: 0,
      highestSgpa: null,
      lowestSgpa: null,
      convertedPercentage: null,
      formulaDescription: '—',
      semesterBreakdown: [],
    };
  }

  const breakdown: SgpaToCgpaResult['semesterBreakdown'] = [];
  let sumSgpa = 0;
  let sumWeighted = 0;
  let sumCredits = 0;

  for (let i = 0; i < semesters.length; i += 1) {
    const sem = semesters[i];
    const name = sem.name.trim() || `Semester ${i + 1}`;
    const sgpaRaw = sem.sgpa.trim();
    if (!sgpaRaw) {
      return {
        valid: false,
        error: `Enter SGPA for "${name}".`,
        overallCgpa: 0,
        totalSemesters: 0,
        totalCredits: 0,
        highestSgpa: null,
        lowestSgpa: null,
        convertedPercentage: null,
        formulaDescription: '—',
        semesterBreakdown: [],
      };
    }
    const sgpa = Number(sgpaRaw);
    if (!Number.isFinite(sgpa) || sgpa < 0 || sgpa > maxScale) {
      return {
        valid: false,
        error: `"${name}" SGPA (${sgpaRaw}) must be between 0 and ${maxScale}.`,
        overallCgpa: 0,
        totalSemesters: 0,
        totalCredits: 0,
        highestSgpa: null,
        lowestSgpa: null,
        convertedPercentage: null,
        formulaDescription: '—',
        semesterBreakdown: [],
      };
    }

    const creditsRaw = sem.credits.trim();
    let creditsVal: number | null = null;

    if (method === 'weighted') {
      if (!creditsRaw) {
        return {
          valid: false,
          error: `Missing credits for "${name}". Enter semester credits > 0 or switch to Simple Average.`,
          overallCgpa: 0,
          totalSemesters: 0,
          totalCredits: 0,
          highestSgpa: null,
          lowestSgpa: null,
          convertedPercentage: null,
          formulaDescription: '—',
          semesterBreakdown: [],
        };
      }
      const c = Number(creditsRaw);
      if (!Number.isFinite(c) || c <= 0) {
        return {
          valid: false,
          error: `Credits for "${name}" must be greater than 0 in credit-weighted mode.`,
          overallCgpa: 0,
          totalSemesters: 0,
          totalCredits: 0,
          highestSgpa: null,
          lowestSgpa: null,
          convertedPercentage: null,
          formulaDescription: '—',
          semesterBreakdown: [],
        };
      }
      creditsVal = c;
      sumWeighted += sgpa * c;
      sumCredits += c;
    } else if (creditsRaw) {
      const c = Number(creditsRaw);
      if (!Number.isFinite(c) || c < 0) {
        return {
          valid: false,
          error: `Credits for "${name}" cannot be negative.`,
          overallCgpa: 0,
          totalSemesters: 0,
          totalCredits: 0,
          highestSgpa: null,
          lowestSgpa: null,
          convertedPercentage: null,
          formulaDescription: '—',
          semesterBreakdown: [],
        };
      }
      creditsVal = c;
      sumCredits += c;
    }

    sumSgpa += sgpa;
    breakdown.push({
      id: sem.id,
      name,
      sgpa,
      credits: creditsVal,
      weightedPoints: creditsVal !== null ? Number((sgpa * creditsVal).toFixed(4)) : null,
    });
  }

  if (method === 'weighted' && sumCredits <= 0) {
    return {
      valid: false,
      error: 'Total semester credits must be greater than zero.',
      overallCgpa: 0,
      totalSemesters: 0,
      totalCredits: 0,
      highestSgpa: null,
      lowestSgpa: null,
      convertedPercentage: null,
      formulaDescription: '—',
      semesterBreakdown: [],
    };
  }

  const overallCgpa =
    method === 'weighted'
      ? Number((sumWeighted / sumCredits).toFixed(3))
      : Number((sumSgpa / breakdown.length).toFixed(3));

  let highest = breakdown[0];
  let lowest = breakdown[0];
  for (const row of breakdown) {
    if (row.sgpa > highest.sgpa) highest = row;
    if (row.sgpa < lowest.sgpa) lowest = row;
  }

  let convertedPercentage: number | null = null;
  if (
    percentageMultiplier !== null &&
    Number.isFinite(percentageMultiplier) &&
    percentageMultiplier > 0 &&
    Number.isFinite(percentageOffset)
  ) {
    const rawPct = overallCgpa * percentageMultiplier + percentageOffset;
    convertedPercentage = Number(Math.max(0, Math.min(100, rawPct)).toFixed(2));
  }

  return {
    valid: true,
    overallCgpa,
    totalSemesters: breakdown.length,
    totalCredits: Number(sumCredits.toFixed(2)),
    highestSgpa: { name: highest.name, sgpa: highest.sgpa },
    lowestSgpa: { name: lowest.name, sgpa: lowest.sgpa },
    convertedPercentage,
    formulaDescription:
      method === 'weighted'
        ? `Σ(SGPA × Credits) / ΣCredits = ${sumWeighted.toFixed(2)} / ${sumCredits.toFixed(2)}`
        : `Σ(SGPA) / Semesters = ${sumSgpa.toFixed(2)} / ${breakdown.length}`,
    semesterBreakdown: breakdown,
  };
}

// ---------------------------------------------------------------------------
// 3. Student Grade Calculator
// ---------------------------------------------------------------------------

export const GRADE_CONFIG_STORAGE_KEY = 'tuttotools_edu_grade_config_v1';

export type GradeCalculationMode = 'weighted' | 'total';

export interface GradeBoundary {
  id: string;
  label: string;
  minPercent: number;
  maxPercent: number;
}

export const DEFAULT_GRADE_BOUNDARIES: GradeBoundary[] = [
  { id: 'gb-ap', label: 'A+', minPercent: 90, maxPercent: 100 },
  { id: 'gb-a', label: 'A', minPercent: 80, maxPercent: 89.99 },
  { id: 'gb-b', label: 'B', minPercent: 70, maxPercent: 79.99 },
  { id: 'gb-c', label: 'C', minPercent: 60, maxPercent: 69.99 },
  { id: 'gb-d', label: 'D', minPercent: 50, maxPercent: 59.99 },
  { id: 'gb-f', label: 'F', minPercent: 0, maxPercent: 49.99 },
];

export interface AssessmentItem {
  id: string;
  name: string;
  category: string;
  obtainedMarks: string;
  maxMarks: string;
  weightPercent: string;
}

export function validateGradeBoundaries(boundaries: GradeBoundary[]): {
  valid: boolean;
  error?: string;
  sorted: GradeBoundary[];
} {
  if (boundaries.length === 0) {
    return { valid: false, error: 'Define at least one grade boundary.', sorted: [] };
  }
  for (const b of boundaries) {
    if (!b.label.trim()) {
      return { valid: false, error: 'Every grade band must have a label.', sorted: [] };
    }
    if (
      !Number.isFinite(b.minPercent) ||
      !Number.isFinite(b.maxPercent) ||
      b.minPercent < 0 ||
      b.maxPercent > 100 ||
      b.minPercent > b.maxPercent
    ) {
      return {
        valid: false,
        error: `Grade "${b.label}" must have valid bounds within 0–100 (Min ≤ Max).`,
        sorted: [],
      };
    }
  }

  const sorted = [...boundaries].sort((a, b) => a.minPercent - b.minPercent);
  if (sorted[0].minPercent > 0.01) {
    return {
      valid: false,
      error: `Grade scale has a missing lower gap below ${sorted[0].minPercent}%. Lowest band should start at 0.`,
      sorted,
    };
  }
  if (sorted[sorted.length - 1].maxPercent < 99.99) {
    return {
      valid: false,
      error: `Grade scale has a missing upper gap above ${sorted[sorted.length - 1].maxPercent}%. Top band should end at 100.`,
      sorted,
    };
  }

  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    if (curr.minPercent <= prev.maxPercent - 0.001) {
      return {
        valid: false,
        error: `Overlapping grade ranges between "${prev.label}" (${prev.minPercent}–${prev.maxPercent}%) and "${curr.label}" (${curr.minPercent}–${curr.maxPercent}%).`,
        sorted,
      };
    }
    if (curr.minPercent - prev.maxPercent > 0.025) {
      return {
        valid: false,
        error: `Gap detected between "${prev.label}" (ends ${prev.maxPercent}%) and "${curr.label}" (starts ${curr.minPercent}%).`,
        sorted,
      };
    }
  }

  return { valid: true, sorted: [...sorted].reverse() };
}

export interface StudentGradeResult {
  valid: boolean;
  error?: string;
  mode: GradeCalculationMode;
  totalObtained: number;
  totalMax: number;
  percentage: number;
  finalGrade: string;
  totalWeight: number;
  highestAssessment: { name: string; percent: number } | null;
  lowestAssessment: { name: string; percent: number } | null;
  targetDeltaPercent: number | null;
  targetAchieved: boolean;
  assessmentsBreakdown: Array<{
    id: string;
    name: string;
    category: string;
    obtained: number;
    max: number;
    percent: number;
    weight: number;
    weightedContribution: number;
  }>;
}

export function calculateStudentGrade(params: {
  assessments: AssessmentItem[];
  mode: GradeCalculationMode;
  boundaries: GradeBoundary[];
  targetGradeId?: string;
}): StudentGradeResult {
  const { assessments, mode, boundaries, targetGradeId } = params;
  const emptyFail = (error: string): StudentGradeResult => ({
    valid: false,
    error,
    mode,
    totalObtained: 0,
    totalMax: 0,
    percentage: 0,
    finalGrade: '—',
    totalWeight: 0,
    highestAssessment: null,
    lowestAssessment: null,
    targetDeltaPercent: null,
    targetAchieved: false,
    assessmentsBreakdown: [],
  });

  const boundaryCheck = validateGradeBoundaries(boundaries);
  if (!boundaryCheck.valid) return emptyFail(boundaryCheck.error!);
  if (assessments.length === 0) return emptyFail('Add at least one assessment component.');

  let totalObtained = 0;
  let totalMax = 0;
  let totalWeight = 0;
  let weightedSum = 0;

  const breakdown: StudentGradeResult['assessmentsBreakdown'] = [];

  for (let i = 0; i < assessments.length; i += 1) {
    const a = assessments[i];
    const name = a.name.trim() || `Assessment ${i + 1}`;
    const max = Number(a.maxMarks);
    const obtained = Number(a.obtainedMarks);
    const weight = mode === 'weighted' ? Number(a.weightPercent) : 0;

    if (!Number.isFinite(max) || max <= 0) {
      return emptyFail(`"${name}" maximum marks must be greater than 0.`);
    }
    if (!Number.isFinite(obtained) || obtained < 0 || obtained > max) {
      return emptyFail(`"${name}" obtained marks must be between 0 and ${max}.`);
    }
    if (mode === 'weighted' && (!Number.isFinite(weight) || weight < 0 || weight > 100)) {
      return emptyFail(`"${name}" weight percentage must be between 0 and 100.`);
    }

    const pct = (obtained / max) * 100;
    const contribution = mode === 'weighted' ? (pct * weight) / 100 : 0;
    totalObtained += obtained;
    totalMax += max;
    totalWeight += weight;
    weightedSum += contribution;

    breakdown.push({
      id: a.id,
      name,
      category: a.category,
      obtained,
      max,
      percent: Number(pct.toFixed(2)),
      weight,
      weightedContribution: Number(contribution.toFixed(2)),
    });
  }

  if (mode === 'weighted' && Math.abs(totalWeight - 100) > 0.05) {
    return emptyFail(
      `Weights in Weighted Average mode must total 100% (currently ${totalWeight.toFixed(2)}%).`,
    );
  }

  const finalPercentage = Number(
    (mode === 'weighted' ? weightedSum : (totalObtained / totalMax) * 100).toFixed(2),
  );

  const matchedBand =
    boundaryCheck.sorted.find(
      (b) => finalPercentage >= b.minPercent - 1e-6 && finalPercentage <= b.maxPercent + 1e-6,
    ) ?? boundaryCheck.sorted[boundaryCheck.sorted.length - 1];

  let highest = breakdown[0];
  let lowest = breakdown[0];
  for (const row of breakdown) {
    if (row.percent > highest.percent) highest = row;
    if (row.percent < lowest.percent) lowest = row;
  }

  let targetDeltaPercent: number | null = null;
  let targetAchieved = false;
  if (targetGradeId) {
    const targetBand = boundaryCheck.sorted.find((b) => b.id === targetGradeId);
    if (targetBand) {
      if (finalPercentage >= targetBand.minPercent) {
        targetAchieved = true;
        targetDeltaPercent = 0;
      } else {
        targetDeltaPercent = Number((targetBand.minPercent - finalPercentage).toFixed(2));
      }
    }
  }

  return {
    valid: true,
    mode,
    totalObtained: Number(totalObtained.toFixed(2)),
    totalMax: Number(totalMax.toFixed(2)),
    percentage: finalPercentage,
    finalGrade: matchedBand.label,
    totalWeight: Number(totalWeight.toFixed(2)),
    highestAssessment: { name: highest.name, percent: highest.percent },
    lowestAssessment: { name: lowest.name, percent: lowest.percent },
    targetDeltaPercent,
    targetAchieved,
    assessmentsBreakdown: breakdown,
  };
}

// ---------------------------------------------------------------------------
// 4. Exam Marks Percentage Calculator
// ---------------------------------------------------------------------------

export const EXAM_MARKS_STORAGE_KEY = 'tuttotools_edu_exam_marks_v1';

export interface ExamSubjectMarkInput {
  id: string;
  name: string;
  useTheoryPractical: boolean;
  obtainedMarks: string;
  maxMarks: string;
  theoryObtained: string;
  theoryMax: string;
  practicalObtained: string;
  practicalMax: string;
  weight: string;
}

export interface ExamSubjectMarkEvaluated {
  id: string;
  name: string;
  obtained: number;
  max: number;
  percent: number;
  weight: number;
  passed: boolean;
  marksShortfallToPass: number;
}

export interface ExamMarksCalculationResult {
  valid: boolean;
  error?: string;
  invalidSubjectNames: string[];
  subjects: ExamSubjectMarkEvaluated[];
  totalObtained: number;
  totalMax: number;
  overallPercentage: number;
  weightedPercentage: number;
  overallPassed: boolean;
  overallShortfallMarks: number;
  passedSubjectsCount: number;
  failedSubjectsCount: number;
  highestSubject: { name: string; percent: number } | null;
  lowestSubject: { name: string; percent: number } | null;
}

export function calculateExamMarksPercentage(params: {
  subjects: ExamSubjectMarkInput[];
  overallPassPercent: number;
  requireSubjectPass: boolean;
  subjectPassPercent: number;
  useWeights: boolean;
}): ExamMarksCalculationResult {
  const { subjects, overallPassPercent, requireSubjectPass, subjectPassPercent, useWeights } = params;

  const invalidSubjectNames: string[] = [];
  const evaluated: ExamSubjectMarkEvaluated[] = [];

  for (let i = 0; i < subjects.length; i += 1) {
    const s = subjects[i];
    const name = s.name.trim();
    if (!name) {
      // Skip completely empty blank rows unless user partially typed marks
      const hasAnyMarks = Boolean(
        s.obtainedMarks.trim() || s.theoryObtained.trim() || s.practicalObtained.trim(),
      );
      if (hasAnyMarks) invalidSubjectNames.push(`Subject #${i + 1} (missing name)`);
      continue;
    }

    let obtained: number;
    let max: number;
    if (s.useTheoryPractical) {
      const thOb = Number(s.theoryObtained || 0);
      const thMax = Number(s.theoryMax || 0);
      const prOb = Number(s.practicalObtained || 0);
      const prMax = Number(s.practicalMax || 0);
      if (
        !Number.isFinite(thOb) ||
        !Number.isFinite(thMax) ||
        !Number.isFinite(prOb) ||
        !Number.isFinite(prMax) ||
        thOb < 0 ||
        prOb < 0 ||
        thMax + prMax <= 0 ||
        thOb > thMax ||
        prOb > prMax
      ) {
        invalidSubjectNames.push(name);
        continue;
      }
      obtained = thOb + prOb;
      max = thMax + prMax;
    } else {
      const ob = Number(s.obtainedMarks);
      const mx = Number(s.maxMarks);
      if (
        s.obtainedMarks.trim() === '' ||
        s.maxMarks.trim() === '' ||
        !Number.isFinite(ob) ||
        !Number.isFinite(mx) ||
        mx <= 0 ||
        ob < 0 ||
        ob > mx
      ) {
        invalidSubjectNames.push(name);
        continue;
      }
      obtained = ob;
      max = mx;
    }

    const weight = useWeights ? Math.max(0.01, Number(s.weight) || 1) : 1;
    const pct = (obtained / max) * 100;
    const reqPass = requireSubjectPass ? subjectPassPercent : overallPassPercent;
    const reqMarks = (reqPass / 100) * max;
    const passed = pct + 1e-9 >= reqPass;
    const marksShortfallToPass = passed ? 0 : Number(Math.max(0, reqMarks - obtained).toFixed(2));

    evaluated.push({
      id: s.id,
      name,
      obtained: Number(obtained.toFixed(2)),
      max: Number(max.toFixed(2)),
      percent: Number(pct.toFixed(2)),
      weight,
      passed,
      marksShortfallToPass,
    });
  }

  if (evaluated.length === 0) {
    return {
      valid: false,
      error:
        invalidSubjectNames.length > 0
          ? `Fix invalid marks for: ${invalidSubjectNames.join(', ')}.`
          : 'Add at least one valid subject with marks obtained ≤ maximum marks.',
      invalidSubjectNames,
      subjects: [],
      totalObtained: 0,
      totalMax: 0,
      overallPercentage: 0,
      weightedPercentage: 0,
      overallPassed: false,
      overallShortfallMarks: 0,
      passedSubjectsCount: 0,
      failedSubjectsCount: 0,
      highestSubject: null,
      lowestSubject: null,
    };
  }

  const totalObtained = evaluated.reduce((sum, s) => sum + s.obtained, 0);
  const totalMax = evaluated.reduce((sum, s) => sum + s.max, 0);
  const overallPercentage = Number(((totalObtained / totalMax) * 100).toFixed(2));

  const totalWeights = evaluated.reduce((sum, s) => sum + s.weight, 0);
  const weightedPercentage = Number(
    (evaluated.reduce((sum, s) => sum + s.percent * s.weight, 0) / totalWeights).toFixed(2),
  );

  let highest = evaluated[0];
  let lowest = evaluated[0];
  for (const s of evaluated) {
    if (s.percent > highest.percent) highest = s;
    if (s.percent < lowest.percent) lowest = s;
  }

  const passedSubjectsCount = evaluated.filter((s) => s.passed).length;
  const failedSubjectsCount = evaluated.length - passedSubjectsCount;

  const overallRequiredMarks = (overallPassPercent / 100) * totalMax;
  const overallShortfallMarks = Number(Math.max(0, overallRequiredMarks - totalObtained).toFixed(2));
  const overallPassed =
    overallPercentage + 1e-9 >= overallPassPercent &&
    (!requireSubjectPass || failedSubjectsCount === 0);

  return {
    valid: true,
    invalidSubjectNames,
    subjects: evaluated,
    totalObtained: Number(totalObtained.toFixed(2)),
    totalMax: Number(totalMax.toFixed(2)),
    overallPercentage,
    weightedPercentage,
    overallPassed,
    overallShortfallMarks,
    passedSubjectsCount,
    failedSubjectsCount,
    highestSubject: { name: highest.name, percent: highest.percent },
    lowestSubject: { name: lowest.name, percent: lowest.percent },
  };
}

// ---------------------------------------------------------------------------
// 5. Attendance Percentage Calculator
// ---------------------------------------------------------------------------

export const ATTENDANCE_STORAGE_KEY = 'tuttotools_edu_attendance_v1';

export interface AttendanceResult {
  valid: boolean;
  error?: string;
  totalClasses: number;
  attendedClasses: number;
  absentClasses: number;
  requiredPercent: number;
  currentPercent: number;
  isZeroClasses: boolean;
  meetsTarget: boolean;
  classesNeededToReachTarget: number | null;
  maxAdditionalAbsences: number;
  statusLabel: string;
  projectionFormula: string;
}

export function calculateAttendanceMetrics(params: {
  totalClasses: number;
  attendedClasses: number;
  requiredPercent: number;
}): AttendanceResult {
  const { totalClasses, attendedClasses, requiredPercent } = params;

  const invalid = (error: string): AttendanceResult => ({
    valid: false,
    error,
    totalClasses: 0,
    attendedClasses: 0,
    absentClasses: 0,
    requiredPercent,
    currentPercent: 0,
    isZeroClasses: false,
    meetsTarget: false,
    classesNeededToReachTarget: null,
    maxAdditionalAbsences: 0,
    statusLabel: 'Invalid input',
    projectionFormula: '—',
  });

  if (!Number.isFinite(requiredPercent) || requiredPercent <= 0 || requiredPercent > 100) {
    return invalid('Required attendance percentage must be greater than 0 and at most 100.');
  }
  if (!Number.isFinite(totalClasses) || totalClasses < 0 || !Number.isInteger(totalClasses)) {
    return invalid('Total classes conducted must be a non-negative whole number.');
  }
  if (!Number.isFinite(attendedClasses) || attendedClasses < 0 || !Number.isInteger(attendedClasses)) {
    return invalid('Attended classes must be a non-negative whole number.');
  }
  if (attendedClasses > totalClasses) {
    return invalid('Attended classes cannot exceed total classes conducted.');
  }

  const absentClasses = totalClasses - attendedClasses;
  const r = requiredPercent / 100;

  if (totalClasses === 0) {
    return {
      valid: true,
      totalClasses: 0,
      attendedClasses: 0,
      absentClasses: 0,
      requiredPercent,
      currentPercent: 0,
      isZeroClasses: true,
      meetsTarget: false,
      classesNeededToReachTarget: 1,
      maxAdditionalAbsences: 0,
      statusLabel: 'No classes conducted yet',
      projectionFormula: 'Attend the first class to start at 100% attendance.',
    };
  }

  const currentPercent = Number(((attendedClasses / totalClasses) * 100).toFixed(2));
  const meetsTarget = currentPercent + 1e-9 >= requiredPercent;

  if (meetsTarget) {
    // Solve attended / (total + y) >= r => y <= attended/r - total
    const rawMaxMiss = attendedClasses / r - totalClasses;
    const maxAdditionalAbsences = Math.max(0, Math.floor(rawMaxMiss + 1e-9));
    return {
      valid: true,
      totalClasses,
      attendedClasses,
      absentClasses,
      requiredPercent,
      currentPercent,
      isZeroClasses: false,
      meetsTarget: true,
      classesNeededToReachTarget: 0,
      maxAdditionalAbsences,
      statusLabel:
        maxAdditionalAbsences === 0
          ? `On target (${currentPercent.toFixed(2)}%) — no margin for absence`
          : `On track (${currentPercent.toFixed(2)}%)`,
      projectionFormula: `${attendedClasses} / (${totalClasses} + ${maxAdditionalAbsences}) = ${(
        (attendedClasses / (totalClasses + maxAdditionalAbsences)) *
        100
      ).toFixed(2)}% ≥ ${requiredPercent}%`,
    };
  }

  // Below target: solve (attended + x) / (total + x) >= r => x >= (r*total - attended) / (1 - r)
  if (requiredPercent >= 100) {
    return {
      valid: true,
      totalClasses,
      attendedClasses,
      absentClasses,
      requiredPercent,
      currentPercent,
      isZeroClasses: false,
      meetsTarget: false,
      classesNeededToReachTarget: null,
      maxAdditionalAbsences: 0,
      statusLabel: '100% unreachable after missing a class',
      projectionFormula: 'Target 100% cannot be reached once at least 1 class has been missed.',
    };
  }

  const rawNeeded = (r * totalClasses - attendedClasses) / (1 - r);
  const classesNeeded = Math.max(1, Math.ceil(rawNeeded - 1e-9));
  const projectedPct = ((attendedClasses + classesNeeded) / (totalClasses + classesNeeded)) * 100;

  return {
    valid: true,
    totalClasses,
    attendedClasses,
    absentClasses,
    requiredPercent,
    currentPercent,
    isZeroClasses: false,
    meetsTarget: false,
    classesNeededToReachTarget: classesNeeded,
    maxAdditionalAbsences: 0,
    statusLabel: `Below ${requiredPercent}% target`,
    projectionFormula: `(${attendedClasses} + ${classesNeeded}) / (${totalClasses} + ${classesNeeded}) = ${projectedPct.toFixed(2)}% ≥ ${requiredPercent}%`,
  };
}
