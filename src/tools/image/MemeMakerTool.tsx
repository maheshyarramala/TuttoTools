import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crosshair,
  Download,
  Film,
  Image as ImageIcon,
  LayoutTemplate,
  Layers,
  Music,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  Shield,
  Square,
  Trash2,
  Type,
  Undo2,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ToolWorkspace } from '../../components/engine';
import type { ToolWorkspaceProps } from '../../types/tool';
import type { SupportedExportMime } from '../../services/image/imageValidation';
import { downloadBlob, formatFileSize, sanitizeFilename } from '../../services/fileService';
import { ensureMemeMakerFontsLoaded } from '../../services/image/memeFonts';
import {
  MEME_SOCIAL_SIZES,
  getOriginalMemeCanvasDimensions,
  type CollageLayoutId,
  type MemeBadgeLayer,
  type MemeBrandKit,
  type MemeDocumentState,
  type MemeDrawingKind,
  type MemeDrawingLayer,
  type MemePrivacyMask,
  type MemeFooterBarConfig,
  type MemeLogoConfig,
  type MemeNewsTickerConfig,
  type MemePhotoSlotState,
  type MemeSocialSizeId,
  type MemeStickerLayer,
  type MemeTemplatePreset,
  type MemeTextLayer,
  type MemeVideoSettings,
} from '../../services/image/memeMakerTypes';
import { MemeLayersPanel, type MemeLayerAction } from '../../components/image/memeMaker/MemeLayersPanel';
import {
  DEFAULT_NEWS_TICKER,
  DEFAULT_VIDEO_SETTINGS,
  MEME_TEMPLATES,
  createEmptySlot,
  createSlotsForLayout,
} from '../../services/image/memeTemplates';
import {
  computeSlotPixelRects,
  disposeMemeImageCache,
  exportMemeCanvas,
  renderMemeDocumentToCanvas,
  validateAndDecodeMemeImage,
  type MemeHitTarget,
  type MemeHitTargetKind,
} from '../../services/image/memeRenderer';
import {
  MAX_MEME_GIF_DURATION_SEC,
  MAX_MEME_VIDEO_DURATION_SEC,
  exportMemeAnimatedGif,
  exportMemeVideo,
  getBestVideoExportFormat,
  revokeMemeObjectUrl,
  validateAndLoadMemeAudio,
  validateAndLoadMemeVideo,
} from '../../services/image/memeVideoExporter';
import {
  deleteCustomMemeTemplate,
  listCustomMemeTemplates,
  loadCustomMemeTemplate,
  loadMemeBrandKit,
  loadMemeRecovery,
  clearMemeRecovery,
  saveMemeRecovery,
  saveCustomMemeTemplate,
  saveMemeBrandKit,
  type MemeRecoverySnapshot,
  type SavedMemeTemplateSummary,
} from '../../services/image/memeStorage';
import { MemeTemplatesPanel } from '../../components/image/memeMaker/MemeTemplatesPanel';
import { MemePhotosPanel } from '../../components/image/memeMaker/MemePhotosPanel';
import { MemeTextPanel } from '../../components/image/memeMaker/MemeTextPanel';
import { MemeBrandPanel } from '../../components/image/memeMaker/MemeBrandPanel';

type InspectorTab = 'templates' | 'photos' | 'text' | 'brand' | 'layers';
type StudioMode = 'photo' | 'video';

interface HistoryState {
  past: MemeDocumentState[];
  present: MemeDocumentState;
  future: MemeDocumentState[];
}

interface UploadedSlotMedia {
  mediaType: 'image' | 'video';
  imageDataUrl: string | null;
  videoObjectUrl: string | null;
  videoDuration?: number;
  fileName: string;
  naturalWidth: number;
  naturalHeight: number;
}

const MAX_HISTORY_STEPS = 40;

function createInitialDoc(): MemeDocumentState {
  const defaultTemplate = MEME_TEMPLATES[0];
  return defaultTemplate.createState();
}

function clamp01(value: number): number {
  return Math.max(0.02, Math.min(0.98, value));
}

function generateLayerId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function isVideoFile(file: File): boolean {
  return file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogv|ogg)$/i.test(file.name);
}

function getEffectiveVideoDuration(doc: MemeDocumentState): number {
  const vs = doc.videoSettings ?? DEFAULT_VIDEO_SETTINGS;
  const start = Math.max(0, vs.trimStartSec || 0);
  const raw = vs.trimEndSec > start ? vs.trimEndSec - start : vs.durationSec || 8;
  return Math.max(1, Math.min(MAX_MEME_VIDEO_DURATION_SEC, raw));
}

