import { CATEGORIES, CATEGORY_MAP } from '../categories/categories';
import type { ToolEngineSpec } from '../types/engine';
import type { ToolCategoryId, ToolDefinition, ToolStatus } from '../types/tool';
import { resolveToolEngineSpec } from './engineSpecs';
import { TOOLS_PART_A } from './toolsPartA';
import { TOOLS_PART_B } from './toolsPartB';

export const TOOLS_REGISTRY: ToolDefinition[] = [...TOOLS_PART_A, ...TOOLS_PART_B];

export const TOTAL_TOOLS_COUNT = TOOLS_REGISTRY.length;
export const TOTAL_CATEGORIES_COUNT = CATEGORIES.length;

// Precomputed O(1) indexes to avoid repeated full-registry scans during navigation & renders
const TOOL_BY_SLUG = new Map<string, ToolDefinition>();
const TOOL_BY_ID = new Map<string, ToolDefinition>();
const TOOLS_BY_CATEGORY: Record<string, ToolDefinition[]> = {};
const STATUS_COUNTS: Record<ToolStatus, number> = {
  available: 0,
  partial: 0,
  'coming-soon': 0,
};

interface IndexedToolSearchEntry {
  tool: ToolDefinition;
  nameLower: string;
  slugLower: string;
  categoryNameLower: string;
  keywordsJoined: string;
  shortDescLower: string;
  descLower: string;
  searchable: string;
  tokens: string[];
}

const SEARCH_SYNONYMS: Record<string, string[]> = {
  shrink: ['compress', 'reduce', 'optimize'],
  smaller: ['compress', 'reduce', 'resize'],
  combine: ['merge', 'join'],
  join: ['merge', 'combine'],
  cut: ['trim', 'split', 'crop'],
  docx: ['word', 'document'],
  xls: ['excel', 'spreadsheet'],
  xlsx: ['excel', 'spreadsheet'],
  pic: ['image', 'photo'],
  picture: ['image', 'photo'],
  encrypt: ['protect', 'password', 'lock'],
  decrypt: ['unlock', 'password'],
  zip: ['archive', 'compress'],
  mp4: ['video'],
  mp3: ['audio'],
  mortgage: ['loan', 'emi', 'home'],
  downpayment: ['loan', 'emi'],
  prepayment: ['loan', 'emi'],
  partpayment: ['loan', 'emi'],
  sip: ['mutual', 'fund', 'investment'],
  swp: ['mutual', 'fund', 'withdrawal'],
  lumpsum: ['mutual', 'fund', 'sip'],
  fd: ['fixed', 'deposit', 'interest'],
  rd: ['recurring', 'deposit', 'interest'],
  ppf: ['provident', 'deposit', 'interest'],
  stock: ['share', 'equity', 'cagr'],
  shares: ['stock', 'equity'],
  cagr: ['stock', 'return', 'compound'],
  forex: ['currency', 'exchange', 'fx'],
  fx: ['currency', 'forex', 'exchange'],
  screen: ['recorder', 'capture', 'video'],
  capture: ['screen', 'recorder', 'webcam'],
  unzip: ['zip', 'extract', 'archive'],
  extract: ['zip', 'unzip', 'archive'],
  cv: ['resume', 'builder', 'pdf'],
  resume: ['cv', 'builder', 'ats'],
  bytes: ['kb', 'mb', 'gb', 'kib', 'mib', 'gib', 'storage', 'bandwidth'],
  kib: ['bytes', 'kb', 'binary', 'converter'],
  mib: ['bytes', 'mb', 'binary', 'converter'],
  aspect: ['ratio', '16:9', 'screen', 'resolution'],
  scientific: ['calculator', 'trig', 'sin', 'cos', 'log'],
  tip: ['gratuity', 'restaurant', 'split'],
  split: ['bill', 'tip', 'share', 'divide'],
  area: ['sqft', 'acre', 'hectare', 'gaj', 'bigha', 'converter'],
  gaj: ['area', 'yard', 'converter'],
  acre: ['area', 'hectare', 'land', 'converter'],
  prime: ['factor', 'divisor', 'sieve', 'number'],
  countdown: ['timer', 'event', 'days', 'date'],
  bmi: ['weight', 'height', 'health', 'body'],
  roi: ['return', 'investment', 'cagr', 'payback'],
  freelance: ['hourly', 'rate', 'day', 'consulting', 'quote'],
  cgpa: ['gpa', 'percentage', 'sgpa', 'grade', 'education'],
  sgpa: ['cgpa', 'semester', 'gpa', 'credits', 'education'],
  attendance: ['present', 'absent', 'bunk', '75%', 'classes'],
  bunk: ['attendance', 'absent', 'miss', 'classes'],
  flashcard: ['deck', 'spaced', 'repetition', 'study', 'cards'],
  quiz: ['mcq', 'test', 'exam', 'practice', 'questions'],
  mcq: ['quiz', 'test', 'exam', 'multiple'],
  pomodoro: ['focus', 'timer', 'study', 'break'],
  syllabus: ['exam', 'preparation', 'tracker', 'revision', 'chapters'],
  marks: ['percentage', 'exam', 'grade', 'marksheet', 'score'],
  gpa: ['cgpa', 'sgpa', 'grade', 'percentage'],
  notes: ['markdown', 'study', 'notebook', 'organizer', 'tags'],
  worksheet: ['assignment', 'quiz', 'printable', 'questions', 'teacher'],
  assignment: ['worksheet', 'quiz', 'printable', 'homework'],
  citation: ['reference', 'bibliography', 'apa', 'mla', 'ieee', 'chicago', 'harvard'],
  bibliography: ['citation', 'reference', 'works cited', 'apa', 'mla'],
  apa: ['citation', 'reference', 'bibliography'],
  mla: ['citation', 'reference', 'works cited'],
  ieee: ['citation', 'reference', 'bibliography'],
  chicago: ['citation', 'reference', 'footnote', 'bibliography'],
  harvard: ['citation', 'reference', 'bibliography'],
  essay: ['readability', 'writing', 'flesch', 'kincaid', 'word count'],
  readability: ['essay', 'flesch', 'kincaid', 'gunning', 'fog', 'grade'],
};

