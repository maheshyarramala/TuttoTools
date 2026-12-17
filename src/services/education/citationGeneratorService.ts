import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { buildDocxBlob } from '../documents/docxService';

export type CitationStyleId =
  | 'apa7'
  | 'mla9'
  | 'chicago-ad'
  | 'chicago-nb'
  | 'ieee'
  | 'harvard';

export type CitationSourceType =
  | 'book'
  | 'journal'
  | 'website'
  | 'news'
  | 'conference'
  | 'report'
  | 'thesis'
  | 'ebook'
  | 'video'
  | 'government';

export interface CitationAuthor {
  id: string;
  isOrganization: boolean;
  firstName: string;
  middleName: string;
  lastName: string;
  organizationName: string;
}

export interface CitationSourceEntry {
  id: string;
  sourceType: CitationSourceType;
  authors: CitationAuthor[];
  title: string;
  containerTitle: string; // journal name, website name, book/proceedings title, channel, series
  publisher: string; // publisher, university, platform, department
  year: string;
  monthDay: string; // e.g., "May 14" or "14 May"
  volume: string;
  issue: string;
  pages: string;
  edition: string;
  city: string;
  doi: string;
  url: string;
  accessDate: string;
  thesisType: string; // e.g., "Doctoral dissertation", "Master's thesis"
  reportNumber: string;
  createdAt: string;
}

export interface FormattedCitationOutput {
  style: CitationStyleId;
  fullReference: string;
  parentheticalCitation: string;
  narrativeCitation: string;
  footnoteCitation?: string;
  sortKey: string;
  missingWarnings: string[];
}

export const CITATION_STORAGE_KEY = 'tuttotools_edu_citations_v1';
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

export const CITATION_STYLE_META: Record<
  CitationStyleId,
  { label: string; shortLabel: string; note: string }
> = {
  apa7: {
    label: 'APA 7th Edition',
    shortLabel: 'APA 7',
    note: 'Author-date style using inverted author initials, sentence-case titles, and https://doi.org/ links.',
  },
  mla9: {
    label: 'MLA 9th Edition',
    shortLabel: 'MLA 9',
    note: 'Author-page style using full author names, Title Case containers, and optional access dates.',
  },
  'chicago-ad': {
    label: 'Chicago (Author-Date)',
    shortLabel: 'Chicago AD',
    note: 'Chicago 17th/18th Author-Date bibliography entries with parenthetical (Author Year) in-text citations.',
  },
  'chicago-nb': {
    label: 'Chicago (Notes & Bibliography)',
    shortLabel: 'Chicago N&B',
    note: 'Generates both numbered footnote/endnote style and Bibliography formatting.',
  },
  ieee: {
    label: 'IEEE (Numbered)',
    shortLabel: 'IEEE',
    note: 'Numbered reference list [1] in order of citation using initials before surname.',
  },
  harvard: {
    label: 'Harvard (Cite Them Right)',
    shortLabel: 'Harvard',
    note: 'Follows the Cite Them Right Harvard convention. Check your university handbook for local variations.',
  },
};

export const SOURCE_TYPE_META: Record<
  CitationSourceType,
  { label: string; containerLabel: string; publisherLabel: string }
> = {
  book: { label: 'Book', containerLabel: 'Series / Collection', publisherLabel: 'Publisher' },
  journal: { label: 'Journal Article', containerLabel: 'Journal Name', publisherLabel: 'Publisher (Optional)' },
  website: { label: 'Website / Webpage', containerLabel: 'Website Name', publisherLabel: 'Sponsor / Organization' },
  news: { label: 'News Article / Blog', containerLabel: 'Publication / Blog Name', publisherLabel: 'Publisher (Optional)' },
  conference: { label: 'Conference Paper', containerLabel: 'Conference / Proceedings Title', publisherLabel: 'Organizer / Publisher' },
  report: { label: 'Research Report', containerLabel: 'Series / Project', publisherLabel: 'Issuing Organization' },
  thesis: { label: 'Thesis / Dissertation', containerLabel: 'Database / Repository', publisherLabel: 'University / Institution' },
  ebook: { label: 'eBook', containerLabel: 'Series / Platform', publisherLabel: 'Publisher' },
  video: { label: 'Online Video / Lecture', containerLabel: 'Platform / Channel (e.g., YouTube)', publisherLabel: 'Channel / Uploader' },
  government: { label: 'Government Publication', containerLabel: 'Department / Agency', publisherLabel: 'Government Printer / Body' },
};

