import { useCallback, useEffect, useRef, useState } from 'react';
import { ObjectUrlManager } from '../services/fileService';
import { validateFiles } from '../services/fileValidationService';
import { consumeToolHandoff } from '../services/toolHandoffService';
import type {
  FileValidationError,
  FileValidationRule,
  ProcessingError,
  ProcessingProgress,
  ProcessingStatus,
  ToolOutputItem,
  ToolProcessor,
  ValidatedFileItem,
} from '../types/engine';
import { WorkerCancelledError } from '../workers/workerClient';

export interface UseProcessingLifecycleOptions<TConfig = Record<string, unknown>> {
  validation?: FileValidationRule;
  multiple?: boolean;
  defaultConfig?: TConfig;
  processor?: ToolProcessor<TConfig>;
  onComplete?: (outputs: ToolOutputItem[]) => void;
  onError?: (error: ProcessingError) => void;
}

export function useProcessingLifecycle<TConfig = Record<string, unknown>>(
  options: UseProcessingLifecycleOptions<TConfig> = {},
) {
  const {
    validation,
    multiple = true,
    defaultConfig,
    processor,
    onComplete,
    onError,
  } = options;

  const [status, setStatus] = useState<ProcessingStatus>('idle');
  const [files, setFiles] = useState<ValidatedFileItem[]>([]);
  const [config, setConfig] = useState<TConfig>(() => (defaultConfig ?? ({} as TConfig)));
  const [validationErrors, setValidationErrors] = useState<FileValidationError[]>([]);
  const [validationWarnings, setValidationWarnings] = useState<string[]>([]);
  const [progress, setProgress] = useState<ProcessingProgress | null>(null);
  const [outputs, setOutputs] = useState<ToolOutputItem[]>([]);
  const [error, setError] = useState<ProcessingError | null>(null);

  const urlManagerRef = useRef<ObjectUrlManager>(new ObjectUrlManager());
  const abortControllerRef = useRef<AbortController | null>(null);
  const filesRef = useRef<ValidatedFileItem[]>(files);
  const configRef = useRef<TConfig>(config);
  const processorRef = useRef(processor);
  const onCompleteRef = useRef(onComplete);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    filesRef.current = files;
    configRef.current = config;
    processorRef.current = processor;
    onCompleteRef.current = onComplete;
    onErrorRef.current = onError;
  });

  // Cleanup active AbortController and all created Blob Object URLs on unmount
  useEffect(() => {
    const manager = urlManagerRef.current;
    return () => {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      manager.revokeAll();
    };
  }, []);

  const clearOutputsInternal = useCallback(() => {
    urlManagerRef.current.revokeAll();
    setOutputs([]);
  }, []);

  const addFiles = useCallback(
    async (incoming: FileList | File[]) => {
      const incomingArray = Array.from(incoming);
      if (incomingArray.length === 0) return;

      setStatus('files-selected');
      setError(null);
      setValidationErrors([]);
      setValidationWarnings([]);

      // Replace existing file when operating in single-file mode
      const baseFiles = multiple ? filesRef.current : [];
      const effectiveRules: FileValidationRule = {
        ...validation,
        maxFiles: multiple ? validation?.maxFiles : 1,
      };

      setStatus('validating');
      const result = await validateFiles(incomingArray, baseFiles, effectiveRules);

      const nextFiles = multiple ? [...baseFiles, ...result.accepted] : result.accepted;
      setFiles(nextFiles);
      setValidationErrors(result.errors);
      setValidationWarnings(result.warnings);

      // Clear stale outputs when inputs change
      if (result.accepted.length > 0) {
        clearOutputsInternal();
      }

      const minRequired = effectiveRules.minFiles ?? 1;
      if (nextFiles.length >= minRequired) {
        setStatus('ready');
      } else if (nextFiles.length > 0) {
        setStatus('files-selected');
      } else {
        setStatus('idle');
      }
    },
    [clearOutputsInternal, multiple, validation],
  );

  // Automatically ingest any file transferred from another tool via "Continue in..."
  const handoffCheckedRef = useRef(false);
  useEffect(() => {
    if (handoffCheckedRef.current) return;
    handoffCheckedRef.current = true;
    if (typeof window === 'undefined') return;
    const match = window.location.pathname.match(/^\/tools\/([^/?#]+)/);
    const slug = match?.[1];
    if (!slug) return;
    const handoff = consumeToolHandoff(slug);
    if (!handoff) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        void addFiles([handoff.file]);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [addFiles]);

  const removeFile = useCallback(
    (fileId: string) => {
      setFiles((prev) => {
        const next = prev.filter((item) => item.id !== fileId);
        const minRequired = validation?.minFiles ?? 1;
        if (next.length === 0) {
          setStatus('idle');
        } else if (next.length >= minRequired) {
          setStatus('ready');
        } else {
          setStatus('files-selected');
        }
        return next;
      });
      setError(null);
      clearOutputsInternal();
    },
    [clearOutputsInternal, validation?.minFiles],
  );

  const reorderFiles = useCallback((fromIndex: number, toIndex: number) => {
    setFiles((prev) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex >= prev.length ||
        fromIndex === toIndex
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  }, []);

  const clearFiles = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setFiles([]);
    setValidationErrors([]);
    setValidationWarnings([]);
    setError(null);
    setProgress(null);
    clearOutputsInternal();
    setStatus('idle');
  }, [clearOutputsInternal]);

  const removeOutput = useCallback((outputId: string) => {
    setOutputs((prev) => {
      const target = prev.find((item) => item.id === outputId);
      if (target?.objectUrl) {
        urlManagerRef.current.revoke(target.objectUrl);
      }
      const remaining = prev.filter((item) => item.id !== outputId);
      if (remaining.length === 0) {
        setStatus(filesRef.current.length > 0 ? 'ready' : 'idle');
      }
      return remaining;
    });
  }, []);

  const cancelProcessing = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setProgress(null);
    setStatus('cancelled');
  }, []);

  const startProcessing = useCallback(
    async (overrideProcessor?: ToolProcessor<TConfig>) => {
      const activeProcessor = overrideProcessor ?? processorRef.current;
      if (!activeProcessor) {
        const missingError: ProcessingError = {
          message: 'No processing handler is registered for this tool yet.',
          recoverable: false,
        };
        setError(missingError);
        setStatus('failed');
        onErrorRef.current?.(missingError);
        return;
      }

      const minRequired = validation?.minFiles ?? 0;
      if (filesRef.current.length < minRequired) {
        const minError: ProcessingError = {
          message: `Please select at least ${minRequired} ${minRequired === 1 ? 'file' : 'files'} before processing.`,
          recoverable: true,
        };
        setError(minError);
        setStatus('failed');
        onErrorRef.current?.(minError);
        return;
      }

      // Cancel any previous run and release previous Blob URLs
      abortControllerRef.current?.abort();
      clearOutputsInternal();

      const controller = new AbortController();
      abortControllerRef.current = controller;

      setError(null);
      setStatus('processing');
      setProgress({ percent: null, message: 'Starting local processing...' });

      try {
        const rawOutputs = await activeProcessor({
          files: filesRef.current,
          config: configRef.current,
          signal: controller.signal,
          reportProgress: (nextProgress) => {
            if (!controller.signal.aborted) {
              const clampedPercent =
                typeof nextProgress.percent === 'number'
                  ? Math.max(0, Math.min(100, Math.round(nextProgress.percent)))
                  : null;
              setProgress({ ...nextProgress, percent: clampedPercent });
            }
          },
        });

        if (controller.signal.aborted) {
          setStatus('cancelled');
          setProgress(null);
          return;
        }

        // Attach managed object URLs for previewable Blob outputs
        const managedOutputs = rawOutputs.map((item) => {
          if (item.blob && !item.objectUrl && (item.kind === 'image' || item.kind === 'file')) {
            return {
              ...item,
              objectUrl: urlManagerRef.current.create(item.blob),
            };
          }
          return item;
        });

        setOutputs(managedOutputs);
        setProgress({
          percent: 100,
          message: 'Completed',
        });
        setStatus('completed');
        onCompleteRef.current?.(managedOutputs);
      } catch (caught) {
        const isAbort =
          controller.signal.aborted ||
          caught instanceof WorkerCancelledError ||
          (caught instanceof DOMException && caught.name === 'AbortError');

        if (isAbort) {
          setStatus('cancelled');
          setProgress(null);
          return;
        }

        const processingError: ProcessingError = {
          message:
            caught instanceof Error
              ? caught.message
              : 'Processing failed due to an unexpected error.',
          recoverable: true,
        };
        setError(processingError);
        setProgress(null);
        setStatus('failed');
        onErrorRef.current?.(processingError);
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
      }
    },
    [clearOutputsInternal, validation?.minFiles],
  );

  const retryProcessing = useCallback(() => {
    void startProcessing();
  }, [startProcessing]);

  const resetWorkspace = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setFiles([]);
    setConfig(defaultConfig ?? ({} as TConfig));
    setValidationErrors([]);
    setValidationWarnings([]);
    setError(null);
    setProgress(null);
    clearOutputsInternal();
    setStatus('idle');
  }, [clearOutputsInternal, defaultConfig]);

  const clearOutputs = useCallback(() => {
    clearOutputsInternal();
    setError(null);
    setProgress(null);
    setStatus(filesRef.current.length > 0 ? 'ready' : 'idle');
  }, [clearOutputsInternal]);

  return {
    status,
    files,
    config,
    setConfig,
    validationErrors,
    validationWarnings,
    progress,
    outputs,
    error,
    addFiles,
    removeFile,
    reorderFiles,
    clearFiles,
    clearOutputs,
    removeOutput,
    startProcessing,
    cancelProcessing,
    retryProcessing,
    resetWorkspace,
    activeObjectUrlCount: () => urlManagerRef.current.count,
  };
}
