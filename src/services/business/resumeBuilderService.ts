import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export type ResumeTemplateId =
  | 'ats-classic'
  | 'biodata-formal'
  | 'swiss-two-column'
  | 'sage-modern'
  | 'creative-spotlight'
  | 'executive-curve'
  | 'dark-geometric'
  | 'burgundy-timeline';

export type ResumeAccentId =
  | 'indigo'
  | 'navy'
  | 'amber'
  | 'emerald'
  | 'charcoal'
  | 'burgundy'
  | 'sage';

export type ResumePhotoShape = 'circle' | 'rounded' | 'square';

export interface ResumeSkillItem {
  id: string;
  name: string;
  level: number; // 1..5
}

export interface ResumeLanguageItem {
  id: string;
  name: string;
  proficiency: number; // 0..100
}

export interface ResumeReferenceItem {
  id: string;
  name: string;
  title: string;
  phone: string;
  email: string;
}

export interface ResumePersonalDetails {
  fatherName: string;
  dateOfBirth: string;
  availability: string;
  strengths: string;
}

export interface ResumeDeclaration {
  enabled: boolean;
  text: string;
  place: string;
  date: string;
  signatureName: string;
}

export interface ResumeExperienceItem {
  id: string;
  role: string;
  company: string;
  location: string;
  period: string;
  highlights: string[];
}

export interface ResumeEducationItem {
  id: string;
  degree: string;
  institution: string;
  period: string;
  details: string;
}

export interface ResumeProjectItem {
  id: string;
  name: string;
  linkOrStack: string;
  summary: string;
}

export interface ResumeDocumentData {
  template: ResumeTemplateId;
  accent: ResumeAccentId;
  photoDataUrl?: string;
  photoShape?: ResumePhotoShape;
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  website: string;
  summary: string;
  skills: string[];
  skillItems?: ResumeSkillItem[];
  languages?: ResumeLanguageItem[];
  interests?: string[];
  personalDetails?: ResumePersonalDetails;
  references?: ResumeReferenceItem[];
  declaration?: ResumeDeclaration;
  experience: ResumeExperienceItem[];
  education: ResumeEducationItem[];
  projects: ResumeProjectItem[];
}

export interface ResumeTemplateMeta {
  id: ResumeTemplateId;
  name: string;
  tag: string;
  description: string;
  defaultAccent: ResumeAccentId;
  defaultPhotoShape: ResumePhotoShape;
  supportsPhoto: boolean;
}

export const RESUME_TEMPLATE_CATALOG: ResumeTemplateMeta[] = [
  {
    id: 'ats-classic',
    name: 'ATS Classic',
    tag: 'Single Column',
    description: 'Clean single-column layout tuned for automated applicant tracking.',
    defaultAccent: 'indigo',
    defaultPhotoShape: 'rounded',
    supportsPhoto: true,
  },
  {
    id: 'biodata-formal',
    name: 'Classic Biodata',
    tag: 'Freshers & India',
    description: 'Structured Personal Details, passport photo box, Education table & Declaration.',
    defaultAccent: 'navy',
    defaultPhotoShape: 'square',
    supportsPhoto: true,
  },
  {
    id: 'swiss-two-column',
    name: 'Swiss Minimal',
    tag: '2-Column Clean',
    description: 'Centered masthead with vertical divider separating Contact/Skills and Experience.',
    defaultAccent: 'indigo',
    defaultPhotoShape: 'circle',
    supportsPhoto: true,
  },
  {
    id: 'sage-modern',
    name: 'Sage Pill Cards',
    tag: 'Freshers & Staff',
    description: 'Soft sage rounded section banners with avatar, skills & declaration footer.',
    defaultAccent: 'sage',
    defaultPhotoShape: 'circle',
    supportsPhoto: true,
  },
  {
    id: 'creative-spotlight',
    name: 'Yellow Spotlight',
    tag: 'Creative & Freelance',
    description: 'Bold arched photo frame, sidebar references, dot-rated skills & interests.',
    defaultAccent: 'amber',
    defaultPhotoShape: 'rounded',
    supportsPhoto: true,
  },
  {
    id: 'executive-curve',
    name: 'Navy Curve',
    tag: 'Management & Corp',
    description: 'Curved navy sidebar with language rings, arched top photo & dual references.',
    defaultAccent: 'navy',
    defaultPhotoShape: 'circle',
    supportsPhoto: true,
  },
  {
    id: 'dark-geometric',
    name: 'Charcoal Split',
    tag: 'Analyst & Consulting',
    description: 'Dark charcoal geometric header, horizontal skill bars & clean education timeline.',
    defaultAccent: 'charcoal',
    defaultPhotoShape: 'circle',
    supportsPhoto: true,
  },
  {
    id: 'burgundy-timeline',
    name: 'Burgundy Rail',
    tag: 'Marketing & Digital',
    description: 'Rich maroon sidebar with language bars, experience timeline rail & 5-dot skills.',
    defaultAccent: 'burgundy',
    defaultPhotoShape: 'circle',
    supportsPhoto: true,
  },
];

export const RESUME_DRAFT_STORAGE_KEY = 'tuttotools_resume_draft_v1';

export const ACCENT_PALETTES: Record<
  ResumeAccentId,
  {
    label: string;
    hex: string;
    softHex: string;
    sidebarTextHex: string;
    rgb: [number, number, number];
    softRgb: [number, number, number];
    badgeClass: string;
  }
