import { useCallback, useEffect, useState } from 'react';
import { readFileAsArrayBuffer } from '../services/fileService';
import {
  inspectPdfSecurity,
  unlockPdfWithPassword,
  type PdfSecurityInspection,
} from '../services/pdf/pdfCryptoService';
import { getPdfPageCount, inspectPdfMetadata, type PdfMetadataInfo } from '../services/pdf/pdfManipulationService';
import type { ValidatedFileItem } from '../types/engine';

interface LoadedPdfState {
  fileId: string;
  overrideKey: Uint8Array | null;
  bytes: Uint8Array | null;
  rawBytes: Uint8Array | null;
  pageCount: number;
  metadata: PdfMetadataInfo | null;
  security: PdfSecurityInspection | null;
  error: string | null;
}

export interface SinglePdfSourceResult {
  bytes: Uint8Array | null;
  /** Raw bytes of the uploaded file even when encrypted (used for inline unlocking). */
  rawBytes: Uint8Array | null;
  pageCount: number;
  metadata: PdfMetadataInfo | null;
  security: PdfSecurityInspection | null;
  loading: boolean;
  error: string | null;
  /** Whether the currently loaded PDF was unlocked inline with a password. */
  unlockedInline: boolean;
  /** Inline unlock progress state. */
  isUnlocking: boolean;
  /** Last inline unlock error message, if any. */
  unlockError: string | null;
  /** Unlocks an encrypted PDF inline in memory without modifying the user's original file. */
  unlockWithPassword: (password: string) => Promise<boolean>;
}

/**
 * Loads raw bytes, security inspection, and page count (or full metadata) for a single validated PDF file item.
 * Includes built-in inline password unlocking for RC4, AES-128, and AES-256 PDFs.
 */
export function useSinglePdfSource(
  file: ValidatedFileItem | undefined,
  options: { includeMetadata?: boolean; overrideBytes?: Uint8Array | null } = {},
): SinglePdfSourceResult {
  const { includeMetadata = false, overrideBytes = null } = options;
  const [loaded, setLoaded] = useState<LoadedPdfState | null>(null);
  const [inlineUnlocked, setInlineUnlocked] = useState<{
    fileId: string;
    bytes: Uint8Array;
  } | null>(null);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  const effectiveOverride =
    overrideBytes ?? (file && inlineUnlocked?.fileId === file.id ? inlineUnlocked.bytes : null);

  useEffect(() => {
    if (!file) return;

    let cancelled = false;
    const currentId = file.id;

    const load = async () => {
      try {
        const bytes = effectiveOverride
          ? effectiveOverride
          : new Uint8Array(await readFileAsArrayBuffer(file.file));
        if (cancelled) return;

        const security = await inspectPdfSecurity(bytes);
        if (cancelled) return;

        if (!security.isValidPdf || security.isZeroPage) {
          setLoaded({
            fileId: currentId,
            overrideKey: effectiveOverride,
            bytes: null,
            rawBytes: bytes,
            pageCount: 0,
            metadata: null,
            security,
            error: security.guidance,
          });
          return;
        }

        if (security.isEncrypted) {
          setLoaded({
            fileId: currentId,
            overrideKey: effectiveOverride,
            bytes: null,
            rawBytes: bytes,
            pageCount: security.pageCount,
            metadata: null,
            security,
            error: security.guidance,
          });
          return;
        }

        if (includeMetadata) {
          const metadata = await inspectPdfMetadata(bytes);
          if (!cancelled) {
            setLoaded({
              fileId: currentId,
              overrideKey: effectiveOverride,
              bytes,
              rawBytes: bytes,
              pageCount: metadata.pageCount,
              metadata,
              security,
              error: null,
            });
          }
        } else {
          const pageCount = await getPdfPageCount(bytes);
          if (!cancelled) {
            setLoaded({
              fileId: currentId,
              overrideKey: effectiveOverride,
              bytes,
              rawBytes: bytes,
              pageCount,
              metadata: null,
              security,
              error: null,
            });
          }
        }
      } catch (err) {
        if (!cancelled) {
          setLoaded({
            fileId: currentId,
            overrideKey: effectiveOverride,
            bytes: null,
            rawBytes: null,
            pageCount: 0,
            metadata: null,
            security: null,
            error:
              err instanceof Error
                ? err.message
                : 'Unable to read this PDF document. It may be corrupted or encrypted.',
          });
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [file, includeMetadata, effectiveOverride]);

  const unlockWithPassword = useCallback(
    async (password: string): Promise<boolean> => {
      if (!file || !loaded || loaded.fileId !== file.id || !loaded.rawBytes) {
        return false;
      }
      setIsUnlocking(true);
      setUnlockError(null);
      try {
        const res = await unlockPdfWithPassword(loaded.rawBytes, password);
        if (!res.ok || !res.bytes) {
          setUnlockError(res.message);
          return false;
        }
        setInlineUnlocked({ fileId: file.id, bytes: res.bytes });
        return true;
      } catch (err) {
        setUnlockError(
          err instanceof Error ? err.message : 'Unable to unlock this PDF with the supplied password.',
        );
        return false;
      } finally {
        setIsUnlocking(false);
      }
    },
    [file, loaded],
  );

  if (!file) {
    return {
      bytes: null,
      rawBytes: null,
      pageCount: 0,
      metadata: null,
      security: null,
      loading: false,
      error: null,
      unlockedInline: false,
      isUnlocking: false,
      unlockError: null,
      unlockWithPassword,
    };
  }

  if (!loaded || loaded.fileId !== file.id || loaded.overrideKey !== effectiveOverride) {
    return {
      bytes: null,
      rawBytes: null,
      pageCount: 0,
      metadata: null,
      security: null,
      loading: true,
      error: null,
      unlockedInline: Boolean(inlineUnlocked?.fileId === file.id),
      isUnlocking,
      unlockError,
      unlockWithPassword,
    };
  }

  return {
    bytes: loaded.bytes,
    rawBytes: loaded.rawBytes,
    pageCount: loaded.pageCount,
    metadata: loaded.metadata,
    security: loaded.security,
    loading: false,
    error: loaded.error,
    unlockedInline: Boolean(inlineUnlocked?.fileId === file.id),
    isUnlocking,
    unlockError,
    unlockWithPassword,
  };
}
