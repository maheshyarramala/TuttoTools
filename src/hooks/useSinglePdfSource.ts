import { useEffect, useState } from 'react';
import { readFileAsArrayBuffer } from '../services/fileService';
import {
  inspectPdfSecurity,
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
}

/**
 * Loads raw bytes, security inspection, and page count (or full metadata) for a single validated PDF file item.
 * Keeps state tied to `file.id` so switching or clearing files never flickers stale bytes.
 */
export function useSinglePdfSource(
  file: ValidatedFileItem | undefined,
  options: { includeMetadata?: boolean; overrideBytes?: Uint8Array | null } = {},
): SinglePdfSourceResult {
  const { includeMetadata = false, overrideBytes = null } = options;
  const [loaded, setLoaded] = useState<LoadedPdfState | null>(null);

  useEffect(() => {
    if (!file) return;

    let cancelled = false;
    const currentId = file.id;

    const load = async () => {
      try {
        const bytes = overrideBytes
          ? overrideBytes
          : new Uint8Array(await readFileAsArrayBuffer(file.file));
        if (cancelled) return;

        const security = await inspectPdfSecurity(bytes);
        if (cancelled) return;

        if (!security.isValidPdf || security.isZeroPage) {
          setLoaded({
            fileId: currentId,
            overrideKey: overrideBytes,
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
            overrideKey: overrideBytes,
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
              overrideKey: overrideBytes,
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
              overrideKey: overrideBytes,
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
            overrideKey: overrideBytes,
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
  }, [file, includeMetadata, overrideBytes]);

  if (!file) {
    return {
      bytes: null,
      rawBytes: null,
      pageCount: 0,
      metadata: null,
      security: null,
      loading: false,
      error: null,
    };
  }

  if (!loaded || loaded.fileId !== file.id || loaded.overrideKey !== overrideBytes) {
    return {
      bytes: null,
      rawBytes: null,
      pageCount: 0,
      metadata: null,
      security: null,
      loading: true,
      error: null,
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
  };
}

