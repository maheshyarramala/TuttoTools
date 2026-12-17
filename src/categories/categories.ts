import type { CategoryDefinition, ToolCategoryId } from '../types/tool';

export const CATEGORIES: CategoryDefinition[] = [
  {
    id: 'pdf',
    name: 'PDF Tools',
    shortName: 'PDF',
    slug: 'pdf',
    route: '/tools/pdf',
    description:
      'Merge, split, compress, rotate, reorder, watermark, sign, inspect, OCR, annotate, compare, extract tables, create print booklets, and edit PDF documents directly in your browser.',
    iconName: 'FileText',
    accentClass: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50',
    plannedPhase: 'Phase 3',
    seo: {
      title: 'Free Online PDF Tools — Merge, Split & Edit PDFs | TuttoTools',
      description:
        'Browser-based PDF utilities to merge, split, compress, rotate, watermark, and inspect PDF documents without uploading files.',
    },
  },
  {
    id: 'image',
    name: 'Image Tools',
    shortName: 'Image',
    slug: 'image',
    route: '/tools/image',
    description:
      'Edit layered photos, create photo collages and social media designs, make YouTube thumbnails, and compress, resize, crop, convert, rotate, watermark, filter, and inspect images locally.',
    iconName: 'Image',
    accentClass: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50',
    plannedPhase: 'Phase 4',
    seo: {
      title: 'Free Online Image Tools — Compress, Resize & Convert | TuttoTools',
      description:
        'Edit layered photos, create collages and social posts, design YouTube thumbnails, resize, compress, crop, convert formats, extract colors, and inspect image metadata in your browser.',
    },
  },
  {
    id: 'developer',
    name: 'Developer Tools',
    shortName: 'Developer',
    slug: 'developer',
    route: '/tools/developer',
    description:
      'Format and validate JSON, HTML, CSS, JS, XML, and SQL, compare JSON structures, test REST APIs, inspect JWTs, test regexes, generate UUIDs, and preview Markdown.',
    iconName: 'Code2',
    accentClass: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50',
    plannedPhase: 'Phase 5',
    seo: {
      title: 'Free Online Developer Tools — Formatters, Regex & JWT | TuttoTools',
      description:
        'Fast browser-based utilities for software developers: JSON formatter, regex tester, Base64, JWT decoder, UUID, and Markdown previewer.',
    },
  },
  {
    id: 'data',
    name: 'Data & Spreadsheet Tools',
    shortName: 'Data',
    slug: 'data',
    route: '/tools/data',
    description:
      'View, edit, clean, deduplicate, convert, and analyze CSV, JSON, and Excel spreadsheet files right on your device.',
    iconName: 'FileSpreadsheet',
    accentClass: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50',
    plannedPhase: 'Phase 6',
    seo: {
      title: 'Free Online Data & CSV Spreadsheet Tools | TuttoTools',
      description:
        'Inspect, edit, clean, convert, and analyze CSV, JSON, and Excel spreadsheets locally with complete data privacy.',
    },
  },
  {
    id: 'business',
    name: 'Business Tools',
    shortName: 'Business',
    slug: 'business',
    route: '/tools/business',
    description:
      'Create invoices, receipts, quotations, ATS-friendly resumes, GST breakdowns, HSN/SAC references, GSTIN format checks, inventory labels, expense summaries, and profit & loss sheets for everyday business operations.',
    iconName: 'Briefcase',
    accentClass: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50',
    plannedPhase: 'Phase 7',
    seo: {
      title: 'Free Online Business & GST Billing Tools | TuttoTools',
      description:
        'Generate invoices, receipts, quotations, Indian GST breakdowns, and profit & loss reports free in your browser.',
    },
  },
  {
    id: 'calculators',
    name: 'Calculators',
    shortName: 'Calculators',
    slug: 'calculators',
    route: '/tools/calculators',
    description:
      'Accurate financial, investment, and everyday calculators for EMI & down payments, part-payments, SIP & mutual funds, FD/RD/PPF, stock market CAGR, multi-currency forex, GST, interest, and dates.',
    iconName: 'Calculator',
    accentClass: 'text-cyan-600 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-950/50',
    plannedPhase: 'Phase 7',
    seo: {
      title: 'Free Online Financial, Investment & Everyday Calculators | TuttoTools',
      description:
        'Calculate loan EMI with down payment & part-payments, SIP & mutual funds, FD/RD/PPF interest, stock average & CAGR, multi-currency forex fees, GST, margins, and dates.',
    },
  },
  {
    id: 'text',
    name: 'Text Tools',
    shortName: 'Text',
    slug: 'text',
    route: '/tools/text',
    description:
      'Count words and characters, convert text case, compare diffs, clean whitespace, deduplicate lines, sort text, and build slugs.',
    iconName: 'Type',
    accentClass: 'text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-950/50',
    plannedPhase: 'Phase 7',
    seo: {
      title: 'Free Online Text Tools — Word Counter, Diff & Formatting | TuttoTools',
      description:
        'Clean, count, compare, sort, transform, and generate text instantly with free browser-based writing utilities.',
    },
  },
  {
    id: 'design',
    name: 'Design Tools',
    shortName: 'Design',
    slug: 'design',
    route: '/tools/design',
    description:
      'Pick colors, build accessible palettes, generate CSS gradients, shadows, border radii, buttons, and check WCAG contrast.',
    iconName: 'Palette',
    accentClass: 'text-fuchsia-600 dark:text-fuchsia-400 bg-fuchsia-50 dark:bg-fuchsia-950/50',
    plannedPhase: 'Phase 8',
    seo: {
      title: 'Free Online Design & CSS Generator Tools | TuttoTools',
      description:
        'Color pickers, palette builders, WCAG contrast checkers, and visual CSS generators for gradients, shadows, and buttons.',
    },
  },
  {
    id: 'qr',
    name: 'QR & Barcode Tools',
    shortName: 'QR & Barcode',
    slug: 'qr',
    route: '/tools/qr',
    description:
      'Generate standard, Wi-Fi, and vCard QR codes, scan QR codes from camera or images, and create standard retail barcodes.',
    iconName: 'QrCode',
    accentClass: 'text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/50',
    plannedPhase: 'Phase 8',
    seo: {
      title: 'Free Online QR Code & Barcode Tools | TuttoTools',
      description:
        'Create and scan QR codes, Wi-Fi QR cards, vCards, and linear barcodes directly in your browser without tracking.',
    },
  },
  {
    id: 'media',
    name: 'Media Tools',
    shortName: 'Media',
    slug: 'media',
    route: '/tools/media',
    description:
      'Record your screen, webcam, and audio, plus convert, compress, trim, merge, transform, inspect, and extract frames from audio and video using browser-local processing.',
    iconName: 'Film',
    accentClass: 'text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/50',
    plannedPhase: 'Phase 9',
    seo: {
      title: 'Free Online Audio & Video Media Tools | TuttoTools',
      description:
        'Convert, trim, merge, compress, transform, and inspect media privately with browser-local audio and video tools.',
    },
  },
  {
    id: 'social',
    name: 'Social Media Tools',
    shortName: 'Social Media',
    slug: 'social',
    route: '/tools/social',
    description:
      'Browser-based tools for social media image saving and creator media conversion workflows.',
    iconName: 'Share2',
    accentClass: 'text-pink-600 dark:text-pink-400 bg-pink-50 dark:bg-pink-950/50',
    plannedPhase: 'Phase 30',
    seo: {
      title: 'Free Online Social Media Tools — Creator Video & Link Utilities | TuttoTools',
      description:
        'Browser-based tools for social media creators to save public images and convert local video and audio files privately.',
    },
  },
  {
    id: 'security',
    name: 'Security Tools',
    shortName: 'Security',
    slug: 'security',
    route: '/tools/security',
    description:
      'Generate cryptographically secure passwords and random tokens, compute SHA hashes and file checksums using the Web Crypto API.',
    iconName: 'ShieldCheck',
    accentClass: 'text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/50',
    plannedPhase: 'Phase 9',
    seo: {
      title: 'Free Online Security & Cryptography Tools | TuttoTools',
      description:
        'Generate strong passwords, compute SHA-256 checksums, and create cryptographically secure random values locally via Web Crypto.',
    },
  },
  {
    id: 'productivity',
    name: 'Productivity Tools',
    shortName: 'Productivity',
    slug: 'productivity',
    route: '/tools/productivity',
    description:
      'Create and extract ZIP archives, batch rename files, convert units, run stopwatches and timers, plan days, generate calendars, and track world clocks.',
    iconName: 'Clock',
    accentClass: 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800',
    plannedPhase: 'Phase 8',
    seo: {
      title: 'Free Online Productivity & Time Tools | TuttoTools',
      description:
        'Unit converters, timers, world clocks, printable calendars, date calculators, and daily planners for distraction-free work.',
    },
  },
  {
    id: 'education',
    name: 'Education Tools',
    shortName: 'Education',
    slug: 'education',
    route: '/tools/education',
    description:
      'Study smarter, explore science and mathematics, prepare for exams, organize learning and track academic progress with free education tools.',
    iconName: 'GraduationCap',
    accentClass: 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50',
    plannedPhase: 'Phase 37',
    seo: {
      title: 'Free Online Education & Student Academic Tools | TuttoTools',
      description:
        'Study planners, flashcards, quizzes, academic calculators, notes, citations, equation solvers, chemistry, physics and periodic table tools free in your browser.',
    },
  },
];

export const CATEGORY_MAP: Record<ToolCategoryId, CategoryDefinition> = CATEGORIES.reduce(
  (acc, category) => {
    acc[category.id] = category;
    return acc;
  },
  {} as Record<ToolCategoryId, CategoryDefinition>,
);

export function getCategoryBySlug(slug: string): CategoryDefinition | undefined {
  return CATEGORIES.find((category) => category.slug === slug);
}
