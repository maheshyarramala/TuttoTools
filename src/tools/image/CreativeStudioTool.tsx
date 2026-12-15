import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Download,
  Eye,
  ImagePlus,
  Layers,
  LayoutGrid,
  Palette,
  Redo2,
  Sparkles,
  Trash2,
  Type,
  Undo2,
} from 'lucide-react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { canvasToBlob, createManagedCanvas, releaseCanvas } from '../../services/image/imageCanvas';
import { loadImageSource } from '../../services/image/imageLoader';
import { downloadBlob, sanitizeFilename } from '../../services/fileService';
import type { ToolWorkspaceProps } from '../../types/tool';

type CreativeMode = 'collage' | 'post' | 'thumbnail';
type ExportMime = 'image/png' | 'image/jpeg' | 'image/webp';
type Layout = 'balanced' | 'portrait-focus' | 'landscape-focus';
type BgType = 'gradient' | 'solid';
type PatternOverlay = 'none' | 'spotlight' | 'grid' | 'stripes' | 'split';
type FontPreset = 'impact' | 'modern' | 'serif' | 'mono' | 'telugu' | 'hindi';
type HeadlineBoxStyle = 'none' | 'banner' | 'tilted';
type CutoutGlow = 'none' | 'white' | 'accent';
type TextAlignMode = 'left' | 'center' | 'right';
type DragTarget = 'headline' | 'subtitle' | 'badge' | 'cutout';

interface Design {
  headline: string;
  subtitle: string;
  badgeText: string;
  showBadge: boolean;
  badgeBg: string;
  badgeColor: string;
  bgType: BgType;
  background: string;
  backgroundEnd: string;
  gradientAngle: number;
  pattern: PatternOverlay;
  overlayOpacity: number;
  photoBlur: number;
  photoBrightness: number;
  photoZoom: number;
  fontPreset: FontPreset;
  headlineSize: number;
  headlineColor: string;
  subtitleColor: string;
  strokeEnabled: boolean;
  strokeColor: string;
  strokeWidth: number;
  headlineBox: HeadlineBoxStyle;
  accentColor: string;
  textAlign: TextAlignMode;
  showFrame: boolean;
  gap: number;
  cornerRadius: number;
  format: ExportMime;
  preset: string;
  layout: Layout;
  headlineX: number;
  headlineY: number;
  subtitleX: number;
  subtitleY: number;
  badgeX: number;
  badgeY: number;
  cutoutX: number;
  cutoutY: number;
  cutoutScale: number;
  cutoutGlow: CutoutGlow;
}

type SizePreset = { label: string; width: number; height: number };

const SIZE_PRESETS: Record<string, SizePreset> = {
  thumbnail: { label: 'YouTube thumbnail', width: 1280, height: 720 },
  square: { label: 'Instagram / Facebook square', width: 1080, height: 1080 },
  portrait: { label: 'Instagram portrait', width: 1080, height: 1350 },
  story: { label: 'Story / Reel cover', width: 1080, height: 1920 },
  landscape: { label: 'Facebook / LinkedIn landscape', width: 1200, height: 630 },
};

const MAX_FILES = 12;
const MAX_FILE_BYTES = 20 * 1024 * 1024;

const THUMBNAIL_INSPIRATION_SAMPLES = [
  { id: 'ai-tech', title: 'AI & Technology', image: '/images/thumbnail-samples/ai-tech.webp' },
  { id: 'bali-travel', title: 'Travel & Adventure', image: '/images/thumbnail-samples/bali-travel.webp' },
  { id: 'tirupati-devotion', title: 'Devotion & Culture', image: '/images/thumbnail-samples/tirupati-devotion.webp' },
  { id: 'chicken-biryani', title: 'Food & Cooking', image: '/images/thumbnail-samples/chicken-biryani.webp' },
  { id: 'phone-comparison', title: 'Product Comparison', image: '/images/thumbnail-samples/phone-comparison.webp' },
  { id: 'motivation', title: 'Motivation', image: '/images/thumbnail-samples/motivation.webp' },
  { id: 'bgmi-gaming', title: 'Gaming', image: '/images/thumbnail-samples/bgmi-gaming.webp' },
  { id: 'study-tips', title: 'Education & Study', image: '/images/thumbnail-samples/study-tips.webp' },
  { id: 'spiritual-peace', title: 'Spirituality', image: '/images/thumbnail-samples/spiritual-peace.webp' },
] as const;

interface DesignTemplate {
  id: string;
  name: string;
  swatch: string;
  patch: Partial<Design>;
}

