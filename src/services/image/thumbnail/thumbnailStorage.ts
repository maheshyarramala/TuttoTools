import {
  cloneThumbnailDocument,
  type ThumbnailDocument,
  type ThumbnailLayer,
} from './thumbnailTypes';

export const THUMBNAIL_DRAFT_STORAGE_KEY = 'tuttotools:youtube-thumbnail-draft:v1';

interface PersistedThumbnailProject {
  version: 1;
  savedAt: string;
  doc: ThumbnailDocument;
}

function sanitizeImageUrlForPersistence(url: string | null | undefined): string | null {
  if (!url) return null;
  // Ephemeral blob: object URLs cannot survive a browser reload
  if (url.startsWith('blob:')) return null;
  return url;
}

function prepareDocumentForPersistence(doc: ThumbnailDocument): ThumbnailDocument {
  const copy = cloneThumbnailDocument(doc);
  const bgUrl = sanitizeImageUrlForPersistence(copy.background.imageUrl);
  copy.background.imageUrl = bgUrl;
  if (copy.background.mode === 'image' && !bgUrl) {
    copy.background.mode = 'gradient';
  }

  copy.layers = copy.layers
    .map((layer): ThumbnailLayer | null => {
      if (layer.type !== 'subject') return layer;
      const safeUrl = sanitizeImageUrlForPersistence(layer.imageUrl);
      const safeOrig = sanitizeImageUrlForPersistence(layer.originalImageUrl);
      if (!safeUrl && !safeOrig) return null;
      return {
        ...layer,
        imageUrl: safeUrl ?? safeOrig ?? layer.imageUrl,
        originalImageUrl: safeOrig ?? safeUrl ?? undefined,
        isObjectUrl: false,
      };
    })
    .filter((layer): layer is ThumbnailLayer => layer !== null);

  return copy;
}

export function saveThumbnailDraft(doc: ThumbnailDocument): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    const payload: PersistedThumbnailProject = {
      version: 1,
      savedAt: new Date().toISOString(),
      doc: prepareDocumentForPersistence(doc),
    };
    window.localStorage.setItem(THUMBNAIL_DRAFT_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadThumbnailDraft(): { doc: ThumbnailDocument; savedAt: string } | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(THUMBNAIL_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedThumbnailProject>;
    if (
      parsed.version !== 1 ||
      !parsed.doc ||
      !parsed.doc.background ||
      !Array.isArray(parsed.doc.layers)
    ) {
      return null;
    }
    return {
      doc: cloneThumbnailDocument(parsed.doc),
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : '',
    };
  } catch {
    return null;
  }
}

export function clearThumbnailDraft(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(THUMBNAIL_DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}

export function serializeThumbnailProject(doc: ThumbnailDocument): string {
  const payload: PersistedThumbnailProject = {
    version: 1,
    savedAt: new Date().toISOString(),
    doc: prepareDocumentForPersistence(doc),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseThumbnailProjectJson(raw: string): ThumbnailDocument {
  const parsed = JSON.parse(raw) as Partial<PersistedThumbnailProject>;
  if (
    parsed.version !== 1 ||
    !parsed.doc ||
    typeof parsed.doc.templateId !== 'string' ||
    !parsed.doc.background ||
    !Array.isArray(parsed.doc.layers)
  ) {
    throw new Error('Invalid YouTube Thumbnail project JSON file.');
  }
  return cloneThumbnailDocument(parsed.doc);
}
