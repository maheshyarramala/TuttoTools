import React from 'react';
import {
  Crop,
  Eraser,
  Hand,
  MousePointer2,
  Paintbrush,
  SlidersHorizontal,
  Sparkles,
  Square,
  Type,
} from 'lucide-react';
import type { EditorToolMode } from './types';

interface PhotoEditorLeftRailProps {
  activeTool: EditorToolMode;
  onSelectTool: (tool: EditorToolMode) => void;
  onAddAdjustmentLayer: () => void;
}

const TOOL_ITEMS: ReadonlyArray<{
  id: EditorToolMode;
  label: string;
  shortcut: string;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}> = [
  { id: 'select', label: 'Select & Move', shortcut: 'V', icon: MousePointer2 },
  { id: 'pan', label: 'Pan Canvas', shortcut: 'H', icon: Hand },
  { id: 'crop', label: 'Crop Canvas', shortcut: 'C', icon: Crop },
  { id: 'brush', label: 'Freehand Brush', shortcut: 'B', icon: Paintbrush },
  { id: 'mask-erase', label: 'Mask Hide Brush', shortcut: 'E', icon: Eraser },
  { id: 'mask-restore', label: 'Mask Reveal Brush', shortcut: 'M', icon: Sparkles },
  { id: 'text', label: 'Text Tool', shortcut: 'T', icon: Type },
  { id: 'shape', label: 'Shape Tool', shortcut: 'R', icon: Square },
];

export const PhotoEditorLeftRail: React.FC<PhotoEditorLeftRailProps> = ({
  activeTool,
  onSelectTool,
  onAddAdjustmentLayer,
}) => {
  return (
    <nav
      aria-label="Editor tools"
      className="flex flex-row items-center gap-1 overflow-x-auto border-b border-slate-200 bg-slate-50 px-2 py-1.5 lg:w-12 lg:flex-col lg:overflow-x-visible lg:border-r lg:border-b-0 lg:px-1.5 lg:py-2 dark:border-slate-800 dark:bg-slate-900/70"
    >
      {TOOL_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = activeTool === item.id;
        return (
          <button
            key={item.id}
            type="button"
            aria-label={item.label}
            aria-pressed={isActive}
            title={`${item.label} (${item.shortcut})`}
            onClick={() => onSelectTool(item.id)}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border transition-colors ${
              isActive
                ? 'border-blue-500 bg-blue-600 text-white shadow-xs dark:border-blue-400 dark:bg-blue-500'
                : 'border-transparent text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden />
          </button>
        );
      })}

      <div className="mx-1 h-5 w-px bg-slate-200 lg:mx-0 lg:my-1 lg:h-px lg:w-6 dark:bg-slate-700" aria-hidden="true" />

      <button
        type="button"
        aria-label="Add adjustment layer"
        title="Add non-destructive Adjustment Layer"
        onClick={onAddAdjustmentLayer}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-transparent text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
      >
        <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
      </button>
    </nav>
  );
};
