import type {
  FileValidationError,
  FileValidationResult,
  FileValidationRule,
  ValidatedFileItem,
} from '../types/engine';
import {
  detectMimeFromSignature,
  formatFileSize,
  getFileExtension,
  readFileHeaderBytes,
} from './fileService';

const BINARY_SIGNATURE_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.avif',
  '.bmp',
  '.zip',
  '.xlsx',
  '.xls',
  '.mp3',
  '.wav',
  '.ogg',
  '.flac',
  '.aac',
  '.mp4',
  '.m4a',
  '.mov',
  '.webm',
  '.mkv',
]);

function normalizeExtensions(extensions?: string[]): string[] {
  if (!extensions) return [];
  return extensions.map((ext) => (ext.startsWith('.') ? ext.toLowerCase() : `.${ext.toLowerCase()}`));
}

function normalizeMimes(mimes?: string[]): string[] {
  if (!mimes) return [];
  return mimes.map((mime) => mime.trim().toLowerCase());
}

function matchesMimeRule(fileMime: string, allowedMimes: string[]): boolean {
  if (allowedMimes.length === 0) return true;
  if (!fileMime) return false;
  const lower = fileMime.toLowerCase();
  return allowedMimes.some((rule) => {
    if (rule.endsWith('/*')) {
      const prefix = rule.slice(0, -1);
      return lower.startsWith(prefix);
    }
    return lower === rule;
  });
}

function isDuplicateFile(candidate: File, existing: ValidatedFileItem[]): boolean {
  return existing.some(
    (item) =>
      item.name === candidate.name &&
      item.size === candidate.size &&
      item.file.lastModified === candidate.lastModified,
  );
}

export async function validateSingleFile(
  file: File,
  rules: FileValidationRule,
): Promise<{ valid: boolean; detectedFormat: string | null; errors: FileValidationError[] }> {
  const errors: FileValidationError[] = [];
  const extension = getFileExtension(file.name);
  const allowedExtensions = normalizeExtensions(rules.allowedExtensions);
  const allowedMimes = normalizeMimes(rules.allowedMimeTypes);
  const allowEmpty = rules.allowEmptyFiles ?? false;
  const verifySignature = rules.verifySignature ?? true;

  if (!allowEmpty && file.size === 0) {
    errors.push({
      code: 'EMPTY_FILE',
      fileName: file.name,
      message: `"${file.name}" is empty (0 B) and cannot be processed.`,
    });
    return { valid: false, detectedFormat: null, errors };
  }

  if (typeof rules.maxFileSizeBytes === 'number' && file.size > rules.maxFileSizeBytes) {
    errors.push({
      code: 'FILE_TOO_LARGE',
      fileName: file.name,
      message: `"${file.name}" (${formatFileSize(file.size)}) exceeds the ${formatFileSize(rules.maxFileSizeBytes)} limit.`,
    });
  }

  if (allowedExtensions.length > 0 && !allowedExtensions.includes(extension)) {
    errors.push({
      code: 'UNSUPPORTED_EXTENSION',
      fileName: file.name,
      message: `"${file.name}" has an unsupported extension (${extension || 'none'}). Allowed: ${allowedExtensions.join(', ')}.`,
    });
  }

  if (allowedMimes.length > 0 && file.type && !matchesMimeRule(file.type, allowedMimes)) {
    errors.push({
      code: 'UNSUPPORTED_MIME',
      fileName: file.name,
      message: `"${file.name}" has an unsupported file type (${file.type}).`,
    });
  }

  let detectedFormat: string | null = null;

  if (verifySignature && file.size > 0) {
    try {
      const headerBytes = await readFileHeaderBytes(file, 1024);
      const detected = detectMimeFromSignature(headerBytes);
      detectedFormat = detected?.format ?? null;

      const expectsKnownBinarySignature =
        allowedExtensions.length > 0 &&
        allowedExtensions.every((ext) => BINARY_SIGNATURE_EXTENSIONS.has(ext));

      if (expectsKnownBinarySignature) {
        if (!detected) {
          errors.push({
            code: 'SIGNATURE_MISMATCH',
            fileName: file.name,
            message: `"${file.name}" does not match a valid ${allowedExtensions.join(' / ')} file signature.`,
            detail:
              'The file contents do not match the expected binary header. The file may be corrupted or renamed from another format.',
          });
        } else {
          const extMatches =
            allowedExtensions.length === 0 ||
            detected.extensions.some((ext) => allowedExtensions.includes(ext));
          const mimeMatches =
            allowedMimes.length === 0 ||
            detected.mimeTypes.some((mime) => matchesMimeRule(mime, allowedMimes));

          if (!extMatches && !mimeMatches) {
            errors.push({
              code: 'SIGNATURE_MISMATCH',
              fileName: file.name,
              message: `"${file.name}" appears to be a ${detected.format} file rather than an accepted format.`,
              detail: 'File signature verification detected a format mismatch.',
            });
          }
        }
      } else if (detected && allowedExtensions.length > 0) {
        // Guard against binary files disguised with a text extension like .csv/.json
        const isAllowedDetected = detected.extensions.some((ext) =>
          allowedExtensions.includes(ext),
        );
        const allowsTextOnly = allowedExtensions.every(
          (ext) => !BINARY_SIGNATURE_EXTENSIONS.has(ext),
        );
        if (allowsTextOnly && !isAllowedDetected) {
          errors.push({
            code: 'SIGNATURE_MISMATCH',
            fileName: file.name,
            message: `"${file.name}" contains binary ${detected.format} data instead of plain text.`,
          });
        }
      }
    } catch {
      errors.push({
        code: 'READ_ERROR',
        fileName: file.name,
        message: `Could not read "${file.name}" to verify its file contents.`,
      });
    }
  }

  return {
    valid: errors.length === 0,
    detectedFormat,
    errors,
  };
}

