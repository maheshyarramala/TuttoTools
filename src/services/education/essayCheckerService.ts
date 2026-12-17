import {
  analyzeReadabilityAndKeywords,
  analyzeWords,
  splitGraphemes,
  type WordStats,
} from '../text/textProcessingService';

export const ESSAY_DRAFT_STORAGE_KEY = 'tuttotools_edu_essay_draft_v1';
export const ESSAY_MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB

export interface ScriptSuitability {
  latinLetterCount: number;
  nonLatinLetterCount: number;
  detectedScripts: string[];
  englishReadabilityApplicable: boolean;
  limitationReason: string | null;
}

export interface EnglishReadabilityMetrics {
  fleschReadingEase: number;
  fleschKincaidGrade: number;
  gunningFogIndex: number;
  readingLevelLabel: string;
  syllableCount: number;
  complexWordCount: number;
  complexWordPercent: number;
  averageWordsPerSentence: number;
  averageSyllablesPerWord: number;
}

export interface SentenceInsight {
  index: number;
  wordCount: number;
  preview: string;
  category: 'short' | 'balanced' | 'long' | 'very-long';
}

export interface WritingDiagnostic {
  id: string;
  category:
    | 'long-sentence'
    | 'consecutive-repeat'
    | 'filler-phrase'
    | 'passive-voice'
    | 'repeated-opener'
    | 'word-overuse';
  severity: 'info' | 'review';
  title: string;
  detail: string;
  snippet?: string;
}

export interface ParagraphStructureItem {
  index: number;
  roleGuess: 'Heading' | 'Introduction' | 'Body' | 'Conclusion';
  wordCount: number;
  sentenceCount: number;
  startsWith: string;
  preview: string;
}

export interface StructureAnalysis {
  hasHeadings: boolean;
  headingCount: number;
  paragraphs: ParagraphStructureItem[];
  notes: string[];
}

export interface EssayAnalysisResult {
  wordStats: WordStats;
  averageCharsPerWord: number;
  averageWordsPerSentence: number;
  uniqueWordCount: number;
  lexicalDiversityPercent: number;
  script: ScriptSuitability;
  readability: EnglishReadabilityMetrics | null;
  sentences: SentenceInsight[];
  diagnostics: WritingDiagnostic[];
  structure: StructureAnalysis;
  topKeywords: { word: string; count: number; densityPercent: number }[];
}

export const SAMPLE_ESSAY_TEXT = `# Renewable Microgrids in Rural Higher Education Campuses

Access to reliable electricity shapes laboratory instruction, evening study hours, and campus internet connectivity across regional colleges. While national transmission grids continue to expand, rural institutions frequently experience voltage fluctuations during peak agricultural seasons.

Campus-scale solar microgrids paired with modular battery storage offer a practical engineering response. When daytime rooftop generation exceeds immediate classroom demand, excess energy charges local lithium-iron-phosphate banks rather than going unused. During grid outages, automated transfer switches isolate essential computer labs and library lighting within milliseconds.

Successful deployment depends on transparent lifecycle budgeting rather than hardware installation alone. Institutions must train campus technicians for routine inverter inspection and battery health monitoring. Over a ten-year horizon, reduced diesel generator fuel expenses can offset a substantial share of initial capital costs while lowering campus noise and emissions.`;

const FILLER_PHRASES: { phrase: string; suggestion: string }[] = [
  { phrase: 'in order to', suggestion: 'Consider simply "to" where natural.' },
  { phrase: 'due to the fact that', suggestion: 'Consider "because" for tighter phrasing.' },
  { phrase: 'at this point in time', suggestion: 'Consider "now" or "currently".' },
  { phrase: 'in my personal opinion', suggestion: 'In formal essays, state the claim directly.' },
  { phrase: 'a lot of', suggestion: 'Consider specific quantifiers or "many" / "substantial".' },
  { phrase: 'it is important to note that', suggestion: 'Often can be cut to start directly with the point.' },
  { phrase: 'for the purpose of', suggestion: 'Consider "for" or "to".' },
];

const VAGUE_INTENSIFIERS = ['very', 'really', 'basically', 'actually', 'literally'];

const TRANSITION_OPENERS = [
  'furthermore',
  'moreover',
  'additionally',
  'however',
  'therefore',
  'consequently',
  'nevertheless',
];

