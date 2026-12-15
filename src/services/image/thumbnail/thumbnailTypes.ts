export const THUMBNAIL_WIDTH = 1280;
export const THUMBNAIL_HEIGHT = 720;

export type ThumbnailCategoryId =
  | 'tech-ai'
  | 'gadgets-reviews'
  | 'business-finance'
  | 'motivation-success'
  | 'travel-tourism'
  | 'food-cooking'
  | 'education-tutorials'
  | 'gaming'
  | 'hindu-devotional'
  | 'fitness-lifestyle'
  | 'news-current-affairs'
  | 'entertainment-cinema';

export type ThumbnailFontId =
  | 'impact-sans'
  | 'modern-grotesk'
  | 'editorial-serif'
  | 'telugu-sans'
  | 'hindi-sans'
  | 'mono-tech';

export interface ThumbnailFontOption {
  id: ThumbnailFontId;
  label: string;
  cssFamily: string;
}

export const THUMBNAIL_FONT_OPTIONS: ThumbnailFontOption[] = [
  {
    id: 'impact-sans',
    label: 'Bold Display',
    cssFamily: '"Inter", "Plus Jakarta Sans", "Arial Black", system-ui, sans-serif',
  },
  {
    id: 'modern-grotesk',
    label: 'Modern Sans',
    cssFamily: '"Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif',
  },
  {
    id: 'editorial-serif',
    label: 'Editorial Serif',
    cssFamily: 'Georgia, "Times New Roman", serif',
  },
  {
    id: 'telugu-sans',
    label: 'Telugu / Indic',
    cssFamily: '"Noto Sans Telugu", "Kohinoor Telugu", "Inter", sans-serif',
  },
  {
    id: 'hindi-sans',
    label: 'Hindi / Devanagari',
    cssFamily: '"Noto Sans Devanagari", "Kohinoor Devanagari", "Inter", sans-serif',
  },
  {
    id: 'mono-tech',
    label: 'Tech Mono',
    cssFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
  },
];

export type BackgroundMode = 'image' | 'gradient' | 'solid';
export type ScrimDirection = 'left' | 'right' | 'bottom' | 'full' | 'none';

export interface BackgroundLayerConfig {
  name: string;
  visible: boolean;
  locked: boolean;
  mode: BackgroundMode;
  imageUrl: string | null;
  imageName: string;
  solidColor: string;
  gradientStart: string;
  gradientEnd: string;
  gradientAngle: number;
  brightness: number; // 40..180
  contrast: number; // 50..180
  blur: number; // 0..20
  zoom: number; // 100..250
  panX: number; // -50..50
  panY: number; // -50..50
  scrimColor: string;
  scrimOpacity: number; // 0..0.85
  scrimDirection: ScrimDirection;
}

export interface BaseThumbnailLayer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  opacity: number; // 0.1..1
  x: number; // center X on 1280 canvas
  y: number; // center Y on 720 canvas
  width: number;
  height: number;
  rotation: number; // degrees -180..180
}

export interface SubjectLayer extends BaseThumbnailLayer {
  type: 'subject';
  imageUrl: string;
  originalImageUrl?: string;
  hasRemovedBg?: boolean;
  flipX: boolean;
  glowEnabled: boolean;
  glowColor: string;
  glowBlur: number;
  shadowEnabled: boolean;
  isObjectUrl?: boolean;
}

export interface TextLayer extends BaseThumbnailLayer {
  type: 'text';
  text: string;
  fontFamily: ThumbnailFontId;
  fontWeight: 500 | 700 | 800 | 900;
  fontSize: number;
  color: string;
  align: 'left' | 'center' | 'right';
  strokeColor: string;
  strokeWidth: number;
  shadowEnabled: boolean;
  shadowColor: string;
  shadowBlur: number;
  backgroundColor: string | null;
  backgroundPadding: number;
  lineHeight: number;
  letterSpacing: number;
  uppercase: boolean;
}

export interface BadgeLayer extends BaseThumbnailLayer {
  type: 'badge';
  text: string;
  backgroundColor: string;
  textColor: string;
  borderColor: string | null;
  fontSize: number;
  borderRadius: number;
  fontWeight: 700 | 800 | 900;
}

export type ShapeKind =
  | 'rectangle'
  | 'rounded-rect'
  | 'circle'
  | 'arrow'
  | 'star'
  | 'line';

export interface ShapeLayer extends BaseThumbnailLayer {
  type: 'shape';
  shape: ShapeKind;
  fillColor: string;
  strokeColor: string;
  strokeWidth: number;
  borderRadius: number;
}

export type ThumbnailLayer = SubjectLayer | TextLayer | BadgeLayer | ShapeLayer;

export type SelectedLayerTarget = 'background' | string | null;

export interface ThumbnailDocument {
  templateId: string;
  background: BackgroundLayerConfig;
  layers: ThumbnailLayer[];
}

export interface ThumbnailTemplateMeta {
  id: string;
  categoryId: ThumbnailCategoryId;
  categoryLabel: string;
  name: string;
  description: string;
  backgroundAssetUrl: string;
  subjectAssetUrl: string;
  accentColor: string;
  createDocument: () => ThumbnailDocument;
}

export interface ThumbnailStyleMood {
  id: string;
  name: string;
  headlineColor: string;
  subtitleColor: string;
  badgeBg: string;
  badgeText: string;
  scrimColor: string;
  glowColor: string;
  accentColor: string;
}

export type ExportFormat = 'image/png' | 'image/jpeg' | 'image/webp';

export type TransformHandle = 'nw' | 'ne' | 'se' | 'sw' | 'rotate';

export function getFontCssFamily(fontId: ThumbnailFontId): string {
  return (
    THUMBNAIL_FONT_OPTIONS.find((font) => font.id === fontId)?.cssFamily ??
    THUMBNAIL_FONT_OPTIONS[0].cssFamily
  );
}

export function cloneThumbnailDocument(doc: ThumbnailDocument): ThumbnailDocument {
  return {
    templateId: doc.templateId,
    background: { ...doc.background },
    layers: doc.layers.map((layer) => ({ ...layer })),
  };
}
