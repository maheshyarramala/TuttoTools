import React, { useEffect } from 'react';
import { Keyboard, Smartphone, X } from 'lucide-react';

interface PhotoEditorShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUT_GROUPS: ReadonlyArray<{
  title: string;
  items: ReadonlyArray<{ keys: string; description: string }>;
}> = [
  {
    title: 'History & Layers',
    items: [
      { keys: 'Ctrl / Cmd + Z', description: 'Undo last change' },
      { keys: 'Ctrl / Cmd + Shift + Z', description: 'Redo change' },
      { keys: 'Ctrl / Cmd + D', description: 'Duplicate selected layer' },
      { keys: 'Ctrl / Cmd + G', description: 'Group multi-selected layers' },
      { keys: 'Ctrl / Cmd + Shift + G', description: 'Ungroup selected group' },
      { keys: 'Delete / Backspace', description: 'Delete active unlocked layer' },
      { keys: 'Arrow Keys', description: 'Nudge selected layer 1px (Shift = 10px)' },
    ],
  },
  {
    title: 'Tools & Navigation',
    items: [
      { keys: 'V / H / C / B', description: 'Select · Pan · Crop · Freehand Brush' },
      { keys: 'E / M', description: 'Mask Hide Brush · Mask Reveal Brush' },
      { keys: '+ / - / 0', description: 'Zoom in · Zoom out · Fit to screen' },
      { keys: 'Ctrl / Cmd + Wheel', description: 'Smooth zoom around canvas' },
      { keys: 'Space + Drag', description: 'Temporarily pan viewport' },
      { keys: '? / Esc', description: 'Toggle shortcuts · Cancel crop / close modal' },
    ],
  },
];

export const PhotoEditorShortcutsModal: React.FC<PhotoEditorShortcutsModalProps> = ({
  open,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts and touch gestures"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-950"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Keyboard Shortcuts &amp; Touch Gestures
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close keyboard shortcuts"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[75vh] space-y-4 overflow-y-auto p-4">
          {SHORTCUT_GROUPS.map((group) => (
            <section key={group.title}>
              <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {group.title}
              </h3>
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-slate-50/50 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/40">
                {group.items.map((item) => (
                  <li key={item.keys} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                    <span className="text-slate-700 dark:text-slate-300">{item.description}</span>
                    <kbd className="shrink-0 rounded border border-slate-300 bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-slate-800 shadow-2xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
                      {item.keys}
                    </kbd>
                  </li>
                ))}
              </ul>
            </section>
          ))}

          <section className="rounded-lg border border-blue-200 bg-blue-50/60 p-3 dark:border-blue-900/60 dark:bg-blue-950/30">
            <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-blue-900 dark:text-blue-200">
              <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
              Touchscreen Controls
            </div>
            <ul className="space-y-1 text-xs text-blue-800 dark:text-blue-300">
              <li>• Drag any layer directly with one finger to reposition or use corner handles to resize/rotate.</li>
              <li>• Pinch with two fingers to zoom smoothly; move two fingers together to pan the canvas.</li>
              <li>• In Crop mode, drag the crop frame or large corner handles directly on the canvas.</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
};