function countSyllablesApprox(rawWord: string): number {
  const clean = rawWord.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return 0;
  if (clean.length <= 3) return 1;
  const trimmed = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const matches = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, matches ? matches.length : 1);
}

export function detectScriptSuitability(text: string): ScriptSuitability {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      latinLetterCount: 0,
      nonLatinLetterCount: 0,
      detectedScripts: [],
      englishReadabilityApplicable: true,
      limitationReason: null,
    };
  }

  let latinLetterCount = 0;
  let nonLatinLetterCount = 0;
  const scriptNames = new Set<string>();

  for (const ch of trimmed) {
    const cp = ch.codePointAt(0) ?? 0;
    if ((cp >= 0x41 && cp <= 0x5a) || (cp >= 0x61 && cp <= 0x7a) || (cp >= 0xc0 && cp <= 0x24f)) {
      latinLetterCount += 1;
    } else if (/\p{L}/u.test(ch)) {
      nonLatinLetterCount += 1;
      if (cp >= 0x0c00 && cp <= 0x0c7f) scriptNames.add('Telugu');
      else if (cp >= 0x0900 && cp <= 0x097f) scriptNames.add('Devanagari / Hindi');
      else if (cp >= 0x0b80 && cp <= 0x0bff) scriptNames.add('Tamil');
      else if (cp >= 0x0600 && cp <= 0x06ff) scriptNames.add('Arabic');
      else if (cp >= 0x0400 && cp <= 0x04ff) scriptNames.add('Cyrillic');
      else if (cp >= 0x4e00 && cp <= 0x9fff) scriptNames.add('CJK');
      else scriptNames.add('Non-Latin Script');
    }
  }

  const totalLetters = latinLetterCount + nonLatinLetterCount;
  const nonLatinRatio = totalLetters > 0 ? nonLatinLetterCount / totalLetters : 0;

  if (nonLatinLetterCount > 0 && (nonLatinRatio > 0.2 || latinLetterCount < 8)) {
    const detectedList = Array.from(scriptNames);
    const label = detectedList.length > 0 ? detectedList.join(', ') : 'non-Latin script';
    return {
      latinLetterCount,
      nonLatinLetterCount,
      detectedScripts: detectedList,
      englishReadabilityApplicable: false,
      limitationReason: `Detected ${label} text. English readability formulas (Flesch Reading Ease, Flesch-Kincaid Grade, and Gunning Fog) rely on English syllable rules and are hidden here so misleading scores are never displayed. Universal word, character, paragraph, sentence, and repetition counts remain accurate.`,
    };
  }

  return {
    latinLetterCount,
    nonLatinLetterCount,
    detectedScripts: ['Latin / English'],
    englishReadabilityApplicable: true,
    limitationReason: null,
  };
}

