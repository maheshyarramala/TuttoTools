import type { ComponentType, LazyExoticComponent } from 'react';
import type { ToolEngineSpec } from './engine';

export type ToolCategoryId =
  | 'pdf'
  | 'image'
  | 'developer'
  | 'data'
  | 'business'
  | 'calculators'
  | 'text'
  | 'design'
  | 'qr'
  | 'media'
  | 'social'
  | 'security'
  | 'productivity'
  | 'education';

export type ToolStatus = 'available' | 'partial' | 'coming-soon';

export type ProcessingMode = 'browser-local' | 'hybrid';

export type ToolIconName =
  | 'FileText'
  | 'FileStack'
  | 'Scissors'
  | 'Minimize2'
  | 'RotateCw'
  | 'ArrowUpDown'
  | 'FileOutput'
  | 'Hash'
  | 'Stamp'
  | 'PenTool'
  | 'FileImage'
  | 'Lock'
  | 'FileSearch'
  | 'Image'
  | 'Maximize2'
  | 'Crop'
  | 'RefreshCw'
  | 'Sliders'
  | 'Pipette'
  | 'Eraser'
  | 'Info'
  | 'Code2'
  | 'Braces'
  | 'CheckCircle2'
  | 'FileCode'
  | 'Palette'
  | 'Terminal'
  | 'Database'
  | 'Regex'
  | 'Binary'
  | 'Link2'
  | 'KeyRound'
  | 'Fingerprint'
  | 'ShieldCheck'
  | 'Clock'
  | 'BookOpen'
  | 'Table'
  | 'Edit3'
  | 'ArrowLeftRight'
  | 'FileSpreadsheet'
  | 'CopyMinus'
  | 'Sparkles'
  | 'BarChart3'
  | 'Briefcase'
  | 'Receipt'
  | 'FileCheck'
  | 'Calculator'
  | 'Percent'
  | 'TrendingUp'
  | 'Wallet'
  | 'LineChart'
  | 'Landmark'
  | 'Tag'
  | 'Calendar'
  | 'CalendarDays'
  | 'Type'
  | 'AlignLeft'
  | 'CaseSensitive'
  | 'GitCompare'
  | 'RemoveFormatting'
  | 'ListFilter'
  | 'ArrowDownAZ'
  | 'Replace'
  | 'TextQuote'
  | 'Link'
  | 'SwatchBook'
  | 'Blend'
  | 'Layers'
  | 'Square'
  | 'MousePointerClick'
  | 'Contrast'
  | 'QrCode'
  | 'ScanLine'
  | 'Wifi'
  | 'Contact'
  | 'Barcode'
  | 'Music'
  | 'AudioWaveform'
  | 'Film'
  | 'Clapperboard'
  | 'Video'
  | 'Share2'
  | 'Download'
  | 'Shield'
  | 'Key'
  | 'FileDigit'
  | 'Dices'
  | 'Ruler'
  | 'Coins'
  | 'Timer'
  | 'Hourglass'
  | 'Globe'
  | 'CheckSquare'
  | 'FolderEdit'
  | 'Monitor'
  | 'Archive'
  | 'GraduationCap'
  | 'Award'
  | 'Target'
  | 'UserCheck'
  | 'StickyNote'
  | 'ClipboardList'
  | 'Quote'
  | 'BookMarked';

export interface ToolFaq {
  question: string;
  answer: string;
}

export interface ToolSeo {
  title: string;
  description: string;
}

export interface ToolDefinition {
  id: string;
  number: number;
  name: string;
  slug: string;
  category: ToolCategoryId;
  description: string;
  shortDescription: string;
  keywords: string[];
  iconName: ToolIconName;
  status: ToolStatus;
  phase: number;
  popular?: boolean;
  processingMode: ProcessingMode;
  seo: ToolSeo;
  instructions: string[];
  faqs: ToolFaq[];
  privacyNote: string;
  limitationsNote?: string;
  engine?: ToolEngineSpec;
  component?: LazyExoticComponent<ComponentType<{ tool: ToolDefinition }>>;
}

export interface ToolWorkspaceProps {
  tool: ToolDefinition;
}

export interface CategoryDefinition {
  id: ToolCategoryId;
  name: string;
  shortName: string;
  slug: string;
  route: string;
  description: string;
  iconName: ToolIconName;
  accentClass: string;
  plannedPhase: string;
  seo: ToolSeo;
}

export type ThemePreference = 'light' | 'dark' | 'system';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'info' | 'success' | 'error';
}
