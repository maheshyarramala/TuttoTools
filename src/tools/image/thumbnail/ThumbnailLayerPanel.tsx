import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Layers,
  Lock,
  Pencil,
  Plus,
  Shapes,
  Tag,
  Trash2,
  Type,
  Unlock,
  UserRound,
  Check,
} from 'lucide-react';
import type {
  SelectedLayerTarget,
  ThumbnailDocument,
  ThumbnailLayer,
} from '../../../services/image/thumbnail/thumbnailTypes';

interface ThumbnailLayerPanelProps {
  doc: ThumbnailDocument;
  selectedTarget: SelectedLayerTarget;
  onSelectTarget: (target: SelectedLayerTarget) => void;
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
  onAddShape: () => void;
  onTriggerAddSubject: () => void;
}

function getLayerIcon(layer: ThumbnailLayer) {
  if (layer.type === 'subject') return <UserRound className="h-4 w-4 text-sky-600 dark:text-sky-400" />;
  if (layer.type === 'text') return <Type className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />;
  if (layer.type === 'badge') return <Tag className="h-4 w-4 text-amber-600 dark:text-amber-400" />;
  return <Shapes className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />;
}

export default function ThumbnailLayerPanel({
  doc,
  selectedTarget,
  onSelectTarget,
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
  onTriggerAddSubject,
}: ThumbnailLayerPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  // Render top-most layer first like Canva / Photoshop
  const reversedLayers = [...doc.layers].reverse();

  const startRename = (layer: ThumbnailLayer) => {
    setEditingId(layer.id);
    setDraftName(layer.name);
  };

  const commitRename = (layerId: string) => {
    const trimmed = draftName.trim();
    if (trimmed) {
      onRenameLayer(layerId, trimmed);
    }
    setEditingId(null);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-slate-600 dark:text-slate-300" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Layer Stack ({doc.layers.length + 1})
          </h3>
        </div>
        <span className="text-xs text-slate-500 dark:text-slate-400">Top to bottom</span>
      </div>

      {/* Quick Add Elements Bar */}
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        <button
          type="button"
          onClick={onAddText}
          className="inline-flex min-h-9 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-sky-400 hover:bg-sky-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-500 dark:hover:bg-sky-950/40"
        >
          <Plus className="h-3.5 w-3.5" /> Text
        </button>
        <button
          type="button"
          onClick={onTriggerAddSubject}
          className="inline-flex min-h-9 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-sky-400 hover:bg-sky-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-500 dark:hover:bg-sky-950/40"
        >
          <Plus className="h-3.5 w-3.5" /> Subject
        </button>
        <button
          type="button"
          onClick={onAddBadge}
          className="inline-flex min-h-9 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-sky-400 hover:bg-sky-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-500 dark:hover:bg-sky-950/40"
        >
          <Plus className="h-3.5 w-3.5" /> Badge
        </button>
        <button
          type="button"
          onClick={onAddShape}
          className="inline-flex min-h-9 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-sky-400 hover:bg-sky-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-500 dark:hover:bg-sky-950/40"
        >
          <Plus className="h-3.5 w-3.5" /> Shape
        </button>
      </div>

      {/* Foreground Layers List */}
      <ul className="space-y-1.5" aria-label="Thumbnail layers">
        {reversedLayers.map((layer, revIdx) => {
          const isTop = revIdx === 0;
          const isBottom = revIdx === reversedLayers.length - 1;
          const isSelected = selectedTarget === layer.id;

          return (
            <li
              key={layer.id}
              className={`rounded-xl border p-2 transition ${
                isSelected
                  ? 'border-sky-500 bg-sky-50/70 dark:border-sky-400 dark:bg-sky-950/35'
                  : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  {getLayerIcon(layer)}
                  {editingId === layer.id ? (
                    <form
                      className="flex min-w-0 flex-1 items-center gap-1"
                      onSubmit={(e) => {
                        e.preventDefault();
                        commitRename(layer.id);
                      }}
                    >
                      <input
                        type="text"
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        onBlur={() => commitRename(layer.id)}
                        aria-label={`Rename ${layer.name}`}
                        autoFocus
                        className="w-full min-w-0 rounded border border-sky-400 bg-white px-2 py-0.5 text-xs font-medium text-slate-900 focus:outline-none dark:bg-slate-950 dark:text-slate-100"
                      />
                      <button
                        type="submit"
                        aria-label="Save layer name"
                        className="rounded p-1 text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelectTarget(layer.id)}
                      className="min-w-0 flex-1 truncate text-left text-xs font-semibold text-slate-800 dark:text-slate-100"
                    >
                      <span className={!layer.visible ? 'line-through opacity-50' : ''}>
                        {layer.name}
                      </span>
                    </button>
                  )}
                </div>

                {/* Layer Controls */}
                <div className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => startRename(layer)}
                    aria-label={`Rename layer ${layer.name}`}
                    title="Rename layer"
                    className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onMoveLayer(layer.id, 'up')}
                    disabled={isTop}
                    aria-label={`Move ${layer.name} up`}
                    title="Move layer up"
                    className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onMoveLayer(layer.id, 'down')}
                    disabled={isBottom}
                    aria-label={`Move ${layer.name} down`}
                    title="Move layer down"
                    className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleLayerVisible(layer.id)}
                    aria-label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`}
                    title={layer.visible ? 'Hide layer' : 'Show layer'}
                    className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  >
                    {layer.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleLayerLock(layer.id)}
                    aria-label={layer.locked ? `Unlock ${layer.name}` : `Lock ${layer.name}`}
                    title={layer.locked ? 'Unlock layer' : 'Lock layer'}
                    className={`rounded p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 ${
                      layer.locked
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {layer.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicateLayer(layer.id)}
                    aria-label={`Duplicate ${layer.name}`}
                    title="Duplicate layer"
                    className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteLayer(layer.id)}
                    disabled={layer.locked}
                    aria-label={`Delete ${layer.name}`}
                    title="Delete layer"
                    className="rounded p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-30 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </li>
          );
        })}

        {/* Base Background Layer Row */}
        <li
          className={`rounded-xl border p-2 transition ${
            selectedTarget === 'background'
              ? 'border-sky-500 bg-sky-50/70 dark:border-sky-400 dark:bg-sky-950/35'
              : 'border-slate-200 bg-slate-50/80 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onSelectTarget('background')}
              className="flex min-w-0 flex-1 items-center gap-2 text-left"
            >
              <ImageIcon className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
              <span
                className={`truncate text-xs font-semibold text-slate-800 dark:text-slate-100 ${
                  !doc.background.visible ? 'line-through opacity-50' : ''
                }`}
              >
                Background · {doc.background.mode === 'image' ? doc.background.imageName || 'Photo' : doc.background.mode}
              </span>
            </button>
            <div className="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                onClick={onToggleBackgroundVisible}
                aria-label={doc.background.visible ? 'Hide Background' : 'Show Background'}
                title={doc.background.visible ? 'Hide background' : 'Show background'}
                className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                {doc.background.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={onToggleBackgroundLock}
                aria-label={doc.background.locked ? 'Unlock Background' : 'Lock Background'}
                title={doc.background.locked ? 'Unlock background' : 'Lock background'}
                className={`rounded p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 ${
                  doc.background.locked
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {doc.background.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </li>
      </ul>
    </div>
  );
}