export function createBlankAuthor(partial?: Partial<CitationAuthor>): CitationAuthor {
  return {
    id: `auth-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    isOrganization: Boolean(partial?.isOrganization),
    firstName: partial?.firstName ?? '',
    middleName: partial?.middleName ?? '',
    lastName: partial?.lastName ?? '',
    organizationName: partial?.organizationName ?? '',
  };
}

export function createBlankSource(sourceType: CitationSourceType = 'journal'): CitationSourceEntry {
  return {
    id: `cit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    sourceType,
    authors: [createBlankAuthor()],
    title: '',
    containerTitle: '',
    publisher: '',
    year: '',
    monthDay: '',
    volume: '',
    issue: '',
    pages: '',
    edition: '',
    city: '',
    doi: '',
    url: '',
    accessDate: '',
    thesisType: sourceType === 'thesis' ? 'Master’s thesis' : '',
    reportNumber: '',
    createdAt: new Date().toISOString(),
  };
}

export function createSampleSources(): CitationSourceEntry[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: 'cit-sample-1',
      sourceType: 'journal',
      authors: [
        {
          id: 'a-1',
          isOrganization: false,
          firstName: 'Ananya',
          middleName: '',
          lastName: 'Rao',
          organizationName: '',
        },
        {
          id: 'a-2',
          isOrganization: false,
          firstName: 'Daniel',
          middleName: 'K.',
          lastName: 'Mensah',
          organizationName: '',
        },
      ],
      title: 'Spaced Retrieval Effects in Undergraduate Physics Courses',
      containerTitle: 'Journal of Higher Education Pedagogy',
      publisher: '',
      year: '2024',
      monthDay: '',
      volume: '18',
      issue: '2',
      pages: '112-128',
      edition: '',
      city: '',
      doi: '10.1000/jhep.2024.0182',
      url: '',
      accessDate: '',
      thesisType: '',
      reportNumber: '',
      createdAt: nowIso,
    },
    {
      id: 'cit-sample-2',
      sourceType: 'book',
      authors: [
        {
          id: 'a-3',
          isOrganization: false,
          firstName: 'Mira',
          middleName: '',
          lastName: 'Kulkarni',
          organizationName: '',
        },
      ],
      title: 'Research Methods for Applied Sciences',
      containerTitle: '',
      publisher: 'Academic Press',
      year: '2022',
      monthDay: '',
      volume: '',
      issue: '',
      pages: '',
      edition: '3rd',
      city: 'Bengaluru',
      doi: '',
      url: '',
      accessDate: '',
      thesisType: '',
      reportNumber: '',
      createdAt: nowIso,
    },
  ];
}

export function normalizeDoiUrl(rawDoi: string): string {
  const cleaned = rawDoi.trim();
  if (!cleaned) return '';
  const stripped = cleaned
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .trim();
  return stripped ? `https://doi.org/${stripped}` : '';
}

export function stripDoiIdentifier(rawDoi: string): string {
  return rawDoi
    .trim()
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .trim();
}

function getInitials(name: string, withPeriods = true, spaced = true): string {
  const parts = name
    .trim()
    .split(/[\s-]+/)
    .filter(Boolean);
  if (parts.length === 0) return '';
  const mapped = parts.map((p) => `${p[0].toUpperCase()}${withPeriods ? '.' : ''}`);
  return mapped.join(spaced ? ' ' : '');
}

function getActiveAuthors(entry: CitationSourceEntry): CitationAuthor[] {
  return entry.authors.filter((a) =>
    a.isOrganization
      ? a.organizationName.trim().length > 0
      : a.lastName.trim().length > 0 || a.firstName.trim().length > 0,
  );
}

function authorShortSurname(a: CitationAuthor): string {
  if (a.isOrganization) return a.organizationName.trim();
  return a.lastName.trim() || a.firstName.trim();
}

function formatAuthorApa(a: CitationAuthor): string {
  if (a.isOrganization) return a.organizationName.trim();
  const last = a.lastName.trim();
  const firstIn = getInitials(a.firstName, true, true);
  const midIn = getInitials(a.middleName, true, true);
  const initials = [firstIn, midIn].filter(Boolean).join(' ');
  if (last && initials) return `${last}, ${initials}`;
  return last || a.firstName.trim();
}

function formatAuthorHarvard(a: CitationAuthor): string {
  if (a.isOrganization) return a.organizationName.trim();
  const last = a.lastName.trim();
  const firstIn = getInitials(a.firstName, true, false);
  const midIn = getInitials(a.middleName, true, false);
  const initials = `${firstIn}${midIn}`;
  if (last && initials) return `${last}, ${initials}`;
  return last || a.firstName.trim();
}