const THUMBNAIL_TEMPLATES: DesignTemplate[] = [
  {
    id: 'bold-tech',
    name: 'Electric Tech',
    swatch: 'linear-gradient(135deg, #07132d, #2563eb)',
    patch: {
      bgType: 'gradient',
      background: '#07132d',
      backgroundEnd: '#1d4ed8',
      gradientAngle: 135,
      pattern: 'grid',
      headline: 'BUILD FASTER\nIN 10 MINUTES',
      subtitle: 'Complete step-by-step workflow',
      showBadge: true,
      badgeText: 'PRO GUIDE',
      badgeBg: '#38bdf8',
      badgeColor: '#07132d',
      fontPreset: 'impact',
      headlineSize: 94,
      headlineColor: '#ffffff',
      subtitleColor: '#dbeafe',
      strokeEnabled: true,
      strokeColor: '#040915',
      strokeWidth: 10,
      headlineBox: 'tilted',
      accentColor: '#2563eb',
      textAlign: 'left',
      headlineX: 0.08,
      headlineY: 0.45,
      subtitleX: 0.08,
      subtitleY: 0.78,
      badgeX: 0.08,
      badgeY: 0.17,
      showFrame: true,
    },
  },
  {
    id: 'high-energy',
    name: 'Viral Red',
    swatch: 'linear-gradient(135deg, #1f040b, #dc2626)',
    patch: {
      bgType: 'gradient',
      background: '#17050a',
      backgroundEnd: '#b91c1c',
      gradientAngle: 125,
      pattern: 'spotlight',
      headline: 'STOP DOING\nTHIS MISTAKE!',
      subtitle: 'Watch before your next upload',
      showBadge: true,
      badgeText: 'MUST WATCH',
      badgeBg: '#facc15',
      badgeColor: '#111827',
      fontPreset: 'impact',
      headlineSize: 98,
      headlineColor: '#ffffff',
      subtitleColor: '#fef08a',
      strokeEnabled: true,
      strokeColor: '#000000',
      strokeWidth: 12,
      headlineBox: 'none',
      accentColor: '#facc15',
      textAlign: 'left',
      headlineX: 0.08,
      headlineY: 0.46,
      subtitleX: 0.08,
      subtitleY: 0.8,
      badgeX: 0.08,
      badgeY: 0.17,
      showFrame: false,
    },
  },
  {
    id: 'split-vs',
    name: 'Split Showcase',
    swatch: 'linear-gradient(110deg, #0f172a 50%, #0284c7 50%)',
    patch: {
      bgType: 'gradient',
      background: '#0f172a',
      backgroundEnd: '#0284c7',
      gradientAngle: 110,
      pattern: 'split',
      headline: 'BEFORE VS\nAFTER RESULTS',
      subtitle: 'Real side-by-side comparison',
      showBadge: true,
      badgeText: '2026 TEST',
      badgeBg: '#ffffff',
      badgeColor: '#0f172a',
      fontPreset: 'modern',
      headlineSize: 88,
      headlineColor: '#ffffff',
      subtitleColor: '#e0f2fe',
      strokeEnabled: true,
      strokeColor: '#020617',
      strokeWidth: 8,
      headlineBox: 'banner',
      accentColor: '#0ea5e9',
      textAlign: 'left',
      headlineX: 0.07,
      headlineY: 0.45,
      subtitleX: 0.07,
      subtitleY: 0.78,
      badgeX: 0.07,
      badgeY: 0.16,
      showFrame: true,
    },
  },
  {
    id: 'neon-gaming',
    name: 'Neon Studio',
    swatch: 'linear-gradient(135deg, #1e1b4b, #9333ea)',
    patch: {
      bgType: 'gradient',
      background: '#0f0a2e',
      backgroundEnd: '#7e22ce',
      gradientAngle: 140,
      pattern: 'stripes',
      headline: 'ULTIMATE\nSETUP TOUR',
      subtitle: 'Everything on my desk explained',
      showBadge: true,
      badgeText: '4K EPISODE',
      badgeBg: '#22d3ee',
      badgeColor: '#0f172a',
      fontPreset: 'impact',
      headlineSize: 96,
      headlineColor: '#ffffff',
      subtitleColor: '#e9d5ff',
      strokeEnabled: true,
      strokeColor: '#090418',
      strokeWidth: 11,
      headlineBox: 'tilted',
      accentColor: '#ec4899',
      textAlign: 'center',
      headlineX: 0.5,
      headlineY: 0.48,
      subtitleX: 0.5,
      subtitleY: 0.8,
      badgeX: 0.5,
      badgeY: 0.17,
      showFrame: true,
    },
  },
  {
    id: 'clean-minimal',
    name: 'Editorial Clean',
    swatch: 'linear-gradient(135deg, #f8fafc, #dbeafe)',
    patch: {
      bgType: 'gradient',
      background: '#f8fafc',
      backgroundEnd: '#dbeafe',
      gradientAngle: 145,
      pattern: 'grid',
      headline: 'Simple Habits\nThat Actually Work',
      subtitle: 'A practical breakdown for busy creators',
      showBadge: true,
      badgeText: 'DEEP DIVE',
      badgeBg: '#1d4ed8',
      badgeColor: '#ffffff',
      fontPreset: 'serif',
      headlineSize: 84,
      headlineColor: '#0f172a',
      subtitleColor: '#334155',
      strokeEnabled: false,
      strokeColor: '#ffffff',
      strokeWidth: 0,
      headlineBox: 'none',
      accentColor: '#2563eb',
      textAlign: 'left',
      headlineX: 0.08,
      headlineY: 0.46,
      subtitleX: 0.08,
      subtitleY: 0.78,
      badgeX: 0.08,
      badgeY: 0.18,
      showFrame: true,
    },
  },
  {
    id: 'emerald-finance',
    name: 'Growth Finance',
    swatch: 'linear-gradient(135deg, #052e16, #059669)',
    patch: {
      bgType: 'gradient',
      background: '#052e16',
      backgroundEnd: '#047857',
      gradientAngle: 130,
      pattern: 'spotlight',
      headline: 'SMART BUDGET\nBLUEPRINT',
      subtitle: 'Save more without spreadsheet chaos',
      showBadge: true,
      badgeText: 'FREE TEMPLATE',
      badgeBg: '#34d399',
      badgeColor: '#052e16',
      fontPreset: 'modern',
      headlineSize: 90,
      headlineColor: '#ffffff',
      subtitleColor: '#d1fae5',
      strokeEnabled: true,
      strokeColor: '#022c22',
      strokeWidth: 8,
      headlineBox: 'banner',
      accentColor: '#10b981',
      textAlign: 'left',
      headlineX: 0.08,
      headlineY: 0.45,
      subtitleX: 0.08,
      subtitleY: 0.78,
      badgeX: 0.08,
      badgeY: 0.17,
      showFrame: false,
    },
  },
  {
    id: 'english-creator',
    name: 'English Creator',
    swatch: 'linear-gradient(135deg, #111827, #f97316)',
    patch: {
      bgType: 'gradient',
      background: '#111827',
      backgroundEnd: '#c2410c',
      gradientAngle: 125,
      pattern: 'spotlight',
      headline: 'BIG IDEAS\nSTART HERE!',
      subtitle: 'Simple tips. Powerful results.',
      showBadge: true,
      badgeText: 'NEW VIDEO',
      badgeBg: '#facc15',
      badgeColor: '#111827',
      fontPreset: 'impact',
      headlineSize: 96,
      headlineColor: '#ffffff',
      subtitleColor: '#ffedd5',
      strokeEnabled: true,
      strokeColor: '#111827',
      strokeWidth: 10,
      headlineBox: 'banner',
      accentColor: '#fb923c',
      textAlign: 'left',
      headlineX: 0.08,
      headlineY: 0.45,
      subtitleX: 0.08,
      subtitleY: 0.79,
      badgeX: 0.08,
      badgeY: 0.17,
      showFrame: true,
    },
  },
  {
    id: 'english-story',
    name: 'English Story',
    swatch: 'linear-gradient(135deg, #172554, #7c3aed)',
    patch: {
      bgType: 'gradient',
      background: '#172554',
      backgroundEnd: '#6d28d9',
      gradientAngle: 135,
      pattern: 'stripes',
      headline: 'THE UNTOLD\nSTORY',
      subtitle: 'Everything you need to know',
      showBadge: true,
      badgeText: 'EXPLAINED',
      badgeBg: '#f0abfc',
      badgeColor: '#3b0764',
      fontPreset: 'modern',
      headlineSize: 96,
      headlineColor: '#ffffff',
      subtitleColor: '#ede9fe',
      strokeEnabled: true,
      strokeColor: '#1e1b4b',
      strokeWidth: 8,
      headlineBox: 'tilted',
      accentColor: '#c084fc',
      textAlign: 'left',
      headlineX: 0.08,
      headlineY: 0.45,
      subtitleX: 0.08,
      subtitleY: 0.79,
      badgeX: 0.08,
      badgeY: 0.17,
      showFrame: true,
    },
  },
  {
    id: 'telugu-cinema',
    name: 'Telugu Cinema',
    swatch: 'linear-gradient(135deg, #450a0a, #ea580c)',
    patch: {
      bgType: 'gradient',
      background: '#450a0a',
      backgroundEnd: '#c2410c',
      gradientAngle: 130,
      pattern: 'spotlight',
      headline: 'సినిమా విశేషాలు\nఒకే చోట!',
      subtitle: 'కొత్త అప్‌డేట్స్ • పూర్తి సమాచారం',
      showBadge: true,
      badgeText: 'తెలుగు సినిమా',
      badgeBg: '#facc15',
      badgeColor: '#451a03',
      fontPreset: 'telugu',
      headlineSize: 94,
      headlineColor: '#ffffff',
      subtitleColor: '#ffedd5',
      strokeEnabled: true,
      strokeColor: '#431407',
      strokeWidth: 9,
      headlineBox: 'banner',
      accentColor: '#fbbf24',
      textAlign: 'left',
      headlineX: 0.07,
      headlineY: 0.46,
      subtitleX: 0.07,
      subtitleY: 0.8,
      badgeX: 0.07,
      badgeY: 0.17,
      showFrame: true,
    },
  },
  {
    id: 'telugu-tech',
    name: 'Telugu Tech',
    swatch: 'linear-gradient(135deg, #082f49, #0891b2)',
    patch: {
      bgType: 'gradient',
      background: '#082f49',
      backgroundEnd: '#0e7490',
      gradientAngle: 135,
      pattern: 'grid',
      headline: 'మొబైల్ టిప్స్\nతెలుగులో!',
      subtitle: 'సులభమైన టెక్నాలజీ • మీకోసం',
      showBadge: true,
      badgeText: 'టెక్ గైడ్',
      badgeBg: '#67e8f9',
      badgeColor: '#083344',
      fontPreset: 'telugu',
      headlineSize: 92,
      headlineColor: '#ffffff',
      subtitleColor: '#cffafe',
      strokeEnabled: true,
      strokeColor: '#082f49',
      strokeWidth: 8,
      headlineBox: 'tilted',
      accentColor: '#22d3ee',
      textAlign: 'left',
      headlineX: 0.07,
      headlineY: 0.46,
      subtitleX: 0.07,
      subtitleY: 0.8,
      badgeX: 0.07,
      badgeY: 0.17,
      showFrame: true,
    },
  },
  {
    id: 'hindi-motivation',
    name: 'Hindi Motivation',
    swatch: 'linear-gradient(135deg, #4c1d95, #db2777)',
    patch: {
      bgType: 'gradient',
      background: '#4c1d95',
      backgroundEnd: '#be185d',
      gradientAngle: 130,
      pattern: 'spotlight',
      headline: 'सपने बड़े रखो\nशुरुआत आज करो!',
      subtitle: 'मेहनत • हिम्मत • कामयाबी',
      showBadge: true,
      badgeText: 'प्रेरणा',
      badgeBg: '#fde68a',
      badgeColor: '#451a03',
      fontPreset: 'hindi',
      headlineSize: 92,
      headlineColor: '#ffffff',
      subtitleColor: '#fce7f3',
      strokeEnabled: true,
      strokeColor: '#3b0764',
      strokeWidth: 9,
      headlineBox: 'banner',
      accentColor: '#f9a8d4',
      textAlign: 'left',
      headlineX: 0.07,
      headlineY: 0.46,
      subtitleX: 0.07,
      subtitleY: 0.8,
      badgeX: 0.07,
      badgeY: 0.17,
      showFrame: true,
    },
  },
  {
    id: 'hindi-knowledge',
    name: 'Hindi Knowledge',
    swatch: 'linear-gradient(135deg, #14532d, #65a30d)',
    patch: {
      bgType: 'gradient',
      background: '#14532d',
      backgroundEnd: '#4d7c0f',
      gradientAngle: 135,
      pattern: 'grid',
      headline: 'क्या आप जानते हैं?\nरोचक तथ्य!',
      subtitle: 'हर दिन कुछ नया सीखें',
      showBadge: true,
      badgeText: 'ज्ञान की बात',
      badgeBg: '#bef264',
      badgeColor: '#1a2e05',
      fontPreset: 'hindi',
      headlineSize: 90,
      headlineColor: '#ffffff',
      subtitleColor: '#ecfccb',
      strokeEnabled: true,
      strokeColor: '#052e16',
      strokeWidth: 8,
      headlineBox: 'tilted',
      accentColor: '#a3e635',
      textAlign: 'left',
      headlineX: 0.07,
      headlineY: 0.46,
      subtitleX: 0.07,
      subtitleY: 0.8,
      badgeX: 0.07,
      badgeY: 0.17,
      showFrame: true,
    },
  },
  {
    id: 'reaction-pop',
    name: 'Reaction Pop',
    swatch: 'linear-gradient(135deg,#7f1d1d,#f97316)',
    patch: {
      bgType: 'gradient',
      background: '#7f1d1d',
      backgroundEnd: '#ea580c',
      gradientAngle: 125,
      pattern: 'spotlight',
      headline: 'I DID NOT EXPECT\nTHIS!',
      subtitle: 'The result surprised everyone',
      showBadge: true,
      badgeText: 'WAIT FOR IT',
      badgeBg: '#fde047',
      badgeColor: '#422006',
      fontPreset: 'impact',
      headlineSize: 100,
      headlineColor: '#fff7ed',
      subtitleColor: '#ffedd5',
      strokeEnabled: true,
      strokeColor: '#431407',
      strokeWidth: 11,
      headlineBox: 'banner',
      accentColor: '#facc15',
      textAlign: 'left',
      headlineX: 0.07,
      headlineY: 0.45,
      subtitleX: 0.07,
      subtitleY: 0.8,
      badgeX: 0.07,
      badgeY: 0.16,
      showFrame: true,
    },
  },
  {
    id: 'cinematic-story',
    name: 'Cinematic Story',
    swatch: 'linear-gradient(135deg,#020617,#475569)',
    patch: {
      bgType: 'gradient',
      background: '#020617',
      backgroundEnd: '#334155',
      gradientAngle: 145,
      pattern: 'spotlight',
      headline: 'THE LAST\nJOURNEY',
      subtitle: 'A story you will remember',
      showBadge: true,
      badgeText: 'DOCUMENTARY',
      badgeBg: '#e2e8f0',
      badgeColor: '#0f172a',
      fontPreset: 'serif',
      headlineSize: 94,
      headlineColor: '#fff',
      subtitleColor: '#cbd5e1',
      strokeEnabled: true,
      strokeColor: '#020617',
      strokeWidth: 5,
      headlineBox: 'none',
      accentColor: '#f59e0b',
      textAlign: 'left',
      headlineX: 0.07,
      headlineY: 0.46,
      subtitleX: 0.07,
      subtitleY: 0.8,
      badgeX: 0.07,
      badgeY: 0.16,
      showFrame: false,
    },
  },
  {
    id: 'top-five-list',
    name: 'Top 5 Ranking',
    swatch: 'linear-gradient(135deg,#172554,#0891b2)',
    patch: {
      bgType: 'gradient',
      background: '#172554',
      backgroundEnd: '#0369a1',
      gradientAngle: 130,
      pattern: 'grid',
      headline: 'TOP 5\nYOU MUST KNOW',
      subtitle: 'Our picks, ranked for you',
      showBadge: true,
      badgeText: '#05',
      badgeBg: '#facc15',
      badgeColor: '#172554',
      fontPreset: 'impact',
      headlineSize: 94,
      headlineColor: '#fff',
      subtitleColor: '#e0f2fe',
      strokeEnabled: true,
      strokeColor: '#0c4a6e',
      strokeWidth: 9,
      headlineBox: 'banner',
      accentColor: '#22d3ee',
      textAlign: 'left',
      headlineX: 0.07,
      headlineY: 0.46,
      subtitleX: 0.07,
      subtitleY: 0.8,
      badgeX: 0.07,
      badgeY: 0.16,
      showFrame: true,
    },
  },
  {
    id: 'whiteboard-class',
    name: 'Whiteboard Explainer',
    swatch: 'linear-gradient(135deg,#f8fafc,#cbd5e1)',
    patch: {
      bgType: 'gradient',
      background: '#f8fafc',
      backgroundEnd: '#cbd5e1',
      gradientAngle: 135,
      pattern: 'grid',
      headline: 'LEARN IT\nIN 5 MINUTES',
      subtitle: 'A simple visual explanation',
      showBadge: true,
      badgeText: 'EASY GUIDE',
      badgeBg: '#0f766e',
      badgeColor: '#fff',
      fontPreset: 'modern',
      headlineSize: 88,
      headlineColor: '#0f172a',
      subtitleColor: '#334155',
      strokeEnabled: false,
      strokeColor: '#fff',
      strokeWidth: 0,
      headlineBox: 'none',
      accentColor: '#0d9488',
      textAlign: 'left',
      headlineX: 0.07,
      headlineY: 0.46,
      subtitleX: 0.07,
      subtitleY: 0.8,
      badgeX: 0.07,
      badgeY: 0.16,
      showFrame: true,
    },
  },
  {
    id: 'food-crave',
    name: 'Food Close-Up',
    swatch: 'linear-gradient(135deg,#7c2d12,#f59e0b)',
    patch: {
      bgType: 'gradient',
      background: '#7c2d12',
      backgroundEnd: '#ea580c',
      gradientAngle: 130,
      pattern: 'spotlight',
      headline: 'SO CRISPY!\nSO DELICIOUS!',
      subtitle: 'The recipe everyone will ask for',
      showBadge: true,
      badgeText: 'MUST TRY',
      badgeBg: '#fef08a',
      badgeColor: '#7c2d12',
      fontPreset: 'impact',
      headlineSize: 94,
      headlineColor: '#fff',
      subtitleColor: '#ffedd5',
      strokeEnabled: true,
      strokeColor: '#431407',
      strokeWidth: 9,
      headlineBox: 'tilted',
      accentColor: '#facc15',
      textAlign: 'left',
      headlineX: 0.07,
      headlineY: 0.46,
      subtitleX: 0.07,
      subtitleY: 0.8,
      badgeX: 0.07,
      badgeY: 0.16,
      showFrame: false,
    },
  },
  {
    id: 'travel-escape',
    name: 'Travel Postcard',
    swatch: 'linear-gradient(135deg,#164e63,#0ea5e9)',
    patch: {
      bgType: 'gradient',
      background: '#164e63',
      backgroundEnd: '#0284c7',
      gradientAngle: 135,
      pattern: 'spotlight',
      headline: 'HIDDEN PARADISE',
      subtitle: 'A place you need to see',
      showBadge: true,
      badgeText: 'TRAVEL DIARY',
      badgeBg: '#fef3c7',
      badgeColor: '#164e63',
      fontPreset: 'serif',
      headlineSize: 90,
      headlineColor: '#fff',
      subtitleColor: '#e0f2fe',
      strokeEnabled: true,
      strokeColor: '#082f49',
      strokeWidth: 5,
      headlineBox: 'none',
      accentColor: '#fbbf24',
      textAlign: 'left',
      headlineX: 0.07,
      headlineY: 0.5,
      subtitleX: 0.07,
      subtitleY: 0.8,
      badgeX: 0.07,
      badgeY: 0.16,
      showFrame: true,
    },
  },
  {
    id: 'product-verdict',
    name: 'Product Review',
    swatch: 'linear-gradient(135deg,#111827,#475569)',
    patch: {
      bgType: 'gradient',
      background: '#111827',
      backgroundEnd: '#475569',
      gradientAngle: 135,
      pattern: 'split',
      headline: 'WORTH THE MONEY?',
      subtitle: 'Honest review after 30 days',
      showBadge: true,
      badgeText: 'REVIEW',
      badgeBg: '#38bdf8',
      badgeColor: '#082f49',
      fontPreset: 'impact',
      headlineSize: 90,
      headlineColor: '#fff',
      subtitleColor: '#e2e8f0',
      strokeEnabled: true,
      strokeColor: '#020617',
      strokeWidth: 8,
      headlineBox: 'banner',
      accentColor: '#38bdf8',
      textAlign: 'left',
      headlineX: 0.07,
      headlineY: 0.46,
      subtitleX: 0.07,
      subtitleY: 0.8,
      badgeX: 0.07,
      badgeY: 0.16,
      showFrame: true,
    },
  },
  {
    id: 'minimal-focus',
    name: 'Minimal Focus',
    swatch: 'linear-gradient(135deg,#fefce8,#e7e5e4)',
    patch: {
      bgType: 'gradient',
      background: '#fefce8',
      backgroundEnd: '#e7e5e4',
      gradientAngle: 135,
      pattern: 'none',
      headline: 'LESS BUT\nBETTER',
      subtitle: 'A fresh perspective',
      showBadge: false,
      badgeText: '',
      badgeBg: '#1d4ed8',
      badgeColor: '#fff',
      fontPreset: 'modern',
      headlineSize: 92,
      headlineColor: '#1c1917',
      subtitleColor: '#57534e',
      strokeEnabled: false,
      strokeColor: '#fff',
      strokeWidth: 0,
      headlineBox: 'none',
      accentColor: '#b45309',
      textAlign: 'left',
      headlineX: 0.08,
      headlineY: 0.48,
      subtitleX: 0.08,
      subtitleY: 0.8,
      badgeX: 0.08,
      badgeY: 0.16,
      showFrame: false,
    },
  },
  {
    id: 'telugu-food',
    name: 'తెలుగు ఫుడ్',
    swatch: 'linear-gradient(135deg,#7c2d12,#f97316)',
    patch: {
      bgType: 'gradient',
      background: '#7c2d12',
      backgroundEnd: '#ea580c',
      gradientAngle: 130,
      pattern: 'spotlight',
      headline: 'ఇంట్లోనే హోటల్\nరుచి!',
      subtitle: 'సులభమైన వంటకం • అద్భుతమైన రుచి',
      showBadge: true,
      badgeText: 'ఈరోజు రెసిపీ',
      badgeBg: '#fef08a',
      badgeColor: '#7c2d12',
      fontPreset: 'telugu',
      headlineSize: 92,
      headlineColor: '#fff',
      subtitleColor: '#ffedd5',
      strokeEnabled: true,
      strokeColor: '#431407',
      strokeWidth: 8,
      headlineBox: 'banner',
      accentColor: '#facc15',
      textAlign: 'left',
      headlineX: 0.07,
      headlineY: 0.46,
      subtitleX: 0.07,
      subtitleY: 0.8,
      badgeX: 0.07,
      badgeY: 0.16,
      showFrame: true,
    },
  },
  {
    id: 'hindi-tech',
    name: 'हिंदी टेक',
    swatch: 'linear-gradient(135deg,#082f49,#2563eb)',
    patch: {
      bgType: 'gradient',
      background: '#082f49',
      backgroundEnd: '#1d4ed8',
      gradientAngle: 135,
      pattern: 'grid',
      headline: 'मोबाइल के\nकमाल के टिप्स!',
      subtitle: 'आसान टेक • आपकी भाषा में',
      showBadge: true,
      badgeText: 'टेक गाइड',
      badgeBg: '#67e8f9',
      badgeColor: '#082f49',
      fontPreset: 'hindi',
      headlineSize: 92,
      headlineColor: '#fff',
      subtitleColor: '#dbeafe',
      strokeEnabled: true,
      strokeColor: '#082f49',
      strokeWidth: 8,
      headlineBox: 'tilted',
      accentColor: '#22d3ee',
      textAlign: 'left',
      headlineX: 0.07,
      headlineY: 0.46,
      subtitleX: 0.07,
      subtitleY: 0.8,
      badgeX: 0.07,
      badgeY: 0.16,
      showFrame: true,
    },
  },
];

