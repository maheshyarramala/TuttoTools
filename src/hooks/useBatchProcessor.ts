import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createZipFromOutputs,
  downloadBlob,
  getFileExtension,
  ObjectUrlManager,
  sanitizeFilename,
} from '../services/fileService';
import { validateFiles } from '../services/fileValidationService';
import type {
  FileValidationError,
  FileValidationRule,
  ToolOutputItem,
  ValidatedFileItem,
} from '../types/engine';

export type BatchItemStatus = 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';

export interface BatchFileOutput {
  blob: Blob;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  objectUrl?: string;
  summary?: string;
  metadata?: Record<string, string | number>;
}

export interface BatchQueueItem {
  id: string;
  fileItem: ValidatedFileItem;
  status: BatchItemStatus;
  progressPercent: number;
  statusMessage?: string;
  error?: string;
  output?: BatchFileOutput;
}

export interface BatchItemContext<TConfig> {
  item: ValidatedFileItem;
  index: number;
  total: number;
  config: TConfig;
  signal: AbortSignal;
  reportProgress: (percent: number, message?: string) => void;
}

export type BatchItemProcessor<TConfig> = (
  context: BatchItemContext<TConfig>,
) => Promise<Omit<BatchFileOutput, 'objectUrl' | 'sizeBytes'> & { sizeBytes?: number }>;

export interface UseBatchProcessorOptions<TConfig = Record<string, unknown>> {
  validation?: FileValidationRule;
  defaultConfig?: TConfig;
  processor: BatchItemProcessor<TConfig>;
  concurrency?: number;
  zipFileName?: string;
}

export function reorderBatchQueueItems(items: BatchQueueItem[], itemId: string, direction: -1 | 1): BatchQueueItem[] {
  const index = items.findIndex((item) => item.id === itemId);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= items.length) return items;
  const next = [...items];
  const moved = next.splice(index, 1)[0];
  if (!moved) return items;
  next.splice(target, 0, moved);
  return next;
}

export function deduplicateBatchFileName(rawName: string, usedNames: Set<string>): string {
  const safe = sanitizeFilename(rawName, 'tuttotools-output');
  const lower = safe.toLowerCase();
  if (!usedNames.has(lower)) {
    usedNames.add(lower);
    return safe;
  }

  const ext = getFileExtension(safe);
  const stem = ext ? safe.slice(0, -ext.length) : safe;
  let counter = 2;
  while (counter < 10_000) {
    const candidate = `${stem}-${counter}${ext}`;
    if (!usedNames.has(candidate.toLowerCase())) {
      usedNames.add(candidate.toLowerCase());
      return candidate;
    }
    counter += 1;
  }
  const fallback = `${stem}-${Date.now()}${ext}`;
  usedNames.add(fallback.toLowerCase());
  return fallback;
}

function isAbortError(error: unknown, signal: AbortSignal): boolean {
  if (signal.aborted) return true;
  if (error instanceof DOMException && error.name === 'AbortError') return true;
  if (error instanceof Error && /cancel/i.test(error.message)) return true;
  return false;
}

