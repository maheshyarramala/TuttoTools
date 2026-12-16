import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export type ResumeTemplateId = 'ats-classic' | 'modern-accent' | 'compact-tech';
export type ResumeAccentId = 'indigo' | 'slate' | 'emerald' | 'rose';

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
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  website: string;
  summary: string;
  skills: string[];
  experience: ResumeExperienceItem[];
  education: ResumeEducationItem[];
  projects: ResumeProjectItem[];
}

export const RESUME_DRAFT_STORAGE_KEY = 'tuttotools_resume_draft_v1';

export const ACCENT_PALETTES: Record<
  ResumeAccentId,
  { label: string; hex: string; rgb: [number, number, number]; badgeClass: string }
> = {
  indigo: {
    label: 'Classic Indigo',
    hex: '#3730A3',
    rgb: [0.216, 0.188, 0.639],
    badgeClass: 'bg-indigo-600',
  },
  slate: {
    label: 'Executive Slate',
    hex: '#1E293B',
    rgb: [0.118, 0.161, 0.231],
    badgeClass: 'bg-slate-800',
  },
  emerald: {
    label: 'Emerald',
    hex: '#047857',
    rgb: [0.016, 0.471, 0.341],
    badgeClass: 'bg-emerald-700',
  },
  rose: {
    label: 'Burgundy',
    hex: '#9F1239',
    rgb: [0.624, 0.071, 0.224],
    badgeClass: 'bg-rose-800',
  },
};

export function createSampleResume(): ResumeDocumentData {
  return {
    template: 'ats-classic',
    accent: 'indigo',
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
      'Web Workers & Canvas',
      'Automated Testing (Vitest / Playwright)',
    ],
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
    fullName: '',
    headline: '',
    email: '',
    phone: '',
    location: '',
    website: '',
    summary: '',
    skills: [],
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

/**
 * Builds an ATS-friendly multi-page A4 PDF using pdf-lib with selectable text.
 */
export async function generateResumePdfBytes(doc: ResumeDocumentData): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const PAGE_W = 595.28;
  const PAGE_H = 841.89;
  const MARGIN = 44;
  const CONTENT_W = PAGE_W - MARGIN * 2;
  const palette = ACCENT_PALETTES[doc.accent] ?? ACCENT_PALETTES.indigo;
  const accentColor = rgb(palette.rgb[0], palette.rgb[1], palette.rgb[2]);
  const ink = rgb(0.08, 0.11, 0.18);
  const muted = rgb(0.36, 0.42, 0.51);
  const rule = rgb(0.84, 0.87, 0.91);

  let page = pdf.addPage([PAGE_W, PAGE_H]);
  let cursorY = PAGE_H - MARGIN;

  const ensureSpace = (neededPt: number) => {
    if (cursorY - neededPt < MARGIN) {
      page = pdf.addPage([PAGE_W, PAGE_H]);
      cursorY = PAGE_H - MARGIN;
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(28);
    cursorY -= 8;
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

  // Header
  const displayName = safePdfText(doc.fullName.trim() || 'Your Name');
  page.drawText(displayName, {
    x: MARGIN,
    y: cursorY,
    size: 20,
    font: bold,
    color: doc.template === 'modern-accent' ? accentColor : ink,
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
    const contactLines = wrapTextLines(contactParts.join('  |  '), CONTENT_W, regular, 9.2);
    for (const line of contactLines) {
      ensureSpace(13);
      page.drawText(line, { x: MARGIN, y: cursorY, size: 9.2, font: regular, color: muted });
      cursorY -= 12;
    }
  }

  cursorY -= 4;
  page.drawLine({
    start: { x: MARGIN, y: cursorY },
    end: { x: PAGE_W - MARGIN, y: cursorY },
    thickness: doc.template === 'modern-accent' ? 2 : 1,
    color: doc.template === 'modern-accent' ? accentColor : rule,
  });
  cursorY -= 12;

  // Summary
  if (doc.summary.trim()) {
    drawSectionHeading('Professional Summary');
    const summaryLines = wrapTextLines(doc.summary.trim(), CONTENT_W, regular, 9.8);
    for (const line of summaryLines) {
      ensureSpace(14);
      page.drawText(line, { x: MARGIN, y: cursorY, size: 9.8, font: regular, color: ink });
      cursorY -= 13.5;
    }
  }

  // Skills
  const cleanedSkills = doc.skills.map((s) => s.trim()).filter(Boolean);
  if (cleanedSkills.length > 0) {
    drawSectionHeading('Core Skills');
    const skillLines = wrapTextLines(cleanedSkills.join('  |  '), CONTENT_W, regular, 9.5);
    for (const line of skillLines) {
      ensureSpace(14);
      page.drawText(line, { x: MARGIN, y: cursorY, size: 9.5, font: regular, color: ink });
      cursorY -= 13.5;
    }
  }

  // Experience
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

  // Projects
  const validProjects = doc.projects.filter((p) => p.name.trim() || p.summary.trim());
  if (validProjects.length > 0) {
    drawSectionHeading('Selected Projects');
    for (const proj of validProjects) {
      ensureSpace(26);
      const titleLine = safePdfText(proj.name.trim());
      page.drawText(titleLine, { x: MARGIN, y: cursorY, size: 10, font: bold, color: ink });
      if (proj.linkOrStack.trim()) {
        const stackStr = safePdfText(proj.linkOrStack.trim());
        const stackW = regular.widthOfTextAtSize(stackStr, 8.8);
        page.drawText(stackStr, {
          x: Math.max(MARGIN, PAGE_W - MARGIN - stackW),
          y: cursorY,
          size: 8.8,
          font: regular,
          color: muted,
        });
      }
      cursorY -= 13;
      if (proj.summary.trim()) {
        const sumLines = wrapTextLines(proj.summary.trim(), CONTENT_W, regular, 9.4);
        for (const line of sumLines) {
          ensureSpace(13);
          page.drawText(line, { x: MARGIN, y: cursorY, size: 9.4, font: regular, color: ink });
          cursorY -= 13;
        }
      }
      cursorY -= 4;
    }
  }

  // Education
  const validEdu = doc.education.filter((ed) => ed.degree.trim() || ed.institution.trim());
  if (validEdu.length > 0) {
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

  return pdf.save();
}
