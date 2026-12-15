export interface ToolHandoffPayload {
  targetSlug: string;
  file: File;
  sourceLabel?: string;
  createdAt: number;
}

export interface HandoffDestination {
  slug: string;
  label: string;
}

const HANDOFF_TTL_MS = 5 * 60 * 1000;
let pendingHandoff: ToolHandoffPayload | null = null;

export function stageToolHandoff(
  targetSlug: string,
  blobOrFile: Blob | File,
  fileName: string,
  sourceLabel?: string,
): ToolHandoffPayload {
  const file =
    blobOrFile instanceof File
      ? blobOrFile
      : new File([blobOrFile], fileName, {
          type: blobOrFile.type || 'application/octet-stream',
          lastModified: Date.now(),
        });

  pendingHandoff = {
    targetSlug,
    file,
    sourceLabel,
    createdAt: Date.now(),
  };
  return pendingHandoff;
}

export function peekToolHandoff(targetSlug: string): ToolHandoffPayload | null {
  if (!pendingHandoff) return null;
  if (Date.now() - pendingHandoff.createdAt > HANDOFF_TTL_MS) {
    pendingHandoff = null;
    return null;
  }
  return pendingHandoff.targetSlug === targetSlug ? pendingHandoff : null;
}

export function consumeToolHandoff(targetSlug: string): ToolHandoffPayload | null {
  const match = peekToolHandoff(targetSlug);
  if (!match) return null;
  pendingHandoff = null;
  return match;
}

export function clearToolHandoff(): void {
  pendingHandoff = null;
}

export function getHandoffDestinationsForOutput(
  mimeType: string,
  fileName?: string,
  currentSlug?: string,
): HandoffDestination[] {
  const mime = (mimeType || '').toLowerCase();
  const ext = (fileName || '').toLowerCase();
  let candidates: HandoffDestination[] = [];

  if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|avif|bmp)$/.test(ext)) {
    candidates = [
      { slug: 'youtube-thumbnail-maker', label: 'YouTube Thumbnail' },
      { slug: 'background-removal', label: 'Remove BG' },
      { slug: 'image-compressor', label: 'Compress Image' },
      { slug: 'image-cropper', label: 'Crop Image' },
      { slug: 'word-images-to-pdf', label: 'Images to PDF' },
      { slug: 'social-media-post-maker', label: 'Social Post' },
    ];
  } else if (mime === 'application/pdf' || ext.endsWith('.pdf')) {
    candidates = [
      { slug: 'pdf-compressor', label: 'Compress PDF' },
      { slug: 'pdf-signer', label: 'Sign PDF' },
      { slug: 'pdf-watermark', label: 'Watermark PDF' },
      { slug: 'pdf-redaction-studio', label: 'Redact PDF' },
      { slug: 'pdf-to-image', label: 'PDF to Image' },
    ];
  } else if (mime.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac|aac)$/.test(ext)) {
    candidates = [
      { slug: 'audio-trimmer', label: 'Trim Audio' },
      { slug: 'audio-converter', label: 'Convert Audio' },
    ];
  } else if (mime.startsWith('video/') || /\.(mp4|webm|mov|mkv)$/.test(ext)) {
    candidates = [
      { slug: 'video-to-audio-converter', label: 'Extract Audio' },
      { slug: 'video-compressor', label: 'Compress Video' },
      { slug: 'video-to-gif', label: 'Video to GIF' },
      { slug: 'video-trimmer', label: 'Trim Video' },
    ];
  }

  return candidates.filter((dest) => dest.slug !== currentSlug).slice(0, 4);
}
