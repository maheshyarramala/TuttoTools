import { useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  FlipHorizontal2,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Plus,
  Scissors,
  Sparkles,
  Trash2,
  Type,
  Upload,
  UserRound,
  X,
  RotateCcw,
} from 'lucide-react';
import {
  THUMBNAIL_CATEGORIES,
  THUMBNAIL_STYLE_MOODS,
  THUMBNAIL_TEMPLATES,
} from '../../../services/image/thumbnail/thumbnailTemplates';
import {
  THUMBNAIL_FONT_OPTIONS,
  type BackgroundLayerConfig,
  type BackgroundMode,
  type BadgeLayer,
  type ScrimDirection,
  type SelectedLayerTarget,
  type ShapeKind,
  type ShapeLayer,
  type SubjectLayer,
  type TextLayer,
  type ThumbnailCategoryId,
  type ThumbnailDocument,
  type ThumbnailFontId,
  type ThumbnailLayer,
  type ThumbnailStyleMood,
} from '../../../services/image/thumbnail/thumbnailTypes';
import ThumbnailLayerPanel from './ThumbnailLayerPanel';

export type StudioInspectorTab = 'templates' | 'background' | 'subject' | 'text' | 'layers';

export interface BgRemovalState {
  running: boolean;
  progress: number;
  message: string;
  error: string | null;
}

interface ThumbnailInspectorPanelsProps {
  activeTab: StudioInspectorTab;
  onChangeTab: (tab: StudioInspectorTab) => void;
  doc: ThumbnailDocument;
  selectedTarget: SelectedLayerTarget;
  bgRemovalState: BgRemovalState;
  onSelectTarget: (target: SelectedLayerTarget) => void;
  onLoadTemplate: (templateId: string) => void;
  onApplyStyleMood: (mood: ThumbnailStyleMood) => void;
  onUpdateBackground: (patch: Partial<BackgroundLayerConfig>, commit?: boolean) => void;
  onUploadBackgroundFile: (file: File) => void;
  onRemoveBackgroundImage: () => void;
  onUploadSubjectFile: (file: File, options: { mode: 'replace' | 'add'; autoRemoveBg: boolean }) => void;
  onRunAutoBgRemovalOnSelected: (engine: 'neural' | 'smart-edge') => void;
  onCancelBgRemoval: () => void;
  onRestoreOriginalSubject: (layerId: string) => void;
  onUpdateLayer: (layerId: string, patch: Partial<ThumbnailLayer>, commit?: boolean) => void;
  onRenameLayer: (layerId: string, name: string) => void;
  onMoveLayer: (layerId: string, direction: 'up' | 'down') => void;
  onToggleLayerVisible: (layerId: string) => void;
  onToggleLayerLock: (layerId: string) => void;
  onDuplicateLayer: (layerId: string) => void;
  onDeleteLayer: (layerId: string) => void;
  onToggleBackgroundVisible: () => void;
  onToggleBackgroundLock: () => void;
  onAddText: () => void;
  onAddBadge: () => void;
  onAddShape: (kind: ShapeKind) => void;
}

const SHAPE_OPTIONS: Array<{ kind: ShapeKind; label: string }> = [
  { kind: 'arrow', label: 'Arrow' },
  { kind: 'circle', label: 'Circle' },
  { kind: 'rectangle', label: 'Rectangle' },
  { kind: 'rounded-rect', label: 'Card' },
  { kind: 'star', label: 'Star' },
  { kind: 'line', label: 'Line' },
];