function createInitialDesign(mode: CreativeMode): Design {
  const base: Design = {
    headline: mode === 'thumbnail' ? 'BUILD FASTER\nIN 10 MINUTES' : 'Your Bold Headline',
    subtitle:
      mode === 'thumbnail'
        ? 'Complete step-by-step workflow'
        : 'Designed locally in your browser',
    badgeText: mode === 'thumbnail' ? 'PRO GUIDE' : 'FEATURED',
    showBadge: mode !== 'collage',
    badgeBg: '#38bdf8',
    badgeColor: '#07132d',
    bgType: 'gradient',
    background: '#07132d',
    backgroundEnd: '#1d4ed8',
    gradientAngle: 135,
    pattern: mode === 'thumbnail' ? 'grid' : 'spotlight',
    overlayOpacity: 42,
    photoBlur: 0,
    photoBrightness: 100,
    photoZoom: 100,
    fontPreset: mode === 'thumbnail' ? 'impact' : 'modern',
    headlineSize: mode === 'thumbnail' ? 94 : 78,
    headlineColor: '#ffffff',
    subtitleColor: '#dbeafe',
    strokeEnabled: mode === 'thumbnail',
    strokeColor: '#040915',
    strokeWidth: 10,
    headlineBox: mode === 'thumbnail' ? 'tilted' : 'none',
    accentColor: '#2563eb',
    textAlign: mode === 'thumbnail' ? 'left' : 'center',
    showFrame: mode === 'thumbnail',
    gap: 16,
    cornerRadius: 14,
    format: 'image/png',
    preset: mode === 'thumbnail' ? 'thumbnail' : 'square',
    layout: 'balanced',
    headlineX: mode === 'thumbnail' ? 0.08 : 0.5,
    headlineY: mode === 'thumbnail' ? 0.45 : 0.62,
    subtitleX: mode === 'thumbnail' ? 0.08 : 0.5,
    subtitleY: mode === 'thumbnail' ? 0.78 : 0.84,
    badgeX: mode === 'thumbnail' ? 0.08 : 0.5,
    badgeY: mode === 'thumbnail' ? 0.17 : 0.14,
    cutoutX: 0.76,
    cutoutY: 0.54,
    cutoutScale: 78,
    cutoutGlow: 'white',
  };
  return base;
}