> = {
  indigo: {
    label: 'Royal Blue',
    hex: '#1D4ED8',
    softHex: '#EFF6FF',
    sidebarTextHex: '#FFFFFF',
    rgb: [0.114, 0.306, 0.847],
    softRgb: [0.937, 0.965, 1.0],
    badgeClass: 'bg-blue-700',
  },
  navy: {
    label: 'Midnight Navy',
    hex: '#1B3358',
    softHex: '#EEF2F7',
    sidebarTextHex: '#FFFFFF',
    rgb: [0.106, 0.2, 0.345],
    softRgb: [0.933, 0.949, 0.969],
    badgeClass: 'bg-[#1B3358]',
  },
  amber: {
    label: 'Spotlight Gold',
    hex: '#EAB308',
    softHex: '#FEF9C3',
    sidebarTextHex: '#1E293B',
    rgb: [0.918, 0.702, 0.031],
    softRgb: [0.996, 0.976, 0.765],
    badgeClass: 'bg-yellow-500',
  },
  emerald: {
    label: 'Emerald',
    hex: '#047857',
    softHex: '#ECFDF5',
    sidebarTextHex: '#FFFFFF',
    rgb: [0.016, 0.471, 0.341],
    softRgb: [0.925, 0.992, 0.961],
    badgeClass: 'bg-emerald-700',
  },
  sage: {
    label: 'Soft Sage',
    hex: '#335C67',
    softHex: '#D8E5E3',
    sidebarTextHex: '#FFFFFF',
    rgb: [0.2, 0.361, 0.404],
    softRgb: [0.847, 0.898, 0.89],
    badgeClass: 'bg-[#335C67]',
  },
  charcoal: {
    label: 'Charcoal Orange',
    hex: '#262626',
    softHex: '#EA580C',
    sidebarTextHex: '#FFFFFF',
    rgb: [0.149, 0.149, 0.149],
    softRgb: [0.918, 0.345, 0.047],
    badgeClass: 'bg-neutral-800',
  },
  burgundy: {
    label: 'Deep Burgundy',
    hex: '#581C24',
    softHex: '#F3E8EA',
    sidebarTextHex: '#FFFFFF',
    rgb: [0.345, 0.11, 0.141],
    softRgb: [0.953, 0.91, 0.918],
    badgeClass: 'bg-[#581C24]',
  },
};