const MemeMakerTool: React.FC<ToolWorkspaceProps> = ({ tool }) => {

  const [history, setHistory] = useState<HistoryState>(() => ({
    past: [],
    present: createInitialDoc(),
    future: [],
  }));
  const doc = history.present;

  const [mode, setMode] = useState<StudioMode>('photo');
  const [activeTab, setActiveTab] = useState<InspectorTab>('templates');
  const [selectedTarget, setSelectedTarget] = useState<{ kind: MemeHitTargetKind; id: string } | null>(
    () => (doc.textLayers[0] ? { kind: 'text', id: doc.textLayers[0].id } : null),
  );
  const [previewZoom, setPreviewZoom] = useState<number>(1);
  const [exportFormat, setExportFormat] = useState<SupportedExportMime>('image/png');
  const [exportQuality, setExportQuality] = useState<number>(0.92);
  const [videoExportTarget, setVideoExportTarget] = useState<'video' | 'gif'>('video');
  const [videoExportProgress, setVideoExportProgress] = useState<{ percent: number; message: string } | null>(
    null,
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTimeSec, setCurrentTimeSec] = useState<number>(0);

  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isCopying, setIsCopying] = useState<boolean>(false);
  const [copiedJustNow, setCopiedJustNow] = useState<boolean>(false);
  const [showSafeZone, setShowSafeZone] = useState<boolean>(false);
  const [drawingTool, setDrawingTool] = useState<'select' | MemeDrawingKind>('select');
  const [drawingColor, setDrawingColor] = useState('#ef4444');
  const [drawingWidth, setDrawingWidth] = useState(8);
  const [drawingPreview, setDrawingPreview] = useState<MemeDrawingLayer | null>(null);
  const [privacyTool, setPrivacyTool] = useState<'none' | 'blur' | 'pixelate'>('none');
  const [privacyIntensity, setPrivacyIntensity] = useState(3);
  const [privacyPreview, setPrivacyPreview] = useState<MemePrivacyMask | null>(null);
  const [snapGuides, setSnapGuides] = useState<{ vertical?: boolean; horizontal?: boolean } | null>(
    null,
  );
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);
  const [fontRevision, setFontRevision] = useState<number>(0);

  const [hasSavedBrandKit, setHasSavedBrandKit] = useState<boolean>(() => Boolean(loadMemeBrandKit()));
  const [brandKitFeedback, setBrandKitFeedback] = useState<string | null>(null);
  const [savedTemplates, setSavedTemplates] = useState<SavedMemeTemplateSummary[]>([]);
  const [recoverySnapshot, setRecoverySnapshot] = useState<MemeRecoverySnapshot | null>(null);
  const [recoveryChecked, setRecoveryChecked] = useState(false);
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const skipFirstAutosaveRef = useRef(true);

  const bestVideoFormat = useMemo(() => getBestVideoExportFormat(), []);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const videoCacheRef = useRef<Map<string, HTMLVideoElement>>(new Map());
  const bgAudioRef = useRef<HTMLAudioElement | null>(null);
  const bgAudioInputRef = useRef<HTMLInputElement | null>(null);
  const createdObjectUrlsRef = useRef<Set<string>>(new Set());
  const exportAbortRef = useRef<AbortController | null>(null);
  const currentTimeRef = useRef<number>(0);
  const hitTargetsRef = useRef<MemeHitTarget[]>([]);
  const dragStateRef = useRef<{
    kind: MemeHitTargetKind;
    id: string;
    startCanvasX: number;
    startCanvasY: number;
    origX: number;
    origY: number;
    moved: boolean;
    mode?: 'move' | 'resize-text' | 'rotate-text';
    origFontSize?: number;
    origRotation?: number;
    centerX?: number;
    centerY?: number;
    startDistance?: number;
    startAngle?: number;
  } | null>(null);
  const drawingGestureRef = useRef<{ pointerId: number; drawing: MemeDrawingLayer } | null>(null);
  const privacyGestureRef = useRef<{ pointerId: number; startX: number; startY: number; mask: MemePrivacyMask } | null>(null);
  const photoPointerPositionsRef = useRef<Map<number, { nx: number; ny: number }>>(new Map());
  const photoGestureRef = useRef<{
    slotIndex: number;
    startCanvasX: number;
    startCanvasY: number;
    origPanX: number;
    origPanY: number;
    moved: boolean;
    pinchStartDistance: number;
    pinchStartZoom: number;
  } | null>(null);
  const draftBaseRef = useRef<MemeDocumentState | null>(null);

  const videoSettings = doc.videoSettings ?? DEFAULT_VIDEO_SETTINGS;
  const effectiveDurationSec = getEffectiveVideoDuration(doc);

  // Release all locally created Object URLs and media elements on unmount
  useEffect(() => {
    const videoCache = videoCacheRef.current;
    const imageCache = imageCacheRef.current;
    const urls = createdObjectUrlsRef.current;
    return () => {
      exportAbortRef.current?.abort();
      for (const vid of videoCache.values()) {
        vid.pause();
        vid.removeAttribute('src');
        try {
          vid.load();
        } catch {
          // Ignore JSDOM cleanup errors
        }
      }
      videoCache.clear();
      disposeMemeImageCache(imageCache);
      if (bgAudioRef.current) {
        bgAudioRef.current.pause();
        bgAudioRef.current.removeAttribute('src');
        bgAudioRef.current = null;
      }
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
      urls.clear();
    };
  }, []);

  const ensurePreviewVideoElement = useCallback((url: string, muted: boolean): HTMLVideoElement => {
    let el = videoCacheRef.current.get(url);
    if (!el) {
      el = document.createElement('video');
      el.src = url;
      el.preload = 'auto';
      el.playsInline = true;
      el.loop = true;
      el.muted = muted;
      videoCacheRef.current.set(url, el);
    } else {
      el.muted = muted;
    }
    return el;
  }, []);

  // Commit or preview document mutations cleanly with Undo/Redo history
  const mutateDoc = useCallback(
    (updater: (prev: MemeDocumentState) => MemeDocumentState, commitHistory = true) => {
      setHistory((prev) => {
        const nextPresent = updater(prev.present);
        if (!commitHistory) {
          if (!draftBaseRef.current) {
            draftBaseRef.current = prev.present;
          }
          return { ...prev, present: nextPresent };
        }
        const snapshotBefore = draftBaseRef.current ?? prev.present;
        draftBaseRef.current = null;
        if (snapshotBefore === nextPresent) {
          return prev;
        }
        const nextPast = [...prev.past.slice(-(MAX_HISTORY_STEPS - 1)), snapshotBefore];
        return {
          past: nextPast,
          present: nextPresent,
          future: [],
        };
      });
    },
    [],
  );

  const handleUndo = useCallback(() => {
    draftBaseRef.current = null;
    setHistory((prev) => {
      if (prev.past.length === 0) return prev;
      const previous = prev.past[prev.past.length - 1];
      return {
        past: prev.past.slice(0, -1),
        present: previous,
        future: [prev.present, ...prev.future.slice(0, MAX_HISTORY_STEPS - 1)],
      };
    });
  }, []);

  const handleRedo = useCallback(() => {
    draftBaseRef.current = null;
    setHistory((prev) => {
      if (prev.future.length === 0) return prev;
      const next = prev.future[0];
      return {
        past: [...prev.past.slice(-(MAX_HISTORY_STEPS - 1)), prev.present],
        present: next,
        future: prev.future.slice(1),
      };
    });
  }, []);

  // Load Telugu & English Google Fonts on mount and refresh canvas once ready
  useEffect(() => {
    let active = true;
    ensureMemeMakerFontsLoaded(() => {
      if (active) {
        setFontRevision((v) => v + 1);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Offer the previous local draft without silently replacing a fresh project.
  useEffect(() => {
    let active = true;
    void loadMemeRecovery().then((snapshot) => {
      if (!active) return;
      setRecoverySnapshot(snapshot);
      setRecoveryChecked(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist document edits locally after a short pause. IndexedDB supports larger
  // image data URLs than localStorage and survives a page refresh or browser restart.
  useEffect(() => {
    if (!recoveryChecked) return;
    if (skipFirstAutosaveRef.current) {
      skipFirstAutosaveRef.current = false;
      return;
    }
    setAutoSaveStatus('saving');
    const timeout = window.setTimeout(() => {
      void saveMemeRecovery(doc).then((saved) => {
        setAutoSaveStatus(saved ? 'saved' : 'error');
      });
    }, 800);
    return () => window.clearTimeout(timeout);
  }, [doc, recoveryChecked]);

  const handleRestoreRecovery = useCallback(() => {
    if (!recoverySnapshot) return;
    draftBaseRef.current = null;
    setHistory({ past: [], present: recoverySnapshot.state, future: [] });
    setRecoverySnapshot(null);
    setMode(recoverySnapshot.state.slots.some((slot) => slot.mediaType === 'video') ? 'video' : 'photo');
    setExportFeedback('Recovered your previous Meme Maker work.');
    setAutoSaveStatus('saved');
    void saveMemeRecovery(recoverySnapshot.state);
  }, [recoverySnapshot]);

  const handleDismissRecovery = useCallback(() => {
    setRecoverySnapshot(null);
    void clearMemeRecovery();
    setAutoSaveStatus('idle');
  }, []);

  // Load saved custom templates list from local IndexedDB on mount
  useEffect(() => {
    let active = true;
    void listCustomMemeTemplates().then((items) => {
      if (active) setSavedTemplates(items);
    });
    return () => {
      active = false;
    };
  }, []);

  // Keyboard shortcuts for Undo / Redo (when not typing inside text inputs)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isEditingText =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (isEditingText) return;

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  // Render static or scrubbed frame when paused (or in photo mode)
  useEffect(() => {
    if (isPlaying && mode === 'video') return undefined;

    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const trimStart = Math.max(0, videoSettings.trimStartSec || 0);
    for (const slot of doc.slots) {
      if (slot.mediaType === 'video' && slot.videoObjectUrl) {
        const vid = ensurePreviewVideoElement(
          slot.videoObjectUrl,
          Boolean(slot.muted) || !videoSettings.keepVideoAudio,
        );
        vid.pause();
        if (mode === 'video' && vid.readyState >= 1) {
          const clipDur = vid.duration && Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 10;
          const targetT = (trimStart + currentTimeSec) % clipDur;
          if (Math.abs(vid.currentTime - targetT) > 0.08) {
            try {
              vid.currentTime = targetT;
            } catch {
              // Ignore seek errors on unloaded media
            }
          }
        }
      }
    }
    bgAudioRef.current?.pause();

    void renderMemeDocumentToCanvas(canvas, doc, {
      imageCache: imageCacheRef.current,
      videoCache: videoCacheRef.current,
      currentTimeSec: mode === 'video' ? currentTimeSec : undefined,
      selectedTarget,
      draftDrawing: drawingPreview,
      draftPrivacyMask: privacyPreview,
      showPlaceholders: true,
      snapGuides,
      showSafeZone,
    }).then((targets) => {
      if (!cancelled) {
        hitTargetsRef.current = targets;
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    doc,
    selectedTarget,
    drawingPreview,
    privacyPreview,
    fontRevision,
    snapGuides,
    showSafeZone,
    mode,
    isPlaying,
    currentTimeSec,
    videoSettings.trimStartSec,
    videoSettings.keepVideoAudio,
    ensurePreviewVideoElement,
  ]);

  // Live Video Mode playback loop (advances ticker, timed captions, video clips & background audio)
  useEffect(() => {
    if (!isPlaying || mode !== 'video') return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const trimStart = Math.max(0, videoSettings.trimStartSec || 0);
    const activeVideos: HTMLVideoElement[] = [];

    for (const slot of doc.slots) {
      if (slot.mediaType === 'video' && slot.videoObjectUrl) {
        const vid = ensurePreviewVideoElement(
          slot.videoObjectUrl,
          Boolean(slot.muted) || !videoSettings.keepVideoAudio,
        );
        const clipDur = vid.duration && Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : effectiveDurationSec;
        try {
          vid.currentTime = (trimStart + currentTimeRef.current) % clipDur;
        } catch {
          // Ignore seek before metadata ready
        }
        void vid.play().catch(() => undefined);
        activeVideos.push(vid);
      }
    }

    if (videoSettings.bgAudioUrl) {
      if (!bgAudioRef.current || bgAudioRef.current.src !== videoSettings.bgAudioUrl) {
        bgAudioRef.current = new Audio(videoSettings.bgAudioUrl);
        bgAudioRef.current.loop = true;
      }
      bgAudioRef.current.volume = Math.max(0, Math.min(1, videoSettings.bgAudioVolume));
      try {
        bgAudioRef.current.currentTime = currentTimeRef.current;
      } catch {
        // Ignore seek error
      }
      void bgAudioRef.current.play().catch(() => undefined);
    }

    let rafId = 0;
    let lastPerfMs = performance.now();
    let lastUiSyncMs = lastPerfMs;
    let renderingFrame = false;

    const step = (nowMs: number) => {
      const dtSec = Math.min(0.1, Math.max(0, (nowMs - lastPerfMs) / 1000));
      lastPerfMs = nowMs;

      let nextTime = currentTimeRef.current + dtSec;
      if (nextTime >= effectiveDurationSec) {
        nextTime = 0;
        for (const vid of activeVideos) {
          try {
            vid.currentTime = trimStart;
          } catch {
            // Ignore loop seek errors
          }
        }
        if (bgAudioRef.current) {
          try {
            bgAudioRef.current.currentTime = 0;
          } catch {
            // Ignore audio loop seek error
          }
        }
      }
      currentTimeRef.current = nextTime;

      if (nowMs - lastUiSyncMs >= 65) {
        lastUiSyncMs = nowMs;
        setCurrentTimeSec(nextTime);
      }

      if (!renderingFrame) {
        renderingFrame = true;
        void renderMemeDocumentToCanvas(canvas, doc, {
          imageCache: imageCacheRef.current,
          videoCache: videoCacheRef.current,
          currentTimeSec: nextTime,
          selectedTarget,
          showPlaceholders: true,
          snapGuides,
          showSafeZone,
        })
          .then((targets) => {
            hitTargetsRef.current = targets;
          })
          .finally(() => {
            renderingFrame = false;
          });
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);

    return () => {
      window.cancelAnimationFrame(rafId);
      for (const vid of activeVideos) {
        vid.pause();
      }
      bgAudioRef.current?.pause();
    };
  }, [
    isPlaying,
    mode,
    doc,
    effectiveDurationSec,
    videoSettings.trimStartSec,
    videoSettings.keepVideoAudio,
    videoSettings.bgAudioUrl,
    videoSettings.bgAudioVolume,
    selectedTarget,
    snapGuides,
    showSafeZone,
    ensurePreviewVideoElement,
  ]);

  // Mode switcher (Photo vs Video Meme Maker)
  const handleSwitchMode = useCallback(
    (nextMode: StudioMode) => {
      if (nextMode === mode) return;
      setIsPlaying(false);
      currentTimeRef.current = 0;
      setCurrentTimeSec(0);
      setMode(nextMode);
      setErrorBanner(null);

      if (nextMode === 'video') {
        const currentTemplate = MEME_TEMPLATES.find((t) => t.id === doc.templateId);
        const hasVideoMedia = doc.slots.some((s) => s.mediaType === 'video' && Boolean(s.videoObjectUrl));
        const hasTicker = Boolean(doc.newsTicker?.enabled);
        if (currentTemplate?.category !== 'video' && !hasVideoMedia && !hasTicker) {
          const flagshipVideo =
            MEME_TEMPLATES.find((t) => t.id === 'video-telugu-reel-meme') ??
            MEME_TEMPLATES.find((t) => t.category === 'video');
          if (flagshipVideo) {
            mutateDoc((prev) => {
              const fresh = flagshipVideo.createState();
              const preservedSlots = createSlotsForLayout(
                fresh.layoutId,
                prev.slots,
                fresh.slots.map((s) => s.placeholderLabel),
              );
              return {
                ...fresh,
                slots: preservedSlots,
                logo: prev.logo.imageDataUrl ? prev.logo : fresh.logo,
              };
            }, true);
            const freshState = flagshipVideo.createState();
            setSelectedTarget(
              freshState.textLayers[0] ? { kind: 'text', id: freshState.textLayers[0].id } : null,
            );
          }
        }
      }
    },
    [mode, doc.templateId, doc.slots, doc.newsTicker?.enabled, mutateDoc],
  );

  // Template & Layout Actions
  const handleApplyTemplate = useCallback(
    (preset: MemeTemplatePreset) => {
      setErrorBanner(null);
      setExportFeedback(null);
      setIsPlaying(false);
      currentTimeRef.current = 0;
      setCurrentTimeSec(0);
      if (preset.category === 'video') {
        setMode('video');
      }
      mutateDoc((prev) => {
        const fresh = preset.createState();
        // Preserve already-uploaded photos/videos and logo so switching templates is effortless
        const preservedSlots = createSlotsForLayout(
          fresh.layoutId,
          prev.slots,
          fresh.slots.map((s) => s.placeholderLabel),
        );
        return {
          ...fresh,
          slots: preservedSlots,
          logo: prev.logo.imageDataUrl ? prev.logo : fresh.logo,
        };
      }, true);
      const freshState = preset.createState();
      setSelectedTarget(
        freshState.textLayers[0] ? { kind: 'text', id: freshState.textLayers[0].id } : null,
      );
    },
    [mutateDoc],
  );

  const handleChangeSize = useCallback(
    (sizeId: MemeSocialSizeId) => {
      if (sizeId === 'original') {
        mutateDoc((prev) => {
          const source = prev.slots.find(
            (slot) =>
              (slot.imageDataUrl || slot.videoObjectUrl) &&
              (slot.naturalWidth ?? 0) > 0 &&
              (slot.naturalHeight ?? 0) > 0,
          );
          if (!source) return prev;
          const dimensions = getOriginalMemeCanvasDimensions(
            source.naturalWidth ?? 0,
            source.naturalHeight ?? 0,
          );
          if (!dimensions) return prev;
          return {
            ...prev,
            sizeId: 'original',
            width: dimensions.width,
            height: dimensions.height,
          };
        }, true);
        return;
      }

      const found = MEME_SOCIAL_SIZES.find((s) => s.id === sizeId);
      if (!found) return;
      mutateDoc(
        (prev) => ({
          ...prev,
          sizeId: found.id,
          width: found.width,
          height: found.height,
        }),
        true,
      );
    },
    [mutateDoc],
  );

  const handleChangeLayout = useCallback(
    (layoutId: CollageLayoutId) => {
      mutateDoc(
        (prev) => ({
          ...prev,
          layoutId,
          slots: createSlotsForLayout(layoutId, prev.slots),
        }),
        true,
      );
    },
    [mutateDoc],
  );

  const handleUpdateDocument = useCallback(
    (patch: Partial<MemeDocumentState>, commitHistory = true) => {
      mutateDoc((prev) => ({ ...prev, ...patch }), commitHistory);
    },
    [mutateDoc],
  );

  const handleUpdateNewsTicker = useCallback(
    (patch: Partial<MemeNewsTickerConfig>, commitHistory = true) => {
      mutateDoc(
        (prev) => ({
          ...prev,
          newsTicker: { ...(prev.newsTicker ?? DEFAULT_NEWS_TICKER), ...patch },
        }),
        commitHistory,
      );
    },
    [mutateDoc],
  );

  const handleUpdateVideoSettings = useCallback(
    (patch: Partial<MemeVideoSettings>, commitHistory = true) => {
      mutateDoc(
        (prev) => {
          const current = prev.videoSettings ?? DEFAULT_VIDEO_SETTINGS;
          const next = { ...current, ...patch };
          const safeStart = Math.max(0, Math.min(MAX_MEME_VIDEO_DURATION_SEC - 1, next.trimStartSec));
          const safeEnd = Math.max(
            safeStart + 1,
            Math.min(MAX_MEME_VIDEO_DURATION_SEC, next.trimEndSec),
          );
          return {
            ...prev,
            videoSettings: {
              ...next,
              trimStartSec: safeStart,
              trimEndSec: safeEnd,
              durationSec: safeEnd - safeStart,
            },
          };
        },
        commitHistory,
      );
    },
    [mutateDoc],
  );

  // Media Slot Actions (supports both Photos and Video Clips)
  const decodeSlotMediaFile = useCallback(
    async (file: File): Promise<UploadedSlotMedia> => {
      if (isVideoFile(file)) {
        const loaded = await validateAndLoadMemeVideo(file);
        createdObjectUrlsRef.current.add(loaded.objectUrl);
        ensurePreviewVideoElement(loaded.objectUrl, false);
        return {
          mediaType: 'video',
          imageDataUrl: loaded.posterDataUrl,
          videoObjectUrl: loaded.objectUrl,
          videoDuration: loaded.duration,
          fileName: loaded.fileName,
          naturalWidth: loaded.width,
          naturalHeight: loaded.height,
        };
      }
      const decoded = await validateAndDecodeMemeImage(file, 2048);
      return {
        mediaType: 'image',
        imageDataUrl: decoded.dataUrl,
        videoObjectUrl: null,
        videoDuration: undefined,
        fileName: decoded.fileName,
        naturalWidth: decoded.width,
        naturalHeight: decoded.height,
      };
    },
    [ensurePreviewVideoElement],
  );

  const handleUploadSingleSlot = useCallback(
    async (slotIndex: number, file: File) => {
      setIsUploading(true);
      setErrorBanner(null);
      try {
        const media = await decodeSlotMediaFile(file);
        mutateDoc((prev) => {
          const nextSlots = prev.slots.map((slot, idx) =>
            idx === slotIndex
              ? {
                  ...slot,
                  mediaType: media.mediaType,
                  imageDataUrl: media.imageDataUrl,
                  videoObjectUrl: media.videoObjectUrl,
                  videoDuration: media.videoDuration,
                  fileName: media.fileName,
                  naturalWidth: media.naturalWidth,
                  naturalHeight: media.naturalHeight,
                  muted: false,
                  zoom: 1,
                  panX: 0,
                  panY: 0,
                }
              : slot,
          );
          let nextVideoSettings = prev.videoSettings ?? DEFAULT_VIDEO_SETTINGS;
          if (media.mediaType === 'video' && media.videoDuration && media.videoDuration > 0) {
            const clampedDur = Math.max(
              2,
              Math.min(MAX_MEME_VIDEO_DURATION_SEC, Math.round(media.videoDuration * 10) / 10),
            );
            nextVideoSettings = {
              ...nextVideoSettings,
              trimStartSec: 0,
              trimEndSec: clampedDur,
              durationSec: clampedDur,
            };
          }
          return { ...prev, slots: nextSlots, videoSettings: nextVideoSettings };
        }, true);

        if (media.mediaType === 'video') {
          setMode('video');
          currentTimeRef.current = 0;
          setCurrentTimeSec(0);
          setExportFeedback(
            `Loaded video clip "${media.fileName}" (${(media.videoDuration ?? 0).toFixed(1)}s) into Slot ${slotIndex + 1}.`,
          );
        }
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : 'Unable to load media file.');
      } finally {
        setIsUploading(false);
      }
    },
    [decodeSlotMediaFile, mutateDoc],
  );

  const handleUploadMultipleSlots = useCallback(
    async (files: FileList) => {
      setIsUploading(true);
      setErrorBanner(null);
      try {
        const fileArray = Array.from(files).slice(0, 6);
        const mediaList: UploadedSlotMedia[] = [];
        for (const file of fileArray) {
          mediaList.push(await decodeSlotMediaFile(file));
        }

        const anyVideo = mediaList.some((m) => m.mediaType === 'video');
        const longestVideoSec = mediaList.reduce(
          (max, m) => (m.mediaType === 'video' && m.videoDuration ? Math.max(max, m.videoDuration) : max),
          0,
        );

        mutateDoc((prev) => {
          let nextLayoutId = prev.layoutId;
          let workingSlots = [...prev.slots];

          if (mediaList.length > workingSlots.length) {
            if (mediaList.length === 2) nextLayoutId = 'split-v';
            else if (mediaList.length === 3) nextLayoutId = 'hero-2-bottom';
            else if (mediaList.length === 4) nextLayoutId = 'grid-2x2';
            else if (mediaList.length >= 5) nextLayoutId = 'grid-3x2';
            workingSlots = createSlotsForLayout(nextLayoutId, workingSlots);
          }

          let cursor = 0;
          for (let i = 0; i < workingSlots.length && cursor < mediaList.length; i += 1) {
            if (!workingSlots[i].imageDataUrl && !workingSlots[i].videoObjectUrl) {
              const item = mediaList[cursor];
              workingSlots[i] = {
                ...workingSlots[i],
                mediaType: item.mediaType,
                imageDataUrl: item.imageDataUrl,
                videoObjectUrl: item.videoObjectUrl,
                videoDuration: item.videoDuration,
                fileName: item.fileName,
                naturalWidth: item.naturalWidth,
                naturalHeight: item.naturalHeight,
                muted: false,
                zoom: 1,
                panX: 0,
                panY: 0,
              };
              cursor += 1;
            }
          }
          for (let i = 0; i < workingSlots.length && cursor < mediaList.length; i += 1) {
            const item = mediaList[cursor];
            workingSlots[i] = {
              ...workingSlots[i],
              mediaType: item.mediaType,
              imageDataUrl: item.imageDataUrl,
              videoObjectUrl: item.videoObjectUrl,
              videoDuration: item.videoDuration,
              fileName: item.fileName,
              naturalWidth: item.naturalWidth,
              naturalHeight: item.naturalHeight,
              muted: false,
              zoom: 1,
              panX: 0,
              panY: 0,
            };
            cursor += 1;
          }

          let nextVideoSettings = prev.videoSettings ?? DEFAULT_VIDEO_SETTINGS;
          if (longestVideoSec > 0) {
            const clampedDur = Math.max(
              2,
              Math.min(MAX_MEME_VIDEO_DURATION_SEC, Math.round(longestVideoSec * 10) / 10),
            );
            nextVideoSettings = {
              ...nextVideoSettings,
              trimStartSec: 0,
              trimEndSec: clampedDur,
              durationSec: clampedDur,
            };
          }

          return {
            ...prev,
            layoutId: nextLayoutId,
            slots: workingSlots,
            videoSettings: nextVideoSettings,
          };
        }, true);

        if (anyVideo) {
          setMode('video');
          currentTimeRef.current = 0;
          setCurrentTimeSec(0);
        }
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : 'Unable to load one or more media files.');
      } finally {
        setIsUploading(false);
      }
    },
    [decodeSlotMediaFile, mutateDoc],
  );

  // Background audio track upload for Video Mode
  const handleUploadBgAudio = useCallback(
    async (file: File) => {
      setErrorBanner(null);
      try {
        const loaded = await validateAndLoadMemeAudio(file);
        const prevAudioUrl = doc.videoSettings?.bgAudioUrl;
        if (prevAudioUrl && prevAudioUrl !== loaded.objectUrl) {
          revokeMemeObjectUrl(prevAudioUrl);
          createdObjectUrlsRef.current.delete(prevAudioUrl);
        }
        createdObjectUrlsRef.current.add(loaded.objectUrl);
        bgAudioRef.current?.pause();
        bgAudioRef.current = new Audio(loaded.objectUrl);
        bgAudioRef.current.loop = true;
        handleUpdateVideoSettings(
          { bgAudioUrl: loaded.objectUrl, bgAudioName: loaded.fileName },
          true,
        );
        setExportFeedback(`Added background audio track "${loaded.fileName}".`);
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : 'Unable to load audio file.');
      }
    },
    [doc.videoSettings, handleUpdateVideoSettings],
  );

  const handleClearBgAudio = useCallback(() => {
    const prevAudioUrl = doc.videoSettings?.bgAudioUrl;
    if (prevAudioUrl) {
      revokeMemeObjectUrl(prevAudioUrl);
      createdObjectUrlsRef.current.delete(prevAudioUrl);
    }
    bgAudioRef.current?.pause();
    bgAudioRef.current = null;
    handleUpdateVideoSettings({ bgAudioUrl: null, bgAudioName: undefined }, true);
  }, [doc.videoSettings, handleUpdateVideoSettings]);

  // Paste image directly from clipboard (Ctrl+V / Cmd+V) into collage slots
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isEditingText =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (isEditingText) return;

      const items = event.clipboardData?.items;
      if (!items) return;
      const imageFiles: File[] = [];
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) imageFiles.push(file);
        }
      }
      if (imageFiles.length === 0) return;

      event.preventDefault();
      const firstEmptyIdx = doc.slots.findIndex((s) => !s.imageDataUrl && !s.videoObjectUrl);
      const slotIdx = firstEmptyIdx >= 0 ? firstEmptyIdx : 0;
      void handleUploadSingleSlot(slotIdx, imageFiles[0]).then(() => {
        setExportFeedback(`Pasted image from clipboard into Slot ${slotIdx + 1}.`);
      });
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [doc.slots, handleUploadSingleSlot]);

  const handleUpdateSlot = useCallback(
    (slotIndex: number, patch: Partial<MemePhotoSlotState>, commitHistory = true) => {
      mutateDoc(
        (prev) => ({
          ...prev,
          slots: prev.slots.map((slot, idx) => (idx === slotIndex ? { ...slot, ...patch } : slot)),
        }),
        commitHistory,
      );
    },
    [mutateDoc],
  );

  const handleClearSlot = useCallback(
    (slotIndex: number) => {
      mutateDoc(
        (prev) => ({
          ...prev,
          slots: prev.slots.map((slot, idx) =>
            idx === slotIndex ? createEmptySlot(idx, slot.placeholderLabel) : slot,
          ),
        }),
        true,
      );
    },
    [mutateDoc],
  );

  const handleSwapSlots = useCallback(
    (indexA: number, indexB: number) => {
      mutateDoc((prev) => {
        if (indexA === indexB || !prev.slots[indexA] || !prev.slots[indexB]) return prev;
        const copy = [...prev.slots];
        const temp = copy[indexA];
        copy[indexA] = copy[indexB];
        copy[indexB] = temp;
        return { ...prev, slots: copy };
      }, true);
    },
    [mutateDoc],
  );

  // Text, Badge & Sticker Actions
  const handleAddTextLayer = useCallback(
    (script: 'telugu' | 'english', initialText?: string) => {
      const id = generateLayerId('txt');
      const newLayer: MemeTextLayer = {
        id,
        text: initialText ?? (script === 'telugu' ? 'మీ తెలుగు క్యాప్షన్ ఇక్కడ రాయండి' : 'YOUR MEME CAPTION HERE'),
        x: 0.5,
        y: 0.5,
        maxWidth: 0.88,
        fontFamily: script === 'telugu' ? 'Ramabhadra' : 'Anton',
        fontSize: script === 'telugu' ? 52 : 64,
        fontWeight: '700',
        italic: false,
        align: 'center',
        color: '#ffffff',
        strokeColor: '#000000',
        strokeWidth: script === 'telugu' ? 4 : 8,
        shadowEnabled: true,
        backgroundColor: 'transparent',
        backgroundPadding: 12,
        backgroundRadius: 8,
        lineHeight: script === 'telugu' ? 1.4 : 1.18,
        uppercase: script === 'english',
      };
      mutateDoc((prev) => ({ ...prev, textLayers: [...prev.textLayers, newLayer] }), true);
      setSelectedTarget({ kind: 'text', id });
      setActiveTab('text');
    },
    [mutateDoc],
  );

  const handleUpdateTextLayer = useCallback(
    (id: string, patch: Partial<MemeTextLayer>, commitHistory = true) => {
      mutateDoc(
        (prev) => ({
          ...prev,
          textLayers: prev.textLayers.map((l) => (l.id === id ? { ...l, ...patch } : l)),
        }),
        commitHistory,
      );
    },
    [mutateDoc],
  );

  const handleDuplicateTextLayer = useCallback(
    (id: string) => {
      const newId = generateLayerId('txt');
      mutateDoc((prev) => {
        const source = prev.textLayers.find((l) => l.id === id);
        if (!source) return prev;
        return {
          ...prev,
          textLayers: [
            ...prev.textLayers,
            { ...source, id: newId, y: clamp01(source.y + 0.08) },
          ],
        };
      }, true);
      setSelectedTarget({ kind: 'text', id: newId });
    },
    [mutateDoc],
  );

  const handleDeleteTextLayer = useCallback(
    (id: string) => {
      mutateDoc(
        (prev) => ({ ...prev, textLayers: prev.textLayers.filter((l) => l.id !== id) }),
        true,
      );
      setSelectedTarget((prev) => (prev?.kind === 'text' && prev.id === id ? null : prev));
    },
    [mutateDoc],
  );

  const handleAddBadge = useCallback(
    (label: string, isTelugu = false) => {
      const id = generateLayerId('badge');
      const newBadge: MemeBadgeLayer = {
        id,
        text: label,
        x: 0.25,
        y: 0.14,
        fontFamily: isTelugu ? 'Ramabhadra' : 'Oswald',
        fontSize: 32,
        textColor: '#ffffff',
        backgroundColor: '#dc2626',
        borderRadius: 6,
        paddingX: 22,
        paddingY: 9,
        accentStripeColor: '#facc15',
      };
      mutateDoc((prev) => ({ ...prev, badges: [...prev.badges, newBadge] }), true);
      setSelectedTarget({ kind: 'badge', id });
    },
    [mutateDoc],
  );

  const handleUpdateBadge = useCallback(
    (id: string, patch: Partial<MemeBadgeLayer>, commitHistory = true) => {
      mutateDoc(
        (prev) => ({
          ...prev,
          badges: prev.badges.map((b) => (b.id === id ? { ...b, ...patch } : b)),
        }),
        commitHistory,
      );
    },
    [mutateDoc],
  );

  const handleDeleteBadge = useCallback(
    (id: string) => {
      mutateDoc((prev) => ({ ...prev, badges: prev.badges.filter((b) => b.id !== id) }), true);
      setSelectedTarget((prev) => (prev?.kind === 'badge' && prev.id === id ? null : prev));
    },
    [mutateDoc],
  );

  const handleAddSticker = useCallback(
    (kind: MemeStickerLayer['kind'], content: string) => {
      const id = generateLayerId('stk');
      const newSticker: MemeStickerLayer = {
        id,
        kind,
        content,
        x: 0.5,
        y: 0.45,
        size: kind === 'emoji' ? 110 : 140,
        color: '#ef4444',
        rotation: 0,
      };
      mutateDoc((prev) => ({ ...prev, stickers: [...prev.stickers, newSticker] }), true);
      setSelectedTarget({ kind: 'sticker', id });
    },
    [mutateDoc],
  );

  const handleUploadStickerImage = useCallback(
    async (file: File) => {
      setIsUploading(true);
      setErrorBanner(null);
      try {
        const decoded = await validateAndDecodeMemeImage(file, 1024);
        const id = generateLayerId('stk');
        const newSticker: MemeStickerLayer = {
          id,
          kind: 'image',
          content: decoded.fileName,
          imageDataUrl: decoded.dataUrl,
          stickerBorder: true,
          x: 0.5,
          y: 0.45,
          size: 240,
          color: '#ffffff',
          rotation: 0,
        };
        mutateDoc((prev) => ({ ...prev, stickers: [...prev.stickers, newSticker] }), true);
        setSelectedTarget({ kind: 'sticker', id });
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : 'Unable to load sticker image.');
      } finally {
        setIsUploading(false);
      }
    },
    [mutateDoc],
  );

  const handleUpdateSticker = useCallback(
    (id: string, patch: Partial<MemeStickerLayer>, commitHistory = true) => {
      mutateDoc(
        (prev) => ({
          ...prev,
          stickers: prev.stickers.map((s) => (s.id === id ? { ...s, ...patch } : s)),
        }),
        commitHistory,
      );
    },
    [mutateDoc],
  );

  const handleDeleteSticker = useCallback(
    (id: string) => {
      mutateDoc((prev) => ({ ...prev, stickers: prev.stickers.filter((s) => s.id !== id) }), true);
      setSelectedTarget((prev) => (prev?.kind === 'sticker' && prev.id === id ? null : prev));
    },
    [mutateDoc],
  );

  // Logo, Footer & Brand Kit Actions
  const handleUploadLogo = useCallback(
    async (file: File) => {
      setIsUploading(true);
      setErrorBanner(null);
      try {
        const decoded = await validateAndDecodeMemeImage(file, 1024);
        mutateDoc(
          (prev) => ({
            ...prev,
            logo: {
              ...prev.logo,
              imageDataUrl: decoded.dataUrl,
              fileName: decoded.fileName,
            },
          }),
          true,
        );
        setSelectedTarget({ kind: 'logo', id: 'logo' });
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : 'Unable to load logo file.');
      } finally {
        setIsUploading(false);
      }
    },
    [mutateDoc],
  );

  const handleUpdateLogo = useCallback(
    (patch: Partial<MemeLogoConfig>, commitHistory = true) => {
      mutateDoc((prev) => ({ ...prev, logo: { ...prev.logo, ...patch } }), commitHistory);
    },
    [mutateDoc],
  );

  const handleLayerAction = useCallback((kind: MemeHitTargetKind, id: string, action: MemeLayerAction) => {
    if (action === 'delete') {
      if (kind === 'text') handleDeleteTextLayer(id);
      else if (kind === 'badge') handleDeleteBadge(id);
      else if (kind === 'sticker') handleDeleteSticker(id);
      else if (kind === 'logo') {
        mutateDoc((prev) => ({ ...prev, logo: { ...prev.logo, imageDataUrl: null, fileName: undefined } }), true);
        setSelectedTarget(null);
      }
      return;
    }

    if (action === 'duplicate') {
      const newId = generateLayerId(kind);
      mutateDoc((prev) => {
        if (kind === 'text') {
          const source = prev.textLayers.find((item) => item.id === id);
          return source ? { ...prev, textLayers: [...prev.textLayers, { ...source, id: newId, x: clamp01(source.x + 0.03), y: clamp01(source.y + 0.05), hidden: false, locked: false }] } : prev;
        }
        if (kind === 'badge') {
          const source = prev.badges.find((item) => item.id === id);
          return source ? { ...prev, badges: [...prev.badges, { ...source, id: newId, x: clamp01(source.x + 0.04), y: clamp01(source.y + 0.05), hidden: false, locked: false }] } : prev;
        }
        if (kind === 'sticker') {
          const source = prev.stickers.find((item) => item.id === id);
          return source ? { ...prev, stickers: [...prev.stickers, { ...source, id: newId, x: clamp01(source.x + 0.04), y: clamp01(source.y + 0.05), hidden: false, locked: false }] } : prev;
        }
        return prev;
      }, true);
      if (kind !== 'logo') setSelectedTarget({ kind, id: newId });
      return;
    }

    mutateDoc((prev) => {
      const updateList = <T extends { id: string; hidden?: boolean; locked?: boolean },>(items: T[]): T[] => {
        const index = items.findIndex((item) => item.id === id);
        if (index < 0) return items;
        if (action === 'toggle-visible') return items.map((item, i) => i === index ? { ...item, hidden: !item.hidden } : item);
        if (action === 'toggle-lock') return items.map((item, i) => i === index ? { ...item, locked: !item.locked } : item);
        const target = action === 'move-up' ? index + 1 : index - 1;
        if (target < 0 || target >= items.length) return items;
        const next = [...items];
        [next[index], next[target]] = [next[target], next[index]];
        return next;
      };
      if (kind === 'text') return { ...prev, textLayers: updateList(prev.textLayers) };
      if (kind === 'badge') return { ...prev, badges: updateList(prev.badges) };
      if (kind === 'sticker') return { ...prev, stickers: updateList(prev.stickers) };
      if (kind === 'logo') return { ...prev, logo: { ...prev.logo, hidden: action === 'toggle-visible' ? !prev.logo.hidden : action === 'toggle-lock' ? !prev.logo.locked : prev.logo.hidden, locked: action === 'toggle-lock' ? !prev.logo.locked : prev.logo.locked } };
      return prev;
    }, true);
  }, [mutateDoc, handleDeleteTextLayer, handleDeleteBadge, handleDeleteSticker]);

  const handleClearLogo = useCallback(() => {
    mutateDoc(
      (prev) => ({
        ...prev,
        logo: { ...prev.logo, imageDataUrl: null, fileName: undefined },
      }),
      true,
    );
    setSelectedTarget((prev) => (prev?.kind === 'logo' ? null : prev));
  }, [mutateDoc]);

  const handleUpdateFooter = useCallback(
    (patch: Partial<MemeFooterBarConfig>, commitHistory = true) => {
      mutateDoc((prev) => ({ ...prev, footerBar: { ...prev.footerBar, ...patch } }), commitHistory);
    },
    [mutateDoc],
  );

  const handleSaveBrandKit = useCallback(() => {
    const kit: MemeBrandKit = {
      pageName: doc.footerBar.pageName,
      handle: doc.footerBar.handle,
      accentColor: doc.footerBar.accentColor,
      footerBgColor: doc.footerBar.backgroundColor,
      footerTextColor: doc.footerBar.textColor,
      defaultTeluguFont: 'Ramabhadra',
      defaultEnglishFont: 'Oswald',
      logo: doc.logo,
      platforms: doc.footerBar.platforms,
    };
    const saved = saveMemeBrandKit(kit);
    if (saved) {
      setHasSavedBrandKit(true);
      setBrandKitFeedback('Brand Kit saved locally in this browser.');
    } else {
      setBrandKitFeedback('Could not save Brand Kit (browser storage full or blocked).');
    }
  }, [doc]);

  const handleApplyBrandKit = useCallback(() => {
    const kit = loadMemeBrandKit();
    if (!kit) return;
    mutateDoc(
      (prev) => ({
        ...prev,
        logo: { ...kit.logo },
        footerBar: {
          ...prev.footerBar,
          enabled: true,
          pageName: kit.pageName,
          handle: kit.handle,
          backgroundColor: kit.footerBgColor,
          textColor: kit.footerTextColor,
          accentColor: kit.accentColor,
          platforms: kit.platforms,
        },
      }),
      true,
    );
    setBrandKitFeedback('Applied saved Brand Kit.');
  }, [mutateDoc]);

  // Custom Local Template Save/Load/Delete
  const handleSaveCustomTemplate = useCallback(
    async (name: string) => {
      const saved = await saveCustomMemeTemplate(name, doc);
      if (saved) {
        const refreshed = await listCustomMemeTemplates();
        setSavedTemplates(refreshed);
        setExportFeedback(`Saved template "${saved.name}" locally.`);
      }
    },
    [doc],
  );

  const handleLoadCustomTemplate = useCallback(
    async (id: string) => {
      const loaded = await loadCustomMemeTemplate(id);
      if (!loaded) return;
      mutateDoc(() => loaded, true);
      setExportFeedback('Loaded saved custom template.');
    },
    [mutateDoc],
  );

  const handleDeleteCustomTemplate = useCallback(async (id: string) => {
    await deleteCustomMemeTemplate(id);
    const refreshed = await listCustomMemeTemplates();
    setSavedTemplates(refreshed);
  }, []);

  // Playback Controls
  const handleTogglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      if (!prev && currentTimeRef.current >= effectiveDurationSec - 0.05) {
        currentTimeRef.current = 0;
        setCurrentTimeSec(0);
      }
      return !prev;
    });
  }, [effectiveDurationSec]);

  const handleScrubTime = useCallback((nextSec: number) => {
    setIsPlaying(false);
    currentTimeRef.current = nextSec;
    setCurrentTimeSec(nextSec);
  }, []);

  // Interactive Canvas Drag-to-Reposition (Text, Badges, Stickers, Logo)
  const getNormalizedPointerPos = (
    event: React.PointerEvent<HTMLCanvasElement>,
  ): { nx: number; ny: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      nx: (event.clientX - rect.left) / rect.width,
      ny: (event.clientY - rect.top) / rect.height,
    };
  };

  const getPhotoSlotAtPosition = (nx: number, ny: number): number => {
    const canvasX = nx * doc.width;
    const canvasY = ny * doc.height;
    const rects = computeSlotPixelRects(doc);
    return rects.findIndex((rect, index) => {
      const slot = doc.slots[index];
      return Boolean(slot && (slot.imageDataUrl || slot.videoObjectUrl)
        && canvasX >= rect.x && canvasX <= rect.x + rect.w
        && canvasY >= rect.y && canvasY <= rect.y + rect.h);
    });
  };

  const getPointerDistance = (
    first: { nx: number; ny: number },
    second: { nx: number; ny: number },
  ): number => Math.hypot((first.nx - second.nx) * doc.width, (first.ny - second.ny) * doc.height);

  const handleCanvasPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const pos = getNormalizedPointerPos(event);
    if (!pos) return;

    if (privacyTool !== 'none' && mode === 'photo') {
      const mask: MemePrivacyMask = {
        id: generateLayerId('privacy'),
        mode: privacyTool,
        x: pos.nx,
        y: pos.ny,
        w: 0,
        h: 0,
        intensity: privacyIntensity,
      };
      privacyGestureRef.current = { pointerId: event.pointerId, startX: pos.nx, startY: pos.ny, mask };
      setPrivacyPreview(mask);
      setSelectedTarget(null);
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Ignore synthetic pointer events in unit tests.
      }
      return;
    }

    if (drawingTool !== 'select' && mode === 'photo') {
      const drawing: MemeDrawingLayer = {
        id: generateLayerId('draw'),
        kind: drawingTool,
        points: [{ x: pos.nx, y: pos.ny }],
        color: drawingColor,
        width: drawingWidth,
      };
      drawingGestureRef.current = { pointerId: event.pointerId, drawing };
      setDrawingPreview(drawing);
      setSelectedTarget(null);
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Ignore synthetic pointer events in unit tests.
      }
      return;
    }

    // A second finger on the same photo starts a natural pinch gesture.
    const activePhotoGesture = photoGestureRef.current;
    if (activePhotoGesture && photoPointerPositionsRef.current.size === 1) {
      const rect = computeSlotPixelRects(doc)[activePhotoGesture.slotIndex];
      const canvasX = pos.nx * doc.width;
      const canvasY = pos.ny * doc.height;
      if (
        rect &&
        canvasX >= rect.x && canvasX <= rect.x + rect.w &&
        canvasY >= rect.y && canvasY <= rect.y + rect.h
      ) {
        photoPointerPositionsRef.current.set(event.pointerId, pos);
        const points = Array.from(photoPointerPositionsRef.current.values());
        activePhotoGesture.pinchStartDistance = getPointerDistance(points[0], points[1]);
        activePhotoGesture.pinchStartZoom = doc.slots[activePhotoGesture.slotIndex]?.zoom ?? 1;
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Ignore synthetic pointer events in unit tests.
        }
        return;
      }
    }

    const targets = hitTargetsRef.current;
    // Selected text exposes direct canvas handles: bottom-right resizes, top-center rotates.
    if (selectedTarget?.kind === 'text') {
      const selectedHit = targets.find((item) => item.kind === 'text' && item.id === selectedTarget.id);
      const selectedText = doc.textLayers.find((item) => item.id === selectedTarget.id);
      if (selectedHit && selectedText && !selectedText.locked) {
        const px = pos.nx * doc.width;
        const py = pos.ny * doc.height;
        const left = selectedHit.x * doc.width;
        const top = selectedHit.y * doc.height;
        const width = selectedHit.w * doc.width;
        const height = selectedHit.h * doc.height;
        const centerX = left + width / 2;
        const centerY = top + height / 2;
        const handleOffset = Math.max(28, doc.width * 0.035);
        const resizeDistance = Math.hypot(px - (left + width), py - (top + height));
        const rotateDistance = Math.hypot(px - (left + width / 2), py - (top - handleOffset));
        const handleTolerance = Math.max(22, doc.width * 0.02);
        if (resizeDistance <= handleTolerance || rotateDistance <= handleTolerance) {
          dragStateRef.current = {
            kind: 'text',
            id: selectedText.id,
            mode: resizeDistance <= rotateDistance ? 'resize-text' : 'rotate-text',
            startCanvasX: pos.nx,
            startCanvasY: pos.ny,
            origX: selectedText.x,
            origY: selectedText.y,
            origFontSize: selectedText.fontSize,
            origRotation: selectedText.rotation ?? 0,
            centerX,
            centerY,
            startDistance: Math.max(1, Math.hypot(px - centerX, py - centerY)),
            startAngle: Math.atan2(py - centerY, px - centerX),
            moved: false,
          };
          try {
            event.currentTarget.setPointerCapture(event.pointerId);
          } catch {
            // Ignore synthetic pointer events in unit tests.
          }
          return;
        }
      }
    }

    let matched: MemeHitTarget | null = null;
    for (let i = targets.length - 1; i >= 0; i -= 1) {
      const t = targets[i];
      if (pos.nx >= t.x && pos.nx <= t.x + t.w && pos.ny >= t.y && pos.ny <= t.y + t.h) {
        matched = t;
        break;
      }
    }

    if (matched) {
      const matchedLocked =
        matched.kind === 'text' ? doc.textLayers.find((item) => item.id === matched?.id)?.locked :
        matched.kind === 'badge' ? doc.badges.find((item) => item.id === matched?.id)?.locked :
        matched.kind === 'sticker' ? doc.stickers.find((item) => item.id === matched?.id)?.locked :
        doc.logo.locked;
      setSelectedTarget({ kind: matched.kind, id: matched.id });
      if (matched.kind === 'logo') {
        setActiveTab('brand');
      } else {
        setActiveTab('text');
      }
      if (matchedLocked) return;

      let origX = matched.x + matched.w / 2;
      let origY = matched.y + matched.h / 2;
      if (matched.kind === 'text') {
        const item = doc.textLayers.find((l) => l.id === matched.id);
        if (item) {
          origX = item.x;
          origY = item.y;
        }
      } else if (matched.kind === 'badge') {
        const item = doc.badges.find((b) => b.id === matched.id);
        if (item) {
          origX = item.x;
          origY = item.y;
        }
      } else if (matched.kind === 'sticker') {
        const item = doc.stickers.find((sticker) => sticker.id === matched.id);
        if (item) {
          origX = item.x;
          origY = item.y;
        }
      }

      dragStateRef.current = {
        kind: matched.kind,
        id: matched.id,
        startCanvasX: pos.nx,
        startCanvasY: pos.ny,
        origX,
        origY,
        moved: false,
      };
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Ignore synthetic pointer events in unit tests.
      }
      return;
    }

    const slotIndex = getPhotoSlotAtPosition(pos.nx, pos.ny);
    const slot = slotIndex >= 0 ? doc.slots[slotIndex] : null;
    if (!slot || slotIndex < 0) {
      setSelectedTarget(null);
      return;
    }

    setSelectedTarget(null);
    setActiveTab('photos');
    photoPointerPositionsRef.current.clear();
    photoPointerPositionsRef.current.set(event.pointerId, pos);
    photoGestureRef.current = {
      slotIndex,
      startCanvasX: pos.nx,
      startCanvasY: pos.ny,
      origPanX: slot.panX || 0,
      origPanY: slot.panY || 0,
      moved: false,
      pinchStartDistance: 0,
      pinchStartZoom: slot.zoom || 1,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic pointer events in unit tests.
    }
  };

  const handleCanvasPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const privacyGesture = privacyGestureRef.current;
    if (privacyGesture && privacyGesture.pointerId === event.pointerId) {
      const pos = getNormalizedPointerPos(event);
      if (!pos) return;
      const startX = privacyGesture.startX;
      const startY = privacyGesture.startY;
      const next = {
        ...privacyGesture.mask,
        x: Math.max(0, Math.min(startX, pos.nx)),
        y: Math.max(0, Math.min(startY, pos.ny)),
        w: Math.min(1, Math.abs(pos.nx - startX)),
        h: Math.min(1, Math.abs(pos.ny - startY)),
      };
      // When dragging left/up, x/y are the minimum corner and dimensions stay positive.
      privacyGesture.mask = next;
      setPrivacyPreview(next);
      return;
    }

    const drawingGesture = drawingGestureRef.current;
    if (drawingGesture && drawingGesture.pointerId === event.pointerId) {
      const pos = getNormalizedPointerPos(event);
      if (!pos) return;
      const points = drawingGesture.drawing.points;
      if (drawingGesture.drawing.kind === 'pen' || drawingGesture.drawing.kind === 'highlight') {
        const previous = points[points.length - 1];
        if (previous && Math.hypot(pos.nx - previous.x, pos.ny - previous.y) < 0.001) return;
        points.push({ x: pos.nx, y: pos.ny });
      } else {
        const point = { x: pos.nx, y: pos.ny };
        if (points.length === 1) points.push(point);
        else points[1] = point;
      }
      setDrawingPreview({ ...drawingGesture.drawing, points: [...points] });
      return;
    }

    const photoGesture = photoGestureRef.current;
    if (photoGesture && photoPointerPositionsRef.current.has(event.pointerId)) {
      const pos = getNormalizedPointerPos(event);
      if (!pos) return;
      photoPointerPositionsRef.current.set(event.pointerId, pos);
      const points = Array.from(photoPointerPositionsRef.current.values());
      const slot = doc.slots[photoGesture.slotIndex];
      const rect = computeSlotPixelRects(doc)[photoGesture.slotIndex];
      if (!slot || !rect) return;

      if (points.length >= 2 && photoGesture.pinchStartDistance > 0) {
        const distance = getPointerDistance(points[0], points[1]);
        const nextZoom = Math.max(
          1,
          Math.min(3, photoGesture.pinchStartZoom * (distance / photoGesture.pinchStartDistance)),
        );
        if (Math.abs(nextZoom - (slot.zoom || 1)) > 0.005) {
          photoGesture.moved = true;
          handleUpdateSlot(photoGesture.slotIndex, { zoom: nextZoom }, false);
        }
      } else if (points.length === 1) {
        const dxPx = (pos.nx - photoGesture.startCanvasX) * doc.width;
        const dyPx = (pos.ny - photoGesture.startCanvasY) * doc.height;
        if (Math.abs(dxPx) < 1 && Math.abs(dyPx) < 1 && !photoGesture.moved) return;

        const imageWidth = Math.max(1, slot.naturalWidth || doc.width);
        const imageHeight = Math.max(1, slot.naturalHeight || doc.height);
        const scaleBase = slot.fit === 'contain'
          ? Math.min(rect.w / imageWidth, rect.h / imageHeight)
          : Math.max(rect.w / imageWidth, rect.h / imageHeight);
        const drawWidth = imageWidth * scaleBase * (slot.zoom || 1);
        const drawHeight = imageHeight * scaleBase * (slot.zoom || 1);
        const panRangeX = Math.max(rect.w * 0.5, Math.abs(drawWidth - rect.w) * 0.5, 1);
        const panRangeY = Math.max(rect.h * 0.5, Math.abs(drawHeight - rect.h) * 0.5, 1);
        const nextPanX = Math.max(-100, Math.min(100, photoGesture.origPanX + (dxPx / panRangeX) * 100));
        const nextPanY = Math.max(-100, Math.min(100, photoGesture.origPanY + (dyPx / panRangeY) * 100));
        if (Math.abs(nextPanX - (slot.panX || 0)) > 0.1 || Math.abs(nextPanY - (slot.panY || 0)) > 0.1) {
          photoGesture.moved = true;
          handleUpdateSlot(photoGesture.slotIndex, { panX: nextPanX, panY: nextPanY }, false);
        }
      }
      return;
    }

    const drag = dragStateRef.current;
    if (!drag) return;
    const pos = getNormalizedPointerPos(event);
    if (!pos) return;

    const dx = pos.nx - drag.startCanvasX;
    const dy = pos.ny - drag.startCanvasY;
    if (Math.abs(dx) < 0.002 && Math.abs(dy) < 0.002 && !drag.moved) return;

    if (drag.mode === 'resize-text' || drag.mode === 'rotate-text') {
      const px = pos.nx * doc.width;
      const py = pos.ny * doc.height;
      if (drag.mode === 'resize-text') {
        const distance = Math.max(1, Math.hypot(px - (drag.centerX ?? 0), py - (drag.centerY ?? 0)));
        const scale = distance / Math.max(1, drag.startDistance ?? distance);
        const nextFontSize = Math.max(14, Math.min(240, (drag.origFontSize ?? 48) * scale));
        handleUpdateTextLayer(drag.id, { fontSize: nextFontSize }, false);
      } else {
        const angle = Math.atan2(py - (drag.centerY ?? 0), px - (drag.centerX ?? 0));
        const delta = ((angle - (drag.startAngle ?? angle)) * 180) / Math.PI;
        const nextRotation = ((((drag.origRotation ?? 0) + delta) % 360) + 360) % 360;
        handleUpdateTextLayer(drag.id, { rotation: nextRotation }, false);
      }
      drag.moved = true;
      return;
    }

    drag.moved = true;
    let nextX = clamp01(drag.origX + dx);
    let nextY = clamp01(drag.origY + dy);

    const SNAP_THRESHOLD = 0.018;
    const snapV = Math.abs(nextX - 0.5) < SNAP_THRESHOLD;
    const snapH = Math.abs(nextY - 0.5) < SNAP_THRESHOLD;
    if (snapV) nextX = 0.5;
    if (snapH) nextY = 0.5;
    setSnapGuides(snapV || snapH ? { vertical: snapV, horizontal: snapH } : null);

    if (drag.kind === 'text') {
      handleUpdateTextLayer(drag.id, { x: nextX, y: nextY }, false);
    } else if (drag.kind === 'badge') {
      handleUpdateBadge(drag.id, { x: nextX, y: nextY }, false);
    } else if (drag.kind === 'sticker') {
      handleUpdateSticker(drag.id, { x: nextX, y: nextY }, false);
    } else if (drag.kind === 'logo') {
      handleUpdateLogo({ position: 'custom', customX: nextX, customY: nextY }, false);
    }
  };

  const handleCanvasPointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const privacyGesture = privacyGestureRef.current;
    if (privacyGesture && privacyGesture.pointerId === event.pointerId) {
      privacyGestureRef.current = null;
      setPrivacyPreview(null);
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore synthetic pointer events.
      }
      const mask = privacyGesture.mask;
      if (mask.w * doc.width >= 12 && mask.h * doc.height >= 12) {
        mutateDoc((prev) => ({ ...prev, privacyMasks: [...(prev.privacyMasks ?? []), mask] }), true);
      }
      return;
    }

    const drawingGesture = drawingGestureRef.current;
    if (drawingGesture && drawingGesture.pointerId === event.pointerId) {
      drawingGestureRef.current = null;
      setDrawingPreview(null);
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore synthetic pointer events.
      }
      const points = drawingGesture.drawing.points;
      if (points.length >= 2) {
        const first = points[0];
        const last = points[points.length - 1];
        if (first && last && Math.hypot(last.x - first.x, last.y - first.y) > 0.002) {
          const finished = { ...drawingGesture.drawing, points: [...points] };
          mutateDoc((prev) => ({ ...prev, drawings: [...(prev.drawings ?? []), finished] }), true);
        }
      }
      return;
    }

    if (photoPointerPositionsRef.current.has(event.pointerId)) {
      photoPointerPositionsRef.current.delete(event.pointerId);
      const photoGesture = photoGestureRef.current;
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore synthetic pointer events.
      }

      if (photoGesture && photoPointerPositionsRef.current.size === 1) {
        // Continue with one-finger repositioning if one finger lifts after a pinch.
        const [remaining] = Array.from(photoPointerPositionsRef.current.values());
        const slot = doc.slots[photoGesture.slotIndex];
        photoGesture.startCanvasX = remaining.nx;
        photoGesture.startCanvasY = remaining.ny;
        photoGesture.origPanX = slot?.panX ?? photoGesture.origPanX;
        photoGesture.origPanY = slot?.panY ?? photoGesture.origPanY;
        photoGesture.pinchStartDistance = 0;
        photoGesture.pinchStartZoom = slot?.zoom ?? photoGesture.pinchStartZoom;
      } else {
        photoPointerPositionsRef.current.clear();
        photoGestureRef.current = null;
        if (photoGesture?.moved) {
          mutateDoc((prev) => ({ ...prev }), true);
        }
      }
      return;
    }

    const drag = dragStateRef.current;
    if (!drag) return;
    dragStateRef.current = null;
    setSnapGuides(null);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic pointer events.
    }
    if (drag.moved) {
      mutateDoc((prev) => ({ ...prev }), true);
    }
  };

  // Drag & Drop Photos or Videos directly onto the canvas stage
  const handleStageDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDraggingFile(false);
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      void handleUploadMultipleSlots(event.dataTransfer.files);
      setActiveTab('photos');
    }
  };

  // Copy Final Meme directly to Clipboard (for WhatsApp / Telegram / FB paste)
  const handleCopyToClipboard = useCallback(async () => {
    setIsCopying(true);
    setErrorBanner(null);
    setExportFeedback(null);
    try {
      if (
        typeof navigator === 'undefined' ||
        !navigator.clipboard ||
        typeof navigator.clipboard.write !== 'function' ||
        typeof ClipboardItem === 'undefined'
      ) {
        throw new Error('Image clipboard copy is not supported in this browser. Use Download Image instead.');
      }
      const result = await exportMemeCanvas(doc, 'image/png', 1, imageCacheRef.current);
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': result.blob })]);
      setCopiedJustNow(true);
      setExportFeedback(
        `Copied HD PNG (${result.width}×${result.height}) to clipboard — paste directly into WhatsApp, Facebook, or Instagram.`,
      );
      window.setTimeout(() => setCopiedJustNow(false), 2000);
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : 'Could not copy image to clipboard. Try Download Image instead.',
      );
    } finally {
      setIsCopying(false);
    }
  }, [doc]);

  // Export High-Resolution Photo Meme / News / Info Card
  const handleExport = useCallback(async () => {
    setIsExporting(true);
    setErrorBanner(null);
    setExportFeedback(null);
    try {
      const result = await exportMemeCanvas(doc, exportFormat, exportQuality, imageCacheRef.current);
      const base = sanitizeFilename(`tuttotools-${doc.templateId}-${doc.sizeId}`, 'tuttotools-meme');
      const fileName = `${base}${result.extension}`;
      downloadBlob(result.blob, fileName);
      setExportFeedback(
        `Downloaded ${fileName} (${result.width}×${result.height} · ${formatFileSize(result.sizeBytes)})`,
      );
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Could not export image.');
    } finally {
      setIsExporting(false);
    }
  }, [doc, exportFormat, exportQuality]);

  // Export Video Meme (MP4 / WebM) or Animated GIF locally
  const handleExportVideoOrGif = useCallback(async () => {
    setIsPlaying(false);
    setIsExporting(true);
    setErrorBanner(null);
    setExportFeedback(null);
    const controller = new AbortController();
    exportAbortRef.current = controller;
    setVideoExportProgress({
      percent: 2,
      message: videoExportTarget === 'gif' ? 'Starting Animated GIF export…' : 'Starting local video recording…',
    });

    try {
      const result =
        videoExportTarget === 'gif'
          ? await exportMemeAnimatedGif(doc, {
              signal: controller.signal,
              imageCache: imageCacheRef.current,
              onProgress: (percent, message) => setVideoExportProgress({ percent, message }),
            })
          : await exportMemeVideo(doc, {
              format: bestVideoFormat ?? undefined,
              signal: controller.signal,
              imageCache: imageCacheRef.current,
              onProgress: (percent, message) => setVideoExportProgress({ percent, message }),
            });

      downloadBlob(result.blob, result.fileName);
      setExportFeedback(
        `Downloaded ${result.fileName} (${result.width}×${result.height} · ${result.durationSec.toFixed(1)}s · ${formatFileSize(result.sizeBytes)}${result.audioIncluded ? ' · with audio' : ''})`,
      );
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Could not export video meme.');
    } finally {
      exportAbortRef.current = null;
      setIsExporting(false);
      setVideoExportProgress(null);
    }
  }, [doc, videoExportTarget, bestVideoFormat]);

  const handleCancelVideoExport = useCallback(() => {
    exportAbortRef.current?.abort();
  }, []);

  const handleResetTemplate = useCallback(() => {
    setIsPlaying(false);
    currentTimeRef.current = 0;
    setCurrentTimeSec(0);
    const current = MEME_TEMPLATES.find((t) => t.id === doc.templateId) ?? MEME_TEMPLATES[0];
    mutateDoc(() => current.createState(), true);
    setExportFeedback(null);
    setErrorBanner(null);
  }, [doc.templateId, mutateDoc]);

  const inspectorTabs: Array<{
    id: InspectorTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'templates', label: 'Templates', icon: LayoutTemplate },
    { id: 'photos', label: mode === 'video' ? 'Media' : 'Photos', icon: mode === 'video' ? Film : ImageIcon },
    { id: 'text', label: 'Text', icon: Type },
    { id: 'brand', label: 'Logo & Brand', icon: Shield },
    { id: 'layers', label: 'Layers', icon: Layers },
  ];

  const aspectRatio = doc.width / doc.height;
  const videoExtLabel = bestVideoFormat ? bestVideoFormat.extension.replace('.', '').toUpperCase() : 'WEBM';

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="toolora-meme-maker space-y-4">
      {recoverySnapshot && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm dark:border-blue-900 dark:bg-blue-950/40">
          <div>
            <p className="font-semibold text-blue-900 dark:text-blue-100">Recovered work is available</p>
            <p className="text-xs text-blue-800 dark:text-blue-200">
              A previous Meme Maker draft was saved {new Date(recoverySnapshot.savedAt).toLocaleString()}.
              Restore it to continue where you left off.
            </p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={handleRestoreRecovery} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700">
              Restore draft
            </button>
            <button type="button" onClick={handleDismissRecovery} className="rounded-lg border border-blue-300 px-3 py-2 text-xs font-semibold text-blue-900 hover:bg-blue-100 dark:border-blue-800 dark:text-blue-100 dark:hover:bg-blue-900/50">
              Discard
            </button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-end gap-1 text-[11px] text-slate-500 dark:text-slate-400" aria-live="polite">
        {autoSaveStatus === 'saving' && 'Saving draft…'}
        {autoSaveStatus === 'saved' && 'Draft saved on this device'}
        {autoSaveStatus === 'error' && 'Auto-save unavailable — export your work to keep a copy'}
      </div>

      {/* Top Studio Command Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          {/* Unified Photo | Video Mode Switcher */}
          <div
            role="group"
            aria-label="Meme studio mode"
            className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800"
          >
            <button
              type="button"
              aria-pressed={mode === 'photo'}
              onClick={() => handleSwitchMode('photo')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                mode === 'photo'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" />
              <span>Photo</span>
            </button>
            <button
              type="button"
              aria-pressed={mode === 'video'}
              onClick={() => handleSwitchMode('video')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                mode === 'video'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <Film className="h-3.5 w-3.5" />
              <span>Video</span>
            </button>
          </div>

          {/* Quick Size Switcher */}
          <select
            aria-label="Social media canvas size"
            value={doc.sizeId}
            onChange={(e) => handleChangeSize(e.target.value as MemeSocialSizeId)}
            className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option
              value="original"
              disabled={!doc.slots.some(
                (slot) =>
                  (slot.imageDataUrl || slot.videoObjectUrl) &&
                  (slot.naturalWidth ?? 0) > 0 &&
                  (slot.naturalHeight ?? 0) > 0,
              )}
            >
              Original photo ratio
            </option>
            {MEME_SOCIAL_SIZES.map((size) => (
              <option key={size.id} value={size.id}>
                {size.label} ({size.width}×{size.height})
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 border-l border-slate-200 pl-2 dark:border-slate-700">
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.past.length === 0}
              aria-label="Undo"
              title="Undo (Ctrl+Z)"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Undo</span>
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={history.future.length === 0}
              aria-label="Redo"
              title="Redo (Ctrl+Shift+Z)"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Redo2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Redo</span>
            </button>
            <button
              type="button"
              onClick={handleResetTemplate}
              title="Reset current template"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Reset</span>
            </button>
          </div>
        </div>

        {/* Export Controls (adapts cleanly between Photo Mode and Video Mode) */}
        <div className="flex flex-wrap items-center gap-2">
          {mode === 'photo' ? (
            <>
              <select
                aria-label="Export format"
                value={exportFormat}
                onChange={(e) => setExportFormat(e.target.value as SupportedExportMime)}
                className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="image/png">PNG (Lossless)</option>
                <option value="image/jpeg">JPEG (Fast Share)</option>
                <option value="image/webp">WebP (Compact)</option>
              </select>

              {exportFormat !== 'image/png' && (
                <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-mono tabular-nums">{Math.round(exportQuality * 100)}%</span>
                  <input
                    type="range"
                    min={50}
                    max={100}
                    value={Math.round(exportQuality * 100)}
                    onChange={(e) => setExportQuality(Number(e.target.value) / 100)}
                    className="w-16 accent-blue-600"
                    aria-label="Export quality"
                  />
                </label>
              )}

              <button
                type="button"
                disabled={isCopying}
                onClick={() => void handleCopyToClipboard()}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                {copiedJustNow ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{isCopying ? 'Copying…' : copiedJustNow ? 'Copied' : 'Copy Image'}</span>
              </button>

              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handleExport()}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{isExporting ? 'Exporting…' : 'Download Image'}</span>
              </button>
            </>
          ) : (
            <>
              <select
                aria-label="Video export format"
                value={videoExportTarget}
                onChange={(e) => setVideoExportTarget(e.target.value as 'video' | 'gif')}
                className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="video">Video ({videoExtLabel} · Audio)</option>
                <option value="gif">Animated GIF (≤{MAX_MEME_GIF_DURATION_SEC}s)</option>
              </select>

              {isExporting && (
                <button
                  type="button"
                  onClick={handleCancelVideoExport}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                >
                  <Square className="h-3 w-3" />
                  <span>Cancel</span>
                </button>
              )}

              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handleExportVideoOrGif()}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {isExporting
                    ? 'Exporting…'
                    : videoExportTarget === 'gif'
                      ? 'Export GIF'
                      : `Export ${videoExtLabel}`}
                </span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Video / GIF Export Progress Banner */}
      {videoExportProgress && (
        <div
          role="status"
          className="space-y-1.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 dark:border-blue-900/60 dark:bg-blue-950/30"
        >
          <div className="flex items-center justify-between text-xs font-medium text-blue-800 dark:text-blue-200">
            <span>{videoExportProgress.message}</span>
            <span className="font-mono tabular-nums">{videoExportProgress.percent}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-blue-200 dark:bg-blue-900/60">
            <div
              className="h-full rounded-full bg-blue-600 transition-all"
              style={{ width: `${Math.max(2, Math.min(100, videoExportProgress.percent))}%` }}
            />
          </div>
        </div>
      )}

      {/* Feedback / Error Banners */}
      {errorBanner && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {errorBanner}
        </div>
      )}
      {exportFeedback && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          {exportFeedback}
        </div>
      )}

      {/* Main 2-Column Studio Workspace */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left/Center Live Interactive Canvas Stage */}
        <div className="flex flex-col rounded-2xl border border-slate-200 bg-slate-100/80 dark:border-slate-800 dark:bg-slate-950/60 lg:col-span-7 xl:col-span-8">
          {/* Stage Top Info Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3.5 py-2 text-xs dark:border-slate-800">
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
              <span className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                {doc.width} × {doc.height}px
              </span>
              <span className="hidden sm:inline">
                {mode === 'video'
                  ? '· Drop MP4/WebM clips or photos · Live ticker & timed captions'
                  : '· Drag overlays · Ctrl+V pastes photos'}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-pressed={showSafeZone}
                onClick={() => setShowSafeZone((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  showSafeZone
                    ? 'border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <Crosshair className="h-3 w-3" />
                <span>Safe Zone</span>
              </button>
              <div className="flex items-center gap-0.5 border-l border-slate-200 pl-1.5 dark:border-slate-700">
                <button
                  type="button"
                  aria-label="Zoom out preview"
                  onClick={() => setPreviewZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(2))))}
                  className="rounded p-1 text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewZoom(1)}
                  className="min-w-[44px] rounded px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-slate-700 hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {Math.round(previewZoom * 100)}%
                </button>
                <button
                  type="button"
                  aria-label="Zoom in preview"
                  onClick={() => setPreviewZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(2))))}
                  className="rounded p-1 text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {mode === 'photo' && (
            <div
              role="toolbar"
              aria-label="Drawing tools"
              className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900"
            >
              <span className="mr-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">DRAW</span>
              {([
                ['select', 'Select'],
                ['pen', 'Pen'],
                ['arrow', 'Arrow'],
                ['circle', 'Circle'],
                ['rectangle', 'Rectangle'],
                ['highlight', 'Highlighter'],
              ] as const).map(([kind, label]) => (
                <button
                  key={kind}
                  type="button"
                  aria-pressed={drawingTool === kind}
                  onClick={() => { setDrawingTool(kind); setPrivacyTool('none'); }}
                  className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    drawingTool === kind
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
              {drawingTool !== 'select' && (
                <>
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                    <span>Color</span>
                    <input
                      type="color"
                      aria-label="Drawing color"
                      value={drawingColor}
                      onChange={(event) => setDrawingColor(event.target.value)}
                      className="h-7 w-9 cursor-pointer rounded border border-slate-300 bg-transparent dark:border-slate-700"
                    />
                  </label>
                  <label className="flex min-w-24 items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                    <span>Size</span>
                    <input
                      type="range"
                      aria-label="Drawing thickness"
                      min={2}
                      max={28}
                      value={drawingWidth}
                      onChange={(event) => setDrawingWidth(Number(event.target.value))}
                      className="w-16 accent-blue-600"
                    />
                  </label>
                </>
              )}
              <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">PRIVACY</span>
              {(['blur', 'pixelate'] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  aria-pressed={privacyTool === kind}
                  onClick={() => {
                    setPrivacyTool((current) => current === kind ? 'none' : kind);
                    setDrawingTool('select');
                  }}
                  className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    privacyTool === kind
                      ? 'border-rose-600 bg-rose-600 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  {kind === 'blur' ? 'Blur' : 'Pixelate'}
                </button>
              ))}
              {privacyTool !== 'none' && (
                <label className="flex min-w-24 items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                  <span>Strength</span>
                  <input
                    type="range"
                    aria-label="Privacy effect strength"
                    min={1}
                    max={5}
                    value={privacyIntensity}
                    onChange={(event) => setPrivacyIntensity(Number(event.target.value))}
                    className="w-16 accent-rose-600"
                  />
                </label>
              )}
              <button
                type="button"
                disabled={!doc.drawings?.length}
                onClick={() => mutateDoc((prev) => ({ ...prev, drawings: [] }), true)}
                className="ml-auto rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
              >
                Clear drawings
              </button>
              <button
                type="button"
                disabled={!doc.privacyMasks?.length}
                onClick={() => mutateDoc((prev) => ({ ...prev, privacyMasks: [] }), true)}
                className="rounded-md border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-40 dark:border-rose-900 dark:text-rose-300"
              >
                Clear masks
              </button>
            </div>
          )}

          {/* Interactive Canvas Container with File Drop */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFile(true);
            }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={handleStageDrop}
            className={`relative flex min-h-[420px] flex-1 items-center justify-center overflow-auto p-4 sm:p-6 transition-colors ${
              isDraggingFile ? 'bg-blue-50/70 dark:bg-blue-950/30' : ''
            }`}
          >
            <div
              className="relative shadow-xl ring-1 ring-black/10 dark:ring-white/10"
              style={{
                width: `${Math.round(Math.min(540, aspectRatio >= 1 ? 540 : 540 * aspectRatio) * previewZoom)}px`,
                maxWidth: '100%',
              }}
            >
              <canvas
                ref={canvasRef}
                width={doc.width}
                height={doc.height}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                onPointerCancel={handleCanvasPointerUp}
                aria-label="Meme Maker live canvas preview"
                className="block h-auto w-full cursor-move touch-none rounded-sm bg-slate-900"
              />
            </div>

            {isDraggingFile && (
              <div className="pointer-events-none absolute inset-4 flex items-center justify-center rounded-xl border-2 border-dashed border-blue-500 bg-blue-600/10 text-sm font-semibold text-blue-700 dark:text-blue-300">
                {mode === 'video'
                  ? 'Drop video clips (MP4/WebM) or photos here'
                  : 'Drop photos here to fill collage slots'}
              </div>
            )}
          </div>

          <p className="border-t border-slate-200 bg-slate-50 px-3 py-2 text-center text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">
            {mode === 'photo'
              ? privacyTool !== 'none'
                ? `Drag across the area to hide with ${privacyTool}. Choose a stronger effect for faces or small text. The mask is included in export; Undo removes the last mask.`
                : drawingTool === 'select'
                  ? 'Choose Pen, Arrow, Circle, Rectangle or Highlighter to draw. Select mode moves text and overlays. Choose Blur or Pixelate to drag a privacy mask over sensitive details.'
                  : `Draw with ${drawingTool}; use one finger or mouse. Change color and thickness in the toolbar. Use Undo to remove the last mark.`
              : 'Video mode: drag overlays to reposition them. Drawing and privacy tools are available in Photo mode.'}
            {mode === 'photo' && drawingTool === 'select' && privacyTool === 'none' && ' Text: drag inside to move, bottom-right handle to resize, top handle to rotate.'}
          </p>

          {/* Video Mode Playback Timeline, Trim & Audio Bar */}
          {mode === 'video' && (
            <div className="space-y-2.5 border-t border-slate-200 bg-white px-3.5 py-3 dark:border-slate-800 dark:bg-slate-900/90">
              {/* Row 1: Play/Pause + Scrubber + Duration Readout */}
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  aria-label={isPlaying ? 'Pause video preview' : 'Play video preview'}
                  onClick={handleTogglePlay}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </button>

                <input
                  type="range"
                  aria-label="Video timeline scrubber"
                  min={0}
                  max={effectiveDurationSec}
                  step={0.1}
                  value={Math.min(currentTimeSec, effectiveDurationSec)}
                  onChange={(e) => handleScrubTime(Number(e.target.value))}
                  className="h-2 flex-1 cursor-pointer accent-blue-600"
                />

                <span className="shrink-0 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                  {currentTimeSec.toFixed(1)}s / {effectiveDurationSec.toFixed(1)}s
                </span>
              </div>

              {/* Row 2: Trim Start/End + Clip Audio + Background Music / SFX */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1">
                    <span>Start</span>
                    <input
                      type="number"
                      aria-label="Trim start seconds"
                      min={0}
                      max={MAX_MEME_VIDEO_DURATION_SEC - 1}
                      step={0.5}
                      value={videoSettings.trimStartSec}
                      onChange={(e) =>
                        handleUpdateVideoSettings({ trimStartSec: Math.max(0, Number(e.target.value) || 0) }, true)
                      }
                      className="w-14 rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-mono text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                    <span>s</span>
                  </label>
                  <label className="inline-flex items-center gap-1">
                    <span>End</span>
                    <input
                      type="number"
                      aria-label="Trim end seconds"
                      min={1}
                      max={MAX_MEME_VIDEO_DURATION_SEC}
                      step={0.5}
                      value={videoSettings.trimEndSec}
                      onChange={(e) =>
                        handleUpdateVideoSettings({ trimEndSec: Math.max(1, Number(e.target.value) || 8) }, true)
                      }
                      className="w-14 rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-mono text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                    <span>s</span>
                  </label>

                  <button
                    type="button"
                    aria-pressed={videoSettings.keepVideoAudio}
                    onClick={() =>
                      handleUpdateVideoSettings({ keepVideoAudio: !videoSettings.keepVideoAudio }, true)
                    }
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-medium transition-colors ${
                      videoSettings.keepVideoAudio
                        ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300'
                        : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {videoSettings.keepVideoAudio ? (
                      <Volume2 className="h-3 w-3" />
                    ) : (
                      <VolumeX className="h-3 w-3" />
                    )}
                    <span>{videoSettings.keepVideoAudio ? 'Clip Audio On' : 'Clip Muted'}</span>
                  </button>
                </div>

                {/* Background Audio / Meme SFX Track */}
                <div className="flex items-center gap-1.5">
                  <input
                    ref={bgAudioInputRef}
                    type="file"
                    accept="audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/webm,.mp3,.wav,.m4a,.ogg"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadBgAudio(f);
                      e.target.value = '';
                    }}
                  />
                  {videoSettings.bgAudioUrl ? (
                    <div className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 dark:border-slate-700 dark:bg-slate-800">
                      <Music className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                      <span className="max-w-[110px] truncate text-[11px] font-medium text-slate-700 dark:text-slate-200">
                        {videoSettings.bgAudioName ?? 'Audio Track'}
                      </span>
                      <input
                        type="range"
                        aria-label="Background music volume"
                        min={0}
                        max={100}
                        value={Math.round(videoSettings.bgAudioVolume * 100)}
                        onChange={(e) =>
                          handleUpdateVideoSettings({ bgAudioVolume: Number(e.target.value) / 100 }, false)
                        }
                        className="w-14 accent-blue-600"
                      />
                      <button
                        type="button"
                        aria-label="Remove background audio"
                        onClick={handleClearBgAudio}
                        className="text-slate-400 hover:text-red-500"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => bgAudioInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Music className="h-3 w-3" />
                      <span>Add Music / SFX</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Tabbed Inspector Sidebar */}
        <aside className="flex flex-col rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-5 xl:col-span-4">
          <div
            role="tablist"
            aria-label="Meme Maker inspector tabs"
            className="grid grid-cols-5 border-b border-slate-200 p-1.5 dark:border-slate-800"
          >
            {inspectorTabs.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setActiveTab(id)}
                  className={`flex flex-col items-center gap-1 rounded-lg px-1.5 py-2 text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>

          <div className="max-h-[760px] flex-1 overflow-y-auto p-4">
            {activeTab === 'templates' && (
              <MemeTemplatesPanel
                key={mode}
                mode={mode}
                doc={doc}
                savedTemplates={savedTemplates}
                onApplyTemplate={handleApplyTemplate}
                onChangeSize={handleChangeSize}
                onChangeLayout={handleChangeLayout}
                onUpdateDocument={handleUpdateDocument}
                onSaveCustomTemplate={(name) => void handleSaveCustomTemplate(name)}
                onLoadCustomTemplate={(id) => void handleLoadCustomTemplate(id)}
                onDeleteCustomTemplate={(id) => void handleDeleteCustomTemplate(id)}
              />
            )}

            {activeTab === 'photos' && (
              <MemePhotosPanel
                mode={mode}
                slots={doc.slots}
                isUploading={isUploading}
                onUploadSingleSlot={(slotIdx, file) => void handleUploadSingleSlot(slotIdx, file)}
                onUploadMultipleSlots={(files) => void handleUploadMultipleSlots(files)}
                onUpdateSlot={handleUpdateSlot}
                onClearSlot={handleClearSlot}
                onSwapSlots={handleSwapSlots}
              />
            )}

            {activeTab === 'text' && (
              <MemeTextPanel
                mode={mode}
                doc={doc}
                selectedTarget={selectedTarget}
                onSelectTarget={setSelectedTarget}
                onAddTextLayer={handleAddTextLayer}
                onUpdateTextLayer={handleUpdateTextLayer}
                onDuplicateTextLayer={handleDuplicateTextLayer}
                onDeleteTextLayer={handleDeleteTextLayer}
                onAddBadge={handleAddBadge}
                onUpdateBadge={handleUpdateBadge}
                onDeleteBadge={handleDeleteBadge}
                onAddSticker={handleAddSticker}
                onUploadStickerImage={(file) => void handleUploadStickerImage(file)}
                onUpdateSticker={handleUpdateSticker}
                onDeleteSticker={handleDeleteSticker}
                onUpdateNewsTicker={handleUpdateNewsTicker}
              />
            )}

            {activeTab === 'layers' && (
              <MemeLayersPanel
                doc={doc}
                selectedTarget={selectedTarget}
                onSelect={setSelectedTarget}
                onAction={handleLayerAction}
              />
            )}

            {activeTab === 'brand' && (
              <MemeBrandPanel
                doc={doc}
                hasSavedBrandKit={hasSavedBrandKit}
                brandKitFeedback={brandKitFeedback}
                onUploadLogo={(file) => void handleUploadLogo(file)}
                onUpdateLogo={handleUpdateLogo}
                onClearLogo={handleClearLogo}
                onUpdateDocument={handleUpdateDocument}
                onUpdateFooter={handleUpdateFooter}
                onSaveBrandKit={handleSaveBrandKit}
                onApplyBrandKit={handleApplyBrandKit}
              />
            )}
          </div>
        </aside>
      </div>
        </div>
      }
    />
  );
};

export default MemeMakerTool;
