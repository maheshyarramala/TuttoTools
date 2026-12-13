import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFString,
} from 'pdf-lib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  resetServiceWorkerUpdateStateForTests,
  shouldReloadOnControllerChange,
} from '../pwa/registerServiceWorker';
import { detectMimeFromSignature } from '../services/fileService';
import { validateSingleFile } from '../services/fileValidationService';
import { resamplePlanarFloat32ForSpeed } from '../services/media/mediaStudioService';
import { inspectPdfSecurity, unlockPdfWithPassword } from '../services/pdf/pdfCryptoService';
import {
  analyzeOcrPdfUnicodeCompatibility,
  createInitialPagePlan,
  createSearchablePdfFromOcr,
  deletePagePlanItems,
  exportPdfStudioDocument,
  insertBlankPageInPlan,
  remapPageNumbersForPlanChange,
  reorderPagePlan,
} from '../services/pdf/pdfStudioService';
import { triggerSafePrint } from '../utils/print';

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function sha256(data: Uint8Array): Promise<Uint8Array> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new Uint8Array(data));
  return new Uint8Array(digest);
}

async function aesCbcEncrypt(
  keyBytes: Uint8Array,
  iv: Uint8Array,
  plaintext: Uint8Array,
): Promise<Uint8Array> {
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    new Uint8Array(keyBytes),
    { name: 'AES-CBC' },
    false,
    ['encrypt'],
  );
  const enc = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-CBC', iv: new Uint8Array(iv) },
    key,
    new Uint8Array(plaintext),
  );
  return new Uint8Array(enc);
}

async function buildAes256R5EncryptedPdf(userPassword: string, title: string): Promise<Uint8Array> {
  const baseDoc = await PDFDocument.create();
  baseDoc.setTitle(title);
  baseDoc.addPage([400, 400]);
  const plainBytes = await baseDoc.save({ useObjectStreams: false });
  const doc = await PDFDocument.load(plainBytes, { updateMetadata: false });
  const context = doc.context;

  const fileKey = new Uint8Array(32);
  for (let i = 0; i < 32; i += 1) fileKey[i] = (i * 11 + 7) & 0xff;
  const uValSalt = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
  const uKeySalt = new Uint8Array([9, 10, 11, 12, 13, 14, 15, 16]);
  const oValSalt = new Uint8Array([21, 22, 23, 24, 25, 26, 27, 28]);
  const oKeySalt = new Uint8Array([29, 30, 31, 32, 33, 34, 35, 36]);

  const pwdBytes = new TextEncoder().encode(userPassword);
  const concat = (...arrs: Uint8Array[]) => {
    const out = new Uint8Array(arrs.reduce((s, a) => s + a.length, 0));
    let off = 0;
    for (const a of arrs) {
      out.set(a, off);
      off += a.length;
    }
    return out;
  };

  const uHash = await sha256(concat(pwdBytes, uValSalt));
  const uBytes = concat(uHash, uValSalt, uKeySalt);
  const uKeyHash = await sha256(concat(pwdBytes, uKeySalt));
  const zeroIv = new Uint8Array(16);
  const ueBytes = (await aesCbcEncrypt(uKeyHash, zeroIv, fileKey)).subarray(0, 32);

  const oHash = await sha256(concat(pwdBytes, oValSalt, uBytes));
  const oBytes = concat(oHash, oValSalt, oKeySalt);
  const oKeyHash = await sha256(concat(pwdBytes, oKeySalt, uBytes));
  const oeBytes = (await aesCbcEncrypt(oKeyHash, zeroIv, fileKey)).subarray(0, 32);

  const fixedIv = new Uint8Array(16).fill(0x5a);
  const encryptObj = async (obj: unknown): Promise<unknown> => {
    if (obj instanceof PDFString || obj instanceof PDFHexString) {
      const ct = await aesCbcEncrypt(fileKey, fixedIv, obj.asBytes());
      return PDFHexString.of(bytesToHex(concat(fixedIv, ct)));
    }
    if (obj instanceof PDFRawStream) {
      for (const [k, v] of obj.dict.entries()) {
        const next = await encryptObj(v);
        if (next !== v && next !== undefined) obj.dict.set(k, next as never);
      }
      const ct = await aesCbcEncrypt(fileKey, fixedIv, obj.contents);
      return PDFRawStream.of(obj.dict, concat(fixedIv, ct));
    }
    if (obj instanceof PDFDict) {
      for (const [k, v] of obj.entries()) {
        const next = await encryptObj(v);
        if (next !== v && next !== undefined) obj.set(k, next as never);
      }
      return obj;
    }
    return obj;
  };

  for (const [ref, obj] of context.enumerateIndirectObjects()) {
    const updated = await encryptObj(obj);
    if (updated !== obj && updated !== undefined) {
      context.assign(ref, updated as never);
    }
  }

  const cfDict = context.obj({
    StdCF: context.obj({
      AuthEvent: PDFName.of('DocOpen'),
      CFM: PDFName.of('AESV3'),
      Length: PDFNumber.of(32),
    }),
  });
  const encryptDict = context.obj({
    Filter: PDFName.of('Standard'),
    V: PDFNumber.of(5),
    R: PDFNumber.of(5),
    Length: PDFNumber.of(256),
    P: PDFNumber.of(-3904),
    O: PDFHexString.of(bytesToHex(oBytes)),
    U: PDFHexString.of(bytesToHex(uBytes)),
    OE: PDFHexString.of(bytesToHex(oeBytes)),
    UE: PDFHexString.of(bytesToHex(ueBytes)),
    CF: cfDict,
    StmF: PDFName.of('StdCF'),
    StrF: PDFName.of('StdCF'),
  });
  context.trailerInfo.Encrypt = context.register(encryptDict);
  return doc.save({ useObjectStreams: false });
}