function formatAuthorFullInverted(a: CitationAuthor): string {
  if (a.isOrganization) return a.organizationName.trim();
  const last = a.lastName.trim();
  const given = [a.firstName.trim(), a.middleName.trim()].filter(Boolean).join(' ');
  if (last && given) return `${last}, ${given}`;
  return last || given;
}

function formatAuthorFullNatural(a: CitationAuthor): string {
  if (a.isOrganization) return a.organizationName.trim();
  return [a.firstName.trim(), a.middleName.trim(), a.lastName.trim()].filter(Boolean).join(' ');
}

function formatAuthorIeee(a: CitationAuthor): string {
  if (a.isOrganization) return a.organizationName.trim();
  const firstIn = getInitials(a.firstName, true, true);
  const midIn = getInitials(a.middleName, true, true);
  const last = a.lastName.trim();
  return [firstIn, midIn, last].filter(Boolean).join(' ');
}

function formatAuthorListForReference(
  authors: CitationAuthor[],
  style: CitationStyleId,
): string {
  if (authors.length === 0) return '';

  if (style === 'apa7') {
    const formatted = authors.map(formatAuthorApa);
    if (formatted.length === 1) return formatted[0];
    if (formatted.length === 2) return `${formatted[0]}, & ${formatted[1]}`;
    if (formatted.length <= 20) {
      return `${formatted.slice(0, -1).join(', ')}, & ${formatted[formatted.length - 1]}`;
    }
    return `${formatted.slice(0, 19).join(', ')}, ... ${formatted[formatted.length - 1]}`;
  }

  if (style === 'harvard') {
    const formatted = authors.map(formatAuthorHarvard);
    if (formatted.length === 1) return formatted[0];
    if (formatted.length === 2) return `${formatted[0]} and ${formatted[1]}`;
    if (formatted.length === 3) return `${formatted[0]}, ${formatted[1]} and ${formatted[2]}`;
    return `${formatted[0]} et al.`;
  }

  if (style === 'mla9') {
    if (authors.length === 1) return formatAuthorFullInverted(authors[0]);
    if (authors.length === 2) {
      return `${formatAuthorFullInverted(authors[0])}, and ${formatAuthorFullNatural(authors[1])}`;
    }
    return `${formatAuthorFullInverted(authors[0])}, et al.`;
  }

  if (style === 'chicago-ad' || style === 'chicago-nb') {
    if (authors.length === 1) return formatAuthorFullInverted(authors[0]);
    if (authors.length === 2) {
      return `${formatAuthorFullInverted(authors[0])}, and ${formatAuthorFullNatural(authors[1])}`;
    }
    if (authors.length <= 6) {
      const rest = authors.slice(1, -1).map(formatAuthorFullNatural);
      return `${[formatAuthorFullInverted(authors[0]), ...rest].join(', ')}, and ${formatAuthorFullNatural(authors[authors.length - 1])}`;
    }
    return `${formatAuthorFullInverted(authors[0])} et al.`;
  }

  // IEEE
  const ieeeList = authors.map(formatAuthorIeee);
  if (ieeeList.length === 1) return ieeeList[0];
  if (ieeeList.length === 2) return `${ieeeList[0]} and ${ieeeList[1]}`;
  if (ieeeList.length <= 6) {
    return `${ieeeList.slice(0, -1).join(', ')}, and ${ieeeList[ieeeList.length - 1]}`;
  }
  return `${ieeeList[0]} et al.`;
}

function formatInTextAuthors(
  authors: CitationAuthor[],
  style: CitationStyleId,
  mode: 'parenthetical' | 'narrative',
): string {
  if (authors.length === 0) return '';
  const names = authors.map(authorShortSurname);
  if (names.length === 1) return names[0];
  if (names.length === 2) {
    const conj =
      style === 'apa7' && mode === 'parenthetical'
        ? '&'
        : 'and';
    return `${names[0]} ${conj} ${names[1]}`;
  }
  if (style === 'chicago-ad' && names.length === 3) {
    return `${names[0]}, ${names[1]}, and ${names[2]}`;
  }
  return `${names[0]} et al.`;
}

function formatTitleSentenceCase(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  // Preserve explicit uppercase acronyms inside the title while converting leading capitalization conservatively
  const words = trimmed.split(/\s+/);
  return words
    .map((w, idx) => {
      if (idx === 0) return w.charAt(0).toUpperCase() + w.slice(1);
      // Keep uppercase abbreviations like AI, DNA, IEEE, USA
      if (w.length >= 2 && w === w.toUpperCase() && /[A-Z]/.test(w)) return w;
      return w;
    })
    .join(' ');
}

