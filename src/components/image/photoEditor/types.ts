import type { ImageFilterConfig } from '../../../services/image/imageFilters';
import type {
  PhotoBorderConfig,
  PhotoDropShadowConfig,
} from '../../../services/image/photoEditorService';
import type { LayerMaskConfig } from '../../../services/image/photoMaskService';

export type StudioViewMode = 'editor' | 'batch';

export type EditorToolMode =
  | 'select'
  | 'pan'
  | 'crop'
  | 'brush'
  | 'mask-erase'
  | 'mask-restore'
  | 'text'
  | 'shape';

export type InspectorTab = 'layers' | 'adjust' | 'effects' | 'mask' | 'transform';

export type ShapeKind = 'rect' | 'rounded' | 'circle' | 'triangle' | 'ellipse' | 'line';

export type TextAlignmentValue = 'left' | 'center' | 'right';

export type BlendModeValue =
  | 'source-over'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'soft-light'
  | 'hard-light'
  | 'difference';

export const BLEND_MODES: ReadonlyArray<{ value: BlendModeValue; label: string }> = [
  { value: 'source-over', label: 'Normal' },
  { value: 'multiply', label: 'Multiply' },
  { value: 'screen', label: 'Screen' },
  { value: 'overlay', label: 'Overlay' },
  { value: 'darken', label: 'Darken' },
  { value: 'lighten', label: 'Lighten' },
  { value: 'soft-light', label: 'Soft Light' },
  { value: 'hard-light', label: 'Hard Light' },
  { value: 'difference', label: 'Difference' },
];

export const FONT_FAMILIES = [
  'Arial',
  'Georgia',
  'Helvetica',
  'Impact',
  'Courier New',
  'Trebuchet MS',
  'Verdana',
] as const;

export type CropAspectPresetId =
  | 'free'
  | '1:1'
  | '4:5'
  | '16:9'
  | '9:16'
  | '4:3'
  | '3:2'
  | 'custom';

export interface CropAspectPreset {
  id: CropAspectPresetId;
  label: string;
  ratio: number | null;
}

export const CROP_ASPECT_PRESETS: readonly CropAspectPreset[] = [
  { id: 'free', label: 'Free', ratio: null },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '4:5', label: '4:5', ratio: 4 / 5 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '9:16', label: '9:16', ratio: 9 / 16 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '3:2', label: '3:2', ratio: 3 / 2 },
  { id: 'custom', label: 'Custom', ratio: null },
];

export interface LayerMetaRecord {
  layerId: string;
  customName?: string;
  locked?: boolean;
  layerKind?: 'standard' | 'adjustment';
  clipShape?: 'none' | 'circle' | 'rounded';
  filters?: ImageFilterConfig;
  mask?: LayerMaskConfig;
  border?: PhotoBorderConfig;
  dropShadow?: PhotoDropShadowConfig;
}

export interface LayerSummary {
  id: string;
  index: number;
  label: string;
  type: string;
  layerKind: 'standard' | 'adjustment';
  isGroup: boolean;
  isImage: boolean;
  visible: boolean;
  locked: boolean;
  opacity: number;
  blendMode: BlendModeValue;
  hasMask: boolean;
  maskEnabled: boolean;
  active: boolean;
  multiSelected: boolean;
  thumbnailUrl?: string;
}

export interface CropSelectionBox {
  x: number;
  y: number;
  width: number;
  height: number;
}
