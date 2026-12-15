import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, FolderUp, Loader2, Save } from 'lucide-react';
import { ToolWorkspace } from '../../../components/engine/ToolWorkspace';
import { useToast } from '../../../hooks/useToast';
import { downloadBlob } from '../../../services/fileService';
import { consumeToolHandoff } from '../../../services/toolHandoffService';
import {
  removeBackgroundLocally,
  removeBackgroundSmartEdge,
} from '../../../services/image/imageBackgroundRemoval';
import {
  exportThumbnailBlob,
  type ImageElementCache,
} from '../../../services/image/thumbnail/thumbnailRenderer';
import {
  clearThumbnailDraft,
  loadThumbnailDraft,
  parseThumbnailProjectJson,
  saveThumbnailDraft,
  serializeThumbnailProject,
} from '../../../services/image/thumbnail/thumbnailStorage';
import {
  createInitialThumbnailDocument,
  getTemplateById,
} from '../../../services/image/thumbnail/thumbnailTemplates';
import {
  cloneThumbnailDocument,
  THUMBNAIL_HEIGHT,
  THUMBNAIL_WIDTH,
  type BackgroundLayerConfig,
  type BadgeLayer,
  type ExportFormat,
  type SelectedLayerTarget,
  type ShapeKind,
  type ShapeLayer,
  type SubjectLayer,
  type TextLayer,
  type ThumbnailDocument,
  type ThumbnailLayer,
  type ThumbnailStyleMood,
} from '../../../services/image/thumbnail/thumbnailTypes';
import type { ToolDefinition } from '../../../types/tool';
import ThumbnailCanvasStage from './ThumbnailCanvasStage';
import ThumbnailInspectorPanels, {
  type BgRemovalState,
  type StudioInspectorTab,
} from './ThumbnailInspectorPanels';

const MAX_HISTORY = 40;
const ACCEPTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

function validateImageUpload(file: File): string | null {
  const mime = (file.type || '').toLowerCase();
  const extOk = /\.(jpe?g|png|webp)$/i.test(file.name || '');
  if (!ACCEPTED_IMAGE_TYPES.has(mime) && !extOk) {
    return 'Unsupported image format. Please upload a JPG, JPEG, PNG, or WebP image.';
  }
  if (file.size <= 0) {
    return 'The selected image file is empty.';
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return 'Image exceeds the 25 MB browser safety limit. Please pick a smaller file.';
  }
  return null;
}

function readImageDimensions(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = window.setTimeout(() => resolve({ width: 460, height: 540 }), 2500);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve({
        width: img.naturalWidth || 460,
        height: img.naturalHeight || 540,
      });
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve({ width: 460, height: 540 });
    };
    img.src = url;
  });
}

function fitSubjectBox(naturalW: number, naturalH: number): { width: number; height: number } {
  const maxW = 540;
  const maxH = 610;
  const scale = Math.min(maxW / Math.max(1, naturalW), maxH / Math.max(1, naturalH));
  return {
    width: Math.max(140, Math.round(naturalW * scale)),
    height: Math.max(140, Math.round(naturalH * scale)),
  };
}

function makeLayerId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

interface YouTubeThumbnailStudioProps {
  tool: ToolDefinition;
}