function ensurePeriod(s: string): string {
  const t = s.trim();
  if (!t) return '';
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

function formatLocator(entry: CitationSourceEntry, style: CitationStyleId): string {
  const doiUrl = normalizeDoiUrl(entry.doi);
  const url = entry.url.trim();
  if (style === 'ieee') {
    const rawDoi = stripDoiIdentifier(entry.doi);
    const parts: string[] = [];
    if (rawDoi) parts.push(`doi: ${rawDoi}`);
    if (!rawDoi && url) parts.push(`[Online]. Available: ${url}`);
    if (entry.accessDate.trim()) parts.push(`(accessed ${entry.accessDate.trim()})`);
    return parts.join(' ');
  }
  if (doiUrl) {
    return style === 'mla9' ? doiUrl : doiUrl;
  }
  if (url) {
    if (style === 'mla9' && entry.accessDate.trim()) {
      return `${url}. Accessed ${entry.accessDate.trim()}.`;
    }
    if (style === 'harvard' && entry.accessDate.trim()) {
      return `Available at: ${url} (Accessed: ${entry.accessDate.trim()}).`;
    }
    if (style === 'apa7' && entry.accessDate.trim()) {
      return `Retrieved ${entry.accessDate.trim()}, from ${url}`;
    }
    return url;
  }
  return '';
}

function collectMissingWarnings(entry: CitationSourceEntry): string[] {
  const warnings: string[] = [];
  const activeAuthors = getActiveAuthors(entry);
  if (!entry.title.trim()) {
    warnings.push('Title is missing.');
  }
  if (activeAuthors.length === 0) {
    warnings.push('Author / organization name is missing.');
  }
  if (!entry.year.trim()) {
    warnings.push('Publication year is missing (omitted or marked n.d. depending on style).');
  }

  if (entry.sourceType === 'journal' || entry.sourceType === 'conference') {
    if (!entry.containerTitle.trim()) {
      warnings.push(
        `${SOURCE_TYPE_META[entry.sourceType].containerLabel} is missing.`,
      );
    }
  } else if (entry.sourceType === 'book' || entry.sourceType === 'ebook') {
    if (!entry.publisher.trim()) {
      warnings.push('Publisher is missing.');
    }
  } else if (entry.sourceType === 'website' || entry.sourceType === 'news' || entry.sourceType === 'video') {
    if (!entry.url.trim() && !entry.doi.trim()) {
      warnings.push('URL or DOI is missing for an online source.');
    }
  } else if (entry.sourceType === 'thesis') {
    if (!entry.publisher.trim()) {
      warnings.push('University / Institution name is missing.');
    }
  }
  return warnings;
}

export function formatCitation(
  entry: CitationSourceEntry,
  style: CitationStyleId,
  ieeeIndex = 1,
): FormattedCitationOutput {
  const authors = getActiveAuthors(entry);
  const title = entry.title.trim();
  const container = entry.containerTitle.trim();
  const publisher = entry.publisher.trim();
  const year = entry.year.trim();
  const monthDay = entry.monthDay.trim();
  const volume = entry.volume.trim();
  const issue = entry.issue.trim();
  const pages = entry.pages.trim();
  const edition = entry.edition.trim();
  const city = entry.city.trim();
  const missingWarnings = collectMissingWarnings(entry);

  const authorText = formatAuthorListForReference(authors, style);
  const shortInTextPar = formatInTextAuthors(authors, style, 'parenthetical');
  const shortInTextNar = formatInTextAuthors(authors, style, 'narrative');
  const shortTitle = title ? `"${title.slice(0, 42)}${title.length > 42 ? '...' : ''}"` : 'Untitled source';
  const sortKey = (
    authorText ||
    title ||
    container ||
    'zzz'
  )
    .toLowerCase()
    .replace(/^["'“”]+/, '');

  let fullReference: string;
  let parentheticalCitation: string;
  let narrativeCitation: string;
  let footnoteCitation: string | undefined;

  if (style === 'apa7') {
    const dateStr = year
      ? monthDay
        ? `(${year}, ${monthDay})`
        : `(${year})`
      : '(n.d.)';
    const parts: string[] = [];
    if (authorText) parts.push(ensurePeriod(authorText));
    parts.push(`${dateStr}.`);

    if (entry.sourceType === 'journal') {
      if (title) parts.push(ensurePeriod(formatTitleSentenceCase(title)));
      const journalSeg: string[] = [];
      if (container) journalSeg.push(container);
      if (volume) journalSeg.push(issue ? `${volume}(${issue})` : volume);
      if (pages) journalSeg.push(pages);
      if (journalSeg.length > 0) parts.push(ensurePeriod(journalSeg.join(', ')));
    } else if (entry.sourceType === 'book' || entry.sourceType === 'ebook') {
      const edStr = edition ? ` (${edition} ed.)` : '';
      if (title) parts.push(ensurePeriod(`${formatTitleSentenceCase(title)}${edStr}`));
      if (publisher) parts.push(ensurePeriod(publisher));
    } else if (entry.sourceType === 'thesis') {
      const tType = entry.thesisType.trim() || 'Doctoral dissertation';
      const label = publisher ? `[${tType}, ${publisher}]` : `[${tType}]`;
      if (title) parts.push(ensurePeriod(`${formatTitleSentenceCase(title)} ${label}`));
      if (container) parts.push(ensurePeriod(container));
    } else {
      if (title) parts.push(ensurePeriod(formatTitleSentenceCase(title)));
      if (container && container.toLowerCase() !== publisher.toLowerCase()) {
        parts.push(ensurePeriod(container));
      }
      if (entry.reportNumber.trim()) parts.push(`(${entry.reportNumber.trim()}).`);
      if (publisher) parts.push(ensurePeriod(publisher));
      if (pages) parts.push(ensurePeriod(`pp. ${pages}`));
    }

    const loc = formatLocator(entry, style);
    if (loc) parts.push(loc);
    fullReference = parts.join(' ').replace(/\s+/g, ' ').trim();

    const yearLabel = year || 'n.d.';
    const authorOrTitlePar = shortInTextPar || shortTitle;
    const authorOrTitleNar = shortInTextNar || shortTitle;
    parentheticalCitation = `(${authorOrTitlePar}, ${yearLabel})`;
    narrativeCitation = `${authorOrTitleNar} (${yearLabel})`;
  } else if (style === 'mla9') {
    const parts: string[] = [];
    if (authorText) parts.push(ensurePeriod(authorText));
    if (title) {
      const isStandAlone =
        entry.sourceType === 'book' || entry.sourceType === 'ebook' || entry.sourceType === 'report';
      parts.push(isStandAlone ? ensurePeriod(title) : `"${title}."`);
    }
    if (container) parts.push(`${container},`);
    if (edition) parts.push(`${edition} ed.,`);
    if (volume) parts.push(issue ? `vol. ${volume}, no. ${issue},` : `vol. ${volume},`);
    if (publisher) parts.push(`${publisher},`);
    if (monthDay && year) parts.push(`${monthDay} ${year},`);
    else if (year) parts.push(`${year},`);
    if (pages) parts.push(`pp. ${pages},`);
    const loc = formatLocator(entry, style);
    if (loc) parts.push(loc);

    fullReference = parts
      .join(' ')
      .replace(/,\s*$/, '.')
      .replace(/\s+/g, ' ')
      .trim();

    const authorOrTitle = shortInTextPar || shortTitle;
    parentheticalCitation = pages ? `(${authorOrTitle} ${pages})` : `(${authorOrTitle})`;
    narrativeCitation = pages ? `${shortInTextNar || shortTitle} (${pages})` : shortInTextNar || shortTitle;
  } else if (style === 'chicago-ad') {
    const parts: string[] = [];
    if (authorText) parts.push(ensurePeriod(authorText));
    if (year) parts.push(ensurePeriod(year));
    if (title) {
      const isBookLike =
        entry.sourceType === 'book' || entry.sourceType === 'ebook' || entry.sourceType === 'report';
      parts.push(isBookLike ? ensurePeriod(title) : `"${title}."`);
    }
    if (container) {
      if (entry.sourceType === 'journal') {
        const volStr = volume ? ` ${volume}` : '';
        const issueStr = issue ? `, no. ${issue}` : '';
        const pageStr = pages ? `: ${pages}` : '';
        parts.push(ensurePeriod(`${container}${volStr}${issueStr}${pageStr}`));
      } else {
        parts.push(ensurePeriod(container));
      }
    }
    if (edition) parts.push(`${edition} ed.`);
    if (publisher) {
      parts.push(ensurePeriod(city ? `${city}: ${publisher}` : publisher));
    }
    const loc = formatLocator(entry, style);
    if (loc) parts.push(ensurePeriod(loc));

    fullReference = parts.join(' ').replace(/\s+/g, ' ').trim();
    const authorOrTitlePar = shortInTextPar || shortTitle;
    const authorOrTitleNar = shortInTextNar || shortTitle;
    const yearStr = year ? ` ${year}` : '';
    parentheticalCitation = `(${authorOrTitlePar}${yearStr})`;
    narrativeCitation = year ? `${authorOrTitleNar} (${year})` : authorOrTitleNar;
  } else if (style === 'chicago-nb') {
    // Bibliography entry
    const parts: string[] = [];
    if (authorText) parts.push(ensurePeriod(authorText));
    if (title) {
      const isBookLike =
        entry.sourceType === 'book' || entry.sourceType === 'ebook' || entry.sourceType === 'report';
      parts.push(isBookLike ? ensurePeriod(title) : `"${title}."`);
    }
    if (container) {
      if (entry.sourceType === 'journal') {
        const volStr = volume ? ` ${volume}` : '';
        const issueStr = issue ? `, no. ${issue}` : '';
        const yrStr = year ? ` (${year})` : '';
        const pageStr = pages ? `: ${pages}` : '';
        parts.push(ensurePeriod(`${container}${volStr}${issueStr}${yrStr}${pageStr}`));
      } else {
        parts.push(ensurePeriod(container));
      }
    }
    if (publisher) {
      const pubYear = year ? `, ${year}` : '';
      const place = city ? `${city}: ` : '';
      parts.push(ensurePeriod(`${place}${publisher}${pubYear}`));
    } else if (year && entry.sourceType !== 'journal') {
      parts.push(ensurePeriod(monthDay ? `${monthDay}, ${year}` : year));
    }
    const loc = formatLocator(entry, style);
    if (loc) parts.push(ensurePeriod(loc));
    fullReference = parts.join(' ').replace(/\s+/g, ' ').trim();

    // Footnote citation (First Author natural order, comma separated)
    const noteAuthor =
      authors.length === 0
        ? ''
        : authors.length === 1
          ? formatAuthorFullNatural(authors[0])
          : authors.length <= 3
            ? `${authors.slice(0, -1).map(formatAuthorFullNatural).join(', ')}, and ${formatAuthorFullNatural(authors[authors.length - 1])}`
            : `${formatAuthorFullNatural(authors[0])} et al.`;
    const noteParts: string[] = [];
    if (noteAuthor) noteParts.push(`${noteAuthor},`);
    if (title) {
      const isBookLike = entry.sourceType === 'book' || entry.sourceType === 'ebook';
      noteParts.push(isBookLike ? title : `"${title},"`);
    }
    if (container) noteParts.push(container);
    if (volume) noteParts.push(issue ? `${volume}, no. ${issue}` : volume);
    if (publisher && year) {
      noteParts.push(`(${city ? `${city}: ` : ''}${publisher}, ${year})`);
    } else if (year) {
      noteParts.push(`(${year})`);
    }
    if (pages) noteParts.push(`: ${pages}`);
    footnoteCitation = ensurePeriod(noteParts.join(' ').replace(/\s+/g, ' ').trim());

    parentheticalCitation = `See Note (Short: ${shortInTextPar || shortTitle})`;
    narrativeCitation = shortInTextNar || shortTitle;
  } else if (style === 'ieee') {
    const parts: string[] = [`[${ieeeIndex}]`];
    if (authorText) parts.push(`${authorText},`);
    if (title) parts.push(`"${title},"`);
    if (container) parts.push(`${container},`);
    if (publisher && entry.sourceType !== 'journal') parts.push(`${publisher},`);
    if (volume) parts.push(`vol. ${volume},`);
    if (issue) parts.push(`no. ${issue},`);
    if (pages) parts.push(`pp. ${pages},`);
    if (monthDay && year) parts.push(`${monthDay} ${year}.`);
    else if (year) parts.push(`${year}.`);
    const loc = formatLocator(entry, style);
    if (loc) parts.push(loc);

    fullReference = parts.join(' ').replace(/,\s*$/, '.').replace(/\s+/g, ' ').trim();
    parentheticalCitation = `[${ieeeIndex}]`;
    narrativeCitation = shortInTextNar ? `${shortInTextNar} [${ieeeIndex}]` : `[${ieeeIndex}]`;
  } else {
    // Harvard (Cite Them Right)
    const parts: string[] = [];
    if (authorText) parts.push(authorText);
    if (year) parts.push(`(${year})`);
    if (title) {
      const isBookLike =
        entry.sourceType === 'book' || entry.sourceType === 'ebook' || entry.sourceType === 'report';
      parts.push(isBookLike ? ensurePeriod(title) : `'${title}',`);
    }
    if (container) {
      if (entry.sourceType === 'journal') {
        const volStr = volume ? `, ${volume}` : '';
        const issueStr = issue ? `(${issue})` : '';
        const pageStr = pages ? `, pp. ${pages}` : '';
        parts.push(ensurePeriod(`${container}${volStr}${issueStr}${pageStr}`));
      } else {
        parts.push(ensurePeriod(container));
      }
    }
    if (edition) parts.push(`${edition} edn.`);
    if (publisher) parts.push(ensurePeriod(city ? `${city}: ${publisher}` : publisher));
    const loc = formatLocator(entry, style);
    if (loc) parts.push(loc);

    fullReference = parts.join(' ').replace(/\s+/g, ' ').trim();
    const authorOrTitlePar = shortInTextPar || shortTitle;
    const authorOrTitleNar = shortInTextNar || shortTitle;
    parentheticalCitation = year ? `(${authorOrTitlePar}, ${year})` : `(${authorOrTitlePar})`;
    narrativeCitation = year ? `${authorOrTitleNar} (${year})` : authorOrTitleNar;
  }

  return {
    style,
    fullReference,
    parentheticalCitation,
    narrativeCitation,
    footnoteCitation,
    sortKey,
    missingWarnings,
  };
}

export function buildBibliographyList(
  entries: CitationSourceEntry[],
  style: CitationStyleId,
  sortMode: 'style-default' | 'alphabetical' | 'insertion' = 'style-default',
): { entry: CitationSourceEntry; formatted: FormattedCitationOutput; indexNumber: number }[] {
  const effectiveSort =
    sortMode === 'style-default'
      ? style === 'ieee'
        ? 'insertion'
        : 'alphabetical'
      : sortMode;

  const working = [...entries];
  if (effectiveSort === 'alphabetical') {
    working.sort((a, b) => {
      const fa = formatCitation(a, style, 1);
      const fb = formatCitation(b, style, 1);
      return fa.sortKey.localeCompare(fb.sortKey);
    });
  }

  return working.map((entry, idx) => ({
    entry,
    formatted: formatCitation(entry, style, idx + 1),
    indexNumber: idx + 1,
  }));
}

export function exportBibliographyText(
  entries: CitationSourceEntry[],
  style: CitationStyleId,
): string {
  const items = buildBibliographyList(entries, style);
  const heading = style === 'mla9' ? 'Works Cited' : 'References';
  const lines = items.map((item) => item.formatted.fullReference);
  return [`${heading} (${CITATION_STYLE_META[style].label})`, '', ...lines].join('\n');
}

export async function exportBibliographyDocx(
  entries: CitationSourceEntry[],
  style: CitationStyleId,
): Promise<Blob> {
  const items = buildBibliographyList(entries, style);
  const heading = style === 'mla9' ? 'Works Cited' : 'References';

  return buildDocxBlob({
    title: heading,
    author: 'TuttoTools Citation & Reference Generator',
    theme: 'blue',
    blocks: [
      { type: 'heading', level: 1, text: heading },
      {
        type: 'paragraph',
        text: `Citation Style: ${CITATION_STYLE_META[style].label} | Total Sources: ${items.length}`,
        muted: true,
      },
      ...items.map((item) => ({
        type: 'paragraph' as const,
        text: item.formatted.fullReference,
      })),
    ],
  });
}

function cleanPdfLine(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
}

function wrapLine(text: string, maxChars: number): string[] {
  const cleaned = cleanPdfLine(text).trim();
  if (!cleaned) return [''];
  const words = cleaned.split(/\s+/);
  const out: string[] = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= maxChars) cur += ` ${w}`;
    else {
      out.push(cur);
      cur = w;
    }
  }
  if (cur) out.push(cur);
  return out;
}

export async function exportBibliographyPdf(
  entries: CitationSourceEntry[],
  style: CitationStyleId,
): Promise<Blob> {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const heading = style === 'mla9' ? 'Works Cited' : 'References';
  pdf.setTitle(heading);
  pdf.setAuthor('TuttoTools Citation & Reference Generator');

  const pageW = 595.28;
  const pageH = 841.89;
  const margin = 48;
  const navy = rgb(0.06, 0.14, 0.28);
  const dark = rgb(0.14, 0.18, 0.24);
  const muted = rgb(0.42, 0.47, 0.54);

  let page = pdf.addPage([pageW, pageH]);
  let y = pageH - 54;

  const ensureSpace = (needed: number) => {
    if (y - needed < 48) {
      page = pdf.addPage([pageW, pageH]);
      y = pageH - 54;
    }
  };

  page.drawText(heading, { x: margin, y, size: 17, font: bold, color: navy });
  y -= 20;
  page.drawText(`Style: ${CITATION_STYLE_META[style].label}`, {
    x: margin,
    y,
    size: 9,
    font: regular,
    color: muted,
  });
  y -= 20;

  const items = buildBibliographyList(entries, style);
  for (const item of items) {
    const wrapped = wrapLine(item.formatted.fullReference, 84);
    wrapped.forEach((line, lIdx) => {
      ensureSpace(16);
      // Hanging indent look for non-IEEE lines
      const indent = style === 'ieee' ? (lIdx > 0 ? 18 : 0) : lIdx > 0 ? 18 : 0;
      page.drawText(line, { x: margin + indent, y, size: 10, font: regular, color: dark });
      y -= 15;
    });
    y -= 6;
  }

  const pages = pdf.getPages();
  pages.forEach((p, idx) => {
    p.drawText(`TuttoTools Citations  |  Page ${idx + 1} of ${pages.length}`, {
      x: margin,
      y: 24,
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

export function loadSavedCitations(): CitationSourceEntry[] {
  try {
    const raw = window.localStorage.getItem(CITATION_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is CitationSourceEntry => Boolean(item && typeof item === 'object' && 'id' in item))
      .slice(0, 300);
  } catch {
    return [];
  }
}

export function saveCitationsLocally(entries: CitationSourceEntry[]): boolean {
  try {
    window.localStorage.setItem(CITATION_STORAGE_KEY, JSON.stringify(entries));
    return true;
  } catch {
    return false;
  }
}

export function parseCitationsJsonImport(rawJson: string): {
  ok: boolean;
  entries?: CitationSourceEntry[];
  error?: string;
} {
  if (!rawJson || !rawJson.trim()) {
    return { ok: false, error: 'JSON file is empty.' };
  }
  if (rawJson.length > MAX_IMPORT_BYTES) {
    return { ok: false, error: 'JSON file exceeds 5 MB safety limit.' };
  }
  try {
    const parsed: unknown = JSON.parse(rawJson);
    const list = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>).sources)
        ? ((parsed as Record<string, unknown>).sources as unknown[])
        : null;
    if (!list) {
      return { ok: false, error: 'Unrecognized JSON bibliography format.' };
    }
    const validTypes = new Set<string>(Object.keys(SOURCE_TYPE_META));
    const entries: CitationSourceEntry[] = [];
    for (const raw of list) {
      if (!raw || typeof raw !== 'object') continue;
      const obj = raw as Record<string, unknown>;
      const sourceType: CitationSourceType =
        typeof obj.sourceType === 'string' && validTypes.has(obj.sourceType)
          ? (obj.sourceType as CitationSourceType)
          : 'journal';
      const base = createBlankSource(sourceType);
      const authors: CitationAuthor[] = Array.isArray(obj.authors)
        ? obj.authors
            .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
            .map((a) =>
              createBlankAuthor({
                isOrganization: Boolean(a.isOrganization),
                firstName: typeof a.firstName === 'string' ? a.firstName : '',
                middleName: typeof a.middleName === 'string' ? a.middleName : '',
                lastName: typeof a.lastName === 'string' ? a.lastName : '',
                organizationName: typeof a.organizationName === 'string' ? a.organizationName : '',
              }),
            )
        : [createBlankAuthor()];

      entries.push({
        ...base,
        id: typeof obj.id === 'string' && obj.id ? obj.id : base.id,
        authors: authors.length > 0 ? authors : [createBlankAuthor()],
        title: typeof obj.title === 'string' ? obj.title : '',
        containerTitle: typeof obj.containerTitle === 'string' ? obj.containerTitle : '',
        publisher: typeof obj.publisher === 'string' ? obj.publisher : '',
        year: typeof obj.year === 'string' ? obj.year : '',
        monthDay: typeof obj.monthDay === 'string' ? obj.monthDay : '',
        volume: typeof obj.volume === 'string' ? obj.volume : '',
        issue: typeof obj.issue === 'string' ? obj.issue : '',
        pages: typeof obj.pages === 'string' ? obj.pages : '',
        edition: typeof obj.edition === 'string' ? obj.edition : '',
        city: typeof obj.city === 'string' ? obj.city : '',
        doi: typeof obj.doi === 'string' ? obj.doi : '',
        url: typeof obj.url === 'string' ? obj.url : '',
        accessDate: typeof obj.accessDate === 'string' ? obj.accessDate : '',
        thesisType: typeof obj.thesisType === 'string' ? obj.thesisType : '',
        reportNumber: typeof obj.reportNumber === 'string' ? obj.reportNumber : '',
      });
    }
    return { ok: true, entries };
  } catch {
    return { ok: false, error: 'Invalid JSON syntax.' };
  }
}