function getFontFamily(preset: FontPreset): string {
  switch (preset) {
    case 'impact':
      return '"Plus Jakarta Sans", Impact, "Arial Black", system-ui, sans-serif';
    case 'serif':
      return 'Georgia, "Times New Roman", serif';
    case 'mono':
      return '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
    case 'telugu':
      return '"Noto Sans Telugu", "Nirmala UI", "Gautami", sans-serif';
    case 'hindi':
      return '"Noto Sans Devanagari", "Nirmala UI", sans-serif';
    default:
      return '"DM Sans", "Plus Jakarta Sans", system-ui, sans-serif';
  }
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 4,
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
        if (lines.length >= maxLines - 1) break;
      }
    }
    lines.push(current);
    if (lines.length >= maxLines) break;
  }
  return lines.slice(0, maxLines);
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export default function CreativeStudioTool({ tool }: ToolWorkspaceProps) {
  const mode: CreativeMode =
    tool.slug === 'photo-collage-maker'
      ? 'collage'
      : tool.slug === 'youtube-thumbnail-maker'
        ? 'thumbnail'
        : 'post';

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const loadedRef = useRef<Array<{ drawable: CanvasImageSource; dispose: () => void }>>([]);
  const dragRef = useRef<{ target: DragTarget; start: Design } | null>(null);

  const [files, setFiles] = useState<File[]>([]);
  const [cutoutFile, setCutoutFile] = useState<File | null>(null);
  const [design, setDesign] = useState<Design>(() => createInitialDesign(mode));
  const [past, setPast] = useState<Design[]>([]);
  const [future, setFuture] = useState<Design[]>([]);
  const [showSafeZone, setShowSafeZone] = useState(mode === 'thumbnail');
  const [showAllTemplates, setShowAllTemplates] = useState(false);
  const [showAllSamples, setShowAllSamples] = useState(false);
  const [activeTab, setActiveTab] = useState<'templates' | 'text' | 'background' | 'layers'>(
    'templates',
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const size = SIZE_PRESETS[design.preset] ?? SIZE_PRESETS.thumbnail;

  const update = (patch: Partial<Design>) => {
    setDesign((current) => {
      setPast((items) => [...items.slice(-29), current]);
      setFuture([]);
      return { ...current, ...patch };
    });
  };

  const undo = () => {
    if (!past.length) return;
    const previous = past[past.length - 1];
    setFuture((items) => [design, ...items].slice(0, 30));
    setDesign(previous);
    setPast((items) => items.slice(0, -1));
  };

  const redo = () => {
    if (!future.length) return;
    const next = future[0];
    setPast((items) => [...items, design].slice(-30));
    setDesign(next);
    setFuture((items) => items.slice(1));
  };

  const dimensions = useMemo(
    () => ({ width: size.width, height: size.height }),
    [size.width, size.height],
  );

  useEffect(() => {
    let cancelled = false;
    const render = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      loadedRef.current.forEach((item) => item.dispose());
      loadedRef.current = [];
      const { canvas: work, ctx } = createManagedCanvas(dimensions.width, dimensions.height);

      try {
        // 1. Base Background (Solid or Gradient)
        if (design.bgType === 'gradient') {
          const rad = ((design.gradientAngle - 90) * Math.PI) / 180;
          const cx = work.width / 2;
          const cy = work.height / 2;
          const halfDiag = Math.hypot(work.width, work.height) / 2;
          const grad = ctx.createLinearGradient(
            cx - Math.cos(rad) * halfDiag,
            cy - Math.sin(rad) * halfDiag,
            cx + Math.cos(rad) * halfDiag,
            cy + Math.sin(rad) * halfDiag,
          );
          grad.addColorStop(0, design.background);
          grad.addColorStop(1, design.backgroundEnd);
          ctx.fillStyle = grad;
        } else {
          ctx.fillStyle = design.background;
        }
        ctx.fillRect(0, 0, work.width, work.height);

        // 2. Load selected background/collage images
        const sources = [];
        for (const file of files) {
          const loaded = await loadImageSource(file);
          if (cancelled) {
            loaded.dispose();
            return;
          }
          loadedRef.current.push(loaded);
          sources.push(loaded);
        }

        let loadedCutout: { drawable: CanvasImageSource; width: number; height: number; dispose: () => void } | null = null;
        if (mode !== 'collage' && cutoutFile) {
          const loaded = await loadImageSource(cutoutFile);
          if (cancelled) {
            loaded.dispose();
            return;
          }
          loadedRef.current.push(loaded);
          loadedCutout = loaded;
        }

        // 3. Draw Collage OR Background Image + Styling
        if (mode === 'collage' && sources.length) {
          const cols =
            design.layout === 'portrait-focus'
              ? 2
              : design.layout === 'landscape-focus'
                ? Math.min(3, sources.length)
                : Math.ceil(Math.sqrt(sources.length));
          const rows = Math.ceil(sources.length / cols);
          const cellW = (work.width - design.gap * (cols + 1)) / cols;
          const cellH = (work.height - design.gap * (rows + 1)) / rows;
          sources.forEach((source, index) => {
            const col = index % cols;
            const row = Math.floor(index / cols);
            const x = design.gap + col * (cellW + design.gap);
            const y = design.gap + row * (cellH + design.gap);
            const scale = Math.max(cellW / source.width, cellH / source.height);
            const sw = cellW / scale;
            const sh = cellH / scale;
            ctx.save();
            drawRoundedRectPath(ctx, x, y, cellW, cellH, design.cornerRadius);
            ctx.clip();
            ctx.drawImage(
              source.drawable,
              (source.width - sw) / 2,
              (source.height - sh) / 2,
              sw,
              sh,
              x,
              y,
              cellW,
              cellH,
            );
            ctx.restore();
          });
        } else if (sources.length) {
          const source = sources[0];
          const zoom = Math.max(100, design.photoZoom) / 100;
          const scale = Math.max(work.width / source.width, work.height / source.height) * zoom;
          const dw = source.width * scale;
          const dh = source.height * scale;
          const dx = (work.width - dw) / 2;
          const dy = (work.height - dh) / 2;
          ctx.save();
          if (design.photoBlur > 0 || design.photoBrightness !== 100) {
            ctx.filter = `blur(${design.photoBlur}px) brightness(${design.photoBrightness}%)`;
          }
          ctx.drawImage(source.drawable, dx, dy, dw, dh);
          ctx.restore();

          // Directional scrim for high text legibility
          const scrimAlpha = Math.max(0, Math.min(0.88, design.overlayOpacity / 100));
          if (scrimAlpha > 0) {
            const shade =
              design.textAlign === 'left'
                ? ctx.createLinearGradient(0, 0, work.width * 0.85, 0)
                : ctx.createLinearGradient(0, work.height * 0.15, 0, work.height);
            shade.addColorStop(0, `rgba(4, 10, 24, ${scrimAlpha})`);
            shade.addColorStop(1, `rgba(4, 10, 24, ${scrimAlpha * 0.25})`);
            ctx.fillStyle = shade;
            ctx.fillRect(0, 0, work.width, work.height);
          }
        }

        // 4. Decorative Patterns & Lighting Overlays (Thumbnail / Post modes)
        if (mode !== 'collage') {
          ctx.save();
          if (design.pattern === 'spotlight') {
            const radial = ctx.createRadialGradient(
              work.width * 0.72,
              work.height * 0.32,
              work.width * 0.04,
              work.width * 0.72,
              work.height * 0.32,
              work.width * 0.65,
            );
            radial.addColorStop(0, 'rgba(255,255,255,0.22)');
            radial.addColorStop(0.5, 'rgba(56,189,248,0.08)');
            radial.addColorStop(1, 'rgba(0,0,0,0.45)');
            ctx.fillStyle = radial;
            ctx.fillRect(0, 0, work.width, work.height);
          } else if (design.pattern === 'grid') {
            ctx.strokeStyle = 'rgba(255,255,255,0.07)';
            ctx.lineWidth = 1.5;
            const step = Math.round(work.width / 20);
            for (let x = step; x < work.width; x += step) {
              ctx.beginPath();
              ctx.moveTo(x, 0);
              ctx.lineTo(x, work.height);
              ctx.stroke();
            }
            for (let y = step; y < work.height; y += step) {
              ctx.beginPath();
              ctx.moveTo(0, y);
              ctx.lineTo(work.width, y);
              ctx.stroke();
            }
            const glow = ctx.createRadialGradient(
              work.width * 0.82,
              work.height * 0.2,
              10,
              work.width * 0.82,
              work.height * 0.2,
              work.width * 0.55,
            );
            glow.addColorStop(0, 'rgba(56,189,248,0.24)');
            glow.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = glow;
            ctx.fillRect(0, 0, work.width, work.height);
          } else if (design.pattern === 'stripes') {
            ctx.fillStyle = 'rgba(255,255,255,0.05)';
            const stripeW = Math.round(work.width * 0.055);
            for (let x = -work.height; x < work.width + work.height; x += stripeW * 2.4) {
              ctx.beginPath();
              ctx.moveTo(x, 0);
              ctx.lineTo(x + stripeW, 0);
              ctx.lineTo(x + stripeW - work.height * 0.45, work.height);
              ctx.lineTo(x - work.height * 0.45, work.height);
              ctx.closePath();
              ctx.fill();
            }
          } else if (design.pattern === 'split') {
            ctx.fillStyle = 'rgba(255,255,255,0.12)';
            ctx.beginPath();
            ctx.moveTo(work.width * 0.58, 0);
            ctx.lineTo(work.width, 0);
            ctx.lineTo(work.width, work.height);
            ctx.lineTo(work.width * 0.48, work.height);
            ctx.closePath();
            ctx.fill();

            ctx.strokeStyle = 'rgba(255,255,255,0.45)';
            ctx.lineWidth = Math.max(4, work.width * 0.004);
            ctx.beginPath();
            ctx.moveTo(work.width * 0.58, 0);
            ctx.lineTo(work.width * 0.48, work.height);
            ctx.stroke();
          }
          ctx.restore();

          // 5. Optional Foreground Cutout / Logo Overlay
          if (loadedCutout) {
            const targetH = work.height * (design.cutoutScale / 100);
            const ratio = loadedCutout.width / Math.max(1, loadedCutout.height);
            const drawH = targetH;
            const drawW = drawH * ratio;
            const cx = design.cutoutX * work.width - drawW / 2;
            const cy = design.cutoutY * work.height - drawH / 2;

            ctx.save();
            if (design.cutoutGlow === 'white') {
              ctx.shadowColor = 'rgba(255,255,255,0.92)';
              ctx.shadowBlur = Math.max(14, work.width * 0.018);
            } else if (design.cutoutGlow === 'accent') {
              ctx.shadowColor = design.accentColor;
              ctx.shadowBlur = Math.max(24, work.width * 0.026);
            } else {
              ctx.shadowColor = 'rgba(0,0,0,0.55)';
              ctx.shadowBlur = 24;
              ctx.shadowOffsetY = 10;
            }
            ctx.drawImage(loadedCutout.drawable, cx, cy, drawW, drawH);
            ctx.restore();
          }

          // 6. Eyebrow Badge Pill
          const fontStack = getFontFamily(design.fontPreset);
          if (design.showBadge && design.badgeText.trim()) {
            ctx.save();
            const badgeFontSize = Math.round(work.width * 0.024);
            ctx.font = `800 ${badgeFontSize}px ${fontStack}`;
            const label = design.badgeText.trim().slice(0, 28);
            const textMetrics = ctx.measureText(label);
            const padX = Math.round(badgeFontSize * 0.8);
            const padY = Math.round(badgeFontSize * 0.45);
            const boxW = textMetrics.width + padX * 2;
            const boxH = badgeFontSize + padY * 2;

            const anchorX = design.badgeX * work.width;
            const anchorY = design.badgeY * work.height;
            const boxX =
              design.textAlign === 'center'
                ? anchorX - boxW / 2
                : design.textAlign === 'right'
                  ? anchorX - boxW
                  : anchorX;
            const boxY = anchorY - boxH / 2;

            ctx.shadowColor = 'rgba(0,0,0,0.35)';
            ctx.shadowBlur = 14;
            ctx.shadowOffsetY = 5;
            ctx.fillStyle = design.badgeBg;
            drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, Math.round(boxH * 0.24));
            ctx.fill();

            ctx.shadowBlur = 0;
            ctx.shadowOffsetY = 0;
            ctx.fillStyle = design.badgeColor;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, boxX + padX, boxY + boxH / 2 + 1);
            ctx.restore();
          }

          // 7. Multi-Line Headline with Optional Highlight Box & Outline
          if (design.headline.trim()) {
            ctx.save();
            const headlineFontSize = Math.round((work.width / 1280) * design.headlineSize);
            ctx.font = `900 ${headlineFontSize}px ${fontStack}`;
            ctx.textAlign = design.textAlign;
            ctx.textBaseline = 'middle';

            const maxTextWidth = loadedCutout ? work.width * 0.62 : work.width * 0.84;
            const lines = wrapTextLines(ctx, design.headline.slice(0, 90), maxTextWidth, 3);
            const lineHeight = headlineFontSize * 1.14;
            const startX = design.headlineX * work.width;
            const centerY = design.headlineY * work.height;
            const firstLineY = centerY - ((lines.length - 1) * lineHeight) / 2;

            lines.forEach((line, lineIndex) => {
              const y = firstLineY + lineIndex * lineHeight;
              const measuredW = ctx.measureText(line).width;

              // Highlight box on last/accent line or all lines
              if (design.headlineBox !== 'none' && lineIndex === lines.length - 1) {
                const padX = headlineFontSize * 0.26;
                const padY = headlineFontSize * 0.12;
                const rectW = measuredW + padX * 2;
                const rectH = headlineFontSize * 1.06 + padY * 2;
                const rectX =
                  design.textAlign === 'center'
                    ? startX - rectW / 2
                    : design.textAlign === 'right'
                      ? startX - rectW + padX
                      : startX - padX;
                const rectY = y - rectH / 2;

                ctx.save();
                if (design.headlineBox === 'tilted') {
                  ctx.translate(rectX + rectW / 2, rectY + rectH / 2);
                  ctx.rotate(-0.025);
                  ctx.translate(-(rectX + rectW / 2), -(rectY + rectH / 2));
                }
                ctx.fillStyle = design.accentColor;
                ctx.shadowColor = 'rgba(0,0,0,0.4)';
                ctx.shadowBlur = 18;
                ctx.shadowOffsetY = 6;
                drawRoundedRectPath(ctx, rectX, rectY, rectW, rectH, 12);
                ctx.fill();
                ctx.restore();
              }

              ctx.shadowColor = 'rgba(0,0,0,0.58)';
              ctx.shadowBlur = Math.max(8, work.width * 0.01);
              ctx.shadowOffsetY = 4;

              if (design.strokeEnabled && design.strokeWidth > 0) {
                ctx.lineJoin = 'round';
                ctx.miterLimit = 2;
                ctx.strokeStyle = design.strokeColor;
                ctx.lineWidth = Math.max(2, (work.width / 1280) * design.strokeWidth);
                ctx.strokeText(line, startX, y, maxTextWidth);
              }

              ctx.fillStyle = design.headlineColor;
              ctx.fillText(line, startX, y, maxTextWidth);
            });
            ctx.restore();
          }

          // 8. Subtitle
          if (design.subtitle.trim()) {
            ctx.save();
            const subFontSize = Math.round(work.width * 0.029);
            ctx.font = `600 ${subFontSize}px ${fontStack}`;
            ctx.textAlign = design.textAlign;
            ctx.textBaseline = 'middle';
            ctx.fillStyle = design.subtitleColor;
            ctx.shadowColor = 'rgba(0,0,0,0.65)';
            ctx.shadowBlur = 10;
            ctx.shadowOffsetY = 2;
            const maxSubWidth = loadedCutout ? work.width * 0.6 : work.width * 0.84;
            ctx.fillText(
              design.subtitle.slice(0, 110),
              design.subtitleX * work.width,
              design.subtitleY * work.height,
              maxSubWidth,
            );
            ctx.restore();
          }

          // 9. Optional Studio Border Frame
          if (design.showFrame) {
            ctx.save();
            const inset = Math.round(work.width * 0.016);
            ctx.strokeStyle = 'rgba(255,255,255,0.28)';
            ctx.lineWidth = Math.max(2, work.width * 0.003);
            drawRoundedRectPath(
              ctx,
              inset,
              inset,
              work.width - inset * 2,
              work.height - inset * 2,
              18,
            );
            ctx.stroke();
            ctx.restore();
          }
        }

        if (!cancelled) {
          canvas.width = work.width;
          canvas.height = work.height;
          const preview = canvas.getContext('2d');
          if (preview) preview.drawImage(work, 0, 0);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not render this design.');
        }
      } finally {
        releaseCanvas(work);
      }
    };
    void render();
    return () => {
      cancelled = true;
    };
  }, [files, cutoutFile, design, dimensions, mode]);

  useEffect(() => () => loadedRef.current.forEach((item) => item.dispose()), []);

  const addFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? []);
    setError('');
    const limit = mode === 'collage' ? MAX_FILES : 1;
    if (mode !== 'collage' && selected.length > 0) {
      const file = selected[0];
      if (!file.type.startsWith('image/') || file.size > MAX_FILE_BYTES) {
        setError('Choose an image file no larger than 20 MB.');
        return;
      }
      setFiles([file]);
      event.target.value = '';
      return;
    }
    if (files.length + selected.length > limit) {
      setError(`Choose up to ${limit} image${limit === 1 ? '' : 's'}.`);
      return;
    }
    const invalid = selected.find(
      (file) => !file.type.startsWith('image/') || file.size > MAX_FILE_BYTES,
    );
    if (invalid) {
      setError('Choose image files no larger than 20 MB each.');
      return;
    }
    setFiles((current) => [...current, ...selected]);
    event.target.value = '';
  };

  const handleCutoutUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setError('');
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > MAX_FILE_BYTES) {
      setError('Choose an image file no larger than 20 MB.');
      return;
    }
    setCutoutFile(file);
    event.target.value = '';
  };

  const point = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0.03, Math.min(0.97, (event.clientX - rect.left) / rect.width)),
      y: Math.max(0.05, Math.min(0.95, (event.clientY - rect.top) / rect.height)),
    };
  };

  const startDrag = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode === 'collage') return;
    const p = point(event);

    const candidates: Array<{ target: DragTarget; dist: number }> = [];
    if (cutoutFile) {
      const dist = Math.hypot(p.x - design.cutoutX, p.y - design.cutoutY);
      if (dist < 0.24) candidates.push({ target: 'cutout', dist });
    }
    if (design.showBadge && design.badgeText.trim()) {
      const dist = Math.abs(p.y - design.badgeY);
      if (dist < 0.08) candidates.push({ target: 'badge', dist });
    }
    if (design.headline.trim()) {
      const dist = Math.abs(p.y - design.headlineY);
      if (dist < 0.14) candidates.push({ target: 'headline', dist });
    }
    if (design.subtitle.trim()) {
      const dist = Math.abs(p.y - design.subtitleY);
      if (dist < 0.08) candidates.push({ target: 'subtitle', dist });
    }

    if (candidates.length === 0) return;
    candidates.sort((a, b) => a.dist - b.dist);
    dragRef.current = { target: candidates[0].target, start: design };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  };

  const moveDrag = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const p = point(event);
    const keyMap: Record<DragTarget, [keyof Design, keyof Design]> = {
      headline: ['headlineX', 'headlineY'],
      subtitle: ['subtitleX', 'subtitleY'],
      badge: ['badgeX', 'badgeY'],
      cutout: ['cutoutX', 'cutoutY'],
    };
    const [xk, yk] = keyMap[drag.target];
    setDesign((current) => ({ ...current, [xk]: p.x, [yk]: p.y }));
  };

  const endDrag = () => {
    if (!dragRef.current) return;
    const startingDesign = dragRef.current.start;
    setPast((items) => [...items.slice(-29), startingDesign]);
    setFuture([]);
    dragRef.current = null;
  };

  const exportImage = async () => {
    const canvas = canvasRef.current;
    if (!canvas || busy) return;
    setBusy(true);
    setError('');
    try {
      const blob = await canvasToBlob(canvas, design.format, 0.94);
      downloadBlob(
        blob,
        `${sanitizeFilename(tool.name.toLowerCase().replace(/\s+/g, '-'))}.${design.format === 'image/jpeg' ? 'jpg' : design.format.split('/')[1]}`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed. Try a smaller design.');
    } finally {
      setBusy(false);
    }
  };

  const applyAlignment = (align: TextAlignMode) => {
    const x = align === 'left' ? 0.08 : align === 'right' ? 0.92 : 0.5;
    update({
      textAlign: align,
      headlineX: x,
      subtitleX: x,
      badgeX: x,
    });
  };

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5">
          {/* Top Action & Export Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D172E]/85">
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700">
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                {mode === 'collage'
                  ? `Add photos (${files.length}/${MAX_FILES})`
                  : files.length > 0
                    ? 'Replace background photo'
                    : 'Add background photo'}
                <input
                  className="sr-only"
                  type="file"
                  accept="image/*"
                  multiple={mode === 'collage'}
                  onChange={addFiles}
                />
              </label>

              {mode !== 'collage' && (
                <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-sky-300 dark:hover:bg-blue-900/60">
                  <Layers className="h-4 w-4" aria-hidden="true" />
                  {cutoutFile ? 'Replace subject / logo' : 'Add subject / logo PNG'}
                  <input
                    className="sr-only"
                    type="file"
                    accept="image/*"
                    onChange={handleCutoutUpload}
                  />
                </label>
              )}

              {(files.length > 0 || cutoutFile) && (
                <button
                  type="button"
                  onClick={() => {
                    setFiles([]);
                    setCutoutFile(null);
                  }}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Clear images
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-label="Undo"
                title="Undo"
                disabled={!past.length}
                onClick={undo}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Undo2 className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Redo"
                title="Redo"
                disabled={!future.length}
                onClick={redo}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Redo2 className="h-4 w-4" aria-hidden="true" />
              </button>

              <select
                aria-label="Export image format"
                value={design.format}
                onChange={(e) => update({ format: e.target.value as ExportMime })}
                className="h-10 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="image/png">PNG</option>
                <option value="image/jpeg">JPEG</option>
                <option value="image/webp">WebP</option>
              </select>

              <button
                type="button"
                disabled={busy || (mode === 'collage' ? files.length < 2 : false)}
                onClick={() => void exportImage()}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {busy ? 'Exporting…' : 'Download design'}
              </button>
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
            >
              {error}
            </p>
          )}

          {/* Main 2-Column Studio Workspace */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Live Interactive Canvas Column */}
            <div className="space-y-3 lg:col-span-7 xl:col-span-8">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 sm:p-5 dark:border-slate-800 dark:bg-[#070E1D]">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                    <LayoutGrid className="h-4 w-4 text-blue-600 dark:text-sky-400" aria-hidden="true" />
                    {mode === 'collage'
                      ? 'Photo collage canvas'
                      : mode === 'thumbnail'
                        ? 'YouTube Thumbnail Studio (16:9)'
                        : 'Social Design Canvas'}
                  </span>
                  <div className="flex items-center gap-3">
                    {mode === 'thumbnail' && (
                      <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={showSafeZone}
                          onChange={(e) => setShowSafeZone(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                        />
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        YouTube timestamp guide
                      </label>
                    )}
                    <span className="font-mono font-medium">
                      {dimensions.width} × {dimensions.height}
                    </span>
                  </div>
                </div>

                <div className="relative mx-auto overflow-hidden rounded-xl border border-slate-200/80 shadow-md dark:border-slate-800">
                  <canvas
                    ref={canvasRef}
                    className={`block h-auto w-full ${mode === 'collage' ? '' : 'touch-none cursor-move'}`}
                    onPointerDown={startDrag}
                    onPointerMove={moveDrag}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                  />
                  {/* Preview-only YouTube duration timestamp safe zone */}
                  {mode === 'thumbnail' && showSafeZone && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute right-2.5 bottom-2.5 rounded bg-black/85 px-2 py-0.5 font-mono text-xs font-bold tracking-tight text-white shadow"
                    >
                      12:48
                    </div>
                  )}
                </div>

                <p className="mt-3 text-center text-xs text-slate-500 dark:text-slate-400">
                  {mode === 'collage'
                    ? 'Add 2 to 12 photos to compose a balanced grid collage locally.'
                    : 'Drag the badge, headline, subtitle, or foreground subject directly on the canvas to reposition.'}
                </p>
              </div>
            </div>

            {/* Right Controls Inspector */}
            <div className="lg:col-span-5 xl:col-span-4">
              {mode === 'collage' ? (
                <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D172E]/85">
                  <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                    Collage Settings
                  </h2>
                  <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <span>Collage layout</span>
                    <select
                      className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      value={design.layout}
                      onChange={(e) => update({ layout: e.target.value as Layout })}
                    >
                      <option value="balanced">Balanced grid</option>
                      <option value="portrait-focus">Two-column grid</option>
                      <option value="landscape-focus">Three-column grid</option>
                    </select>
                  </label>
                  <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <span className="flex justify-between">
                      <span>Spacing</span>
                      <span className="font-mono tabular-nums">{design.gap}px</span>
                    </span>
                    <input
                      type="range"
                      min="0"
                      max="48"
                      value={design.gap}
                      onChange={(e) => update({ gap: Number(e.target.value) })}
                      className="w-full"
                    />
                  </label>
                  <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <span className="flex justify-between">
                      <span>Corner radius</span>
                      <span className="font-mono tabular-nums">{design.cornerRadius}px</span>
                    </span>
                    <input
                      type="range"
                      min="0"
                      max="48"
                      value={design.cornerRadius}
                      onChange={(e) => update({ cornerRadius: Number(e.target.value) })}
                      className="w-full"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <span>Background color</span>
                    <input
                      type="color"
                      className="h-9 w-12 cursor-pointer rounded border border-slate-300 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-950"
                      value={design.background}
                      onChange={(e) => update({ bgType: 'solid', background: e.target.value })}
                    />
                  </label>
                </div>
              ) : (
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0D172E]/85">
                  {/* Inspector Tabs */}
                  <div
                    role="tablist"
                    aria-label="Design inspector tabs"
                    className="grid grid-cols-4 border-b border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-[#070E1D]"
                  >
                    {(
                      [
                        { id: 'templates', label: 'Presets', icon: Sparkles },
                        { id: 'text', label: 'Text', icon: Type },
                        { id: 'background', label: 'Style', icon: Palette },
                        { id: 'layers', label: 'Subject', icon: Layers },
                      ] as const
                    ).map(({ id, label, icon: Icon }) => (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={activeTab === id}
                        onClick={() => setActiveTab(id)}
                        className={`flex min-h-11 flex-col items-center justify-center gap-0.5 border-b-2 px-1 text-[11px] font-semibold transition-colors ${
                          activeTab === id
                            ? 'border-blue-600 bg-white text-blue-700 dark:border-sky-400 dark:bg-[#0D172E] dark:text-sky-300'
                            : 'border-transparent text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>

                  <div className="space-y-4 p-4">
                    {/* TAB 1: Templates & Size */}
                    {activeTab === 'templates' && (
                      <>
                        {mode === 'thumbnail' && (
                          <section className="space-y-3" aria-labelledby="thumbnail-examples-heading">
                            <div className="flex items-end justify-between gap-3">
                              <div>
                                <h3 id="thumbnail-examples-heading" className="text-sm font-bold text-slate-900 dark:text-white">Thumbnail inspiration</h3>
                                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">A few visual examples to start with</p>
                              </div>
                              <span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-sky-300">9 examples</span>
                            </div>
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                              {THUMBNAIL_INSPIRATION_SAMPLES.slice(0, showAllSamples ? THUMBNAIL_INSPIRATION_SAMPLES.length : 4).map((sample) => (
                                <a
                                  key={sample.id}
                                  href={sample.image}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`Open ${sample.title} thumbnail example in a new tab`}
                                  className="group/sample overflow-hidden rounded-xl border border-slate-200 bg-white text-left shadow-sm transition hover:-translate-y-0.5 hover:border-blue-400 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-700 dark:bg-slate-900"
                                >
                                  <img
                                    src={sample.image}
                                    alt={`${sample.title} YouTube thumbnail example`}
                                    loading="lazy"
                                    decoding="async"
                                    width="1280"
                                    height="720"
                                    className="aspect-video w-full object-cover transition-transform duration-200 group-hover/sample:scale-[1.03]"
                                  />
                                  <span className="block truncate px-2 py-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200">{sample.title}</span>
                                </a>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={() => setShowAllSamples((current) => !current)}
                              aria-expanded={showAllSamples}
                              className="min-h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-700 dark:hover:bg-blue-950/40"
                            >
                              {showAllSamples ? 'Show fewer examples' : 'View all 9 examples'}
                            </button>
                            <p className="text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
                              Examples are visual references. Upload your own photo and edit the text to create a custom thumbnail.
                            </p>
                          </section>
                        )}

                        <section className="space-y-2.5" aria-labelledby="thumbnail-presets-heading">
                          <div className="flex items-end justify-between gap-3">
                            <div>
                              <h3 id="thumbnail-presets-heading" className="text-sm font-bold text-slate-900 dark:text-white">Quick design styles</h3>
                              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">Choose a style to apply its colours and text layout</p>
                            </div>
                            <span className="shrink-0 text-[10px] font-medium text-slate-500 dark:text-slate-400">22 styles</span>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            {THUMBNAIL_TEMPLATES.slice(0, showAllTemplates ? THUMBNAIL_TEMPLATES.length : 6).map((tpl) => (
                              <button
                                key={tpl.id}
                                type="button"
                                onClick={() => update(tpl.patch)}
                                className="group flex min-h-12 items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5 text-left shadow-sm transition hover:border-blue-400 hover:bg-blue-50/50 hover:shadow-sm dark:border-slate-700 dark:bg-[#070E1D]/70 dark:hover:border-blue-500/70 dark:hover:bg-[#111E3A]"
                              >
                                <span
                                  aria-hidden="true"
                                  className="h-9 w-9 shrink-0 rounded-lg border border-black/10 shadow-inner"
                                  style={{ background: tpl.swatch }}
                                />
                                <span className="min-w-0 truncate text-xs font-semibold text-slate-800 group-hover:text-blue-700 dark:text-slate-100 dark:group-hover:text-sky-300">
                                  {tpl.name}
                                </span>
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowAllTemplates((current) => !current)}
                            aria-expanded={showAllTemplates}
                            className="min-h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-700 dark:hover:bg-blue-950/40"
                          >
                            {showAllTemplates ? 'Show fewer styles' : 'Browse all 22 styles'}
                          </button>
                        </section>

                        <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                          <span>Canvas Size Preset</span>
                          <select
                            className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            value={design.preset}
                            onChange={(e) => update({ preset: e.target.value })}
                          >
                            {Object.entries(SIZE_PRESETS).map(([key, value]) => (
                              <option key={key} value={key}>
                                {value.label} · {value.width}×{value.height}
                              </option>
                            ))}
                          </select>
                        </label>

                        {/* Quick headline/badge editing right on first tab */}
                        <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                          <span>Headline (press Enter for 2 lines)</span>
                          <textarea
                            rows={2}
                            maxLength={90}
                            value={design.headline}
                            onChange={(e) => update({ headline: e.target.value })}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                          />
                        </label>

                        <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                          <span>Subtitle</span>
                          <input
                            maxLength={110}
                            value={design.subtitle}
                            onChange={(e) => update({ subtitle: e.target.value })}
                            placeholder="Optional supporting line"
                            className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                          />
                        </label>
                      </>
                    )}

                    {/* TAB 2: Typography & Badge */}
                    {activeTab === 'text' && (
                      <>
                        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-[#070E1D]/60">
                          <div className="flex items-center justify-between">
                            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                              <input
                                type="checkbox"
                                checked={design.showBadge}
                                onChange={(e) => update({ showBadge: e.target.checked })}
                                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                              />
                              Eyebrow Badge
                            </label>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="color"
                                aria-label="Badge background color"
                                value={design.badgeBg}
                                onChange={(e) => update({ badgeBg: e.target.value })}
                                className="h-6 w-8 cursor-pointer rounded border border-slate-300 bg-white p-0.5 dark:border-slate-700"
                              />
                              <input
                                type="color"
                                aria-label="Badge text color"
                                value={design.badgeColor}
                                onChange={(e) => update({ badgeColor: e.target.value })}
                                className="h-6 w-8 cursor-pointer rounded border border-slate-300 bg-white p-0.5 dark:border-slate-700"
                              />
                            </div>
                          </div>
                          {design.showBadge && (
                            <input
                              maxLength={28}
                              value={design.badgeText}
                              onChange={(e) => update({ badgeText: e.target.value })}
                              placeholder="e.g. NEW 2026, TUTORIAL"
                              className="min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold uppercase text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                            <span>Font Style</span>
                            <select
                              value={design.fontPreset}
                              onChange={(e) => update({ fontPreset: e.target.value as FontPreset })}
                              className="min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            >
                              <option value="impact">Impact Bold</option>
                              <option value="modern">Modern Display</option>
                              <option value="serif">Editorial Serif</option>
                              <option value="mono">Tech Mono</option>
                              <option value="telugu">Telugu — Noto Sans Telugu</option>
                              <option value="hindi">Hindi — Noto Sans Devanagari</option>
                            </select>
                          </label>

                          <div className="space-y-1">
                            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Alignment
                            </span>
                            <div className="grid grid-cols-3 gap-1">
                              {(
                                [
                                  { id: 'left', icon: AlignLeft, label: 'Align left' },
                                  { id: 'center', icon: AlignCenter, label: 'Align center' },
                                  { id: 'right', icon: AlignRight, label: 'Align right' },
                                ] as const
                              ).map(({ id, icon: Icon, label }) => (
                                <button
                                  key={id}
                                  type="button"
                                  aria-label={label}
                                  onClick={() => applyAlignment(id)}
                                  className={`flex h-9 items-center justify-center rounded-lg border transition-colors ${
                                    design.textAlign === id
                                      ? 'border-blue-600 bg-blue-600 text-white'
                                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                                  }`}
                                >
                                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                          <span className="flex justify-between">
                            <span>Headline Size</span>
                            <span className="font-mono tabular-nums">{design.headlineSize}px</span>
                          </span>
                          <input
                            type="range"
                            min="44"
                            max="140"
                            value={design.headlineSize}
                            onChange={(e) => update({ headlineSize: Number(e.target.value) })}
                            className="w-full"
                          />
                        </label>

                        <div className="grid grid-cols-3 gap-2">
                          <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                            Headline
                            <input
                              type="color"
                              value={design.headlineColor}
                              onChange={(e) => update({ headlineColor: e.target.value })}
                              className="h-8 w-full cursor-pointer rounded border border-slate-300 bg-white p-0.5 dark:border-slate-700"
                            />
                          </label>
                          <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                            Subtitle
                            <input
                              type="color"
                              value={design.subtitleColor}
                              onChange={(e) => update({ subtitleColor: e.target.value })}
                              className="h-8 w-full cursor-pointer rounded border border-slate-300 bg-white p-0.5 dark:border-slate-700"
                            />
                          </label>
                          <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                            Highlight
                            <input
                              type="color"
                              value={design.accentColor}
                              onChange={(e) => update({ accentColor: e.target.value })}
                              className="h-8 w-full cursor-pointer rounded border border-slate-300 bg-white p-0.5 dark:border-slate-700"
                            />
                          </label>
                        </div>

                        <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                          <span>Accent Highlight Style</span>
                          <select
                            value={design.headlineBox}
                            onChange={(e) =>
                              update({ headlineBox: e.target.value as HeadlineBoxStyle })
                            }
                            className="min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                          >
                            <option value="none">No highlight box</option>
                            <option value="banner">Clean solid banner</option>
                            <option value="tilted">Tilted creator tag</option>
                          </select>
                        </label>

                        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-[#070E1D]/60">
                          <div className="flex items-center justify-between">
                            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                              <input
                                type="checkbox"
                                checked={design.strokeEnabled}
                                onChange={(e) => update({ strokeEnabled: e.target.checked })}
                                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                              />
                              Text Outline / Stroke
                            </label>
                            <input
                              type="color"
                              aria-label="Text outline color"
                              value={design.strokeColor}
                              onChange={(e) => update({ strokeColor: e.target.value })}
                              className="h-6 w-8 cursor-pointer rounded border border-slate-300 bg-white p-0.5 dark:border-slate-700"
                            />
                          </div>
                          {design.strokeEnabled && (
                            <input
                              type="range"
                              min="2"
                              max="20"
                              value={design.strokeWidth}
                              onChange={(e) => update({ strokeWidth: Number(e.target.value) })}
                              aria-label="Text outline thickness"
                              className="w-full"
                            />
                          )}
                        </div>
                      </>
                    )}

                    {/* TAB 3: Background & Photo Adjustments */}
                    {activeTab === 'background' && (
                      <>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => update({ bgType: 'gradient' })}
                            className={`h-9 rounded-lg border text-xs font-semibold transition-colors ${
                              design.bgType === 'gradient'
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                            }`}
                          >
                            Gradient
                          </button>
                          <button
                            type="button"
                            onClick={() => update({ bgType: 'solid' })}
                            className={`h-9 rounded-lg border text-xs font-semibold transition-colors ${
                              design.bgType === 'solid'
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                            }`}
                          >
                            Solid Color
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Start Color
                            <input
                              type="color"
                              value={design.background}
                              onChange={(e) => update({ background: e.target.value })}
                              className="h-9 w-full cursor-pointer rounded border border-slate-300 bg-white p-0.5 dark:border-slate-700"
                            />
                          </label>
                          {design.bgType === 'gradient' && (
                            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                              End Color
                              <input
                                type="color"
                                value={design.backgroundEnd}
                                onChange={(e) => update({ backgroundEnd: e.target.value })}
                                className="h-9 w-full cursor-pointer rounded border border-slate-300 bg-white p-0.5 dark:border-slate-700"
                              />
                            </label>
                          )}
                        </div>

                        {design.bgType === 'gradient' && (
                          <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                            <span className="flex justify-between">
                              <span>Gradient Angle</span>
                              <span className="font-mono tabular-nums">{design.gradientAngle}°</span>
                            </span>
                            <input
                              type="range"
                              min="0"
                              max="360"
                              value={design.gradientAngle}
                              onChange={(e) => update({ gradientAngle: Number(e.target.value) })}
                              className="w-full"
                            />
                          </label>
                        )}

                        <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                          <span>Backdrop Graphic Overlay</span>
                          <select
                            value={design.pattern}
                            onChange={(e) => update({ pattern: e.target.value as PatternOverlay })}
                            className="min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                          >
                            <option value="none">Clean (none)</option>
                            <option value="spotlight">Studio spotlight glow</option>
                            <option value="grid">Tech grid + glow</option>
                            <option value="stripes">Diagonal kinetic stripes</option>
                            <option value="split">Angled split panel</option>
                          </select>
                        </label>

                        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={design.showFrame}
                            onChange={(e) => update({ showFrame: e.target.checked })}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                          />
                          Show subtle studio border frame
                        </label>

                        {files.length > 0 && (
                          <div className="space-y-3 border-t border-slate-200 pt-3 dark:border-slate-800">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              Background Photo Controls
                            </p>
                            <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                              <span className="flex justify-between">
                                <span>Dark Scrim</span>
                                <span className="font-mono tabular-nums">{design.overlayOpacity}%</span>
                              </span>
                              <input
                                type="range"
                                min="0"
                                max="85"
                                value={design.overlayOpacity}
                                onChange={(e) => update({ overlayOpacity: Number(e.target.value) })}
                                className="w-full"
                              />
                            </label>
                            <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                              <span className="flex justify-between">
                                <span>Photo Zoom</span>
                                <span className="font-mono tabular-nums">{design.photoZoom}%</span>
                              </span>
                              <input
                                type="range"
                                min="100"
                                max="180"
                                value={design.photoZoom}
                                onChange={(e) => update({ photoZoom: Number(e.target.value) })}
                                className="w-full"
                              />
                            </label>
                            <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                              <span className="flex justify-between">
                                <span>Blur</span>
                                <span className="font-mono tabular-nums">{design.photoBlur}px</span>
                              </span>
                              <input
                                type="range"
                                min="0"
                                max="16"
                                value={design.photoBlur}
                                onChange={(e) => update({ photoBlur: Number(e.target.value) })}
                                className="w-full"
                              />
                            </label>
                            <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                              <span className="flex justify-between">
                                <span>Brightness</span>
                                <span className="font-mono tabular-nums">{design.photoBrightness}%</span>
                              </span>
                              <input
                                type="range"
                                min="50"
                                max="150"
                                value={design.photoBrightness}
                                onChange={(e) => update({ photoBrightness: Number(e.target.value) })}
                                className="w-full"
                              />
                            </label>
                          </div>
                        )}
                      </>
                    )}

                    {/* TAB 4: Foreground Subject / Cutout Layer */}
                    {activeTab === 'layers' && (
                      <div className="space-y-4">
                        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                          Upload a transparent PNG cutout (person, product, or logo) to place on
                          top of your thumbnail background, then drag it anywhere on the canvas.
                        </p>
                        <label className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-blue-300 bg-blue-50/50 px-3 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-50 dark:border-blue-800 dark:bg-blue-950/30 dark:text-sky-300">
                          <ImagePlus className="h-4 w-4" aria-hidden="true" />
                          {cutoutFile ? `Loaded: ${cutoutFile.name}` : 'Upload Subject / Cutout PNG'}
                          <input
                            className="sr-only"
                            type="file"
                            accept="image/*"
                            onChange={handleCutoutUpload}
                          />
                        </label>

                        {cutoutFile && (
                          <>
                            <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                              <span className="flex justify-between">
                                <span>Subject Scale</span>
                                <span className="font-mono tabular-nums">{design.cutoutScale}%</span>
                              </span>
                              <input
                                type="range"
                                min="25"
                                max="135"
                                value={design.cutoutScale}
                                onChange={(e) => update({ cutoutScale: Number(e.target.value) })}
                                className="w-full"
                              />
                            </label>

                            <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                              <span>Subject Edge Glow</span>
                              <select
                                value={design.cutoutGlow}
                                onChange={(e) => update({ cutoutGlow: e.target.value as CutoutGlow })}
                                className="min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                              >
                                <option value="white">White creator glow</option>
                                <option value="accent">Accent color glow</option>
                                <option value="none">Soft drop shadow</option>
                              </select>
                            </label>

                            <button
                              type="button"
                              onClick={() => setCutoutFile(null)}
                              className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Remove subject layer
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      }
    />
  );
}
