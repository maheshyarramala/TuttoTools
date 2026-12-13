import React from 'react';
import {
  Download,
  Eye,
  FolderOpen,
  Grid3X3,
  HardDrive,
  ImagePlus,
  Keyboard,
  Layers,
  Redo2,
  Save,
  SplitSquareHorizontal,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { PHOTO_CANVAS_PRESETS } from '../../../services/image/photoEditorService';
import type { StudioViewMode } from './types';

interface PhotoEditorTopBarProps {
  viewMode: StudioViewMode;
  onChangeViewMode: (mode: StudioViewMode) => void;
  activePresetId: string;
  onSelectPreset: (presetId: string) => void;
  canvasWidth: number;
  canvasHeight: number;
  zoomPercent: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomFit: () => void;
  canUndo: boolean;
  canRedo: boolean;
  historyIndex: number;
  historyCount: number;
  onUndo: () => void;
  onRedo: () => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  snapToGrid: boolean;
  onToggleSnap: () => void;
  showBeforeAfter: boolean;
  onToggleBeforeAfter: () => void;
  hasLayers: boolean;
  onTriggerImageUpload: () => void;
  onTriggerProjectOpen: () => void;
  onSaveProjectFile: () => void;
  onToggleLocalDrafts: () => void;
  onOpenExportPanel: () => void;
  onRequestClearCanvas: () => void;
  onOpenShortcuts?: () => void;
  localDraftCount: number;
}

export const PhotoEditorTopBar: React.FC<PhotoEditorTopBarProps> = ({
  viewMode,
  onChangeViewMode,
  activePresetId,
  onSelectPreset,
  canvasWidth,
  canvasHeight,
  zoomPercent,
  onZoomIn,
  onZoomOut,
  onZoomFit,
  canUndo,
  canRedo,
  historyIndex,
  historyCount,
  onUndo,
  onRedo,
  showGrid,
  onToggleGrid,
  snapToGrid,
  onToggleSnap,
  showBeforeAfter,
  onToggleBeforeAfter,
  hasLayers,
  onTriggerImageUpload,
  onTriggerProjectOpen,
  onSaveProjectFile,
  onToggleLocalDrafts,
  onOpenExportPanel,
  onRequestClearCanvas,
  onOpenShortcuts,
  localDraftCount,
}) => {
  return (
    <div className="toolora-photo-editor-topbar flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
      {/* Left: Workspace mode + File & Preset controls */}
      <div className="flex flex-wrap items-center gap-1.5">
        <div
          role="tablist"
          aria-label="Photo Editor workspace mode"
          className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-slate-900"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'editor'}
            onClick={() => onChangeViewMode('editor')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              viewMode === 'editor'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            Studio
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'batch'}
            onClick={() => onChangeViewMode('batch')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              viewMode === 'batch'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <SplitSquareHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            Batch Editor
          </button>
        </div>

        {viewMode === 'editor' && (
          <>
            <span className="hidden h-5 w-px bg-slate-200 sm:inline-block dark:bg-slate-800" aria-hidden="true" />

            <button
              type="button"
              onClick={onTriggerImageUpload}
              title="Import image layer (PNG, JPEG, WebP, AVIF, GIF, BMP, sanitized SVG)"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
              Import
            </button>

            <button
              type="button"
              onClick={onTriggerProjectOpen}
              title="Open saved TuttoTools Project (.json)"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
              Open
            </button>

            <button
              type="button"
              onClick={onSaveProjectFile}
              title="Download editable TuttoTools Project JSON"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              Save project
            </button>

            <button
              type="button"
              onClick={onToggleLocalDrafts}
              title="Local browser drafts (IndexedDB)"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <HardDrive className="h-3.5 w-3.5" aria-hidden="true" />
              Drafts
              {localDraftCount > 0 && (
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  ({localDraftCount})
                </span>
              )}
            </button>

            <select
              aria-label="Canvas preset"
              value={activePresetId}
              onChange={(event) => onSelectPreset(event.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="custom">Custom ({canvasWidth}×{canvasHeight})</option>
              {PHOTO_CANVAS_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label} ({preset.width}×{preset.height})
                </option>
              ))}
            </select>
          </>
        )}
      </div>

      {/* Right: History, View controls & Primary Export */}
      {viewMode === 'editor' && (
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Undo / Redo */}
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              aria-label="Undo"
              title="Undo (Ctrl/Cmd+Z)"
              disabled={!canUndo}
              onClick={onUndo}
              className="inline-flex items-center gap-1 rounded-l-lg px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Undo</span>
            </button>
            <span className="border-x border-slate-200 px-1.5 py-1 font-mono text-[11px] tabular-nums text-slate-500 dark:border-slate-700 dark:text-slate-400">
              {Math.max(0, historyIndex + 1)}/{Math.max(1, historyCount)}
            </span>
            <button
              type="button"
              aria-label="Redo"
              title="Redo (Ctrl/Cmd+Shift+Z)"
              disabled={!canRedo}
              onClick={onRedo}
              className="inline-flex items-center gap-1 rounded-r-lg px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Redo</span>
            </button>
          </div>

          {/* Zoom */}
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              aria-label="Zoom out"
              title="Zoom out (-)"
              onClick={onZoomOut}
              className="rounded-l-lg px-1.5 py-1.5 text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onZoomFit}
              title="Fit canvas to viewport (0)"
              className="border-x border-slate-200 px-2 py-1 font-mono text-xs tabular-nums text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {Math.round(zoomPercent)}%
            </button>
            <button
              type="button"
              aria-label="Zoom in"
              title="Zoom in (+)"
              onClick={onZoomIn}
              className="rounded-r-lg px-1.5 py-1.5 text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* Grid & Snap */}
          <button
            type="button"
            aria-pressed={showGrid}
            onClick={onToggleGrid}
            title="Toggle alignment grid"
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
              showGrid
                ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <Grid3X3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden lg:inline">Grid</span>
          </button>

          <button
            type="button"
            aria-pressed={snapToGrid}
            onClick={onToggleSnap}
            title="Toggle grid snapping (16px)"
            className={`rounded-lg border px-2 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
              snapToGrid
                ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            Snap
          </button>

          {/* Before / After compare */}
          <button
            type="button"
            aria-pressed={showBeforeAfter}
            disabled={!hasLayers}
            onClick={onToggleBeforeAfter}
            title="Compare original image layers before/after non-destructive edits"
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 disabled:cursor-not-allowed disabled:opacity-40 ${
              showBeforeAfter
                ? 'border-amber-500 bg-amber-50 text-amber-800 dark:border-amber-500 dark:bg-amber-950/50 dark:text-amber-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            {showBeforeAfter ? 'Original' : 'Before / After'}
          </button>

          {onOpenShortcuts && (
            <button
              type="button"
              onClick={onOpenShortcuts}
              title="Keyboard shortcuts & touch gestures (?)"
              aria-label="Keyboard shortcuts"
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            disabled={!hasLayers}
            onClick={onRequestClearCanvas}
            title="Clear all layers"
            aria-label="Clear canvas"
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:border-red-300 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-red-800 dark:hover:text-red-400"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenExportPanel}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap shrink-0 dark:bg-blue-500 dark:hover:bg-blue-600"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export image
          </button>
        </div>
      )}
    </div>
  );
};