const SEARCH_INDEX: IndexedToolSearchEntry[] = [];

for (const tool of TOOLS_REGISTRY) {
  TOOL_BY_SLUG.set(tool.slug, tool);
  TOOL_BY_ID.set(tool.id, tool);
  if (!TOOLS_BY_CATEGORY[tool.category]) {
    TOOLS_BY_CATEGORY[tool.category] = [];
  }
  TOOLS_BY_CATEGORY[tool.category].push(tool);
  STATUS_COUNTS[tool.status] += 1;

  const categoryDef = CATEGORY_MAP[tool.category];
  const nameLower = tool.name.toLowerCase();
  const slugLower = tool.slug.toLowerCase();
  const categoryNameLower = categoryDef.name.toLowerCase();
  const keywordsJoined = tool.keywords.join(' ').toLowerCase();
  const shortDescLower = tool.shortDescription.toLowerCase();
  const descLower = tool.description.toLowerCase();
  const searchable = `${nameLower} ${slugLower} ${categoryNameLower} ${keywordsJoined} ${shortDescLower} ${descLower}`;
  const tokens = Array.from(
    new Set(
      `${nameLower} ${slugLower} ${categoryNameLower} ${keywordsJoined}`
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 2),
    ),
  );

  SEARCH_INDEX.push({
    tool,
    nameLower,
    slugLower,
    categoryNameLower,
    keywordsJoined,
    shortDescLower,
    descLower,
    searchable,
    tokens,
  });
}

const POPULAR_TOOLS_CACHE = TOOLS_REGISTRY.filter(
  (tool) => tool.popular && tool.status === 'available',
);

function boundedEditDistance(a: string, b: string, maxDist: number): number {
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > maxDist) return maxDist + 1;
  if (a === b) return 0;

  let prev = new Array<number>(lenB + 1);
  let curr = new Array<number>(lenB + 1);
  for (let j = 0; j <= lenB; j += 1) prev[j] = j;

  for (let i = 1; i <= lenA; i += 1) {
    curr[0] = i;
    let rowMin = curr[0];
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= lenB; j += 1) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[lenB];
}

