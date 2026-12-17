export interface ToolHandoffPayload {
  targetSlug: string;
  file: File;
  sourceLabel?: string;
  createdAt: number;
}

export interface HandoffDestination {
  slug: string;
  label: string;
  description?: string;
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

const PDF_DESTINATIONS: HandoffDestination[] = [
  { slug: 'pdf-compressor', label: 'Compress PDF', description: 'Reduce PDF file size' },
  { slug: 'add-pdf-page-numbers', label: 'Add Page Numbers', description: 'Stamp page numbering' },
  { slug: 'pdf-watermark', label: 'Watermark PDF', description: 'Add text or logo watermark' },
  { slug: 'pdf-signer', label: 'Sign PDF', description: 'Place signature on pages' },
  { slug: 'pdf-merger', label: 'Merge PDF', description: 'Combine with other PDFs' },
  { slug: 'pdf-splitter', label: 'Split PDF', description: 'Split into separate files' },
  { slug: 'pdf-protect-unlock', label: 'Protect / Unlock PDF', description: 'Encrypt or unlock PDF' },
  { slug: 'pdf-redaction-studio', label: 'Redact PDF', description: 'Permanently black out text' },
  { slug: 'pdf-to-word-text', label: 'PDF to Word / Text', description: 'Extract to DOCX or TXT' },
  { slug: 'pdf-to-image', label: 'PDF to Image', description: 'Render pages to PNG/JPG' },
  { slug: 'advanced-pdf-studio', label: 'Advanced PDF Studio', description: 'Annotate, organize & edit' },
];

const IMAGE_DESTINATIONS: HandoffDestination[] = [
  { slug: 'image-resizer', label: 'Resize Image', description: 'Change dimensions & aspect ratio' },
  { slug: 'image-compressor', label: 'Compress Image', description: 'Shrink size while keeping quality' },
  { slug: 'image-converter', label: 'Convert Format (WebP/JPG/PNG)', description: 'Convert to WebP, PNG, or JPG' },
  { slug: 'background-removal', label: 'Remove Background', description: 'Cut out subject locally' },
  { slug: 'image-cropper', label: 'Crop Image', description: 'Trim to preset or custom ratio' },
  { slug: 'image-watermark', label: 'Watermark Image', description: 'Overlay text or brand mark' },
  { slug: 'photo-editor-studio', label: 'Photo Editor Studio', description: 'Layers, filters & adjustments' },
  { slug: 'word-images-to-pdf', label: 'Images to PDF', description: 'Package into a PDF document' },
  { slug: 'youtube-thumbnail-maker', label: 'YouTube Thumbnail', description: 'Design 16:9 thumbnail' },
  { slug: 'social-media-post-maker', label: 'Social Post Maker', description: 'Create social graphics' },
];

const TABULAR_DESTINATIONS: HandoffDestination[] = [
  { slug: 'excel-to-word', label: 'Excel / CSV to Word', description: 'Export styled .docx tables' },
  { slug: 'excel-csv-to-json-html', label: 'JSON / HTML Table', description: 'Convert to JSON or HTML table' },
  { slug: 'csv-viewer-editor', label: 'CSV Cleaner & Editor', description: 'Clean duplicates, trim & edit' },
  { slug: 'csv-to-json', label: 'CSV to JSON', description: 'Convert rows to JSON array' },
  { slug: 'csv-merger', label: 'Merge CSVs', description: 'Append multiple CSV files' },
  { slug: 'data-validator', label: 'Validate Data', description: 'Check schema & anomalies' },
  { slug: 'advanced-data-studio', label: 'Advanced Data Studio', description: 'SQL queries & analytics' },
];

const JSON_DESTINATIONS: HandoffDestination[] = [
  { slug: 'json-to-csv', label: 'JSON to CSV', description: 'Flatten JSON into CSV rows' },
  { slug: 'json-formatter', label: 'Format & Validate JSON', description: 'Prettify or minify JSON' },
  { slug: 'json-diff-checker', label: 'JSON Diff Checker', description: 'Compare against another JSON' },
  { slug: 'advanced-data-studio', label: 'Advanced Data Studio', description: 'Query JSON data locally' },
];

const WORD_DESTINATIONS: HandoffDestination[] = [
  { slug: 'word-images-to-pdf', label: 'Word to PDF', description: 'Convert .docx into a PDF' },
  { slug: 'document-studio', label: 'Document Studio', description: 'Edit & export document' },
];

const TEXT_DESTINATIONS: HandoffDestination[] = [
  { slug: 'word-counter', label: 'Word Counter', description: 'Count words, chars & reading time' },
  { slug: 'essay-readability-checker', label: 'Essay & Readability Checker', description: 'Analyze style, readability & structure' },
  { slug: 'document-studio', label: 'Document Studio', description: 'Format & export DOCX/PDF' },
  { slug: 'word-images-to-pdf', label: 'Text / Markdown to PDF', description: 'Package cleanly as PDF' },
  { slug: 'markdown-editor', label: 'Markdown Editor', description: 'Live preview & HTML export' },
  { slug: 'whitespace-cleaner', label: 'Whitespace Cleaner', description: 'Normalize spaces & line breaks' },
  { slug: 'case-converter', label: 'Case Converter', description: 'Convert title, sentence, or case' },
];

const AUDIO_DESTINATIONS: HandoffDestination[] = [
  { slug: 'audio-trimmer', label: 'Trim Audio', description: 'Cut start and end points' },
  { slug: 'audio-converter', label: 'Convert Audio', description: 'Change audio format' },
];

const VIDEO_DESTINATIONS: HandoffDestination[] = [
  { slug: 'video-compressor', label: 'Compress Video', description: 'Reduce video file size' },
  { slug: 'video-trimmer', label: 'Trim Video', description: 'Cut clip start and end' },
  { slug: 'video-to-gif', label: 'Video to GIF', description: 'Create animated GIF' },
  { slug: 'video-to-audio-converter', label: 'Extract Audio', description: 'Save audio track' },
];

// Preferred workflow ordering so the most logical next step appears first.
const NEXT_STEP_PRIORITY: Record<string, string[]> = {
  // PDF flow: Merge -> Compress -> Add Page Numbers -> Watermark -> Sign
  'pdf-merger': ['pdf-compressor', 'add-pdf-page-numbers', 'pdf-watermark', 'pdf-signer'],
  'pdf-compressor': ['add-pdf-page-numbers', 'pdf-watermark', 'pdf-signer', 'pdf-protect-unlock'],
  'add-pdf-page-numbers': ['pdf-watermark', 'pdf-signer', 'pdf-compressor', 'pdf-protect-unlock'],
  'pdf-watermark': ['pdf-signer', 'pdf-compressor', 'pdf-protect-unlock', 'add-pdf-page-numbers'],
  'pdf-signer': ['pdf-protect-unlock', 'pdf-compressor', 'pdf-to-image'],
  'word-images-to-pdf': ['pdf-compressor', 'add-pdf-page-numbers', 'pdf-watermark', 'pdf-signer'],
  // Image flow: Background Remover -> Resize -> Compress -> Convert to WebP
  'background-removal': ['image-resizer', 'image-compressor', 'image-converter', 'image-cropper'],
  'image-resizer': ['image-compressor', 'image-converter', 'image-watermark', 'word-images-to-pdf'],
  'image-compressor': ['image-converter', 'image-resizer', 'image-watermark', 'word-images-to-pdf'],
  'image-cropper': ['image-resizer', 'image-compressor', 'image-converter', 'background-removal'],
  'image-converter': ['image-compressor', 'image-resizer', 'word-images-to-pdf'],
  // Data flow: CSV Cleaner -> Excel to Word or JSON/HTML Table
  'csv-viewer-editor': ['excel-to-word', 'excel-csv-to-json-html', 'csv-to-json', 'csv-merger'],
  'csv-merger': ['csv-viewer-editor', 'excel-to-word', 'excel-csv-to-json-html', 'csv-to-json'],
  'excel-to-csv': ['csv-viewer-editor', 'excel-to-word', 'excel-csv-to-json-html', 'csv-to-json'],
};

function prioritizeDestinations(
  destinations: HandoffDestination[],
  currentSlug?: string,
): HandoffDestination[] {
  const filtered = destinations.filter((dest) => dest.slug !== currentSlug);
  const preferredOrder = currentSlug ? NEXT_STEP_PRIORITY[currentSlug] : undefined;
  if (!preferredOrder || preferredOrder.length === 0) {
    return filtered;
  }

  const priorityRank = new Map(preferredOrder.map((slug, idx) => [slug, idx]));
  return [...filtered].sort((a, b) => {
    const rankA = priorityRank.get(a.slug);
    const rankB = priorityRank.get(b.slug);
    if (rankA !== undefined && rankB !== undefined) return rankA - rankB;
    if (rankA !== undefined) return -1;
    if (rankB !== undefined) return 1;
    return 0;
  });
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
    candidates = IMAGE_DESTINATIONS;
  } else if (mime === 'application/pdf' || ext.endsWith('.pdf')) {
    candidates = PDF_DESTINATIONS;
  } else if (
    mime.includes('csv') ||
    mime.includes('tab-separated') ||
    mime.includes('spreadsheetml') ||
    mime.includes('ms-excel') ||
    /\.(csv|tsv|xlsx|xls)$/.test(ext)
  ) {
    candidates = TABULAR_DESTINATIONS;
  } else if (mime.includes('json') || ext.endsWith('.json')) {
    candidates = JSON_DESTINATIONS;
  } else if (
    mime.includes('wordprocessingml') ||
    ext.endsWith('.docx')
  ) {
    candidates = WORD_DESTINATIONS;
  } else if (mime.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac|aac)$/.test(ext)) {
    candidates = AUDIO_DESTINATIONS;
  } else if (mime.startsWith('video/') || /\.(mp4|webm|mov|mkv)$/.test(ext)) {
    candidates = VIDEO_DESTINATIONS;
  } else if (
    mime.startsWith('text/plain') ||
    mime.startsWith('text/markdown') ||
    /\.(txt|md|markdown)$/.test(ext)
  ) {
    candidates = TEXT_DESTINATIONS;
  }

  return prioritizeDestinations(candidates, currentSlug);
}