export async function validateFiles(
  incomingFiles: File[],
  existingFiles: ValidatedFileItem[],
  rules: FileValidationRule = {},
): Promise<FileValidationResult> {
  const accepted: ValidatedFileItem[] = [];
  const errors: FileValidationError[] = [];
  const warnings: string[] = [];

  const maxFiles = rules.maxFiles;
  const allowDuplicates = rules.allowDuplicates ?? false;
  const maxTotalSizeBytes = rules.maxTotalSizeBytes;

  let runningTotalSize = existingFiles.reduce((sum, item) => sum + item.size, 0);
  const combinedForDuplicateCheck = [...existingFiles];

  for (const file of incomingFiles) {
    if (
      typeof maxFiles === 'number' &&
      existingFiles.length + accepted.length >= maxFiles
    ) {
      errors.push({
        code: 'TOO_MANY_FILES',
        fileName: file.name,
        message: `Maximum of ${maxFiles} ${maxFiles === 1 ? 'file' : 'files'} allowed. "${file.name}" was skipped.`,
      });
      continue;
    }

    if (!allowDuplicates && isDuplicateFile(file, combinedForDuplicateCheck)) {
      warnings.push(`Skipped duplicate file "${file.name}" (already added).`);
      continue;
    }

    const singleResult = await validateSingleFile(file, rules);
    if (!singleResult.valid) {
      errors.push(...singleResult.errors);
      continue;
    }

    if (
      typeof maxTotalSizeBytes === 'number' &&
      runningTotalSize + file.size > maxTotalSizeBytes
    ) {
      errors.push({
        code: 'TOTAL_SIZE_EXCEEDED',
        fileName: file.name,
        message: `Adding "${file.name}" exceeds the total workspace size limit of ${formatFileSize(maxTotalSizeBytes)}.`,
      });
      continue;
    }

    const validatedItem: ValidatedFileItem = {
      id: `file-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      name: file.name,
      size: file.size,
      formattedSize: formatFileSize(file.size),
      mimeType: file.type || 'application/octet-stream',
      extension: getFileExtension(file.name),
      detectedFormat: singleResult.detectedFormat,
      addedAt: Date.now(),
    };

    accepted.push(validatedItem);
    combinedForDuplicateCheck.push(validatedItem);
    runningTotalSize += file.size;
  }

  return {
    valid: errors.length === 0,
    accepted,
    errors,
    warnings,
  };
}

export function buildAcceptAttribute(rules?: FileValidationRule): string | undefined {
  if (!rules) return undefined;
  const tokens = [
    ...(rules.allowedExtensions ?? []),
    ...(rules.allowedMimeTypes ?? []),
  ].filter(Boolean);
  return tokens.length > 0 ? Array.from(new Set(tokens)).join(',') : undefined;
}