function splitSentencesDetailed(text: string): string[] {
  const cleaned = text.replace(/\r\n?/g, '\n').trim();
  if (!cleaned) return [];
  // Strip Markdown heading markers before sentence splitting
  const normalized = cleaned.replace(/^#{1,6}\s+/gm, '');
  return normalized
    .split(/(?<=[.!?])\s+|\n{2,}/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function analyzeEssay(rawText: string): EssayAnalysisResult {
  const text = rawText ?? '';
  const trimmed = text.trim();
  const wordStats = analyzeWords(text);
  const script = detectScriptSuitability(text);

  if (!trimmed) {
    return {
      wordStats,
      averageCharsPerWord: 0,
      averageWordsPerSentence: 0,
      uniqueWordCount: 0,
      lexicalDiversityPercent: 0,
      script,
      readability: null,
      sentences: [],
      diagnostics: [],
      structure: {
        hasHeadings: false,
        headingCount: 0,
        paragraphs: [],
        notes: [],
      },
      topKeywords: [],
    };
  }

  const rawWords = trimmed.split(/\s+/).filter(Boolean);
  const normalizedWords = rawWords
    .map((w) => w.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter(Boolean);

  const totalWordGraphemes = normalizedWords.reduce((sum, w) => sum + splitGraphemes(w).length, 0);
  const averageCharsPerWord =
    normalizedWords.length > 0
      ? Math.round((totalWordGraphemes / normalizedWords.length) * 10) / 10
      : 0;

  const uniqueSet = new Set(normalizedWords);
  const uniqueWordCount = uniqueSet.size;
  const lexicalDiversityPercent =
    normalizedWords.length > 0
      ? Math.round((uniqueWordCount / normalizedWords.length) * 1000) / 10
      : 0;

  const rawSentences = splitSentencesDetailed(trimmed);
  const effectiveSentenceCount = Math.max(1, rawSentences.length);
  const averageWordsPerSentence =
    Math.round((wordStats.words / effectiveSentenceCount) * 10) / 10;

  const sentences: SentenceInsight[] = rawSentences.map((s, idx) => {
    const wc = s.split(/\s+/).filter(Boolean).length;
    const category: SentenceInsight['category'] =
      wc > 32 ? 'very-long' : wc > 24 ? 'long' : wc < 8 ? 'short' : 'balanced';
    return {
      index: idx + 1,
      wordCount: wc,
      preview: s.length > 140 ? `${s.slice(0, 140)}...` : s,
      category,
    };
  });

  // Readability (ONLY when English/Latin script suitability passes)
  let readability: EnglishReadabilityMetrics | null = null;
  const baseReadability = analyzeReadabilityAndKeywords(trimmed);

  if (script.englishReadabilityApplicable && wordStats.words > 0) {
    let complexWords = 0;
    let totalLatinSyllables = 0;
    let latinWordCount = 0;

    for (const w of rawWords) {
      const syl = countSyllablesApprox(w);
      if (syl > 0) {
        latinWordCount += 1;
        totalLatinSyllables += syl;
        if (syl >= 3) {
          complexWords += 1;
        }
      }
    }

    const safeLatinWords = Math.max(1, latinWordCount);
    const complexPercent = Math.round((complexWords / safeLatinWords) * 1000) / 10;
    const gunningFog =
      Math.round(
        Math.max(0, 0.4 * (baseReadability.averageWordsPerSentence + complexPercent)) * 10,
      ) / 10;

    readability = {
      fleschReadingEase: baseReadability.fleschReadingEase,
      fleschKincaidGrade: baseReadability.fleschKincaidGrade,
      gunningFogIndex: gunningFog,
      readingLevelLabel: baseReadability.readingLevelLabel,
      syllableCount: totalLatinSyllables,
      complexWordCount: complexWords,
      complexWordPercent: complexPercent,
      averageWordsPerSentence: baseReadability.averageWordsPerSentence,
      averageSyllablesPerWord:
        Math.round((totalLatinSyllables / safeLatinWords) * 100) / 100,
    };
  }

  // Quality Diagnostics (Conservative, non-intrusive)
  const diagnostics: WritingDiagnostic[] = [];

  sentences.forEach((s) => {
    if (s.wordCount > 32) {
      diagnostics.push({
        id: `long-sent-${s.index}`,
        category: 'long-sentence',
        severity: 'review',
        title: `Long sentence (#${s.index}, ${s.wordCount} words)`,
        detail: 'Sentences over 32 words can feel dense. Consider splitting into two clearer sentences.',
        snippet: s.preview,
      });
    }
  });

  // Consecutive repeated words
  for (let i = 1; i < normalizedWords.length; i += 1) {
    if (normalizedWords[i] === normalizedWords[i - 1] && normalizedWords[i].length > 1) {
      diagnostics.push({
        id: `repeat-${i}`,
        category: 'consecutive-repeat',
        severity: 'review',
        title: `Repeated consecutive word: "${normalizedWords[i]} ${normalizedWords[i]}"`,
        detail: 'Check whether the doubled word is intentional or a typing duplicate.',
      });
    }
  }

  // Filler phrases & vague intensifiers (English mode)
  if (script.englishReadabilityApplicable) {
    const lowerText = trimmed.toLowerCase();
    for (const item of FILLER_PHRASES) {
      const rx = new RegExp(`\\b${item.phrase}\\b`, 'gi');
      const matches = lowerText.match(rx);
      if (matches && matches.length > 0) {
        diagnostics.push({
          id: `filler-${item.phrase}`,
          category: 'filler-phrase',
          severity: 'info',
          title: `Wordy phrase: "${item.phrase}" (${matches.length}×)`,
          detail: item.suggestion,
        });
      }
    }

    for (const word of VAGUE_INTENSIFIERS) {
      const rx = new RegExp(`\\b${word}\\b`, 'gi');
      const matches = lowerText.match(rx);
      if (matches && matches.length >= 2) {
        diagnostics.push({
          id: `intensifier-${word}`,
          category: 'filler-phrase',
          severity: 'info',
          title: `Frequent modifier: "${word}" (${matches.length}×)`,
          detail: 'Replacing generic intensifiers with precise verbs or evidence strengthens academic prose.',
        });
      }
    }

    // Conservative passive voice heuristic
    const passiveMatches = trimmed.match(
      /\b(?:am|is|are|was|were|be|been|being)\s+[a-z]{3,}(?:ed|en)\b/gi,
    );
    if (passiveMatches && passiveMatches.length > 0) {
      diagnostics.push({
        id: 'passive-heuristic',
        category: 'passive-voice',
        severity: 'info',
        title: `Possible passive voice constructions (~${passiveMatches.length} found — heuristic)`,
        detail:
          'Heuristic pattern only ("be + past participle"). Passive voice can be appropriate in methods or objective descriptions; check whether active voice improves clarity.',
        snippet: passiveMatches.slice(0, 4).join(' · '),
      });
    }
  }

  // High-density non-stopword overuse
  for (const kw of baseReadability.topKeywords) {
    if (kw.count >= 4 && kw.densityPercent >= 3.5) {
      diagnostics.push({
        id: `overuse-${kw.word}`,
        category: 'word-overuse',
        severity: 'info',
        title: `High repetition: "${kw.word}" (${kw.count}×, ${kw.densityPercent}%)`,
        detail: 'Verify whether synonyms or pronouns improve flow where repetition feels heavy.',
      });
    }
  }

  // Heuristic Structure Analysis
  const rawBlocks = trimmed
    .split(/\r?\n\s*\r?\n/)
    .map((b) => b.trim())
    .filter(Boolean);
  const headingLines = trimmed
    .split(/\r?\n/)
    .filter((l) => /^#{1,6}\s+\S/.test(l.trim()));

  const nonHeadingBlocks = rawBlocks.filter((b) => !/^#{1,6}\s+\S/.test(b) || b.includes('\n'));
  const totalContentBlocks = nonHeadingBlocks.length;

  const paragraphs: ParagraphStructureItem[] = rawBlocks.map((block, idx) => {
    const isStandaloneHeading = /^#{1,6}\s+\S/.test(block) && !block.includes('\n');
    const cleanBlock = block.replace(/^#{1,6}\s+/, '').trim();
    const wc = cleanBlock.split(/\s+/).filter(Boolean).length;
    const sc = Math.max(1, splitSentencesDetailed(cleanBlock).length);
    const firstWord = (cleanBlock.split(/\s+/)[0] ?? '').replace(/[^\p{L}\p{N}]/gu, '');

    let roleGuess: ParagraphStructureItem['roleGuess'] = 'Body';
    if (isStandaloneHeading) {
      roleGuess = 'Heading';
    } else {
      const contentIdx = nonHeadingBlocks.indexOf(block);
      if (contentIdx === 0) roleGuess = 'Introduction';
      else if (totalContentBlocks >= 3 && contentIdx === totalContentBlocks - 1) {
        roleGuess = 'Conclusion';
      }
    }

    return {
      index: idx + 1,
      roleGuess,
      wordCount: wc,
      sentenceCount: sc,
      startsWith: firstWord.toLowerCase(),
      preview: cleanBlock.length > 120 ? `${cleanBlock.slice(0, 120)}...` : cleanBlock,
    };
  });

  // Check consecutive identical paragraph openers & transition overuse
  const proseParagraphs = paragraphs.filter((p) => p.roleGuess !== 'Heading');
  let transitionOpenerCount = 0;
  for (let i = 0; i < proseParagraphs.length; i += 1) {
    const starter = proseParagraphs[i].startsWith;
    if (TRANSITION_OPENERS.includes(starter)) transitionOpenerCount += 1;
    if (i > 0 && starter && starter === proseParagraphs[i - 1].startsWith) {
      diagnostics.push({
        id: `opener-repeat-${i}`,
        category: 'repeated-opener',
        severity: 'info',
        title: `Consecutive paragraphs begin with "${starter}"`,
        detail: `Paragraphs #${proseParagraphs[i - 1].index} and #${proseParagraphs[i].index} start with the same word.`,
      });
    }
  }
  if (transitionOpenerCount >= 3) {
    diagnostics.push({
      id: 'transition-overuse',
      category: 'repeated-opener',
      severity: 'info',
      title: `Repeated formal transition openers (${transitionOpenerCount} paragraphs)`,
      detail: 'Varying paragraph transitions with substantive topic sentences improves readability.',
    });
  }

  const structureNotes: string[] = [];
  if (proseParagraphs.length === 1 && wordStats.words > 140) {
    structureNotes.push(
      'Single continuous block detected (>140 words). Breaking into focused Introduction, Body, and Conclusion paragraphs helps readers follow your argument.',
    );
  } else if (proseParagraphs.length >= 3) {
    const intro = proseParagraphs[0];
    const conclusion = proseParagraphs[proseParagraphs.length - 1];
    if (intro.wordCount < 25) {
      structureNotes.push(
        `Opening paragraph is brief (${intro.wordCount} words). Check whether it establishes context and your thesis clearly.`,
      );
    }
    if (conclusion.wordCount < 20) {
      structureNotes.push(
        `Closing paragraph is brief (${conclusion.wordCount} words). Check whether it synthesizes your main takeaway.`,
      );
    }
    const longBlocks = proseParagraphs.filter((p) => p.wordCount > 220);
    if (longBlocks.length > 0) {
      structureNotes.push(
        `${longBlocks.length} paragraph(s) exceed 220 words; consider splitting multi-idea paragraphs for clearer pacing.`,
      );
    }
  }

  return {
    wordStats,
    averageCharsPerWord,
    averageWordsPerSentence,
    uniqueWordCount,
    lexicalDiversityPercent,
    script,
    readability,
    sentences,
    diagnostics,
    structure: {
      hasHeadings: headingLines.length > 0,
      headingCount: headingLines.length,
      paragraphs,
      notes: structureNotes,
    },
    topKeywords: baseReadability.topKeywords,
  };
}

export function formatEssayAnalysisReport(
  analysis: EssayAnalysisResult,
  targetWordCount: number | null,
): string {
  const lines: string[] = [
    'TuttoTools Essay & Readability Report',
    '====================================',
    `Words: ${analysis.wordStats.words}`,
    `Characters (with spaces): ${analysis.wordStats.charactersWithSpaces}`,
    `Characters (no spaces): ${analysis.wordStats.charactersWithoutSpaces}`,
    `Sentences: ${analysis.wordStats.sentences}`,
    `Paragraphs: ${analysis.wordStats.paragraphs}`,
    `Average Words / Sentence: ${analysis.averageWordsPerSentence}`,
    `Average Chars / Word: ${analysis.averageCharsPerWord}`,
    `Unique Words: ${analysis.uniqueWordCount} (${analysis.lexicalDiversityPercent}% lexical variety)`,
    `Estimated Reading Time (~200 wpm): ${analysis.wordStats.readingTimeMinutes} min`,
    `Estimated Speaking Time (~130 wpm): ${analysis.wordStats.speakingTimeMinutes} min`,
  ];

  if (targetWordCount && targetWordCount > 0) {
    const pct = Math.round((analysis.wordStats.words / targetWordCount) * 100);
    lines.push(`Target Word Count: ${analysis.wordStats.words} / ${targetWordCount} (${pct}%)`);
  }

  lines.push('');
  lines.push('Readability Metrics:');
  if (analysis.readability) {
    lines.push(`- Flesch Reading Ease: ${analysis.readability.fleschReadingEase} (${analysis.readability.readingLevelLabel})`);
    lines.push(`- Flesch-Kincaid Grade Level: ${analysis.readability.fleschKincaidGrade}`);
    lines.push(`- Gunning Fog Index: ${analysis.readability.gunningFogIndex}`);
    lines.push(`- Complex Words (>= 3 syllables): ${analysis.readability.complexWordCount} (${analysis.readability.complexWordPercent}%)`);
  } else if (analysis.script.limitationReason) {
    lines.push(`- ${analysis.script.limitationReason}`);
  }

  if (analysis.diagnostics.length > 0) {
    lines.push('');
    lines.push('Writing Diagnostics:');
    for (const d of analysis.diagnostics) {
      lines.push(`- ${d.title}: ${d.detail}`);
    }
  }

  return lines.join('\n');
}