export function useBatchProcessor<TConfig = Record<string, unknown>>(
  options: UseBatchProcessorOptions<TConfig>,
) {
  const {
    validation,
    defaultConfig,
    processor,
    concurrency = 1,
    zipFileName = 'tuttotools-batch-outputs.zip',
  } = options;

  const [items, setItems] = useState<BatchQueueItem[]>([]);
  const [config, setConfig] = useState<TConfig>(() => (defaultConfig ?? ({} as TConfig)));
  const [isRunning, setIsRunning] = useState(false);
  const [isZipping, setIsZipping] = useState(false);
  const [validationErrors, setValidationErrors] = useState<FileValidationError[]>([]);
  const [validationWarnings, setValidationWarnings] = useState<string[]>([]);
  const [batchError, setBatchError] = useState<string | null>(null);

  const urlManagerRef = useRef<ObjectUrlManager>(new ObjectUrlManager());
  const abortControllerRef = useRef<AbortController | null>(null);
  const itemAbortControllersRef = useRef<Map<string, AbortController>>(new Map());
  const itemsRef = useRef<BatchQueueItem[]>(items);
  const configRef = useRef<TConfig>(config);
  const processorRef = useRef(processor);

  useEffect(() => {
    itemsRef.current = items;
    configRef.current = config;
    processorRef.current = processor;
  });

  useEffect(() => {
    const manager = urlManagerRef.current;
    const itemControllers = itemAbortControllersRef.current;
    return () => {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      itemControllers.forEach((ctrl) => ctrl.abort());
      itemControllers.clear();
      manager.revokeAll();
    };
  }, []);

  const addFiles = useCallback(
    async (incoming: FileList | File[]) => {
      const incomingArray = Array.from(incoming);
      if (incomingArray.length === 0) return;

      setBatchError(null);
      setValidationErrors([]);
      setValidationWarnings([]);

      const existingValidated = itemsRef.current.map((entry) => entry.fileItem);
      const result = await validateFiles(incomingArray, existingValidated, validation);

      setValidationErrors(result.errors);
      setValidationWarnings(result.warnings);

      if (result.accepted.length > 0) {
        setItems((prev) => [
          ...prev,
          ...result.accepted.map<BatchQueueItem>((fileItem) => ({
            id: fileItem.id,
            fileItem,
            status: 'queued',
            progressPercent: 0,
          })),
        ]);
      }
    },
    [validation],
  );

  const moveItem = useCallback((id: string, direction: -1 | 1) => {
    setItems((prev) => reorderBatchQueueItems(prev, id, direction));
  }, []);

  const removeItem = useCallback((id: string) => {
    setItems((prev) => {
      const target = prev.find((entry) => entry.id === id);
      if (target?.output?.objectUrl) {
        urlManagerRef.current.revoke(target.output.objectUrl);
      }
      return prev.filter((entry) => entry.id !== id);
    });
  }, []);

  const clearAll = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    urlManagerRef.current.revokeAll();
    setItems([]);
    setIsRunning(false);
    setValidationErrors([]);
    setValidationWarnings([]);
    setBatchError(null);
  }, []);

  const cancelQueue = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    itemAbortControllersRef.current.forEach((ctrl) => ctrl.abort());
    itemAbortControllersRef.current.clear();
    setItems((prev) =>
      prev.map((entry) =>
        entry.status === 'processing' || entry.status === 'queued'
          ? { ...entry, status: 'cancelled', statusMessage: 'Cancelled by user' }
          : entry,
      ),
    );
    setIsRunning(false);
  }, []);

  const cancelItem = useCallback((id: string) => {
    const itemCtrl = itemAbortControllersRef.current.get(id);
    if (itemCtrl) {
      itemCtrl.abort();
      itemAbortControllersRef.current.delete(id);
    }
    setItems((prev) =>
      prev.map((entry) =>
        entry.id === id && (entry.status === 'processing' || entry.status === 'queued')
          ? { ...entry, status: 'cancelled', statusMessage: 'Cancelled by user' }
          : entry,
      ),
    );
  }, []);

  const executeIds = useCallback(
    async (targetIds: string[]) => {
      if (targetIds.length === 0) return;

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setIsRunning(true);
      setBatchError(null);

      // Prepare deduplicated names from already-completed items we are NOT re-running
      const targetSet = new Set(targetIds);
      const usedNames = new Set<string>();
      for (const entry of itemsRef.current) {
        if (!targetSet.has(entry.id) && entry.status === 'completed' && entry.output) {
          usedNames.add(entry.output.fileName.toLowerCase());
        }
      }

      // Reset target items to queued and revoke stale object URLs
      setItems((prev) =>
        prev.map((entry) => {
          if (!targetSet.has(entry.id)) return entry;
          if (entry.output?.objectUrl) {
            urlManagerRef.current.revoke(entry.output.objectUrl);
          }
          return {
            ...entry,
            status: 'queued',
            progressPercent: 0,
            statusMessage: 'Waiting in queue...',
            error: undefined,
            output: undefined,
          };
        }),
      );

      const snapshot = itemsRef.current.filter((entry) => targetSet.has(entry.id));
      const total = snapshot.length;
      const maxWorkers = Math.max(1, Math.min(concurrency, total));
      let cursor = 0;

      const processNext = async (): Promise<void> => {
        while (cursor < total && !controller.signal.aborted) {
          const currentIndex = cursor;
          cursor += 1;
          const entry = snapshot[currentIndex];
          if (!entry) break;

          setItems((prev) =>
            prev.map((item) =>
              item.id === entry.id
                ? {
                    ...item,
                    status: 'processing',
                    progressPercent: 5,
                    statusMessage: 'Processing locally...',
                    error: undefined,
                  }
                : item,
            ),
          );

          const itemController = new AbortController();
          const abortItemFromQueue = () => itemController.abort();
          controller.signal.addEventListener('abort', abortItemFromQueue, { once: true });
          itemAbortControllersRef.current.set(entry.id, itemController);

          try {
            const rawOutput = await processorRef.current({
              item: entry.fileItem,
              index: currentIndex,
              total,
              config: configRef.current,
              signal: itemController.signal,
              reportProgress: (percent, message) => {
                if (itemController.signal.aborted || controller.signal.aborted) return;
                const clamped = Math.max(0, Math.min(100, Math.round(percent)));
                setItems((prev) =>
                  prev.map((item) =>
                    item.id === entry.id
                      ? {
                          ...item,
                          progressPercent: clamped,
                          statusMessage: message ?? item.statusMessage,
                        }
                      : item,
                  ),
                );
              },
            });

            if (itemController.signal.aborted || controller.signal.aborted) {
              setItems((prev) =>
                prev.map((item) =>
                  item.id === entry.id
                    ? { ...item, status: 'cancelled', statusMessage: 'Cancelled by user' }
                    : item,
                ),
              );
              if (controller.signal.aborted) return;
              continue;
            }

            const uniqueName = deduplicateBatchFileName(rawOutput.fileName, usedNames);
            const isPreviewableMedia =
              rawOutput.mimeType.startsWith('image/') ||
              rawOutput.mimeType.startsWith('audio/') ||
              rawOutput.mimeType.startsWith('video/');
            const objectUrl = isPreviewableMedia
              ? urlManagerRef.current.create(rawOutput.blob)
              : undefined;
            const output: BatchFileOutput = {
              blob: rawOutput.blob,
              fileName: uniqueName,
              mimeType: rawOutput.mimeType,
              sizeBytes: rawOutput.sizeBytes ?? rawOutput.blob.size,
              objectUrl,
              summary: rawOutput.summary,
              metadata: rawOutput.metadata,
            };

            setItems((prev) =>
              prev.map((item) =>
                item.id === entry.id
                  ? {
                      ...item,
                      status: 'completed',
                      progressPercent: 100,
                      statusMessage: output.summary ?? 'Completed',
                      error: undefined,
                      output,
                    }
                  : item,
              ),
            );
          } catch (caught) {
            if (isAbortError(caught, itemController.signal) || isAbortError(caught, controller.signal)) {
              setItems((prev) =>
                prev.map((item) =>
                  item.id === entry.id
                    ? { ...item, status: 'cancelled', statusMessage: 'Cancelled by user' }
                    : item,
                ),
              );
              if (controller.signal.aborted) return;
              continue;
            }

            const message =
              caught instanceof Error ? caught.message : 'Failed to process this file.';
            setItems((prev) =>
              prev.map((item) =>
                item.id === entry.id
                  ? {
                      ...item,
                      status: 'failed',
                      progressPercent: 0,
                      statusMessage: undefined,
                      error: message,
                    }
                  : item,
              ),
            );
          } finally {
            controller.signal.removeEventListener('abort', abortItemFromQueue);
            itemAbortControllersRef.current.delete(entry.id);
          }
        }
      };

      try {
        await Promise.all(Array.from({ length: maxWorkers }, () => processNext()));
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
          setIsRunning(false);
        }
      }
    },
    [concurrency],
  );

  const runQueue = useCallback(
    async (reprocessCompleted = false) => {
      const targetIds = itemsRef.current
        .filter((entry) => reprocessCompleted || entry.status !== 'completed')
        .map((entry) => entry.id);
      await executeIds(targetIds);
    },
    [executeIds],
  );

  const retryItem = useCallback(
    async (id: string) => {
      await executeIds([id]);
    },
    [executeIds],
  );

  const retryFailed = useCallback(async () => {
    const failedIds = itemsRef.current
      .filter((entry) => entry.status === 'failed' || entry.status === 'cancelled')
      .map((entry) => entry.id);
    await executeIds(failedIds);
  }, [executeIds]);

  const downloadItem = useCallback((id: string) => {
    const entry = itemsRef.current.find((item) => item.id === id);
    if (!entry?.output) return;
    downloadBlob(entry.output.blob, entry.output.fileName);
  }, []);

  const downloadAllZip = useCallback(
    async (customZipName?: string) => {
      const completed = itemsRef.current.filter(
        (entry): entry is BatchQueueItem & { output: BatchFileOutput } =>
          entry.status === 'completed' && Boolean(entry.output),
      );
      if (completed.length === 0) return;

      setIsZipping(true);
      setBatchError(null);
      try {
        const toolOutputs: ToolOutputItem[] = completed.map((entry) => ({
          id: entry.id,
          label: entry.output.fileName,
          fileName: entry.output.fileName,
          mimeType: entry.output.mimeType,
          kind: entry.output.mimeType.startsWith('image/') ? 'image' : 'file',
          blob: entry.output.blob,
          sizeBytes: entry.output.sizeBytes,
        }));
        const archive = await createZipFromOutputs(toolOutputs, customZipName ?? zipFileName);
        downloadBlob(archive.blob, archive.fileName);
      } catch (err) {
        setBatchError(err instanceof Error ? err.message : 'Unable to build ZIP archive.');
      } finally {
        setIsZipping(false);
      }
    },
    [zipFileName],
  );

  const summary = useMemo(() => {
    let queued = 0;
    let processing = 0;
    let completed = 0;
    let failed = 0;
    let cancelled = 0;
    let progressTotal = 0;

    for (const item of items) {
      if (item.status === 'queued') queued += 1;
      else if (item.status === 'processing') processing += 1;
      else if (item.status === 'completed') completed += 1;
      else if (item.status === 'failed') failed += 1;
      else if (item.status === 'cancelled') cancelled += 1;
      progressTotal += item.status === 'completed' ? 100 : item.progressPercent;
    }

    const overallPercent = items.length > 0 ? Math.round(progressTotal / items.length) : 0;
    return {
      total: items.length,
      queued,
      processing,
      completed,
      failed,
      cancelled,
      overallPercent,
    };
  }, [items]);

  return {
    items,
    config,
    setConfig,
    isRunning,
    isZipping,
    validationErrors,
    validationWarnings,
    batchError,
    summary,
    addFiles,
    moveItem,
    removeItem,
    clearAll,
    runQueue,
    retryItem,
    retryFailed,
    cancelQueue,
    cancelItem,
    downloadItem,
    downloadAllZip,
    activeObjectUrlCount: () => urlManagerRef.current.count,
  };
}
