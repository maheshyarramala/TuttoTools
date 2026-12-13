import { readFileAsArrayBuffer } from '../fileService';

export type SupportedHashAlgorithm = 'SHA-256' | 'SHA-384' | 'SHA-512';

export const SUPPORTED_HASH_ALGORITHMS: SupportedHashAlgorithm[] = [
  'SHA-256',
  'SHA-384',
  'SHA-512',
];

export const MAX_HASH_FILE_BYTES = 150 * 1024 * 1024; // 150 MB safe browser buffer limit

export interface HashResultItem {
  algorithm: SupportedHashAlgorithm;
  hex: string;
  uppercaseHex: string;
  bitLength: number;
}

export interface HashComputationOutput {
  results: HashResultItem[];
  byteLength: number;
  elapsedMs: number;
  sourceLabel: string;
}

export function isWebCryptoHashSupported(cryptoApi?: Crypto): boolean {
  const api = cryptoApi ?? globalThis.crypto;
  return Boolean(api && api.subtle && typeof api.subtle.digest === 'function');
}

function bufferToHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

async function digestBytes(
  data: Uint8Array,
  algorithms: SupportedHashAlgorithm[],
  cryptoApi?: Crypto,
  signal?: AbortSignal,
): Promise<HashResultItem[]> {
  const api = cryptoApi ?? globalThis.crypto;
  if (!isWebCryptoHashSupported(api)) {
    throw new Error(
      'Web Crypto API (crypto.subtle.digest) is unavailable. Open TuttoTools in a modern browser over HTTPS or localhost to compute cryptographic hashes.',
    );
  }

  const selected = algorithms.length > 0 ? algorithms : SUPPORTED_HASH_ALGORITHMS;
  const results: HashResultItem[] = [];

  for (const algorithm of selected) {
    if (signal?.aborted) {
      throw new Error('Hash computation was cancelled.');
    }
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    const digest = await api.subtle.digest(algorithm, copy.buffer);
    const hex = bufferToHex(digest);
    results.push({
      algorithm,
      hex,
      uppercaseHex: hex.toUpperCase(),
      bitLength: digest.byteLength * 8,
    });
  }

  return results;
}

export async function hashText(
  text: string,
  algorithms: SupportedHashAlgorithm[] = SUPPORTED_HASH_ALGORITHMS,
  options: { cryptoApi?: Crypto; signal?: AbortSignal } = {},
): Promise<HashComputationOutput> {
  const start = performance.now();
  const encoded = new TextEncoder().encode(text);
  const results = await digestBytes(encoded, algorithms, options.cryptoApi, options.signal);
  return {
    results,
    byteLength: encoded.byteLength,
    elapsedMs: performance.now() - start,
    sourceLabel: 'Text input (UTF-8)',
  };
}

export async function hashFile(
  file: File,
  algorithms: SupportedHashAlgorithm[] = SUPPORTED_HASH_ALGORITHMS,
  options: {
    cryptoApi?: Crypto;
    signal?: AbortSignal;
    onProgress?: (percent: number, message: string) => void;
  } = {},
): Promise<HashComputationOutput> {
  if (file.size > MAX_HASH_FILE_BYTES) {
    throw new Error(
      `File "${file.name}" exceeds the 150 MB single-buffer Web Crypto browser limit. Select a smaller file to avoid browser memory exhaustion.`,
    );
  }

  const start = performance.now();
  options.onProgress?.(15, `Reading "${file.name}" locally in browser memory...`);

  if (options.signal?.aborted) {
    throw new Error('File hashing was cancelled.');
  }

  const buffer = await readFileAsArrayBuffer(file);
  const bytes = new Uint8Array(buffer);

  options.onProgress?.(55, 'Computing SHA digests via Web Crypto API...');
  const results = await digestBytes(bytes, algorithms, options.cryptoApi, options.signal);

  options.onProgress?.(100, 'Hash generation complete.');
  return {
    results,
    byteLength: bytes.byteLength,
    elapsedMs: performance.now() - start,
    sourceLabel: file.name,
  };
}

export interface ChecksumVerificationResult {
  status: 'empty' | 'invalid' | 'match' | 'mismatch';
  normalizedExpected: string;
  matchedAlgorithm?: SupportedHashAlgorithm;
  inferredAlgorithm?: SupportedHashAlgorithm;
  message: string;
}

export function verifyExpectedChecksum(
  computed: HashResultItem[],
  expectedInput: string,
): ChecksumVerificationResult {
  const normalizedExpected = expectedInput.trim().replace(/\s+/g, '').toLowerCase();
  if (!normalizedExpected) {
    return {
      status: 'empty',
      normalizedExpected: '',
      message: 'Paste an expected SHA-256, SHA-384, or SHA-512 hex digest to verify.',
    };
  }

  if (!/^[0-9a-f]+$/.test(normalizedExpected)) {
    return {
      status: 'invalid',
      normalizedExpected,
      message: 'Expected checksum contains non-hexadecimal characters. Only 0–9 and a–f are valid.',
    };
  }

  const lengthToAlgo: Record<number, SupportedHashAlgorithm | undefined> = {
    64: 'SHA-256',
    96: 'SHA-384',
    128: 'SHA-512',
  };
  const inferredAlgorithm = lengthToAlgo[normalizedExpected.length];
  if (!inferredAlgorithm) {
    return {
      status: 'invalid',
      normalizedExpected,
      message: `Expected checksum is ${normalizedExpected.length} hex characters long. Valid SHA-2 lengths are 64 (SHA-256), 96 (SHA-384), or 128 (SHA-512).`,
    };
  }

  const matched = computed.find((item) => item.hex.toLowerCase() === normalizedExpected);
  if (matched) {
    return {
      status: 'match',
      normalizedExpected,
      matchedAlgorithm: matched.algorithm,
      inferredAlgorithm,
      message: `Exact ${matched.algorithm} match! The file’s computed digest equals your supplied reference checksum.`,
    };
  }

  return {
    status: 'mismatch',
    normalizedExpected,
    inferredAlgorithm,
    message: `Checksum mismatch! The computed ${inferredAlgorithm} digest does not match the expected value.`,
  };
}