export default function ThumbnailInspectorPanels({
  activeTab,
  onChangeTab,
  doc,
  selectedTarget,
  bgRemovalState,
  onSelectTarget,
  onLoadTemplate,
  onApplyStyleMood,
  onUpdateBackground,
  onUploadBackgroundFile,
  onRemoveBackgroundImage,
  onUploadSubjectFile,
  onRunAutoBgRemovalOnSelected,
  onCancelBgRemoval,
  onRestoreOriginalSubject,
  onUpdateLayer,
  onRenameLayer,
  onMoveLayer,
  onToggleLayerVisible,
  onToggleLayerLock,
  onDuplicateLayer,
  onDeleteLayer,
  onToggleBackgroundVisible,
  onToggleBackgroundLock,
  onAddText,
  onAddBadge,
  onAddShape,
}: ThumbnailInspectorPanelsProps) {
  const [categoryFilter, setCategoryFilter] = useState<ThumbnailCategoryId | 'all'>('all');

  const selectedLayer =
    selectedTarget && selectedTarget !== 'background'
      ? doc.layers.find((layer) => layer.id === selectedTarget) ?? null
      : null;

  const subjectLayers = doc.layers.filter((l): l is SubjectLayer => l.type === 'subject');
  const activeSubject: SubjectLayer | null =
    selectedLayer?.type === 'subject' ? selectedLayer : subjectLayers[subjectLayers.length - 1] ?? null;

  const textAndDesignLayers = doc.layers.filter((l) => l.type !== 'subject');
  const activeDesignLayer: TextLayer | BadgeLayer | ShapeLayer | null =
    selectedLayer && selectedLayer.type !== 'subject'
      ? selectedLayer
      : (textAndDesignLayers.find((l) => l.type === 'text') as TextLayer | undefined) ??
        textAndDesignLayers[0] ??
        null;

  const filteredTemplates =
    categoryFilter === 'all'
      ? THUMBNAIL_TEMPLATES
      : THUMBNAIL_TEMPLATES.filter((tpl) => tpl.categoryId === categoryFilter);

  const tabs: Array<{ id: StudioInspectorTab; label: string; icon: typeof LayoutTemplate }> = [
    { id: 'templates', label: 'Templates', icon: LayoutTemplate },
    { id: 'background', label: 'Background', icon: ImageIcon },
    { id: 'subject', label: 'Subject', icon: UserRound },
    { id: 'text', label: 'Text & Shapes', icon: Type },
    { id: 'layers', label: 'Layers', icon: Layers },
  ];

  const handleFilePick = (
    e: React.ChangeEvent<HTMLInputElement>,
    cb: (file: File) => void,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) cb(file);
  };

  return (
    <div className="flex flex-col rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      {/* Inspector Tab Bar */}
      <div
        role="tablist"
        aria-label="Thumbnail studio inspector panels"
        className="grid grid-cols-5 border-b border-slate-200 bg-slate-50/80 p-1 dark:border-slate-800 dark:bg-slate-950/60"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={isActive}
              onClick={() => onChangeTab(tab.id)}
              className={`flex min-h-10 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 text-[11px] font-semibold transition sm:text-xs ${
                isActive
                  ? 'bg-white text-sky-700 shadow-xs dark:bg-slate-800 dark:text-sky-300'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Inspector Panel Body */}
      <div className="max-h-[680px] space-y-4 overflow-y-auto p-4">
        {/* 1. TEMPLATES TAB */}
        {activeTab === 'templates' && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Photographic Templates
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {filteredTemplates.length} editable
                </span>
              </div>

              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Category Filter
                <select
                  aria-label="Filter templates by category"
                  value={categoryFilter}
                  onChange={(e) =>
                    setCategoryFilter(e.target.value as ThumbnailCategoryId | 'all')
                  }
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="all">All 12 Categories ({THUMBNAIL_TEMPLATES.length})</option>
                  {THUMBNAIL_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* 12 Live Dual-Layer Photographic Template Cards */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {filteredTemplates.map((tpl) => {
                const isSelected = doc.templateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onLoadTemplate(tpl.id)}
                    className={`group overflow-hidden rounded-xl border text-left transition ${
                      isSelected
                        ? 'border-sky-500 ring-2 ring-sky-500/25 dark:border-sky-400'
                        : 'border-slate-200 hover:border-slate-400 dark:border-slate-800 dark:hover:border-slate-600'
                    }`}
                  >
                    {/* Live separate-layer thumbnail preview: background image + separate transparent subject PNG */}
                    <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
                      <img
                        src={tpl.backgroundAssetUrl}
                        alt={`${tpl.name} photographic background`}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                      <div
                        className="absolute inset-0"
                        style={{
                          background:
                            'linear-gradient(90deg, rgba(2,6,23,0.72) 0%, rgba(2,6,23,0.28) 58%, rgba(2,6,23,0.05) 100%)',
                        }}
                      />
                      <img
                        src={tpl.subjectAssetUrl}
                        alt={`${tpl.name} foreground cutout`}
                        loading="lazy"
                        className="pointer-events-none absolute right-1 bottom-0 h-[88%] w-auto max-w-[52%] object-contain drop-shadow-md"
                      />
                      <div className="pointer-events-none absolute inset-y-2 left-2.5 flex max-w-[56%] flex-col justify-center">
                        <span
                          className="mb-1 inline-block w-fit rounded px-1.5 py-0.5 text-[8px] font-black tracking-wide text-slate-950 uppercase"
                          style={{ backgroundColor: tpl.accentColor }}
                        >
                          {tpl.categoryLabel.split(' ')[0]}
                        </span>
                        <span className="line-clamp-2 text-[11px] leading-tight font-black text-white drop-shadow">
                          {tpl.name}
                        </span>
                      </div>
                    </div>
                    <div className="bg-white px-2.5 py-2 dark:bg-slate-900">
                      <p className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                        {tpl.name}
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {tpl.categoryLabel} · Separate BG + Cutout
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Optional Quick Color Mood Re-theming */}
            <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
              <p className="mb-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                Quick Color Mood (keeps your photos & layout)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {THUMBNAIL_STYLE_MOODS.map((mood) => (
                  <button
                    key={mood.id}
                    type="button"
                    onClick={() => onApplyStyleMood(mood)}
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:border-sky-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-sm"
                      style={{ backgroundColor: mood.accentColor }}
                    />
                    {mood.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 2. BACKGROUND TAB */}
        {activeTab === 'background' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Background Layer
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {doc.background.mode === 'image' ? 'Photo' : doc.background.mode}
              </span>
            </div>

            {/* Mode Switcher */}
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'image', label: 'Photo' },
                  { id: 'gradient', label: 'Gradient' },
                  { id: 'solid', label: 'Solid Color' },
                ] as Array<{ id: BackgroundMode; label: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onUpdateBackground({ mode: m.id }, true)}
                  className={`min-h-9 rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${
                    doc.background.mode === m.id
                      ? 'border-sky-500 bg-sky-50 text-sky-700 dark:border-sky-400 dark:bg-sky-950/40 dark:text-sky-300'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Upload / Remove Background Photo */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-sky-500 bg-sky-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-sky-700">
                <Upload className="h-3.5 w-3.5" />
                <span>Upload / Replace BG</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  aria-label="Upload background photo"
                  className="sr-only"
                  onChange={(e) => handleFilePick(e, onUploadBackgroundFile)}
                />
              </label>
              <button
                type="button"
                onClick={onRemoveBackgroundImage}
                disabled={!doc.background.imageUrl && doc.background.mode !== 'image'}
                className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                <span>Remove BG Image</span>
              </button>
            </div>

            {doc.background.mode === 'solid' && (
              <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:text-slate-200">
                <span>Solid Background Color</span>
                <input
                  type="color"
                  aria-label="Solid background color"
                  value={doc.background.solidColor}
                  onChange={(e) => onUpdateBackground({ solidColor: e.target.value }, true)}
                  className="h-8 w-14 cursor-pointer rounded border border-slate-300 bg-transparent"
                />
              </label>
            )}

            {doc.background.mode === 'gradient' && (
              <div className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Start Color
                    <input
                      type="color"
                      aria-label="Gradient start color"
                      value={doc.background.gradientStart}
                      onChange={(e) => onUpdateBackground({ gradientStart: e.target.value }, true)}
                      className="h-9 w-full cursor-pointer rounded border border-slate-300"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    End Color
                    <input
                      type="color"
                      aria-label="Gradient end color"
                      value={doc.background.gradientEnd}
                      onChange={(e) => onUpdateBackground({ gradientEnd: e.target.value }, true)}
                      className="h-9 w-full cursor-pointer rounded border border-slate-300"
                    />
                  </label>
                </div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Gradient Angle: {doc.background.gradientAngle}°
                  <input
                    type="range"
                    min={0}
                    max={360}
                    value={doc.background.gradientAngle}
                    onChange={(e) =>
                      onUpdateBackground({ gradientAngle: Number(e.target.value) }, false)
                    }
                    onPointerUp={() => onUpdateBackground({}, true)}
                    className="mt-1 w-full accent-sky-600"
                  />
                </label>
              </div>
            )}

            {doc.background.mode === 'image' && (
              <div className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Photo Adjustments & Framing
                </p>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Brightness: {doc.background.brightness}%
                  <input
                    type="range"
                    aria-label="Background brightness"
                    min={40}
                    max={180}
                    value={doc.background.brightness}
                    onChange={(e) =>
                      onUpdateBackground({ brightness: Number(e.target.value) }, false)
                    }
                    onPointerUp={() => onUpdateBackground({}, true)}
                    className="mt-1 w-full accent-sky-600"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Contrast: {doc.background.contrast}%
                  <input
                    type="range"
                    aria-label="Background contrast"
                    min={50}
                    max={180}
                    value={doc.background.contrast}
                    onChange={(e) =>
                      onUpdateBackground({ contrast: Number(e.target.value) }, false)
                    }
                    onPointerUp={() => onUpdateBackground({}, true)}
                    className="mt-1 w-full accent-sky-600"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Background Blur: {doc.background.blur}px
                  <input
                    type="range"
                    aria-label="Background blur"
                    min={0}
                    max={20}
                    value={doc.background.blur}
                    onChange={(e) => onUpdateBackground({ blur: Number(e.target.value) }, false)}
                    onPointerUp={() => onUpdateBackground({}, true)}
                    className="mt-1 w-full accent-sky-600"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Crop / Zoom: {doc.background.zoom}%
                  <input
                    type="range"
                    aria-label="Background zoom"
                    min={100}
                    max={250}
                    value={doc.background.zoom}
                    onChange={(e) => onUpdateBackground({ zoom: Number(e.target.value) }, false)}
                    onPointerUp={() => onUpdateBackground({}, true)}
                    className="mt-1 w-full accent-sky-600"
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Pan X: {doc.background.panX}
                    <input
                      type="range"
                      aria-label="Background pan horizontal"
                      min={-50}
                      max={50}
                      value={doc.background.panX}
                      onChange={(e) => onUpdateBackground({ panX: Number(e.target.value) }, false)}
                      onPointerUp={() => onUpdateBackground({}, true)}
                      className="mt-1 w-full accent-sky-600"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Pan Y: {doc.background.panY}
                    <input
                      type="range"
                      aria-label="Background pan vertical"
                      min={-50}
                      max={50}
                      value={doc.background.panY}
                      onChange={(e) => onUpdateBackground({ panY: Number(e.target.value) }, false)}
                      onPointerUp={() => onUpdateBackground({}, true)}
                      className="mt-1 w-full accent-sky-600"
                    />
                  </label>
                </div>
              </div>
            )}

            {/* Readability Scrim */}
            <div className="space-y-2.5 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Text Readability Scrim
                </span>
                <input
                  type="color"
                  aria-label="Scrim color"
                  value={doc.background.scrimColor}
                  onChange={(e) => onUpdateBackground({ scrimColor: e.target.value }, true)}
                  className="h-6 w-10 cursor-pointer rounded border border-slate-300"
                />
              </div>
              <div className="grid grid-cols-5 gap-1">
                {(['left', 'right', 'bottom', 'full', 'none'] as ScrimDirection[]).map((dir) => (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => onUpdateBackground({ scrimDirection: dir }, true)}
                    className={`min-h-8 rounded-md border text-[11px] font-semibold capitalize ${
                      doc.background.scrimDirection === dir
                        ? 'border-sky-500 bg-sky-50 text-sky-700 dark:border-sky-400 dark:bg-sky-950/40 dark:text-sky-300'
                        : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {dir}
                  </button>
                ))}
              </div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Scrim Strength: {Math.round(doc.background.scrimOpacity * 100)}%
                <input
                  type="range"
                  aria-label="Scrim opacity"
                  min={0}
                  max={85}
                  value={Math.round(doc.background.scrimOpacity * 100)}
                  onChange={(e) =>
                    onUpdateBackground({ scrimOpacity: Number(e.target.value) / 100 }, false)
                  }
                  onPointerUp={() => onUpdateBackground({}, true)}
                  className="mt-1 w-full accent-sky-600"
                />
              </label>
            </div>
          </div>
        )}

        {/* 3. SUBJECT & AUTOMATIC BACKGROUND REMOVAL TAB */}
        {activeTab === 'subject' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Foreground Subject & Auto Cutout
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {subjectLayers.length} layer{subjectLayers.length === 1 ? '' : 's'}
              </span>
            </div>

            {/* Subject Layer Picker when multiple subjects/objects exist */}
            {subjectLayers.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {subjectLayers.map((subj) => (
                  <button
                    key={subj.id}
                    type="button"
                    onClick={() => onSelectTarget(subj.id)}
                    className={`min-h-8 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                      activeSubject?.id === subj.id
                        ? 'border-sky-500 bg-sky-50 text-sky-700 dark:border-sky-400 dark:bg-sky-950/40 dark:text-sky-300'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {subj.name}
                  </button>
                ))}
              </div>
            )}

            {/* Upload Workflows: Replace, Add, or Upload + Auto-Cutout */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                Upload Person, Product, or Cutout (JPG, PNG, WebP)
              </p>
              <label className="flex min-h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-sky-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-sky-700">
                <Scissors className="h-4 w-4" />
                <span>Upload Photo &amp; Auto-Remove Background</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  aria-label="Upload subject photo and automatically remove background"
                  className="sr-only"
                  onChange={(e) =>
                    handleFilePick(e, (file) =>
                      onUploadSubjectFile(file, {
                        mode: activeSubject ? 'replace' : 'add',
                        autoRemoveBg: true,
                      }),
                    )
                  }
                />
              </label>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Replace Subject</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    aria-label="Replace selected subject photo"
                    className="sr-only"
                    onChange={(e) =>
                      handleFilePick(e, (file) =>
                        onUploadSubjectFile(file, { mode: 'replace', autoRemoveBg: false }),
                      )
                    }
                  />
                </label>
                <label className="inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Object / Person</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    aria-label="Add additional subject or object layer"
                    className="sr-only"
                    onChange={(e) =>
                      handleFilePick(e, (file) =>
                        onUploadSubjectFile(file, { mode: 'add', autoRemoveBg: false }),
                      )
                    }
                  />
                </label>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                100% local in-browser background removal. Your photos never leave your device.
              </p>
            </div>

            {/* Active Background Removal Progress / Cancel / Error */}
            {bgRemovalState.running && (
              <div
                role="status"
                aria-live="polite"
                className="space-y-2 rounded-xl border border-sky-300 bg-sky-50 p-3 dark:border-sky-800 dark:bg-sky-950/40"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-sky-900 dark:text-sky-200">
                    {bgRemovalState.message || 'Removing background locally…'}
                  </span>
                  <span className="text-xs font-bold text-sky-700 dark:text-sky-300">
                    {Math.round(bgRemovalState.progress)}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-sky-200 dark:bg-sky-900">
                  <div
                    className="h-full bg-sky-600 transition-all duration-200 dark:bg-sky-400"
                    style={{ width: `${Math.max(4, Math.min(100, bgRemovalState.progress))}%` }}
                  />
                </div>
                <button
                  type="button"
                  onClick={onCancelBgRemoval}
                  className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-sky-400 bg-white px-2.5 py-1 text-xs font-semibold text-sky-800 hover:bg-sky-100 dark:border-sky-700 dark:bg-slate-900 dark:text-sky-200"
                >
                  <X className="h-3.5 w-3.5" /> Cancel Cutout
                </button>
              </div>
            )}

            {bgRemovalState.error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
              >
                <p className="font-semibold">Background removal could not finish</p>
                <p className="mt-1 leading-relaxed">{bgRemovalState.error}</p>
              </div>
            )}

            {/* Selected Subject Editing Controls */}
            {activeSubject ? (
              <div className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {activeSubject.name}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={bgRemovalState.running}
                      onClick={() => onRunAutoBgRemovalOnSelected('neural')}
                      className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                    >
                      <Sparkles className="h-3.5 w-3.5" /> Remove BG (AI)
                    </button>
                    <button
                      type="button"
                      disabled={bgRemovalState.running}
                      onClick={() => onRunAutoBgRemovalOnSelected('smart-edge')}
                      title="Instant offline backdrop removal for solid studio backgrounds"
                      className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      Smart Edge
                    </button>
                  </div>
                </div>

                {activeSubject.originalImageUrl &&
                  activeSubject.originalImageUrl !== activeSubject.imageUrl && (
                    <button
                      type="button"
                      onClick={() => onRestoreOriginalSubject(activeSubject.id)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline dark:text-sky-400"
                    >
                      <RotateCcw className="h-3 w-3" /> Restore original un-cut photo
                    </button>
                  )}

                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Width: {Math.round(activeSubject.width)}px
                  <input
                    type="range"
                    aria-label="Subject size"
                    min={80}
                    max={980}
                    value={Math.round(activeSubject.width)}
                    onChange={(e) => {
                      const nextW = Number(e.target.value);
                      const ratio = activeSubject.height / Math.max(1, activeSubject.width);
                      onUpdateLayer(
                        activeSubject.id,
                        { width: nextW, height: Math.round(nextW * ratio) },
                        false,
                      );
                    }}
                    onPointerUp={() => onUpdateLayer(activeSubject.id, {}, true)}
                    className="mt-1 w-full accent-sky-600"
                  />
                </label>

                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Rotation: {Math.round(activeSubject.rotation)}°
                  <input
                    type="range"
                    aria-label="Subject rotation"
                    min={-180}
                    max={180}
                    value={Math.round(activeSubject.rotation)}
                    onChange={(e) =>
                      onUpdateLayer(activeSubject.id, { rotation: Number(e.target.value) }, false)
                    }
                    onPointerUp={() => onUpdateLayer(activeSubject.id, {}, true)}
                    className="mt-1 w-full accent-sky-600"
                  />
                </label>

                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Opacity: {Math.round(activeSubject.opacity * 100)}%
                  <input
                    type="range"
                    aria-label="Subject opacity"
                    min={10}
                    max={100}
                    value={Math.round(activeSubject.opacity * 100)}
                    onChange={(e) =>
                      onUpdateLayer(
                        activeSubject.id,
                        { opacity: Number(e.target.value) / 100 },
                        false,
                      )
                    }
                    onPointerUp={() => onUpdateLayer(activeSubject.id, {}, true)}
                    className="mt-1 w-full accent-sky-600"
                  />
                </label>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateLayer(activeSubject.id, { flipX: !activeSubject.flipX }, true)
                    }
                    className={`inline-flex min-h-8 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                      activeSubject.flipX
                        ? 'border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300'
                        : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <FlipHorizontal2 className="h-3.5 w-3.5" /> Flip
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateLayer(
                        activeSubject.id,
                        { glowEnabled: !activeSubject.glowEnabled },
                        true,
                      )
                    }
                    className={`inline-flex min-h-8 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                      activeSubject.glowEnabled
                        ? 'border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300'
                        : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200'
                    }`}
                  >
                    Rim Glow
                  </button>
                  {activeSubject.glowEnabled && (
                    <input
                      type="color"
                      aria-label="Subject rim glow color"
                      value={activeSubject.glowColor}
                      onChange={(e) =>
                        onUpdateLayer(activeSubject.id, { glowColor: e.target.value }, true)
                      }
                      className="h-8 w-10 cursor-pointer rounded border border-slate-300"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteLayer(activeSubject.id)}
                    disabled={activeSubject.locked}
                    className="ml-auto inline-flex min-h-8 items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-40 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                </div>
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                No subject layer on canvas yet. Upload a portrait or product photo above to add one.
              </p>
            )}
          </div>
        )}

        {/* 4. TEXT, BADGES & SHAPES TAB */}
        {activeTab === 'text' && (
          <div className="space-y-4">
            {/* Quick Add Text / Badge / Shapes */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Text, Badges &amp; Shapes
                </h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onAddText}
                    className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-700"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Text
                  </button>
                  <button
                    type="button"
                    onClick={onAddBadge}
                    className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Plus className="h-3.5 w-3.5" /> Badge
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                {SHAPE_OPTIONS.map((opt) => (
                  <button
                    key={opt.kind}
                    type="button"
                    onClick={() => onAddShape(opt.kind)}
                    className="min-h-8 rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-sky-400 hover:bg-sky-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    + {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Selector of existing Text / Badge / Shape layers */}
            {textAndDesignLayers.length > 0 && (
              <div className="flex flex-wrap gap-1.5 border-t border-slate-200 pt-3 dark:border-slate-800">
                {textAndDesignLayers.map((layer) => (
                  <button
                    key={layer.id}
                    type="button"
                    onClick={() => onSelectTarget(layer.id)}
                    className={`min-h-8 max-w-full truncate rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                      activeDesignLayer?.id === layer.id
                        ? 'border-sky-500 bg-sky-50 text-sky-700 dark:border-sky-400 dark:bg-sky-950/40 dark:text-sky-300'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {layer.name}
                  </button>
                ))}
              </div>
            )}

            {/* TEXT LAYER INSPECTOR */}
            {activeDesignLayer?.type === 'text' && (
              <div className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Text Content (press Enter for new line)
                  <textarea
                    rows={3}
                    aria-label="Edit text content"
                    value={activeDesignLayer.text}
                    onChange={(e) =>
                      onUpdateLayer(activeDesignLayer.id, { text: e.target.value }, true)
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm font-semibold text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Font Family
                    <select
                      aria-label="Text font family"
                      value={activeDesignLayer.fontFamily}
                      onChange={(e) =>
                        onUpdateLayer(
                          activeDesignLayer.id,
                          { fontFamily: e.target.value as ThumbnailFontId },
                          true,
                        )
                      }
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      {THUMBNAIL_FONT_OPTIONS.map((font) => (
                        <option key={font.id} value={font.id}>
                          {font.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Font Weight
                    <select
                      aria-label="Text font weight"
                      value={activeDesignLayer.fontWeight}
                      onChange={(e) =>
                        onUpdateLayer(
                          activeDesignLayer.id,
                          { fontWeight: Number(e.target.value) as TextLayer['fontWeight'] },
                          true,
                        )
                      }
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      <option value={500}>Medium (500)</option>
                      <option value={700}>Bold (700)</option>
                      <option value={800}>Extra Bold (800)</option>
                      <option value={900}>Black (900)</option>
                    </select>
                  </label>
                </div>

                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Font Size: {activeDesignLayer.fontSize}px
                  <input
                    type="range"
                    aria-label="Text font size"
                    min={24}
                    max={170}
                    value={activeDesignLayer.fontSize}
                    onChange={(e) =>
                      onUpdateLayer(
                        activeDesignLayer.id,
                        { fontSize: Number(e.target.value) },
                        false,
                      )
                    }
                    onPointerUp={() => onUpdateLayer(activeDesignLayer.id, {}, true)}
                    className="mt-1 w-full accent-sky-600"
                  />
                </label>

                <div className="grid grid-cols-3 gap-2">
                  <label className="flex flex-col gap-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                    Fill Color
                    <input
                      type="color"
                      aria-label="Text color"
                      value={activeDesignLayer.color}
                      onChange={(e) =>
                        onUpdateLayer(activeDesignLayer.id, { color: e.target.value }, true)
                      }
                      className="h-8 w-full cursor-pointer rounded border border-slate-300"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                    Outline
                    <input
                      type="color"
                      aria-label="Text outline color"
                      value={activeDesignLayer.strokeColor}
                      onChange={(e) =>
                        onUpdateLayer(activeDesignLayer.id, { strokeColor: e.target.value }, true)
                      }
                      className="h-8 w-full cursor-pointer rounded border border-slate-300"
                    />
                  </label>
                  <div className="flex flex-col gap-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                    Align
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'left', icon: AlignLeft },
                          { id: 'center', icon: AlignCenter },
                          { id: 'right', icon: AlignRight },
                        ] as const
                      ).map(({ id, icon: Icon }) => (
                        <button
                          key={id}
                          type="button"
                          aria-label={`Align ${id}`}
                          onClick={() => onUpdateLayer(activeDesignLayer.id, { align: id }, true)}
                          className={`flex h-8 items-center justify-center rounded border ${
                            activeDesignLayer.align === id
                              ? 'border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300'
                              : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Outline Width: {activeDesignLayer.strokeWidth}px
                    <input
                      type="range"
                      aria-label="Text outline width"
                      min={0}
                      max={16}
                      value={activeDesignLayer.strokeWidth}
                      onChange={(e) =>
                        onUpdateLayer(
                          activeDesignLayer.id,
                          { strokeWidth: Number(e.target.value) },
                          false,
                        )
                      }
                      onPointerUp={() => onUpdateLayer(activeDesignLayer.id, {}, true)}
                      className="mt-1 w-full accent-sky-600"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Rotation: {Math.round(activeDesignLayer.rotation)}°
                    <input
                      type="range"
                      aria-label="Text rotation"
                      min={-180}
                      max={180}
                      value={Math.round(activeDesignLayer.rotation)}
                      onChange={(e) =>
                        onUpdateLayer(
                          activeDesignLayer.id,
                          { rotation: Number(e.target.value) },
                          false,
                        )
                      }
                      onPointerUp={() => onUpdateLayer(activeDesignLayer.id, {}, true)}
                      className="mt-1 w-full accent-sky-600"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateLayer(
                        activeDesignLayer.id,
                        { shadowEnabled: !activeDesignLayer.shadowEnabled },
                        true,
                      )
                    }
                    className={`min-h-8 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                      activeDesignLayer.shadowEnabled
                        ? 'border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300'
                        : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    Drop Shadow
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateLayer(
                        activeDesignLayer.id,
                        { uppercase: !activeDesignLayer.uppercase },
                        true,
                      )
                    }
                    className={`min-h-8 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                      activeDesignLayer.uppercase
                        ? 'border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300'
                        : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    UPPERCASE
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateLayer(
                        activeDesignLayer.id,
                        {
                          backgroundColor: activeDesignLayer.backgroundColor
                            ? null
                            : 'rgba(2, 6, 23, 0.72)',
                        },
                        true,
                      )
                    }
                    className={`min-h-8 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                      activeDesignLayer.backgroundColor
                        ? 'border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300'
                        : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    Backdrop Box
                  </button>
                </div>
              </div>
            )}

            {/* BADGE LAYER INSPECTOR */}
            {activeDesignLayer?.type === 'badge' && (
              <div className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Badge Label
                  <input
                    type="text"
                    aria-label="Badge text"
                    value={activeDesignLayer.text}
                    onChange={(e) =>
                      onUpdateLayer(activeDesignLayer.id, { text: e.target.value }, true)
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                    Badge Fill
                    <input
                      type="color"
                      aria-label="Badge background color"
                      value={activeDesignLayer.backgroundColor}
                      onChange={(e) =>
                        onUpdateLayer(
                          activeDesignLayer.id,
                          { backgroundColor: e.target.value },
                          true,
                        )
                      }
                      className="h-8 w-full cursor-pointer rounded border border-slate-300"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                    Text Color
                    <input
                      type="color"
                      aria-label="Badge text color"
                      value={activeDesignLayer.textColor}
                      onChange={(e) =>
                        onUpdateLayer(activeDesignLayer.id, { textColor: e.target.value }, true)
                      }
                      className="h-8 w-full cursor-pointer rounded border border-slate-300"
                    />
                  </label>
                </div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Rotation: {Math.round(activeDesignLayer.rotation)}°
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    value={Math.round(activeDesignLayer.rotation)}
                    onChange={(e) =>
                      onUpdateLayer(
                        activeDesignLayer.id,
                        { rotation: Number(e.target.value) },
                        false,
                      )
                    }
                    onPointerUp={() => onUpdateLayer(activeDesignLayer.id, {}, true)}
                    className="mt-1 w-full accent-sky-600"
                  />
                </label>
              </div>
            )}

            {/* SHAPE LAYER INSPECTOR */}
            {activeDesignLayer?.type === 'shape' && (
              <div className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <div className="grid grid-cols-3 gap-1.5">
                  {SHAPE_OPTIONS.map((opt) => (
                    <button
                      key={opt.kind}
                      type="button"
                      onClick={() =>
                        onUpdateLayer(activeDesignLayer.id, { shape: opt.kind }, true)
                      }
                      className={`min-h-8 rounded-lg border text-xs font-semibold ${
                        activeDesignLayer.shape === opt.kind
                          ? 'border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300'
                          : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                    Fill Color
                    <input
                      type="color"
                      aria-label="Shape fill color"
                      value={activeDesignLayer.fillColor}
                      onChange={(e) =>
                        onUpdateLayer(activeDesignLayer.id, { fillColor: e.target.value }, true)
                      }
                      className="h-8 w-full cursor-pointer rounded border border-slate-300"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                    Stroke Color
                    <input
                      type="color"
                      aria-label="Shape stroke color"
                      value={activeDesignLayer.strokeColor}
                      onChange={(e) =>
                        onUpdateLayer(activeDesignLayer.id, { strokeColor: e.target.value }, true)
                      }
                      className="h-8 w-full cursor-pointer rounded border border-slate-300"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Opacity: {Math.round(activeDesignLayer.opacity * 100)}%
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={Math.round(activeDesignLayer.opacity * 100)}
                      onChange={(e) =>
                        onUpdateLayer(
                          activeDesignLayer.id,
                          { opacity: Number(e.target.value) / 100 },
                          false,
                        )
                      }
                      onPointerUp={() => onUpdateLayer(activeDesignLayer.id, {}, true)}
                      className="mt-1 w-full accent-sky-600"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Rotation: {Math.round(activeDesignLayer.rotation)}°
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      value={Math.round(activeDesignLayer.rotation)}
                      onChange={(e) =>
                        onUpdateLayer(
                          activeDesignLayer.id,
                          { rotation: Number(e.target.value) },
                          false,
                        )
                      }
                      onPointerUp={() => onUpdateLayer(activeDesignLayer.id, {}, true)}
                      className="mt-1 w-full accent-sky-600"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 5. LAYERS TAB */}
        {activeTab === 'layers' && (
          <ThumbnailLayerPanel
            doc={doc}
            selectedTarget={selectedTarget}
            onSelectTarget={onSelectTarget}
            onRenameLayer={onRenameLayer}
            onMoveLayer={onMoveLayer}
            onToggleLayerVisible={onToggleLayerVisible}
            onToggleLayerLock={onToggleLayerLock}
            onDuplicateLayer={onDuplicateLayer}
            onDeleteLayer={onDeleteLayer}
            onToggleBackgroundVisible={onToggleBackgroundVisible}
            onToggleBackgroundLock={onToggleBackgroundLock}
            onAddText={onAddText}
            onAddBadge={onAddBadge}
            onAddShape={() => onAddShape('arrow')}
            onTriggerAddSubject={() => onChangeTab('subject')}
          />
        )}
      </div>
    </div>
  );
}
