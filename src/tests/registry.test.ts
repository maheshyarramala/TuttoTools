import { describe, expect, it } from 'vitest';
import { CATEGORIES, CATEGORY_MAP } from '../categories/categories';
import {
  getPopularTools,
  getRelatedTools,
  getToolBySlug,
  getToolStatusCounts,
  getToolsByCategory,
  searchTools,
  TOOLS_REGISTRY,
  TOTAL_CATEGORIES_COUNT,
  TOTAL_TOOLS_COUNT,
} from '../registry/toolRegistry';

describe('TuttoTools Registry & Categories', () => {
  it('contains all 14 planned categories with unique IDs and routes', () => {
    expect(TOTAL_CATEGORIES_COUNT).toBe(14);
    expect(CATEGORIES).toHaveLength(14);

    const ids = new Set(CATEGORIES.map((c) => c.id));
    const routes = new Set(CATEGORIES.map((c) => c.route));
    expect(ids.size).toBe(14);
    expect(routes.size).toBe(14);
  });

  it('registers 181 tools with unique IDs, slugs, and stable ordered numbers', () => {
    expect(TOTAL_TOOLS_COUNT).toBe(181);
    expect(TOOLS_REGISTRY).toHaveLength(181);

    const ids = new Set(TOOLS_REGISTRY.map((t) => t.id));
    const slugs = new Set(TOOLS_REGISTRY.map((t) => t.slug));
    const numbers = TOOLS_REGISTRY.map((t) => t.number);
    expect(ids.size).toBe(181);
    expect(slugs.size).toBe(181);
    expect(new Set(numbers).size).toBe(181);
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b));

    TOOLS_REGISTRY.forEach((tool, idx) => {
      expect(tool.number).toBeGreaterThan(idx);
      expect(CATEGORY_MAP[tool.category]).toBeDefined();
      expect(tool.seo.title.length).toBeGreaterThan(10);
      expect(tool.seo.description.length).toBeGreaterThan(20);
      expect(tool.keywords.length).toBeGreaterThan(0);
    });
  });

  it('matches the planned per-category tool counts', () => {
    const expectedCounts: Record<string, number> = {
      pdf: 18,
      image: 18,
      developer: 18,
      data: 11,
      business: 12,
      calculators: 23,
      text: 10,
      design: 8,
      qr: 6,
      media: 7,
      social: 3,
      security: 5,
      productivity: 14,
      education: 28,
    };

    for (const [categoryId, expected] of Object.entries(expectedCounts)) {
      expect(getToolsByCategory(categoryId as keyof typeof CATEGORY_MAP)).toHaveLength(expected);
    }
  });

  it('honestly reports tool statuses (all 181 tools available across 14 suites)', () => {
    const counts = getToolStatusCounts();
    expect(counts.available).toBe(181);
    expect(counts['coming-soon']).toBe(0);

    const availableTools = TOOLS_REGISTRY.filter((tool) => tool.status === 'available');
    expect(availableTools).toHaveLength(181);
    expect(availableTools.every((tool) => Boolean(tool.component))).toBe(true);

    const comingSoonTools = TOOLS_REGISTRY.filter((tool) => tool.status === 'coming-soon');
    expect(comingSoonTools).toHaveLength(0);

    expect(availableTools.filter((tool) => tool.category === 'pdf')).toHaveLength(18);
    expect(availableTools.filter((tool) => tool.category === 'image')).toHaveLength(18);
    expect(availableTools.filter((tool) => tool.category === 'developer')).toHaveLength(18);
    expect(availableTools.filter((tool) => tool.category === 'data')).toHaveLength(11);
    expect(availableTools.filter((tool) => tool.category === 'business')).toHaveLength(12);
    expect(availableTools.filter((tool) => tool.category === 'calculators')).toHaveLength(23);
    expect(availableTools.filter((tool) => tool.category === 'text')).toHaveLength(10);
    expect(availableTools.filter((tool) => tool.category === 'design')).toHaveLength(8);
    expect(availableTools.filter((tool) => tool.category === 'qr')).toHaveLength(6);
    expect(availableTools.filter((tool) => tool.category === 'media')).toHaveLength(7);
    expect(availableTools.filter((tool) => tool.category === 'social')).toHaveLength(3);
    expect(availableTools.filter((tool) => tool.category === 'security')).toHaveLength(5);
    expect(availableTools.filter((tool) => tool.category === 'productivity')).toHaveLength(14);
    expect(availableTools.filter((tool) => tool.category === 'education')).toHaveLength(28);
    expect(getToolBySlug('video-link-downloader')).toBeUndefined();
    expect(getToolBySlug('social-media-image-saver')?.component).toBeDefined();
    expect(getToolBySlug('gstin-validator')?.number).toBe(122);
    expect(getToolBySlug('hsn-sac-finder')?.number).toBe(123);
    expect(getToolBySlug('inventory-label-maker')?.number).toBe(124);
    expect(getToolBySlug('pdf-table-extractor')?.number).toBe(125);
    expect(getToolBySlug('pdf-booklet-maker')?.number).toBe(126);
    expect(getToolBySlug('json-diff-checker')?.number).toBe(127);
    expect(getToolBySlug('api-request-builder')?.number).toBe(128);

    // Verify Phase 9 duplicate SHA resolution: #33 Hash Generator preserved, #95 is distinct File Type & Signature Inspector
    const hashGenerator = getToolBySlug('hash-generator');
    expect(hashGenerator?.number).toBe(33);
    expect(hashGenerator?.status).toBe('available');

    const signatureInspector = getToolBySlug('file-signature-inspector');
    expect(signatureInspector?.number).toBe(95);
    expect(signatureInspector?.category).toBe('security');
    expect(signatureInspector?.status).toBe('available');

    // Legacy duplicate slug is not registered as a duplicate entry (handled via canonical route redirect)
    expect(getToolBySlug('sha-hash-generator')).toBeUndefined();
    expect(getToolBySlug('advanced-pdf-studio')?.component).toBeDefined();
    expect(getToolBySlug('photo-editor-studio')?.component).toBeDefined();
    expect(getToolBySlug('media-studio')?.component).toBeDefined();
    expect(getToolBySlug('document-studio')?.component).toBeDefined();
    expect(getToolBySlug('website-seo-studio')?.component).toBeDefined();
    expect(getToolBySlug('meme-maker')?.component).toBeDefined();
    expect(getToolBySlug('excel-to-word')?.component).toBeDefined();
    expect(getToolBySlug('excel-csv-to-json-html')?.component).toBeDefined();
    expect(getToolBySlug('word-images-to-pdf')?.component).toBeDefined();
    expect(getToolBySlug('pdf-to-word-text')?.component).toBeDefined();
    expect(getToolBySlug('passport-photo-maker')?.component).toBeDefined();
    expect(getToolBySlug('upi-qr-generator')?.component).toBeDefined();
    expect(getToolBySlug('batch-file-renamer')?.component).toBeDefined();
    expect(getToolBySlug('sip-mutual-fund-calculator')?.component).toBeDefined();
    expect(getToolBySlug('fd-rd-ppf-calculator')?.component).toBeDefined();
    expect(getToolBySlug('stock-market-calculator')?.component).toBeDefined();
    expect(getToolBySlug('multi-currency-forex-calculator')?.component).toBeDefined();
    expect(getToolBySlug('screen-recorder')?.component).toBeDefined();
    expect(getToolBySlug('zip-archive-extractor')?.component).toBeDefined();
    expect(getToolBySlug('resume-builder')?.component).toBeDefined();
    expect(getToolBySlug('bytes-converter')?.component).toBeDefined();
    expect(getToolBySlug('aspect-ratio-calculator')?.component).toBeDefined();
    expect(getToolBySlug('scientific-calculator-pro')?.component).toBeDefined();
    expect(getToolBySlug('tip-calculator')?.component).toBeDefined();
    expect(getToolBySlug('split-bill-calculator')?.component).toBeDefined();
    expect(getToolBySlug('area-converter')?.component).toBeDefined();
    expect(getToolBySlug('prime-number-checker')?.component).toBeDefined();
    expect(getToolBySlug('event-countdown')?.component).toBeDefined();
    expect(getToolBySlug('add-subtract-days-calculator')?.component).toBeDefined();
    expect(getToolBySlug('bmi-calculator')?.component).toBeDefined();
    expect(getToolBySlug('roi-calculator')?.component).toBeDefined();
    expect(getToolBySlug('freelance-rate-calculator')?.component).toBeDefined();
    expect(getToolBySlug('study-planner')?.component).toBeDefined();
    expect(getToolBySlug('flashcard-maker')?.component).toBeDefined();
    expect(getToolBySlug('quiz-mcq-maker')?.component).toBeDefined();
    expect(getToolBySlug('exam-preparation-tracker')?.component).toBeDefined();
    expect(getToolBySlug('study-focus-timer')?.component).toBeDefined();
    expect(getToolBySlug('cgpa-to-percentage')?.component).toBeDefined();
    expect(getToolBySlug('sgpa-to-cgpa')?.component).toBeDefined();
    expect(getToolBySlug('student-grade-calculator')?.component).toBeDefined();
    expect(getToolBySlug('exam-percentage-calculator')?.component).toBeDefined();
    expect(getToolBySlug('attendance-calculator')?.component).toBeDefined();
    expect(getToolBySlug('smart-notes-organizer')?.component).toBeDefined();
    expect(getToolBySlug('assignment-worksheet-maker')?.component).toBeDefined();
    expect(getToolBySlug('citation-generator')?.component).toBeDefined();
    expect(getToolBySlug('essay-readability-checker')?.component).toBeDefined();
    expect(getToolBySlug('equation-solver')?.component).toBeDefined();
    expect(getToolBySlug('graph-plotter')?.component).toBeDefined();
    expect(getToolBySlug('quadratic-equation-solver')?.component).toBeDefined();
    expect(getToolBySlug('matrix-calculator')?.component).toBeDefined();
    expect(getToolBySlug('chemistry-molar-mass-calculator')?.component).toBeDefined();
    expect(getToolBySlug('chemical-equation-balancer')?.component).toBeDefined();
    expect(getToolBySlug('periodic-table-explorer')?.component).toBeDefined();
    expect(getToolBySlug('physics-formula-calculator')?.component).toBeDefined();
    expect(getToolBySlug('question-paper-generator')?.component).toBeDefined();
    expect(getToolBySlug('report-card-generator')?.component).toBeDefined();
    expect(getToolBySlug('classroom-seating-planner')?.component).toBeDefined();
    expect(getToolBySlug('random-student-picker')?.component).toBeDefined();
    expect(getToolBySlug('lesson-plan-generator')?.component).toBeDefined();
    expect(getToolBySlug('class-timetable-maker')?.component).toBeDefined();
    for (const removedSlug of ['media-link-preview', 'video-thumbnail-extractor', 'video-frame-extractor', 'video-metadata-inspector', 'video-aspect-ratio-converter', 'video-link-downloader']) {
      expect(getToolBySlug(removedSlug)).toBeUndefined();
    }
  });

  it('searches accurately by name, keyword, category, and description', () => {
    const pdfResults = searchTools('PDF Merger');
    expect(pdfResults[0]?.slug).toBe('pdf-merger');

    const keywordResults = searchTools('cgst');
    expect(keywordResults.some((t) => t.slug === 'gst-calculator')).toBe(true);

    const categoryFiltered = searchTools('converter', { category: 'image' });
    expect(categoryFiltered.every((t) => t.category === 'image')).toBe(true);
    expect(categoryFiltered.some((t) => t.slug === 'image-converter')).toBe(true);

    const noMatches = searchTools('nonexistent-xyz-999');
    expect(noMatches).toHaveLength(0);
  });

  it('returns only live available popular tools and related tools from the same category', () => {
    const popular = getPopularTools(12);
    expect(popular.length).toBe(12);
    expect(popular.every((tool) => tool.status === 'available')).toBe(true);

    const merger = getToolBySlug('pdf-merger');
    expect(merger).toBeDefined();
    if (merger) {
      const related = getRelatedTools(merger, 4);
      expect(related).toHaveLength(4);
      expect(related.every((item) => item.category === 'pdf' && item.id !== merger.id)).toBe(true);
    }
  });
});