export default function YouTubeThumbnailStudio({ tool }: YouTubeThumbnailStudioProps) {
  const { showToast } = useToast();
  const [imageCache] = useState<ImageElementCache>(() => new Map());
  const [doc, setDoc] = useState<ThumbnailDocument>(() =>
    createInitialThumbnailDocument('tpl-tech-ai'),
  );
  const [history, setHistory] = useState<ThumbnailDocument[]>(() => [
    createInitialThumbnailDocument('tpl-tech-ai'),
  ]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [selectedTarget, setSelectedTarget] = useState<SelectedLayerTarget>('tpl-tech-ai-headline');
  const [activeTab, setActiveTab] = useState<StudioInspectorTab>('templates');
  const [showSafeZones, setShowSafeZones] = useState(false);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('image/png');
  const [jpegQuality, setJpegQuality] = useState(0.95);
  const [isExporting, setIsExporting] = useState(false);
  const [savedDraftPrompt, setSavedDraftPrompt] = useState<{
    doc: ThumbnailDocument;
    savedAt: string;
  } | null>(() => loadThumbnailDraft());
  const [bgRemovalState, setBgRemovalState] = useState<BgRemovalState>({
    running: false,
    progress: 0,
    message: '',
    error: null,
  });

  // Stable refs used only inside callbacks / effects (never during render)
  const docRef = useRef(doc);
  useEffect(() => {
    docRef.current = doc;
  }, [doc]);

  const createdObjectUrlsRef = useRef<Set<string>>(new Set());
  const bgAbortRef = useRef<AbortController | null>(null);

  const trackObjectUrl = useCallback((blob: Blob): string => {
    const url = URL.createObjectURL(blob);
    createdObjectUrlsRef.current.add(url);
    return url;
  }, []);

  useEffect(() => {
    const urls = createdObjectUrlsRef.current;
    return () => {
      bgAbortRef.current?.abort();
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
      urls.clear();
    };
  }, []);

  const commitDocument = useCallback(
    (nextDoc: ThumbnailDocument) => {
      const snap = cloneThumbnailDocument(nextDoc);
      setDoc(snap);
      saveThumbnailDraft(snap);
      setSavedDraftPrompt(null);
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIndex + 1);
        const appended = [...sliced, snap];
        if (appended.length > MAX_HISTORY) {
          return appended.slice(appended.length - MAX_HISTORY);
        }
        return appended;
      });
      setHistoryIndex((idx) => Math.min(idx + 1, MAX_HISTORY - 1));
    },
    [historyIndex],
  );

  const commitCurrentDocToHistory = useCallback(() => {
    const snap = cloneThumbnailDocument(docRef.current);
    saveThumbnailDraft(snap);
    setSavedDraftPrompt(null);
    setHistory((prev) => {
      const sliced = prev.slice(0, historyIndex + 1);
      const appended = [...sliced, snap];
      if (appended.length > MAX_HISTORY) {
        return appended.slice(appended.length - MAX_HISTORY);
      }
      return appended;
    });
    setHistoryIndex((idx) => Math.min(idx + 1, MAX_HISTORY - 1));
  }, [historyIndex]);

  const handleUndo = useCallback(() => {
    if (historyIndex <= 0) return;
    const nextIdx = historyIndex - 1;
    setHistoryIndex(nextIdx);
    setDoc(cloneThumbnailDocument(history[nextIdx]));
  }, [history, historyIndex]);

  const handleRedo = useCallback(() => {
    if (historyIndex >= history.length - 1) return;
    const nextIdx = historyIndex + 1;
    setHistoryIndex(nextIdx);
    setDoc(cloneThumbnailDocument(history[nextIdx]));
  }, [history, historyIndex]);

  const handleSelectTarget = useCallback((target: SelectedLayerTarget) => {
    setSelectedTarget(target);
    if (target === 'background') {
      setActiveTab((prev) => (prev === 'layers' ? prev : 'background'));
    } else if (target) {
      const found = docRef.current.layers.find((l) => l.id === target);
      if (found) {
        setActiveTab((prev) => {
          if (prev === 'layers') return prev;
          return found.type === 'subject' ? 'subject' : 'text';
        });
      }
    }
  }, []);

  const handleLoadTemplate = useCallback(
    (templateId: string) => {
      const fresh = createInitialThumbnailDocument(templateId);
      commitDocument(fresh);
      const headline = fresh.layers.find((l) => l.type === 'text');
      setSelectedTarget(headline?.id ?? fresh.layers[0]?.id ?? 'background');
      setBgRemovalState({ running: false, progress: 0, message: '', error: null });
    },
    [commitDocument],
  );

  const handleResetDesign = useCallback(() => {
    const fresh = createInitialThumbnailDocument(docRef.current.templateId);
    commitDocument(fresh);
    const headline = fresh.layers.find((l) => l.type === 'text');
    setSelectedTarget(headline?.id ?? 'background');
    showToast({
      title: 'Design reset',
      description: 'Restored template background, subject, and text layers.',
      variant: 'info',
    });
  }, [commitDocument, showToast]);

  const handleApplyStyleMood = useCallback(
    (mood: ThumbnailStyleMood) => {
      const current = cloneThumbnailDocument(docRef.current);
      current.background.scrimColor = mood.scrimColor;
      let textCount = 0;
      current.layers = current.layers.map((layer) => {
        if (layer.type === 'text') {
          textCount += 1;
          return {
            ...layer,
            color: textCount === 1 ? mood.headlineColor : mood.subtitleColor,
          };
        }
        if (layer.type === 'badge') {
          return {
            ...layer,
            backgroundColor: mood.badgeBg,
            textColor: mood.badgeText,
          };
        }
        if (layer.type === 'subject') {
          return {
            ...layer,
            glowColor: mood.glowColor,
          };
        }
        if (layer.type === 'shape') {
          return {
            ...layer,
            fillColor: mood.accentColor,
          };
        }
        return layer;
      });
      commitDocument(current);
    },
    [commitDocument],
  );

  const handleUpdateBackground = useCallback(
    (patch: Partial<BackgroundLayerConfig>, commit = true) => {
      const next: ThumbnailDocument = {
        ...docRef.current,
        background: { ...docRef.current.background, ...patch },
      };
      if (commit) {
        commitDocument(next);
      } else {
        setDoc(next);
      }
    },
    [commitDocument],
  );

  const handleUploadBackgroundFile = useCallback(
    (file: File) => {
      const err = validateImageUpload(file);
      if (err) {
        showToast({ title: 'Invalid background image', description: err, variant: 'error' });
        return;
      }
      const objectUrl = trackObjectUrl(file);
      handleUpdateBackground(
        {
          mode: 'image',
          visible: true,
          imageUrl: objectUrl,
          imageName: file.name,
          zoom: 100,
          panX: 0,
          panY: 0,
        },
        true,
      );
      setSelectedTarget('background');
      showToast({
        title: 'Background updated',
        description: `Loaded "${file.name}" into the background layer.`,
        variant: 'success',
      });
    },
    [handleUpdateBackground, showToast, trackObjectUrl],
  );

  const handleRemoveBackgroundImage = useCallback(() => {
    handleUpdateBackground(
      {
        mode: 'gradient',
        imageUrl: null,
        imageName: '',
      },
      true,
    );
  }, [handleUpdateBackground]);

  const handleUpdateLayerLive = useCallback((layerId: string, patch: Partial<ThumbnailLayer>) => {
    setDoc((prev) => ({
      ...prev,
      layers: prev.layers.map((layer) =>
        layer.id === layerId ? ({ ...layer, ...patch } as ThumbnailLayer) : layer,
      ),
    }));
  }, []);

  const handleUpdateLayer = useCallback(
    (layerId: string, patch: Partial<ThumbnailLayer>, commit = true) => {
      const next: ThumbnailDocument = {
        ...docRef.current,
        layers: docRef.current.layers.map((layer) =>
          layer.id === layerId ? ({ ...layer, ...patch } as ThumbnailLayer) : layer,
        ),
      };
      if (commit) {
        commitDocument(next);
      } else {
        setDoc(next);
      }
    },
    [commitDocument],
  );

  const runBackgroundRemovalForLayer = useCallback(
    async (layerId: string, sourceBlob: Blob, engine: 'neural' | 'smart-edge') => {
      bgAbortRef.current?.abort();
      const controller = new AbortController();
      bgAbortRef.current = controller;

      setBgRemovalState({
        running: true,
        progress: 6,
        message:
          engine === 'neural'
            ? 'Preparing local AI cutout engine…'
            : 'Running instant offline smart-edge cutout…',
        error: null,
      });

      try {
        const result =
          engine === 'neural'
            ? await removeBackgroundLocally(sourceBlob, {
                model: 'isnet_quint8',
                signal: controller.signal,
                onProgress: (p) => {
                  setBgRemovalState({
                    running: true,
                    progress: Math.max(5, Math.min(99, p.percent ?? 25)),
                    message: p.message || 'Removing background locally…',
                    error: null,
                  });
                },
              })
            : await removeBackgroundSmartEdge(sourceBlob, {
                tolerance: 32,
                feather: 2,
                removeInterior: false,
                onProgress: (p) => {
                  setBgRemovalState({
                    running: true,
                    progress: Math.max(5, Math.min(99, p.percent ?? 35)),
                    message: p.message || 'Removing backdrop…',
                    error: null,
                  });
                },
              });

        if (controller.signal.aborted) {
          return;
        }

        const cutoutUrl = trackObjectUrl(result.blob);
        const fitted = fitSubjectBox(result.width, result.height);
        const next: ThumbnailDocument = {
          ...docRef.current,
          layers: docRef.current.layers.map((layer) => {
            if (layer.id !== layerId || layer.type !== 'subject') return layer;
            return {
              ...layer,
              imageUrl: cutoutUrl,
              hasRemovedBg: true,
              width: fitted.width,
              height: fitted.height,
            };
          }),
        };
        commitDocument(next);
        setBgRemovalState({
          running: false,
          progress: 100,
          message: 'Background removed locally.',
          error: null,
        });
        showToast({
          title: 'Subject cutout ready',
          description: 'Transparent PNG subject placed on canvas.',
          variant: 'success',
        });
      } catch (err) {
        const isAbort =
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === 'AbortError') ||
          (err instanceof Error && /cancel|abort/i.test(err.message));

        if (isAbort) {
          setBgRemovalState({
            running: false,
            progress: 0,
            message: '',
            error: null,
          });
          showToast({
            title: 'Background removal cancelled',
            description: 'Your original subject image remains unchanged.',
            variant: 'info',
          });
          return;
        }

        const message =
          err instanceof Error
            ? err.message
            : 'Local background removal could not complete. Try Smart Edge or a smaller photo.';
        setBgRemovalState({
          running: false,
          progress: 0,
          message: '',
          error: message,
        });
      } finally {
        if (bgAbortRef.current === controller) {
          bgAbortRef.current = null;
        }
      }
    },
    [commitDocument, showToast, trackObjectUrl],
  );

  const handleUploadSubjectFile = useCallback(
    async (file: File, options: { mode: 'replace' | 'add'; autoRemoveBg: boolean }) => {
      const err = validateImageUpload(file);
      if (err) {
        showToast({ title: 'Invalid subject image', description: err, variant: 'error' });
        return;
      }

      const objectUrl = trackObjectUrl(file);
      const dims = options.autoRemoveBg
        ? { width: 460, height: 540 }
        : await readImageDimensions(objectUrl);
      const fitted = fitSubjectBox(dims.width, dims.height);

      const existingSubjects = docRef.current.layers.filter(
        (l): l is SubjectLayer => l.type === 'subject',
      );
      const selectedSubject =
        selectedTarget && selectedTarget !== 'background'
          ? existingSubjects.find((s) => s.id === selectedTarget)
          : existingSubjects[existingSubjects.length - 1];

      let targetLayerId: string;
      const current = cloneThumbnailDocument(docRef.current);

      if (options.mode === 'replace' && selectedSubject) {
        targetLayerId = selectedSubject.id;
        current.layers = current.layers.map((layer) =>
          layer.id === selectedSubject.id && layer.type === 'subject'
            ? {
                ...layer,
                name: file.name.replace(/\.[^.]+$/, '') || layer.name,
                imageUrl: objectUrl,
                originalImageUrl: objectUrl,
                hasRemovedBg: false,
                width: fitted.width,
                height: fitted.height,
                isObjectUrl: true,
              }
            : layer,
        );
      } else {
        targetLayerId = makeLayerId('subject');
        const newSubject: SubjectLayer = {
          id: targetLayerId,
          type: 'subject',
          name: file.name.replace(/\.[^.]+$/, '') || `Subject ${existingSubjects.length + 1}`,
          visible: true,
          locked: false,
          opacity: 1,
          x: existingSubjects.length > 0 ? 740 : 960,
          y: 400,
          width: fitted.width,
          height: fitted.height,
          rotation: 0,
          imageUrl: objectUrl,
          originalImageUrl: objectUrl,
          hasRemovedBg: false,
          flipX: false,
          glowEnabled: true,
          glowColor: '#38BDF8',
          glowBlur: 24,
          shadowEnabled: true,
          isObjectUrl: true,
        };
        current.layers.push(newSubject);
      }

      commitDocument(current);
      setSelectedTarget(targetLayerId);
      setActiveTab('subject');

      if (options.autoRemoveBg) {
        await runBackgroundRemovalForLayer(targetLayerId, file, 'neural');
      }
    },
    [commitDocument, showToast, runBackgroundRemovalForLayer, selectedTarget, trackObjectUrl],
  );

  const handleRunAutoBgRemovalOnSelected = useCallback(
    async (engine: 'neural' | 'smart-edge') => {
      const subjects = docRef.current.layers.filter((l): l is SubjectLayer => l.type === 'subject');
      const target =
        selectedTarget && selectedTarget !== 'background'
          ? subjects.find((s) => s.id === selectedTarget) ?? subjects[subjects.length - 1]
          : subjects[subjects.length - 1];

      if (!target) return;
      const sourceUrl = target.originalImageUrl || target.imageUrl;
      try {
        const res = await fetch(sourceUrl);
        if (!res.ok) throw new Error('Unable to read the selected subject image for cutout.');
        const blob = await res.blob();
        await runBackgroundRemovalForLayer(target.id, blob, engine);
      } catch (err) {
        setBgRemovalState({
          running: false,
          progress: 0,
          message: '',
          error: err instanceof Error ? err.message : 'Unable to read subject image.',
        });
      }
    },
    [runBackgroundRemovalForLayer, selectedTarget],
  );

  const handleCancelBgRemoval = useCallback(() => {
    bgAbortRef.current?.abort();
  }, []);

  const handleRestoreOriginalSubject = useCallback(
    (layerId: string) => {
      const target = docRef.current.layers.find(
        (l): l is SubjectLayer => l.id === layerId && l.type === 'subject',
      );
      if (!target?.originalImageUrl) return;
      handleUpdateLayer(
        layerId,
        { imageUrl: target.originalImageUrl, hasRemovedBg: false },
        true,
      );
    },
    [handleUpdateLayer],
  );

  const handleRenameLayer = useCallback(
    (layerId: string, name: string) => {
      handleUpdateLayer(layerId, { name }, true);
    },
    [handleUpdateLayer],
  );

  const handleMoveLayer = useCallback(
    (layerId: string, direction: 'up' | 'down') => {
      const current = cloneThumbnailDocument(docRef.current);
      const idx = current.layers.findIndex((l) => l.id === layerId);
      if (idx < 0) return;
      const swapWith = direction === 'up' ? idx + 1 : idx - 1;
      if (swapWith < 0 || swapWith >= current.layers.length) return;
      const temp = current.layers[idx];
      current.layers[idx] = current.layers[swapWith];
      current.layers[swapWith] = temp;
      commitDocument(current);
    },
    [commitDocument],
  );

  const handleToggleLayerVisible = useCallback(
    (layerId: string) => {
      const found = docRef.current.layers.find((l) => l.id === layerId);
      if (!found) return;
      handleUpdateLayer(layerId, { visible: !found.visible }, true);
    },
    [handleUpdateLayer],
  );

  const handleToggleLayerLock = useCallback(
    (layerId: string) => {
      const found = docRef.current.layers.find((l) => l.id === layerId);
      if (!found) return;
      handleUpdateLayer(layerId, { locked: !found.locked }, true);
    },
    [handleUpdateLayer],
  );

  const handleDuplicateLayer = useCallback(
    (layerId: string) => {
      const current = cloneThumbnailDocument(docRef.current);
      const idx = current.layers.findIndex((l) => l.id === layerId);
      if (idx < 0) return;
      const orig = current.layers[idx];
      const copy: ThumbnailLayer = {
        ...orig,
        id: makeLayerId(orig.type),
        name: `${orig.name} Copy`,
        locked: false,
        x: Math.min(THUMBNAIL_WIDTH - 80, orig.x + 28),
        y: Math.min(THUMBNAIL_HEIGHT - 60, orig.y + 28),
      };
      current.layers.splice(idx + 1, 0, copy);
      commitDocument(current);
      setSelectedTarget(copy.id);
    },
    [commitDocument],
  );

  const handleDeleteLayer = useCallback(
    (layerId: string) => {
      const found = docRef.current.layers.find((l) => l.id === layerId);
      if (!found || found.locked) return;
      const current = cloneThumbnailDocument(docRef.current);
      current.layers = current.layers.filter((l) => l.id !== layerId);
      commitDocument(current);
      if (selectedTarget === layerId) {
        setSelectedTarget(current.layers[current.layers.length - 1]?.id ?? 'background');
      }
    },
    [commitDocument, selectedTarget],
  );

  const handleDuplicateSelected = useCallback(() => {
    if (selectedTarget && selectedTarget !== 'background') {
      handleDuplicateLayer(selectedTarget);
    }
  }, [handleDuplicateLayer, selectedTarget]);

  const handleDeleteSelected = useCallback(() => {
    if (selectedTarget && selectedTarget !== 'background') {
      handleDeleteLayer(selectedTarget);
    }
  }, [handleDeleteLayer, selectedTarget]);

  const handleAddText = useCallback(() => {
    const current = cloneThumbnailDocument(docRef.current);
    const count = current.layers.filter((l) => l.type === 'text').length + 1;
    const textLayer: TextLayer = {
      id: makeLayerId('text'),
      type: 'text',
      name: `Text Layer ${count}`,
      visible: true,
      locked: false,
      opacity: 1,
      x: 420,
      y: 260 + (count % 3) * 70,
      width: 560,
      height: 120,
      rotation: 0,
      text: 'NEW HEADLINE',
      fontFamily: 'impact-sans',
      fontWeight: 900,
      fontSize: 72,
      color: '#FFFFFF',
      align: 'left',
      strokeColor: '#020617',
      strokeWidth: 7,
      shadowEnabled: true,
      shadowColor: 'rgba(2, 6, 23, 0.85)',
      shadowBlur: 18,
      backgroundColor: null,
      backgroundPadding: 12,
      lineHeight: 1.08,
      letterSpacing: 0,
      uppercase: true,
    };
    current.layers.push(textLayer);
    commitDocument(current);
    setSelectedTarget(textLayer.id);
    setActiveTab('text');
  }, [commitDocument]);

  const handleAddBadge = useCallback(() => {
    const current = cloneThumbnailDocument(docRef.current);
    const count = current.layers.filter((l) => l.type === 'badge').length + 1;
    const badge: BadgeLayer = {
      id: makeLayerId('badge'),
      type: 'badge',
      name: `Badge ${count}`,
      visible: true,
      locked: false,
      opacity: 1,
      x: 320,
      y: 125 + (count % 3) * 45,
      width: 240,
      height: 52,
      rotation: -3,
      text: 'MUST WATCH',
      backgroundColor: '#EF4444',
      textColor: '#FFFFFF',
      borderColor: '#FFFFFF',
      fontSize: 22,
      borderRadius: 10,
      fontWeight: 900,
    };
    current.layers.push(badge);
    commitDocument(current);
    setSelectedTarget(badge.id);
    setActiveTab('text');
  }, [commitDocument]);

  const handleAddShape = useCallback(
    (kind: ShapeKind) => {
      const current = cloneThumbnailDocument(docRef.current);
      const count = current.layers.filter((l) => l.type === 'shape').length + 1;
      const shape: ShapeLayer = {
        id: makeLayerId('shape'),
        type: 'shape',
        name: `${kind.replace('-', ' ')} ${count}`,
        visible: true,
        locked: false,
        opacity: 0.92,
        x: 640,
        y: 360,
        width: kind === 'line' ? 320 : 150,
        height: kind === 'line' ? 10 : kind === 'arrow' ? 76 : 150,
        rotation: 0,
        shape: kind,
        fillColor: '#F59E0B',
        strokeColor: '#FFFFFF',
        strokeWidth: kind === 'arrow' ? 3 : 0,
        borderRadius: 16,
      };
      current.layers.push(shape);
      commitDocument(current);
      setSelectedTarget(shape.id);
      setActiveTab('text');
    },
    [commitDocument],
  );

  // Keyboard shortcuts (Ctrl+Z / Ctrl+Y / Delete when not typing inside inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditingInput) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedTarget && selectedTarget !== 'background') {
          e.preventDefault();
          handleDeleteSelected();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDeleteSelected, handleRedo, handleUndo, selectedTarget]);

  // Ingest image transferred from another tool (e.g., Background Removal -> YouTube Thumbnail Maker)
  const handoffCheckedRef = useRef(false);
  useEffect(() => {
    if (handoffCheckedRef.current) return;
    handoffCheckedRef.current = true;
    const handoff = consumeToolHandoff('youtube-thumbnail-maker');
    if (handoff && handoff.file.type.startsWith('image/')) {
      void handleUploadSubjectFile(handoff.file, { mode: 'add', autoRemoveBg: false }).then(() => {
        showToast({
          title: 'Imported from previous tool',
          description: `Added "${handoff.file.name}" as a subject layer.`,
          variant: 'success',
        });
      });
    }
  }, [handleUploadSubjectFile, showToast]);

  // Allow pasting an image from clipboard (Ctrl+V / Cmd+V) directly onto the studio canvas
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isEditingInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditingInput) return;

      const items = event.clipboardData?.items;
      const files = event.clipboardData?.files;
      let pastedImage: File | null = null;
      if (files && files.length > 0 && files[0].type.startsWith('image/')) {
        pastedImage = files[0];
      } else if (items) {
        for (let i = 0; i < items.length; i += 1) {
          if (items[i].type.startsWith('image/')) {
            const raw = items[i].getAsFile();
            if (raw) {
              pastedImage = raw.name
                ? raw
                : new File([raw], `pasted-subject-${Date.now()}.png`, { type: raw.type });
              break;
            }
          }
        }
      }
      if (!pastedImage) return;
      event.preventDefault();
      void handleUploadSubjectFile(pastedImage, { mode: 'add', autoRemoveBg: false });
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleUploadSubjectFile]);

  const handleExportProjectJson = () => {
    const json = serializeThumbnailProject(docRef.current);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    downloadBlob(blob, `tuttotools-thumbnail-project-${Date.now()}.json`);
    showToast({
      title: 'Project saved as JSON',
      description: 'Reload this editable design anytime with Load Project.',
      variant: 'success',
    });
  };

  const handleImportProjectJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const raw = await file.text();
      const loaded = parseThumbnailProjectJson(raw);
      commitDocument(loaded);
      const firstText = loaded.layers.find((l) => l.type === 'text');
      setSelectedTarget(firstText?.id ?? loaded.layers[0]?.id ?? 'background');
      showToast({
        title: 'Project loaded',
        description: `Restored editable layers from "${file.name}".`,
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Invalid project file',
        description: err instanceof Error ? err.message : 'Unable to read project JSON.',
        variant: 'error',
      });
    }
  };

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const blob = await exportThumbnailBlob(
        docRef.current,
        exportFormat,
        exportFormat === 'image/png' ? 1 : jpegQuality,
        imageCache,
      );
      const ext =
        exportFormat === 'image/png' ? 'png' : exportFormat === 'image/jpeg' ? 'jpg' : 'webp';
      const tpl = getTemplateById(docRef.current.templateId);
      const slug = tpl ? tpl.categoryId : 'custom';
      downloadBlob(blob, `youtube-thumbnail-${slug}-1280x720.${ext}`);
      showToast({
        title: 'Thumbnail exported (1280×720)',
        description: `Downloaded full-resolution ${ext.toUpperCase()} with no watermark.`,
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Export failed',
        description: err instanceof Error ? err.message : 'Unable to export thumbnail image.',
        variant: 'error',
      });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <ToolWorkspace tool={tool}>
      <div className="space-y-4">
        {/* Saved Draft Restore Prompt */}
        {savedDraftPrompt && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50/80 px-4 py-2.5 text-xs text-sky-950 dark:border-sky-800/70 dark:bg-sky-950/35 dark:text-sky-100">
            <span>You have an auto-saved thumbnail draft in this browser.</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  commitDocument(savedDraftPrompt.doc);
                  setSavedDraftPrompt(null);
                  showToast({
                    title: 'Draft restored',
                    description: 'Loaded your saved thumbnail layers.',
                    variant: 'success',
                  });
                }}
                className="min-h-8 rounded-lg bg-sky-600 px-3 py-1 font-semibold text-white hover:bg-sky-700"
              >
                Restore Draft
              </button>
              <button
                type="button"
                onClick={() => {
                  clearThumbnailDraft();
                  setSavedDraftPrompt(null);
                }}
                className="min-h-8 rounded-lg border border-sky-300 px-2.5 py-1 font-semibold text-sky-800 hover:bg-sky-100 dark:border-sky-700 dark:text-sky-200 dark:hover:bg-sky-900/50"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Export & Project Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
              YouTube Thumbnail Design Studio
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {THUMBNAIL_WIDTH} × {THUMBNAIL_HEIGHT} px (16:9) · 12 Photographic Templates · Local AI
              Cutout · Auto-Save
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportProjectJson}
              title="Save editable project file (.json)"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Save className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Save Project</span>
            </button>
            <label
              title="Load editable project file (.json)"
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <FolderUp className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Load Project</span>
              <input
                type="file"
                accept="application/json,.json"
                aria-label="Import thumbnail project JSON"
                className="sr-only"
                onChange={(e) => void handleImportProjectJson(e)}
              />
            </label>
            <select
              aria-label="Export image format"
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value as ExportFormat)}
              className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="image/png">PNG (Lossless · Transparent)</option>
              <option value="image/jpeg">JPEG (High Quality · Small)</option>
              <option value="image/webp">WebP (Modern HD)</option>
            </select>

            {exportFormat !== 'image/png' && (
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300">
                <span>Quality {Math.round(jpegQuality * 100)}%</span>
                <input
                  type="range"
                  aria-label="Export quality"
                  min={75}
                  max={100}
                  value={Math.round(jpegQuality * 100)}
                  onChange={(e) => setJpegQuality(Number(e.target.value) / 100)}
                  className="w-20 accent-sky-600"
                />
              </label>
            )}

            <button
              type="button"
              onClick={handleExport}
              disabled={isExporting}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-sky-700 disabled:opacity-60"
            >
              {isExporting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              <span>Download Thumbnail (1280×720)</span>
            </button>
          </div>
        </div>

        {/* Responsive Editor Split Layout: Live Canvas + Tabbed Inspector */}
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
          <div className="xl:col-span-7">
            <ThumbnailCanvasStage
              doc={doc}
              selectedTarget={selectedTarget}
              showSafeZones={showSafeZones}
              canUndo={historyIndex > 0}
              canRedo={historyIndex < history.length - 1}
              imageCache={imageCache}
              onSelectTarget={handleSelectTarget}
              onUpdateLayerLive={handleUpdateLayerLive}
              onCommitHistory={commitCurrentDocToHistory}
              onToggleSafeZones={() => setShowSafeZones((prev) => !prev)}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onDuplicateSelected={handleDuplicateSelected}
              onDeleteSelected={handleDeleteSelected}
              onResetDesign={handleResetDesign}
            />
          </div>

          <div className="xl:col-span-5">
            <ThumbnailInspectorPanels
              activeTab={activeTab}
              onChangeTab={setActiveTab}
              doc={doc}
              selectedTarget={selectedTarget}
              bgRemovalState={bgRemovalState}
              onSelectTarget={handleSelectTarget}
              onLoadTemplate={handleLoadTemplate}
              onApplyStyleMood={handleApplyStyleMood}
              onUpdateBackground={handleUpdateBackground}
              onUploadBackgroundFile={handleUploadBackgroundFile}
              onRemoveBackgroundImage={handleRemoveBackgroundImage}
              onUploadSubjectFile={handleUploadSubjectFile}
              onRunAutoBgRemovalOnSelected={handleRunAutoBgRemovalOnSelected}
              onCancelBgRemoval={handleCancelBgRemoval}
              onRestoreOriginalSubject={handleRestoreOriginalSubject}
              onUpdateLayer={handleUpdateLayer}
              onRenameLayer={handleRenameLayer}
              onMoveLayer={handleMoveLayer}
              onToggleLayerVisible={handleToggleLayerVisible}
              onToggleLayerLock={handleToggleLayerLock}
              onDuplicateLayer={handleDuplicateLayer}
              onDeleteLayer={handleDeleteLayer}
              onToggleBackgroundVisible={() =>
                handleUpdateBackground({ visible: !doc.background.visible }, true)
              }
              onToggleBackgroundLock={() =>
                handleUpdateBackground({ locked: !doc.background.locked }, true)
              }
              onAddText={handleAddText}
              onAddBadge={handleAddBadge}
              onAddShape={handleAddShape}
            />
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
}
