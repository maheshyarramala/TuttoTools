import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  File as FileIcon,
  GripVertical,
  Info,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useId, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { formatFileSize, inferFriendlyFileType } from '../../services/fileService';
import { buildAcceptAttribute } from '../../services/fileValidationService';
import type {
  FileValidationError,
  FileValidationRule,
  ValidatedFileItem,
} from '../../types/engine';

export interface FileUploaderProps {
  files: ValidatedFileItem[];
  onFilesSelected: (files: FileList | File[]) => void | Promise<void>;
  onRemoveFile: (fileId: string) => void;
  onClearAll: () => void;
  onReorderFiles?: (fromIndex: number, toIndex: number) => void;
  validationRules?: FileValidationRule;
  validationErrors?: FileValidationError[];
  validationWarnings?: string[];
  multiple?: boolean;
  disabled?: boolean;
  isValidating?: boolean;
  title?: string;
  description?: string;
  /** Hide the built-in selected files list when a tool renders its own custom queue. */
  hideFileList?: boolean;
}

export function FileUploader({
  files,
  onFilesSelected,
  onRemoveFile,
  onClearAll,
  onReorderFiles,
  validationRules,
  validationErrors = [],
  validationWarnings = [],
  multiple = true,
  disabled = false,
  isValidating = false,
  title,
  description,
  hideFileList = false,
}: FileUploaderProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const acceptAttr = buildAcceptAttribute(validationRules);

  const totalSize = files.reduce((sum, item) => sum + item.size, 0);
  const allowedFormatsLabel = validationRules?.allowedExtensions?.length
    ? validationRules.allowedExtensions.map((ext) => ext.replace(/^\./, '').toUpperCase()).join(', ')
    : 'Supported files';

  const maxSizeLabel = validationRules?.maxFileSizeBytes
    ? `Up to ${formatFileSize(validationRules.maxFileSizeBytes)} per file`
    : null;

  const maxCountLabel =
    multiple && typeof validationRules?.maxFiles === 'number'
      ? `Max ${validationRules.maxFiles} files`
      : !multiple
        ? 'Single file'
        : null;

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!disabled) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (disabled) return;
    if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
      void onFilesSelected(event.dataTransfer.files);
    }
  };

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files;
    if (selected && selected.length > 0) {
      void onFilesSelected(selected);
    }
    // Reset input value so selecting the same filename after removal still fires onChange
    event.target.value = '';
  };

  const openFilePicker = () => {
    if (!disabled) {
      inputRef.current?.click();
    }
  };

  // Allow pasting images or files directly from clipboard (Ctrl+V / Cmd+V) when not editing text
  useEffect(() => {
    if (disabled) return;
    const handlePaste = (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTextTarget =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isTextTarget) return;

      const clipboard = event.clipboardData;
      if (!clipboard) return;

      const pastedFiles: File[] = [];
      if (clipboard.files && clipboard.files.length > 0) {
        for (let i = 0; i < clipboard.files.length; i += 1) {
          const raw = clipboard.files[i];
          if (raw) pastedFiles.push(raw);
        }
      } else if (clipboard.items && clipboard.items.length > 0) {
        for (let i = 0; i < clipboard.items.length; i += 1) {
          const item = clipboard.items[i];
          if (item && item.kind === 'file') {
            const file = item.getAsFile();
            if (file) {
              const ext = file.type.split('/')[1]?.replace(/[^a-z0-9]/gi, '') || 'bin';
              const named = file.name
                ? file
                : new File([file], `pasted-file-${Date.now()}.${ext}`, {
                    type: file.type || 'application/octet-stream',
                  });
              pastedFiles.push(named);
            }
          }
        }
      }

      if (pastedFiles.length === 0) return;
      event.preventDefault();
      const filesToPass = multiple ? pastedFiles : [pastedFiles[0]];
      setLiveAnnouncement(
        `Pasted ${filesToPass.length} ${filesToPass.length === 1 ? 'file' : 'files'} from clipboard`,
      );
      void onFilesSelected(filesToPass);
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [disabled, multiple, onFilesSelected]);

  return (
    <div className="space-y-4">
      {/* Dropzone */}
      <div
        role="region"
        aria-label="File upload dropzone"
        onDragOver={handleDragOver}
        onDragEnter={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative rounded-xl border-2 border-dashed p-6 text-center transition-colors sm:p-8 ${
          disabled
            ? 'cursor-not-allowed border-slate-200 bg-slate-50 opacity-60 dark:border-slate-800 dark:bg-slate-900/40'
            : isDragging
              ? 'border-indigo-600 bg-indigo-50/70 dark:border-indigo-400 dark:bg-indigo-950/40'
              : 'border-slate-300 bg-slate-50/60 hover:border-indigo-400 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900/50 dark:hover:border-indigo-500/70 dark:hover:bg-slate-900'
        }`}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          multiple={multiple}
          accept={acceptAttr}
          disabled={disabled}
          onChange={handleInputChange}
          aria-label={multiple ? 'Choose files to process' : 'Choose a file to process'}
          className="sr-only"
        />

        <div className="mx-auto flex max-w-md flex-col items-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-400">
            <Upload className="h-6 w-6" aria-hidden="true" />
          </div>

          <p className="font-display mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">
            {isDragging
              ? 'Drop files to add them'
              : title ?? (multiple ? 'Drag and drop files here' : 'Drag and drop a file here')}
          </p>

          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {description ??
              'Files are processed locally in your browser and never leave your device.'}
          </p>

          <div className="mt-5">
            <button
              type="button"
              disabled={disabled || isValidating}
              onClick={openFilePicker}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-indigo-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              {isValidating
                ? 'Validating...'
                : multiple
                  ? 'Browse Files'
                  : 'Browse File'}
            </button>
          </div>

          <p className="mt-4 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
            <span>{allowedFormatsLabel}</span>
            {maxSizeLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span>{maxSizeLabel}</span>
              </>
            )}
            {maxCountLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span>{maxCountLabel}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>Paste with Ctrl+V</span>
          </p>
        </div>
      </div>

      {/* Validation Errors */}
      {validationErrors.length > 0 && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50/80 p-4 text-sm text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="font-semibold">
                {validationErrors.length === 1
                  ? 'File validation issue'
                  : `${validationErrors.length} file validation issues`}
              </p>
              <ul className="space-y-1 text-xs leading-relaxed">
                {validationErrors.map((err, index) => (
                  <li key={`${err.code}-${err.fileName ?? index}-${index}`}>
                    <span>{err.message}</span>
                    {err.detail && (
                      <span className="block text-rose-700/90 dark:text-rose-300/80">
                        {err.detail}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Duplicate / Informational Warnings */}
      {validationWarnings.length > 0 && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
        >
          <div className="flex items-start gap-2">
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400"
              aria-hidden="true"
            />
            <ul className="space-y-0.5">
              {validationWarnings.map((warning, index) => (
                <li key={`${warning}-${index}`}>{warning}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Selected Files List */}
      {!hideFileList && files.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <p className="text-xs font-semibold text-slate-700 tabular-nums dark:text-slate-300">
              {files.length} {files.length === 1 ? 'file selected' : 'files selected'} · Total{' '}
              {formatFileSize(totalSize)}
            </p>
            <button
              type="button"
              disabled={disabled}
              onClick={onClearAll}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-rose-700 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear all
            </button>
          </div>

          <span className="sr-only" role="status" aria-live="polite">
            {liveAnnouncement}
          </span>

          <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {files.map((item, index) => {
              const friendlyType = inferFriendlyFileType(item.file, item.detectedFormat);
              const canReorder = Boolean(onReorderFiles && files.length > 1 && !disabled);
              return (
                <li
                  key={item.id}
                  draggable={canReorder}
                  onDragStart={() => {
                    if (canReorder) setDragIndex(index);
                  }}
                  onDragOver={(e) => {
                    if (canReorder && dragIndex !== null) {
                      e.preventDefault();
                      setDragOverIndex(index);
                    }
                  }}
                  onDrop={(e) => {
                    if (canReorder && dragIndex !== null && dragIndex !== index) {
                      e.preventDefault();
                      onReorderFiles?.(dragIndex, index);
                      setLiveAnnouncement(`Moved ${item.name} to position ${index + 1}`);
                    }
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  className={`flex items-center justify-between gap-2 px-3 py-3 transition-colors sm:gap-3 sm:px-4 ${
                    dragOverIndex === index && dragIndex !== index
                      ? 'bg-indigo-50/70 dark:bg-indigo-950/30'
                      : ''
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                    {canReorder && (
                      <span
                        aria-hidden="true"
                        className="inline-flex min-h-11 min-w-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 active:cursor-grabbing dark:text-slate-500 dark:hover:text-slate-200"
                      >
                        <GripVertical className="h-4 w-4" />
                      </span>
                    )}
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      <FileIcon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {item.name}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {friendlyType} · {item.formattedSize}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {onReorderFiles && files.length > 1 && (
                      <>
                        <button
                          type="button"
                          disabled={disabled || index === 0}
                          onClick={() => {
                            onReorderFiles(index, index - 1);
                            setLiveAnnouncement(`Moved ${item.name} up to position ${index}`);
                          }}
                          aria-label={`Move ${item.name} up`}
                          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                        >
                          <ArrowUp className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={disabled || index === files.length - 1}
                          onClick={() => {
                            onReorderFiles(index, index + 1);
                            setLiveAnnouncement(`Moved ${item.name} down to position ${index + 2}`);
                          }}
                          aria-label={`Move ${item.name} down`}
                          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                        >
                          <ArrowDown className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        onRemoveFile(item.id);
                        setLiveAnnouncement(`Removed ${item.name}`);
                      }}
                      aria-label={`Remove ${item.name}`}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