function matchesTermFuzzy(term: string, entry: IndexedToolSearchEntry): number {
  if (entry.searchable.includes(term)) return 24;

  const synonyms = SEARCH_SYNONYMS[term];
  if (synonyms && synonyms.some((syn) => entry.searchable.includes(syn))) {
    return 20;
  }

  if (term.length < 4) return 0;
  const maxDist = term.length >= 7 ? 2 : 1;
  for (const token of entry.tokens) {
    if (token.startsWith(term)) return 18;
    if (Math.abs(token.length - term.length) <= maxDist) {
      const dist = boundedEditDistance(term, token, maxDist);
      if (dist <= maxDist) {
        return dist === 1 ? 16 : 11;
      }
    }
  }
  return 0;
}

export function getToolBySlug(slug: string): ToolDefinition | undefined {
  return TOOL_BY_SLUG.get(slug);
}

export function getToolById(id: string): ToolDefinition | undefined {
  return TOOL_BY_ID.get(id);
}

export function getToolsByCategory(categoryId: ToolCategoryId): ToolDefinition[] {
  return TOOLS_BY_CATEGORY[categoryId] ?? [];
}

export function getPopularTools(limit = 12): ToolDefinition[] {
  return POPULAR_TOOLS_CACHE.slice(0, limit);
}

export function getRelatedTools(tool: ToolDefinition, limit = 4): ToolDefinition[] {
  const sameCategory = getToolsByCategory(tool.category);
  const result: ToolDefinition[] = [];
  for (const item of sameCategory) {
    if (item.id !== tool.id) {
      result.push(item);
      if (result.length >= limit) break;
    }
  }
  return result;
}

export function getToolStatusCounts(): Record<ToolStatus, number> {
  return { ...STATUS_COUNTS };
}

export interface SearchToolsOptions {
  category?: ToolCategoryId | 'all';
  status?: ToolStatus | 'all';
  limit?: number;
}

export function searchTools(
  rawQuery: string,
  options: SearchToolsOptions = {},
): ToolDefinition[] {
  const { category = 'all', status = 'all', limit } = options;
  const query = rawQuery.trim().toLowerCase();

  let pool = SEARCH_INDEX;

  if (category !== 'all') {
    pool = pool.filter((entry) => entry.tool.category === category);
  }

  if (status !== 'all') {
    pool = pool.filter((entry) => entry.tool.status === status);
  }

  if (!query) {
    const plain = pool.map((entry) => entry.tool);
    return typeof limit === 'number' ? plain.slice(0, limit) : plain;
  }

  const terms = query.split(/\s+/).filter(Boolean);

  const scored = pool
    .map((entry) => {
      const { tool } = entry;
      let score = 0;

      if (entry.nameLower === query) score += 120;
      else if (entry.nameLower.startsWith(query)) score += 90;
      else if (entry.nameLower.includes(query)) score += 65;

      if (entry.slugLower.includes(query)) score += 45;
      if (entry.categoryNameLower.includes(query) || tool.category === query) score += 35;
      if (entry.keywordsJoined.includes(query)) score += 50;
      if (entry.shortDescLower.includes(query)) score += 25;
      if (entry.descLower.includes(query)) score += 15;

      // Multi-term exact, synonym, and typo-tolerant fuzzy matching
      if (terms.length > 1) {
        let matchedTerms = 0;
        let termScoreSum = 0;
        for (const term of terms) {
          const pts = matchesTermFuzzy(term, entry);
          if (pts > 0) {
            matchedTerms += 1;
            termScoreSum += pts;
          }
        }
        if (matchedTerms === terms.length) {
          score += 40 + termScoreSum;
        }
      } else if (score === 0 && terms.length === 1) {
        const fuzzyPts = matchesTermFuzzy(terms[0], entry);
        if (fuzzyPts > 0) {
          score += fuzzyPts;
        }
      }

      if (score > 0 && tool.status === 'available') {
        score += 10;
      }

      return { tool, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.tool.number - b.tool.number)
    .map((entry) => entry.tool);

  return typeof limit === 'number' ? scored.slice(0, limit) : scored;
}

export function getStatusLabel(status: ToolStatus): string {
  switch (status) {
    case 'available':
      return 'Available';
    case 'partial':
      return 'Beta';
    case 'coming-soon':
      return 'Coming Soon';
  }
}

export function getToolEngineSpec(tool: ToolDefinition): ToolEngineSpec {
  return resolveToolEngineSpec(tool);
}

export function isToolExecutable(tool: ToolDefinition): boolean {
  if (tool.status !== 'available') return false;
  const spec = resolveToolEngineSpec(tool);
  return Boolean(tool.component) || Boolean(spec.processor);
}