export function syncSkillItems(doc: ResumeDocumentData): ResumeSkillItem[] {
  if (doc.skillItems && doc.skillItems.length > 0) {
    return doc.skillItems;
  }
  return (doc.skills ?? [])
    .map((s) => s.trim())
    .filter(Boolean)
    .map((name, idx) => ({
      id: `skill-${idx}-${name.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
      name,
      level: 4,
    }));
}

export function createSampleResume(templateId: ResumeTemplateId = 'ats-classic'): ResumeDocumentData {
  const meta =
    RESUME_TEMPLATE_CATALOG.find((t) => t.id === templateId) ?? RESUME_TEMPLATE_CATALOG[0];

  if (templateId === 'biodata-formal') {
    return {
      template: 'biodata-formal',
      accent: 'navy',
      photoShape: 'square',
      fullName: 'Aman Kaur',
      headline: 'Graduate Trainee · Office & Data Operations',
      email: 'amankaur.demo@example.com',
      phone: '+91 98765 00000',
      location: 'Gurdaspur, Punjab – 143505',
      website: '',
      summary:
        'To work in a reputed organization where I can learn new skills, enhance my knowledge, and contribute to the growth of the organization.',
      skills: ['MS Word', 'MS Excel', 'Typing (English & Punjabi)', 'Internet Usage', 'Communication Skills', 'Team Work'],
      skillItems: [
        { id: 'sk-1', name: 'MS Word', level: 5 },
        { id: 'sk-2', name: 'MS Excel', level: 4 },
        { id: 'sk-3', name: 'Typing (English & Punjabi)', level: 5 },
        { id: 'sk-4', name: 'Internet Usage', level: 5 },
        { id: 'sk-5', name: 'Communication Skills', level: 4 },
        { id: 'sk-6', name: 'Team Work', level: 5 },
      ],
      languages: [
        { id: 'lang-1', name: 'Punjabi', proficiency: 100 },
        { id: 'lang-2', name: 'Hindi', proficiency: 90 },
        { id: 'lang-3', name: 'English', proficiency: 85 },
      ],
      personalDetails: {
        fatherName: 'S. Gurpreet Singh',
        dateOfBirth: '12 January 2004',
        availability: 'Immediate',
        strengths: 'Punctual, organized, eager learner',
      },
      declaration: {
        enabled: true,
        text: 'I hereby declare that the above information is true to the best of my knowledge and belief.',
        place: 'Gurdaspur',
        date: '16 Dec 2026',
        signatureName: 'Aman Kaur',
      },
      experience: [
        {
          id: 'exp-fresher',
          role: 'Fresher',
          company: 'Open to Entry-Level & Administrative Roles',
          location: '',
          period: 'Immediate Joiner',
          highlights: ['Completed hands-on coursework in office documentation and spreadsheet reporting.'],
        },
      ],
      education: [
        {
          id: 'edu-12',
          degree: '12th (Arts)',
          institution: 'PSEB',
          period: '2022',
          details: '72%',
        },
        {
          id: 'edu-10',
          degree: '10th',
          institution: 'PSEB',
          period: '2020',
          details: '78%',
        },
      ],
      projects: [],
      references: [],
      interests: [],
    };
  }

  return {
    template: meta.id,
    accent: meta.defaultAccent,
    photoShape: meta.defaultPhotoShape,
    fullName: 'Ananya Sharma',
    headline: 'Senior Full-Stack Product Engineer',
    email: 'ananya.sharma@example.com',
    phone: '+1 (415) 555-0184',
    location: 'Bengaluru / Remote',
    website: 'linkedin.com/in/ananyasharma · github.com/ananyadev',
    summary:
      'Product-minded engineer with 7+ years building resilient TypeScript, React, and Node.js applications. Led performance modernization cutting Core Web Vitals LCP by 42% across high-traffic financial and productivity workflows.',
    skills: [
      'TypeScript',
      'React 19',
      'Next.js & Vite',
      'Node.js',
      'PostgreSQL',
      'Tailwind CSS',
    ],
    skillItems: [
      { id: 'sk-1', name: 'TypeScript', level: 5 },
      { id: 'sk-2', name: 'React 19', level: 5 },
      { id: 'sk-3', name: 'Next.js & Vite', level: 4 },
      { id: 'sk-4', name: 'Node.js', level: 4 },
      { id: 'sk-5', name: 'PostgreSQL', level: 4 },
      { id: 'sk-6', name: 'Tailwind CSS', level: 5 },
    ],
    languages: [
      { id: 'lang-1', name: 'English', proficiency: 100 },
      { id: 'lang-2', name: 'Hindi', proficiency: 95 },
      { id: 'lang-3', name: 'German', proficiency: 65 },
    ],
    interests: ['UI Systems', 'Photography', 'Open Source', 'Hiking'],
    personalDetails: {
      fatherName: '',
      dateOfBirth: '',
      availability: 'Immediate / 30 Days',
      strengths: 'System thinking, mentoring, clear execution',
    },
    references: [
      {
        id: 'ref-1',
        name: 'Vikram Nair',
        title: 'VP Engineering, Northstar FinTech',
        phone: '+91 98000 11122',
        email: 'vikram.ref@example.com',
      },
      {
        id: 'ref-2',
        name: 'Elena Brooks',
        title: 'Product Director, CloudForge',
        phone: '+1 (415) 555-0192',
        email: 'elena.ref@example.com',
      },
    ],
    declaration: {
      enabled: false,
      text: 'I hereby declare that the above information is true to the best of my knowledge and belief.',
      place: 'Bengaluru',
      date: '',
      signatureName: 'Ananya Sharma',
    },
    experience: [
      {
        id: 'exp-1',
        role: 'Lead Frontend Engineer',
        company: 'Northstar FinTech',
        location: 'Bengaluru',
        period: '2022 – Present',
        highlights: [
          'Architected a browser-local PDF and spreadsheet suite serving 180k monthly active business users.',
          'Reduced client bundle size by 34% via route-level code splitting and zero-runtime CSS migrations.',
          'Mentored 6 engineers and introduced accessible component standards across 40+ views.',
        ],
      },
      {
        id: 'exp-2',
        role: 'Software Engineer',
        company: 'CloudForge Systems',
        location: 'Hyderabad',
        period: '2019 – 2022',
        highlights: [
          'Built real-time billing dashboards and automated GST reconciliation exports in TypeScript.',
          'Cut API p95 response latency from 480ms to 140ms by optimizing PostgreSQL indexes and query batching.',
        ],
      },
    ],
    education: [
      {
        id: 'edu-1',
        degree: 'B.Tech in Computer Science & Engineering',
        institution: 'National Institute of Technology',
        period: '2015 – 2019',
        details: 'First Class with Distinction (CGPA 8.9/10)',
      },
    ],
    projects: [
      {
        id: 'proj-1',
        name: 'Offline Invoice & Doc Kit',
        linkOrStack: 'TypeScript · pdf-lib · Web Crypto',
        summary: 'Open-source browser-local PDF generator with deterministic currency math and zero server uploads.',
      },
    ],
  };
}

export function createEmptyResume(): ResumeDocumentData {
  return {
    template: 'ats-classic',
    accent: 'indigo',
    photoShape: 'circle',
    fullName: '',
    headline: '',
    email: '',
    phone: '',
    location: '',
    website: '',
    summary: '',
    skills: [],
    skillItems: [],
    languages: [],
    interests: [],
    personalDetails: {
      fatherName: '',
      dateOfBirth: '',
      availability: '',
      strengths: '',
    },
    references: [],
    declaration: {
      enabled: false,
      text: 'I hereby declare that the above information is true to the best of my knowledge and belief.',
      place: '',
      date: '',
      signatureName: '',
    },
    experience: [
      {
        id: 'exp-blank-1',
        role: '',
        company: '',
        location: '',
        period: '',
        highlights: [''],
      },
    ],
    education: [
      {
        id: 'edu-blank-1',
        degree: '',
        institution: '',
        period: '',
        details: '',
      },
    ],
    projects: [],
  };
}

/**
 * Validates and normalizes an uploaded profile photo into a <= 480px JPEG Data URL
 * so PNG, JPG, WebP, or camera photos render consistently in preview AND embed safely in pdf-lib.
 */
export async function processResumePhotoFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Choose a valid PNG, JPG, or WebP image file for your resume photo.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Resume photo must be smaller than 10 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read uploaded image file.'));
    };
    reader.onerror = () => reject(new Error('Failed reading image file.'));
    reader.readAsDataURL(file);
  });

  if (
    typeof document === 'undefined' ||
    (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent))
  ) {
    return rawDataUrl;
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      const timer = window.setTimeout(() => reject(new Error('Image decode timed out.')), 1500);
      el.onload = () => {
        window.clearTimeout(timer);
        resolve(el);
      };
      el.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('Invalid image file.'));
      };
      el.src = rawDataUrl;
    });

    const maxEdge = 480;
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (w <= 0 || h <= 0) return rawDataUrl;

    const scale = Math.min(1, maxEdge / Math.max(w, h));
    const targetW = Math.max(1, Math.round(w * scale));
    const targetH = Math.max(1, Math.round(h * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return rawDataUrl;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);
    const jpegUrl = canvas.toDataURL('image/jpeg', 0.9);
    canvas.width = 0;
    canvas.height = 0;
    return jpegUrl.startsWith('data:image/') ? jpegUrl : rawDataUrl;
  } catch {
    return rawDataUrl;
  }
}

function safePdfText(raw: string): string {
  return (raw ?? '')
    .replace(/\u20B9/g, 'INR ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\u00B7/g, '|')
    .replace(/\r\n/g, '\n')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, ' ');
}

function wrapTextLines(
  text: string,
  maxWidth: number,
  font: import('pdf-lib').PDFFont,
  fontSize: number,
): string[] {
  const cleaned = safePdfText(text);
  const paragraphs = cleaned.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

async function embedPhotoInPdf(
  pdf: PDFDocument,
  dataUrl?: string,
): Promise<import('pdf-lib').PDFImage | null> {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return null;
  try {
    const [header, b64] = dataUrl.split(',');
    if (!b64) return null;
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    if (header.includes('image/png')) {
      return await pdf.embedPng(bytes);
    }
    if (header.includes('image/jpeg') || header.includes('image/jpg')) {
      return await pdf.embedJpg(bytes);
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Builds an ATS-friendly selectable-text A4 PDF matching the selected visual template
 * and embedding the user's uploaded profile photo when provided.
 */
export async function generateResumePdfBytes(doc: ResumeDocumentData): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const PAGE_W = 595.28;
  const PAGE_H = 841.89;
  const MARGIN = 40;
  const CONTENT_W = PAGE_W - MARGIN * 2;
  const palette = ACCENT_PALETTES[doc.accent] ?? ACCENT_PALETTES.indigo;
  const accentColor = rgb(palette.rgb[0], palette.rgb[1], palette.rgb[2]);
  const softAccentColor = rgb(palette.softRgb[0], palette.softRgb[1], palette.softRgb[2]);
  const ink = rgb(0.08, 0.11, 0.18);
  const muted = rgb(0.36, 0.42, 0.51);
  const rule = rgb(0.84, 0.87, 0.91);
  const white = rgb(1, 1, 1);

  const embeddedPhoto = await embedPhotoInPdf(pdf, doc.photoDataUrl);
  const skillItems = syncSkillItems(doc);

  let page = pdf.addPage([PAGE_W, PAGE_H]);
  let cursorY = PAGE_H - MARGIN;

  const isSidebarTemplate =
    doc.template === 'swiss-two-column' ||
    doc.template === 'sage-modern' ||
    doc.template === 'creative-spotlight' ||
    doc.template === 'executive-curve' ||
    doc.template === 'dark-geometric' ||
    doc.template === 'burgundy-timeline';

  // TWO-COLUMN / SIDEBAR TEMPLATES (Page 1 styled with sidebar + main column, overflow cleanly to ATS single column)
  if (isSidebarTemplate) {
    const darkSidebar =
      doc.template === 'executive-curve' ||
      doc.template === 'dark-geometric' ||
      doc.template === 'burgundy-timeline';

    const sidebarBg =
      doc.template === 'dark-geometric'
        ? rgb(0.149, 0.149, 0.149)
        : doc.template === 'burgundy-timeline'
          ? rgb(0.345, 0.11, 0.141)
          : doc.template === 'executive-curve'
            ? accentColor
            : rgb(0.955, 0.962, 0.972);

    const sidebarText = darkSidebar ? white : ink;
    const sidebarMuted = darkSidebar ? rgb(0.85, 0.88, 0.93) : muted;

    const SIDEBAR_W = 195;
    const MAIN_X = SIDEBAR_W + 24;
    const MAIN_W = PAGE_W - MAIN_X - MARGIN;

    // Draw full-height sidebar background on Page 1
    page.drawRectangle({
      x: 0,
      y: 0,
      width: SIDEBAR_W,
      height: PAGE_H,
      color: sidebarBg,
    });

    // Top-right banner for burgundy-timeline or top header for swiss-two-column
    let sideY = PAGE_H - 38;
    let mainY = PAGE_H - 38;

    if (doc.template === 'burgundy-timeline') {
      page.drawRectangle({
        x: SIDEBAR_W,
        y: PAGE_H - 110,
        width: PAGE_W - SIDEBAR_W,
        height: 110,
        color: rgb(0.55, 0.34, 0.37),
      });
      page.drawText(safePdfText((doc.fullName || 'Your Name').toUpperCase()), {
        x: MAIN_X,
        y: PAGE_H - 54,
        size: 19,
        font: bold,
        color: white,
      });
      if (doc.headline.trim()) {
        page.drawText(safePdfText(doc.headline.trim().toUpperCase()), {
          x: MAIN_X,
          y: PAGE_H - 76,
          size: 10.5,
          font: regular,
          color: rgb(0.96, 0.92, 0.93),
        });
      }
      mainY = PAGE_H - 134;
    } else if (doc.template === 'swiss-two-column') {
      page.drawText(safePdfText((doc.fullName || 'Your Name').toUpperCase()), {
        x: MARGIN,
        y: PAGE_H - 46,
        size: 20,
        font: bold,
        color: ink,
      });
      if (doc.headline.trim()) {
        page.drawText(safePdfText(doc.headline.trim().toUpperCase()), {
          x: MARGIN,
          y: PAGE_H - 64,
          size: 9.5,
          font: bold,
          color: muted,
        });
      }
      page.drawLine({
        start: { x: MARGIN, y: PAGE_H - 74 },
        end: { x: PAGE_W - MARGIN, y: PAGE_H - 74 },
        thickness: 1.5,
        color: accentColor,
      });
      sideY = PAGE_H - 96;
      mainY = PAGE_H - 96;
    } else {
      page.drawText(safePdfText(doc.fullName || 'Your Name'), {
        x: MAIN_X,
        y: mainY,
        size: 19,
        font: bold,
        color: ink,
      });
      mainY -= 20;
      if (doc.headline.trim()) {
        page.drawText(safePdfText(doc.headline.trim()), {
          x: MAIN_X,
          y: mainY,
          size: 10.5,
          font: bold,
          color: doc.template === 'creative-spotlight' ? rgb(0.68, 0.45, 0.02) : accentColor,
        });
        mainY -= 14;
      }
      page.drawLine({
        start: { x: MAIN_X, y: mainY },
        end: { x: PAGE_W - MARGIN, y: mainY },
        thickness: 1.5,
        color: accentColor,
      });
      mainY -= 16;
    }

    // Photo inside sidebar (if provided)
    if (embeddedPhoto) {
      const box = 88;
      const px = (SIDEBAR_W - box) / 2;
      const py = sideY - box;
      page.drawRectangle({
        x: px - 2,
        y: py - 2,
        width: box + 4,
        height: box + 4,
        borderColor: white,
        borderWidth: 2,
      });
      page.drawImage(embeddedPhoto, { x: px, y: py, width: box, height: box });
      sideY = py - 20;
    }

    const drawSideHeading = (heading: string) => {
      if (sideY < 48) return;
      page.drawText(safePdfText(heading.toUpperCase()), {
        x: 20,
        y: sideY,
        size: 9.5,
        font: bold,
        color: darkSidebar ? white : accentColor,
      });
      sideY -= 5;
      page.drawLine({
        start: { x: 20, y: sideY },
        end: { x: SIDEBAR_W - 20, y: sideY },
        thickness: 0.7,
        color: darkSidebar ? rgb(0.5, 0.56, 0.65) : rule,
      });
      sideY -= 12;
    };

    // Sidebar Contact
    const contacts = [doc.email, doc.phone, doc.location, doc.website]
      .map((s) => s.trim())
      .filter(Boolean);
    if (contacts.length > 0) {
      drawSideHeading('Contact');
      for (const c of contacts) {
        const lines = wrapTextLines(c, SIDEBAR_W - 40, regular, 8.5);
        for (const l of lines) {
          if (sideY < 32) break;
          page.drawText(l, { x: 20, y: sideY, size: 8.5, font: regular, color: sidebarText });
          sideY -= 11.5;
        }
      }
      sideY -= 8;
    }

    // Sidebar Skills (with mini rating bars/dots)
    if (skillItems.length > 0) {
      drawSideHeading('Skills');
      for (const sk of skillItems) {
        if (sideY < 36) break;
        const lines = wrapTextLines(sk.name, SIDEBAR_W - 44, regular, 8.8);
        page.drawText(lines[0] ?? sk.name, {
          x: 20,
          y: sideY,
          size: 8.8,
          font: regular,
          color: sidebarText,
        });
        sideY -= 7;
        // Draw crisp visual bar
        page.drawRectangle({
          x: 20,
          y: sideY,
          width: SIDEBAR_W - 44,
          height: 3.5,
          color: darkSidebar ? rgb(0.32, 0.36, 0.42) : rule,
        });
        page.drawRectangle({
          x: 20,
          y: sideY,
          width: ((SIDEBAR_W - 44) * Math.max(1, Math.min(5, sk.level))) / 5,
          height: 3.5,
          color: doc.template === 'dark-geometric' ? softAccentColor : darkSidebar ? white : accentColor,
        });
        sideY -= 11;
      }
      sideY -= 6;
    }

    // Sidebar Languages
    const validLangs = (doc.languages ?? []).filter((l) => l.name.trim());
    if (validLangs.length > 0 && sideY > 56) {
      drawSideHeading('Languages');
      for (const lang of validLangs) {
        if (sideY < 32) break;
        page.drawText(`${safePdfText(lang.name)} (${Math.round(lang.proficiency)}%)`, {
          x: 20,
          y: sideY,
          size: 8.5,
          font: regular,
          color: sidebarMuted,
        });
        sideY -= 12;
      }
      sideY -= 6;
    }

    // Sidebar Education (placed cleanly in sidebar if room)
    const validEdu = doc.education.filter((e) => e.degree.trim() || e.institution.trim());
    if (validEdu.length > 0 && sideY > 56) {
      drawSideHeading('Education');
      for (const ed of validEdu) {
        if (sideY < 36) break;
        const degLines = wrapTextLines(ed.degree || ed.institution, SIDEBAR_W - 40, bold, 8.6);
        for (const l of degLines) {
          page.drawText(l, { x: 20, y: sideY, size: 8.6, font: bold, color: sidebarText });
          sideY -= 11;
        }
        const sub = [ed.institution, ed.period, ed.details].map((s) => s.trim()).filter(Boolean).join(' · ');
        const subLines = wrapTextLines(sub, SIDEBAR_W - 40, regular, 8);
        for (const l of subLines) {
          if (sideY < 26) break;
          page.drawText(l, { x: 20, y: sideY, size: 8, font: regular, color: sidebarMuted });
          sideY -= 10.5;
        }
        sideY -= 4;
      }
    }

    // Main column helper with automatic Page 2 continuation
    let onMainCol = true;
    const ensureMainSpace = (needed: number) => {
      if (mainY - needed < MARGIN) {
        page = pdf.addPage([PAGE_W, PAGE_H]);
        onMainCol = false;
        mainY = PAGE_H - MARGIN;
      }
    };
    const colX = () => (onMainCol ? MAIN_X : MARGIN);
    const colW = () => (onMainCol ? MAIN_W : CONTENT_W);

    const drawMainHeading = (title: string) => {
      ensureMainSpace(26);
      mainY -= 6;
      page.drawText(safePdfText(title.toUpperCase()), {
        x: colX(),
        y: mainY,
        size: 10,
        font: bold,
        color: accentColor,
      });
      mainY -= 5;
      page.drawLine({
        start: { x: colX(), y: mainY },
        end: { x: colX() + colW(), y: mainY },
        thickness: 0.9,
        color: rule,
      });
      mainY -= 12;
    };

    if (doc.summary.trim()) {
      drawMainHeading('Profile Summary');
      for (const l of wrapTextLines(doc.summary, colW(), regular, 9.4)) {
        ensureMainSpace(13);
        page.drawText(l, { x: colX(), y: mainY, size: 9.4, font: regular, color: ink });
        mainY -= 13;
      }
      mainY -= 4;
    }

    const validExp = doc.experience.filter((e) => e.role.trim() || e.company.trim());
    if (validExp.length > 0) {
      drawMainHeading('Experience');
      for (const exp of validExp) {
        ensureMainSpace(32);
        const heading = safePdfText([exp.role.trim(), exp.company.trim()].filter(Boolean).join(' — '));
        page.drawText(heading, { x: colX(), y: mainY, size: 10, font: bold, color: ink });
        const meta = safePdfText([exp.location.trim(), exp.period.trim()].filter(Boolean).join(' · '));
        if (meta) {
          const mw = regular.widthOfTextAtSize(meta, 8.6);
          page.drawText(meta, {
            x: Math.max(colX(), colX() + colW() - mw),
            y: mainY,
            size: 8.6,
            font: regular,
            color: muted,
          });
        }
        mainY -= 13;
        for (const b of exp.highlights.map((h) => h.trim()).filter(Boolean)) {
          const lines = wrapTextLines(b, colW() - 12, regular, 9.1);
          lines.forEach((line, idx) => {
            ensureMainSpace(12.5);
            if (idx === 0) {
              page.drawText('*', { x: colX() + 2, y: mainY, size: 9.2, font: bold, color: accentColor });
            }
            page.drawText(line, { x: colX() + 12, y: mainY, size: 9.1, font: regular, color: ink });
            mainY -= 12.2;
          });
        }
        mainY -= 4;
      }
    }

    const validProj = doc.projects.filter((p) => p.name.trim() || p.summary.trim());
    if (validProj.length > 0) {
      drawMainHeading('Projects');
      for (const proj of validProj) {
        ensureMainSpace(24);
        page.drawText(safePdfText(proj.name.trim()), { x: colX(), y: mainY, size: 9.8, font: bold, color: ink });
        mainY -= 12;
        if (proj.summary.trim()) {
          for (const l of wrapTextLines(proj.summary, colW(), regular, 9)) {
            ensureMainSpace(12);
            page.drawText(l, { x: colX(), y: mainY, size: 9, font: regular, color: ink });
            mainY -= 12;
          }
        }
      }
    }

    const validRefs = (doc.references ?? []).filter((r) => r.name.trim());
    if (validRefs.length > 0) {
      drawMainHeading('References');
      for (const r of validRefs) {
        ensureMainSpace(24);
        page.drawText(safePdfText(`${r.name} — ${r.title}`), {
          x: colX(),
          y: mainY,
          size: 9.2,
          font: bold,
          color: ink,
        });
        mainY -= 11.5;
        const rc = [r.phone, r.email].filter(Boolean).join(' · ');
        if (rc) {
          page.drawText(safePdfText(rc), { x: colX(), y: mainY, size: 8.6, font: regular, color: muted });
          mainY -= 12;
        }
      }
    }

    const validInterests = (doc.interests ?? []).map((i) => i.trim()).filter(Boolean);
    if (validInterests.length > 0) {
      drawMainHeading('Interests');
      for (const l of wrapTextLines(validInterests.join('  |  '), colW(), regular, 9)) {
        ensureMainSpace(12);
        page.drawText(l, { x: colX(), y: mainY, size: 9, font: regular, color: ink });
        mainY -= 12;
      }
    }

    if (doc.declaration?.enabled && doc.declaration.text.trim()) {
      drawMainHeading('Declaration');
      for (const l of wrapTextLines(doc.declaration.text, colW(), regular, 9)) {
        ensureMainSpace(12);
        page.drawText(l, { x: colX(), y: mainY, size: 9, font: regular, color: ink });
        mainY -= 12;
      }
    }

    return pdf.save();
  }

  // SINGLE-COLUMN ATS CLASSIC OR BIODATA FORMAL
  const ensureSpace = (neededPt: number) => {
    if (cursorY - neededPt < MARGIN) {
      page = pdf.addPage([PAGE_W, PAGE_H]);
      cursorY = PAGE_H - MARGIN;
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(28);
    cursorY -= 8;
    if (doc.template === 'biodata-formal') {
      const label = safePdfText(title.toUpperCase());
      const badgeW = Math.max(120, bold.widthOfTextAtSize(label, 9.5) + 18);
      page.drawRectangle({ x: MARGIN, y: cursorY - 3, width: badgeW, height: 16, color: accentColor });
      page.drawText(label, { x: MARGIN + 8, y: cursorY + 1, size: 9.5, font: bold, color: white });
      page.drawLine({
        start: { x: MARGIN, y: cursorY - 3 },
        end: { x: PAGE_W - MARGIN, y: cursorY - 3 },
        thickness: 1,
        color: accentColor,
      });
      cursorY -= 18;
      return;
    }
    page.drawText(safePdfText(title.toUpperCase()), {
      x: MARGIN,
      y: cursorY,
      size: 10,
      font: bold,
      color: accentColor,
    });
    cursorY -= 5;
    page.drawLine({
      start: { x: MARGIN, y: cursorY },
      end: { x: PAGE_W - MARGIN, y: cursorY },
      thickness: 0.9,
      color: rule,
    });
    cursorY -= 12;
  };

  if (doc.template === 'biodata-formal') {
    const title = 'RESUME';
    const tw = bold.widthOfTextAtSize(title, 22);
    page.drawText(title, { x: (PAGE_W - tw) / 2, y: cursorY, size: 22, font: bold, color: accentColor });
    cursorY -= 24;

    drawSectionHeading('Personal Details');
    const photoReserve = embeddedPhoto ? 110 : 0;
    if (embeddedPhoto) {
      page.drawRectangle({
        x: PAGE_W - MARGIN - 92,
        y: cursorY - 96,
        width: 92,
        height: 104,
        borderColor: accentColor,
        borderWidth: 1.2,
      });
      page.drawImage(embeddedPhoto, {
        x: PAGE_W - MARGIN - 90,
        y: cursorY - 94,
        width: 88,
        height: 100,
      });
    }

    const detailRows: Array<[string, string]> = [
      ['Name', doc.fullName || 'Your Name'],
      ...(doc.personalDetails?.fatherName ? [["Father's Name", doc.personalDetails.fatherName] as [string, string]] : []),
      ...(doc.personalDetails?.dateOfBirth ? [['Date of Birth', doc.personalDetails.dateOfBirth] as [string, string]] : []),
      ...(doc.phone ? [['Mobile No.', doc.phone] as [string, string]] : []),
      ...(doc.email ? [['Email ID', doc.email] as [string, string]] : []),
      ...(doc.location ? [['Address', doc.location] as [string, string]] : []),
    ];

    for (const [k, v] of detailRows) {
      page.drawText(safePdfText(k), { x: MARGIN, y: cursorY, size: 9.8, font: bold, color: ink });
      const valLines = wrapTextLines(`: ${v}`, CONTENT_W - 115 - photoReserve, regular, 9.8);
      for (const l of valLines) {
        page.drawText(l, { x: MARGIN + 105, y: cursorY, size: 9.8, font: regular, color: ink });
        cursorY -= 14;
      }
    }
    if (embeddedPhoto) {
      cursorY = Math.min(cursorY, PAGE_H - MARGIN - 170);
    }
  } else {
    const headerReserve = embeddedPhoto ? 86 : 0;
    if (embeddedPhoto) {
      page.drawImage(embeddedPhoto, {
        x: PAGE_W - MARGIN - 72,
        y: cursorY - 56,
        width: 72,
        height: 72,
      });
    }
    page.drawText(safePdfText(doc.fullName.trim() || 'Your Name'), {
      x: MARGIN,
      y: cursorY,
      size: 20,
      font: bold,
      color: ink,
    });
    cursorY -= 20;

    if (doc.headline.trim()) {
      page.drawText(safePdfText(doc.headline.trim()), {
        x: MARGIN,
        y: cursorY,
        size: 11,
        font: bold,
        color: muted,
      });
      cursorY -= 15;
    }

    const contactParts = [doc.email, doc.phone, doc.location, doc.website]
      .map((s) => s.trim())
      .filter(Boolean);
    if (contactParts.length > 0) {
      const contactLines = wrapTextLines(
        contactParts.join('  |  '),
        CONTENT_W - headerReserve,
        regular,
        9.2,
      );
      for (const line of contactLines) {
        ensureSpace(13);
        page.drawText(line, { x: MARGIN, y: cursorY, size: 9.2, font: regular, color: muted });
        cursorY -= 12;
      }
    }

    if (embeddedPhoto) {
      cursorY = Math.min(cursorY, PAGE_H - MARGIN - 64);
    }
    cursorY -= 4;
    page.drawLine({
      start: { x: MARGIN, y: cursorY },
      end: { x: PAGE_W - MARGIN, y: cursorY },
      thickness: 1,
      color: rule,
    });
    cursorY -= 12;
  }

  if (doc.summary.trim()) {
    drawSectionHeading(doc.template === 'biodata-formal' ? 'Career Objective' : 'Professional Summary');
    for (const line of wrapTextLines(doc.summary.trim(), CONTENT_W, regular, 9.8)) {
      ensureSpace(14);
      page.drawText(line, { x: MARGIN, y: cursorY, size: 9.8, font: regular, color: ink });
      cursorY -= 13.5;
    }
  }

  const validEdu = doc.education.filter((ed) => ed.degree.trim() || ed.institution.trim());
  if (doc.template === 'biodata-formal' && validEdu.length > 0) {
    drawSectionHeading('Education');
    ensureSpace(24);
    page.drawRectangle({ x: MARGIN, y: cursorY - 4, width: CONTENT_W, height: 18, color: softAccentColor });
    const cols = [MARGIN + 8, MARGIN + 150, MARGIN + 305, MARGIN + 415];
    ['Qualification', 'Board / University', 'Year', 'Percentage'].forEach((h, i) => {
      page.drawText(h, { x: cols[i], y: cursorY + 1, size: 9, font: bold, color: ink });
    });
    cursorY -= 20;
    for (const ed of validEdu) {
      ensureSpace(18);
      page.drawText(safePdfText(ed.degree), { x: cols[0], y: cursorY, size: 9.2, font: regular, color: ink });
      page.drawText(safePdfText(ed.institution), { x: cols[1], y: cursorY, size: 9.2, font: regular, color: ink });
      page.drawText(safePdfText(ed.period), { x: cols[2], y: cursorY, size: 9.2, font: regular, color: ink });
      page.drawText(safePdfText(ed.details), { x: cols[3], y: cursorY, size: 9.2, font: regular, color: ink });
      cursorY -= 15;
    }
  }

  if (skillItems.length > 0) {
    drawSectionHeading('Core Skills');
    const skillLines = wrapTextLines(
      skillItems.map((s) => s.name).join('  |  '),
      CONTENT_W,
      regular,
      9.5,
    );
    for (const line of skillLines) {
      ensureSpace(14);
      page.drawText(line, { x: MARGIN, y: cursorY, size: 9.5, font: regular, color: ink });
      cursorY -= 13.5;
    }
  }

  const validExp = doc.experience.filter((e) => e.role.trim() || e.company.trim());
  if (validExp.length > 0) {
    drawSectionHeading('Experience');
    for (const exp of validExp) {
      ensureSpace(34);
      const roleLine = safePdfText(
        [exp.role.trim(), exp.company.trim()].filter(Boolean).join(' — '),
      );
      page.drawText(roleLine, { x: MARGIN, y: cursorY, size: 10.5, font: bold, color: ink });
      const rightMeta = safePdfText(
        [exp.location.trim(), exp.period.trim()].filter(Boolean).join(' · '),
      );
      if (rightMeta) {
        const metaW = regular.widthOfTextAtSize(rightMeta, 9);
        page.drawText(rightMeta, {
          x: Math.max(MARGIN, PAGE_W - MARGIN - metaW),
          y: cursorY,
          size: 9,
          font: regular,
          color: muted,
        });
      }
      cursorY -= 14;
      for (const bullet of exp.highlights.map((h) => h.trim()).filter(Boolean)) {
        const bulletLines = wrapTextLines(bullet, CONTENT_W - 14, regular, 9.5);
        bulletLines.forEach((line, idx) => {
          ensureSpace(13);
          if (idx === 0) {
            page.drawText('*', { x: MARGIN + 3, y: cursorY, size: 9.5, font: bold, color: accentColor });
          }
          page.drawText(line, { x: MARGIN + 14, y: cursorY, size: 9.5, font: regular, color: ink });
          cursorY -= 13;
        });
      }
      cursorY -= 5;
    }
  }

  const validProjects = doc.projects.filter((p) => p.name.trim() || p.summary.trim());
  if (validProjects.length > 0) {
    drawSectionHeading('Selected Projects');
    for (const proj of validProjects) {
      ensureSpace(26);
      page.drawText(safePdfText(proj.name.trim()), { x: MARGIN, y: cursorY, size: 10, font: bold, color: ink });
      cursorY -= 13;
      if (proj.summary.trim()) {
        for (const line of wrapTextLines(proj.summary.trim(), CONTENT_W, regular, 9.4)) {
          ensureSpace(13);
          page.drawText(line, { x: MARGIN, y: cursorY, size: 9.4, font: regular, color: ink });
          cursorY -= 13;
        }
      }
      cursorY -= 4;
    }
  }

  if (doc.template !== 'biodata-formal' && validEdu.length > 0) {
    drawSectionHeading('Education');
    for (const ed of validEdu) {
      ensureSpace(26);
      page.drawText(safePdfText(ed.degree.trim() || ed.institution.trim()), {
        x: MARGIN,
        y: cursorY,
        size: 10,
        font: bold,
        color: ink,
      });
      if (ed.period.trim()) {
        const perStr = safePdfText(ed.period.trim());
        const perW = regular.widthOfTextAtSize(perStr, 9);
        page.drawText(perStr, {
          x: Math.max(MARGIN, PAGE_W - MARGIN - perW),
          y: cursorY,
          size: 9,
          font: regular,
          color: muted,
        });
      }
      cursorY -= 13;
      const subLine = safePdfText(
        [ed.institution.trim(), ed.details.trim()].filter(Boolean).join(' · '),
      );
      if (subLine) {
        page.drawText(subLine, { x: MARGIN, y: cursorY, size: 9.3, font: regular, color: muted });
        cursorY -= 13;
      }
    }
  }

  const validLangs = (doc.languages ?? []).filter((l) => l.name.trim());
  if (validLangs.length > 0) {
    drawSectionHeading('Languages Known');
    page.drawText(safePdfText(validLangs.map((l) => l.name).join('   |   ')), {
      x: MARGIN,
      y: cursorY,
      size: 9.5,
      font: regular,
      color: ink,
    });
    cursorY -= 14;
  }

  const validInterests = (doc.interests ?? []).map((i) => i.trim()).filter(Boolean);
  if (validInterests.length > 0) {
    drawSectionHeading('Interests');
    for (const l of wrapTextLines(validInterests.join('  |  '), CONTENT_W, regular, 9.5)) {
      ensureSpace(14);
      page.drawText(l, { x: MARGIN, y: cursorY, size: 9.5, font: regular, color: ink });
      cursorY -= 13.5;
    }
  }

  if (doc.declaration?.enabled && doc.declaration.text.trim()) {
    drawSectionHeading('Declaration');
    for (const l of wrapTextLines(doc.declaration.text, CONTENT_W, regular, 9.5)) {
      ensureSpace(14);
      page.drawText(l, { x: MARGIN, y: cursorY, size: 9.5, font: regular, color: ink });
      cursorY -= 14;
    }
    cursorY -= 16;
    page.drawText(safePdfText(`Date: ${doc.declaration.date || '___________'}`), {
      x: MARGIN,
      y: cursorY,
      size: 9.2,
      font: regular,
      color: ink,
    });
    const sig = safePdfText(doc.declaration.signatureName || 'Signature');
    const sigW = bold.widthOfTextAtSize(sig, 9.5);
    page.drawText(sig, {
      x: PAGE_W - MARGIN - sigW,
      y: cursorY,
      size: 9.5,
      font: bold,
      color: ink,
    });
  }

  return pdf.save();
}