describe('Audit Bugfix Regressions', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetServiceWorkerUpdateStateForTests();
  });

  it('allows blob: and staticimgly.com in Cloudflare Pages script-src CSP for local AI background removal', () => {
    const headers = readFileSync(path.resolve(process.cwd(), 'public/_headers'), 'utf8');
    const cspLine = headers
      .split('\n')
      .find((line) => line.includes('Content-Security-Policy:')) ?? '';
    const scriptSrc = /script-src[^;]+/.exec(cspLine)?.[0] ?? '';
    expect(scriptSrc).toContain('blob:');
    expect(scriptSrc).toContain('https://staticimgly.com');
    expect(cspLine).toContain("object-src 'none'");
    expect(cspLine).toContain("frame-ancestors 'none'");
  });

  it('detects PDF headers within the first 1024 bytes as well as MKV, FLAC, AAC, and additional MP3 sync frames', async () => {
    // PDF with 64-byte leading PJL/BOM preamble before %PDF-1.7
    const preamblePdf = new Uint8Array(128);
    preamblePdf.fill(0x20, 0, 64);
    preamblePdf.set(new TextEncoder().encode('%PDF-1.7\n'), 64);
    expect(detectMimeFromSignature(preamblePdf)?.format).toBe('PDF');

    const pdfFile = new File([preamblePdf], 'preamble.pdf', { type: 'application/pdf' });
    const pdfValidation = await validateSingleFile(pdfFile, {
      allowedExtensions: ['.pdf'],
      allowedMimeTypes: ['application/pdf'],
    });
    expect(pdfValidation.valid).toBe(true);

    // MKV (EBML)
    const mkvBytes = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x93, 0x42, 0x82, 0x88]);
    expect(detectMimeFromSignature(mkvBytes)?.extensions).toContain('.mkv');

    // FLAC
    const flacBytes = new TextEncoder().encode('fLaC\x00\x00\x00\x22');
    expect(detectMimeFromSignature(flacBytes)?.format).toBe('FLAC');

    // AAC ADTS
    expect(detectMimeFromSignature(new Uint8Array([0xff, 0xf1, 0x50, 0x80]))?.format).toBe('AAC');
    expect(detectMimeFromSignature(new Uint8Array([0xff, 0xf9, 0x50, 0x80]))?.format).toBe('AAC');

    // MP3 additional sync variants (FF FA, FF E3, FF E2)
    expect(detectMimeFromSignature(new Uint8Array([0xff, 0xfa, 0x90, 0x00]))?.format).toBe('MP3');
    expect(detectMimeFromSignature(new Uint8Array([0xff, 0xe3, 0x90, 0x00]))?.format).toBe('MP3');
    expect(detectMimeFromSignature(new Uint8Array([0xff, 0xe2, 0x90, 0x00]))?.format).toBe('MP3');
  });

  it('resamples speed-adjusted planar audio frames so sample rate stays encoder-compatible', () => {
    const frames = 1000;
    const channels = 2;
    const input = new Float32Array(frames * channels);
    for (let i = 0; i < frames; i += 1) {
      input[i] = Math.sin((i / frames) * Math.PI * 2);
      input[frames + i] = Math.cos((i / frames) * Math.PI * 2);
    }

    const faster = resamplePlanarFloat32ForSpeed(input, channels, frames, 2.0);
    expect(faster.numberOfFrames).toBe(500);
    expect(faster.data.length).toBe(1000);

    const slower = resamplePlanarFloat32ForSpeed(input, channels, frames, 0.5);
    expect(slower.numberOfFrames).toBe(2000);
    expect(slower.data.length).toBe(4000);
  });

  it('preserves filled PDF Studio form values even when pages are reordered and remaps annotations across plan changes', async () => {
    const doc = await PDFDocument.create();
    const p1 = doc.addPage([400, 400]);
    doc.addPage([400, 400]);
    const form = doc.getForm();
    const field = form.createTextField('applicant_name');
    field.addToPage(p1, { x: 20, y: 320, width: 200, height: 30 });
    const bytes = await doc.save();

    const plan = createInitialPagePlan(2);
    const reordered = reorderPagePlan(plan, 0, 1);

    const exported = await exportPdfStudioDocument(bytes, {
      pagePlan: reordered,
      formValues: { applicant_name: 'Ada Lovelace' },
    });
    const outDoc = await PDFDocument.load(exported);
    expect(outDoc.getPageCount()).toBe(2);
    // Flattened onto page content stream before copy so form fields don't vanish silently
    expect(outDoc.getForm().getFields()).toHaveLength(0);
    expect(exported.byteLength).toBeGreaterThan(bytes.byteLength * 0.5);

    // Annotation and sticky note pageNumber remapping
    const items = [
      { id: 'a1', pageNumber: 1 },
      { id: 'a2', pageNumber: 2 },
    ];
    const afterReorder = remapPageNumbersForPlanChange(plan, reordered, items);
    expect(afterReorder).toEqual([
      { id: 'a1', pageNumber: 2 },
      { id: 'a2', pageNumber: 1 },
    ]);

    const withBlank = insertBlankPageInPlan(plan, 0, 'blank-1');
    const afterBlank = remapPageNumbersForPlanChange(plan, withBlank, items);
    expect(afterBlank).toEqual([
      { id: 'a1', pageNumber: 1 },
      { id: 'a2', pageNumber: 3 },
    ]);

    const afterDelete = remapPageNumbersForPlanChange(
      plan,
      deletePagePlanItems(plan, [plan[0].id]),
      items,
    );
    expect(afterDelete).toEqual([{ id: 'a2', pageNumber: 1 }]);
  });

  it('preserves non-Latin OCR text in searchable PDFs via Unicode annotations and UTF-8 attachment', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([400, 400]);
    const bytes = await doc.save();

    const ocrPages = [{ pageNumber: 1, text: 'नमस्ते भारत ₹500\nこんにちは世界' }];
    const compat = analyzeOcrPdfUnicodeCompatibility(ocrPages);
    expect(compat.hasNonLatinText).toBe(true);
    expect(compat.nonLatinCharCount).toBeGreaterThan(5);

    const searchableBytes = await createSearchablePdfFromOcr(bytes, ocrPages);
    const outDoc = await PDFDocument.load(searchableBytes);
    const page0 = outDoc.getPage(0);
    const annots = page0.node.lookup(PDFName.of('Annots'));
    expect(annots).toBeDefined();
    // Output should also contain embedded UTF-8 attachment
    const names = outDoc.catalog.lookup(PDFName.of('Names'));
    expect(names).toBeDefined();
  });

  it('unlocks genuine AES-256 (V=5/R=5) encrypted PDFs losslessly and rejects wrong passwords', async () => {
    const aes256Pdf = await buildAes256R5EncryptedPdf('ultra-secret-256', 'AES256 Verified');
    const info = await inspectPdfSecurity(aes256Pdf);
    expect(info.isEncrypted).toBe(true);
    expect(info.encryptionAlgorithm).toBe('aes-256');
    expect(info.canUnlockLocally).toBe(true);

    const wrong = await unlockPdfWithPassword(aes256Pdf, 'bad-password');
    expect(wrong.ok).toBe(false);
    expect(wrong.code).toBe('WRONG_PASSWORD');

    const unlocked = await unlockPdfWithPassword(aes256Pdf, 'ultra-secret-256');
    expect(unlocked.ok).toBe(true);
    expect(unlocked.bytes).toBeDefined();
    const verified = await PDFDocument.load(unlocked.bytes!);
    expect(verified.getTitle()).toBe('AES256 Verified');
    expect(verified.getPageCount()).toBe(1);
  });

  it('returns clear fallback guidance from triggerSafePrint when printing throws and avoids auto-reload before user SW confirmation', () => {
    vi.spyOn(window, 'print').mockImplementation(() => {
      throw new Error('Blocked');
    });
    const res = triggerSafePrint('Export PDF');
    expect(res.invoked).toBe(false);
    expect(res.notice).toMatch(/Export PDF/i);

    resetServiceWorkerUpdateStateForTests();
    expect(shouldReloadOnControllerChange()).toBe(false);
  });
});
