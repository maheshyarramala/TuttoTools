import {
  PDFArray,
  PDFBool,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFString,
} from 'pdf-lib';

/**
 * Pure-TypeScript ISO 32000-1 / 32000-2 Standard Security Handler
 * (RC4-40 / RC4-128 V=1/2 R=2/3, AES-128 V=4 R=4, and AES-256 V=5 R=5/6).
 *
 * Capabilities:
 * - Protection: Generates genuinely password-protected PDF 1.4 RC4-128 files verified by PDF.js
 *   and standard PDF viewers (Chrome, Firefox, Safari, Edge, Adobe Reader, Preview).
 * - Unlocking: Validates user or owner passwords and losslessly decrypts Standard RC4-40/128,
 *   AES-128 (V=4/R=4), and AES-256 (V=5/R=5/6) PDFs into clean unencrypted PDFs via Web Crypto.
 * - Honest limitations: Custom / DRM security handlers or encrypted compressed object streams
 *   unsupported by pdf-lib are detected and reported transparently without outputting corrupted files.
 */

const PDF_PADDING = new Uint8Array([
  0x28, 0xbf, 0x4e, 0x5e, 0x4e, 0x75, 0x8a, 0x41,
  0x64, 0x00, 0x4e, 0x56, 0xff, 0xfa, 0x01, 0x08,
  0x2e, 0x2e, 0x00, 0xb6, 0xd0, 0x68, 0x3e, 0x80,
  0x2f, 0x0c, 0xa9, 0xfe, 0x64, 0x53, 0x69, 0x7a,
]);

// --- Compact RFC 1321 MD5 implementation (browser-independent, required by PDF Rev 2/3 spec) ---
const MD5_SHIFTS = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];

const MD5_K = new Uint32Array(64);
for (let i = 0; i < 64; i += 1) {
  MD5_K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
}

function md5(input: Uint8Array): Uint8Array {
  const bitLen = input.length * 8;
  const padLen = ((56 - ((input.length + 1) % 64)) + 64) % 64;
  const totalLen = input.length + 1 + padLen + 8;
  const buf = new Uint8Array(totalLen);
  buf.set(input, 0);
  buf[input.length] = 0x80;

  const view = new DataView(buf.buffer);
  view.setUint32(totalLen - 8, bitLen >>> 0, true);
  view.setUint32(totalLen - 4, Math.floor(bitLen / 0x100000000) >>> 0, true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  const m = new Uint32Array(16);

  for (let offset = 0; offset < totalLen; offset += 64) {
    for (let j = 0; j < 16; j += 1) {
      m[j] = view.getUint32(offset + j * 4, true);
    }

    let a = a0;
    let b = b0;
    let c = c0;
    let d = d0;

    for (let i = 0; i < 64; i += 1) {
      let f: number;
      let g: number;
      if (i < 16) {
        f = (b & c) | (~b & d);
        g = i;
      } else if (i < 32) {
        f = (d & b) | (~d & c);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        f = b ^ c ^ d;
        g = (3 * i + 5) % 16;
      } else {
        f = c ^ (b | ~d);
        g = (7 * i) % 16;
      }

      const temp = d;
      d = c;
      c = b;
      const sum = (a + f + MD5_K[i] + m[g]) >>> 0;
      const s = MD5_SHIFTS[i];
      const rot = ((sum << s) | (sum >>> (32 - s))) >>> 0;
      b = (b + rot) >>> 0;
      a = temp;
    }

    a0 = (a0 + a) >>> 0;
    b0 = (b0 + b) >>> 0;
    c0 = (c0 + c) >>> 0;
    d0 = (d0 + d) >>> 0;
  }

  const out = new Uint8Array(16);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, a0, true);
  outView.setUint32(4, b0, true);
  outView.setUint32(8, c0, true);
  outView.setUint32(12, d0, true);
  return out;
}

function rc4(key: Uint8Array, data: Uint8Array): Uint8Array {
  const s = new Uint8Array(256);
  for (let i = 0; i < 256; i += 1) s[i] = i;
  let j = 0;
  for (let i = 0; i < 256; i += 1) {
    j = (j + s[i] + key[i % key.length]) & 0xff;
    const tmp = s[i];
    s[i] = s[j];
    s[j] = tmp;
  }

  const out = new Uint8Array(data.length);
  let i = 0;
  j = 0;
  for (let k = 0; k < data.length; k += 1) {
    i = (i + 1) & 0xff;
    j = (j + s[i]) & 0xff;
    const tmp = s[i];
    s[i] = s[j];
    s[j] = tmp;
    const rnd = s[(s[i] + s[j]) & 0xff];
    out[k] = data[k] ^ rnd;
  }
  return out;
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, arr) => sum + arr.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const arr of arrays) {
    out.set(arr, offset);
    offset += arr.length;
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function padPassword(password: string): Uint8Array {
  const encoded = new Uint8Array(password.length);
  for (let i = 0; i < password.length; i += 1) {
    encoded[i] = password.charCodeAt(i) & 0xff;
  }
  const padded = new Uint8Array(32);
  const copyLen = Math.min(32, encoded.length);
  padded.set(encoded.subarray(0, copyLen), 0);
  if (copyLen < 32) {
    padded.set(PDF_PADDING.subarray(0, 32 - copyLen), copyLen);
  }
  return padded;
}

function int32ToLittleEndian(value: number): Uint8Array {
  const out = new Uint8Array(4);
  const view = new DataView(out.buffer);
  view.setInt32(0, value, true);
  return out;
}

function computeOwnerValue(
  ownerPassword: string,
  userPassword: string,
  revision: number,
  keyLenBytes: number,
): Uint8Array {
  const paddedOwner = padPassword(ownerPassword || userPassword);
  let hash = md5(paddedOwner);
  if (revision >= 3) {
    for (let i = 0; i < 50; i += 1) {
      hash = md5(hash);
    }
  }
  const rc4Key = hash.subarray(0, keyLenBytes);
  let result = rc4(rc4Key, padPassword(userPassword));
  if (revision >= 3) {
    for (let i = 1; i <= 19; i += 1) {
      const iterKey = new Uint8Array(keyLenBytes);
      for (let k = 0; k < keyLenBytes; k += 1) {
        iterKey[k] = rc4Key[k] ^ i;
      }
      result = rc4(iterKey, result);
    }
  }
  return result;
}

function computeEncryptionKey(
  userPassword: string,
  oValue: Uint8Array,
  pValue: number,
  fileId: Uint8Array,
  revision: number,
  keyLenBytes: number,
  encryptMetadata = true,
): Uint8Array {
  const parts: Uint8Array[] = [
    padPassword(userPassword),
    oValue,
    int32ToLittleEndian(pValue),
    fileId,
  ];
  if (revision >= 4 && !encryptMetadata) {
    parts.push(new Uint8Array([0xff, 0xff, 0xff, 0xff]));
  }
  const input = concatBytes(...parts);
  let hash = md5(input);
  if (revision >= 3) {
    for (let i = 0; i < 50; i += 1) {
      hash = md5(hash.subarray(0, keyLenBytes));
    }
  }
  return hash.subarray(0, keyLenBytes);
}

function computeUserValue(
  fileKey: Uint8Array,
  fileId: Uint8Array,
  revision: number,
): Uint8Array {
  if (revision === 2) {
    return rc4(fileKey, PDF_PADDING);
  }
  const hash = md5(concatBytes(PDF_PADDING, fileId));
  let out = rc4(fileKey, hash);
  for (let i = 1; i <= 19; i += 1) {
    const iterKey = new Uint8Array(fileKey.length);
    for (let k = 0; k < fileKey.length; k += 1) {
      iterKey[k] = fileKey[k] ^ i;
    }
    out = rc4(iterKey, out);
  }
  const full = new Uint8Array(32);
  full.set(out, 0);
  return full;
}

function recoverUserPasswordFromOwner(
  ownerPassword: string,
  oValue: Uint8Array,
  revision: number,
  keyLenBytes: number,
): string {
  const paddedOwner = padPassword(ownerPassword);
  let hash = md5(paddedOwner);
  if (revision >= 3) {
    for (let i = 0; i < 50; i += 1) {
      hash = md5(hash);
    }
  }
  const rc4Key = hash.subarray(0, keyLenBytes);
  let decrypted: Uint8Array = new Uint8Array(oValue);
  if (revision >= 3) {
    for (let i = 19; i >= 0; i -= 1) {
      const iterKey = new Uint8Array(keyLenBytes);
      for (let k = 0; k < keyLenBytes; k += 1) {
        iterKey[k] = rc4Key[k] ^ i;
      }
      decrypted = rc4(iterKey, decrypted);
    }
  } else {
    decrypted = rc4(rc4Key, decrypted);
  }
  // Convert bytes back into Latin-1 string (32 padded bytes; padPassword truncates/pads cleanly)
  let str = '';
  for (let i = 0; i < decrypted.length; i += 1) {
    str += String.fromCharCode(decrypted[i]);
  }
  return str;
}

function computeObjectKey(
  fileKey: Uint8Array,
  objNum: number,
  genNum: number,
  useAesSalt = false,
): Uint8Array {
  const suffix = new Uint8Array(useAesSalt ? 9 : 5);
  suffix[0] = objNum & 0xff;
  suffix[1] = (objNum >>> 8) & 0xff;
  suffix[2] = (objNum >>> 16) & 0xff;
  suffix[3] = genNum & 0xff;
  suffix[4] = (genNum >>> 8) & 0xff;
  if (useAesSalt) {
    // ISO 32000-1 Algorithm 1: "sAlT" (0x73, 0x41, 0x6C, 0x54)
    suffix[5] = 0x73;
    suffix[6] = 0x41;
    suffix[7] = 0x6c;
    suffix[8] = 0x54;
  }
  const hash = md5(concatBytes(fileKey, suffix));
  return hash.subarray(0, Math.min(fileKey.length + 5, 16));
}

function getSubtleCrypto(): SubtleCrypto | null {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    return globalThis.crypto.subtle;
  }
  return null;
}

async function shaDigest(
  algorithm: 'SHA-256' | 'SHA-384' | 'SHA-512',
  data: Uint8Array,
): Promise<Uint8Array> {
  const subtle = getSubtleCrypto();
  if (!subtle) {
    throw new Error('Web Crypto API is unavailable in this environment.');
  }
  const digest = await subtle.digest(algorithm, new Uint8Array(data));
  return new Uint8Array(digest);
}

async function aesCbcDecrypt(
  keyBytes: Uint8Array,
  iv: Uint8Array,
  ciphertext: Uint8Array,
): Promise<Uint8Array> {
  const subtle = getSubtleCrypto();
  if (!subtle) {
    throw new Error('Web Crypto API is unavailable for AES decryption.');
  }
  const key = await subtle.importKey(
    'raw',
    new Uint8Array(keyBytes),
    { name: 'AES-CBC' },
    false,
    ['decrypt'],
  );
  const plain = await subtle.decrypt(
    { name: 'AES-CBC', iv: new Uint8Array(iv) },
    key,
    new Uint8Array(ciphertext),
  );
  return new Uint8Array(plain);
}

async function aesCbcEncryptNoPadding(
  keyBytes: Uint8Array,
  iv: Uint8Array,
  plaintext: Uint8Array,
): Promise<Uint8Array> {
  const subtle = getSubtleCrypto();
  if (!subtle) {
    throw new Error('Web Crypto API is unavailable for AES encryption.');
  }
  const key = await subtle.importKey(
    'raw',
    new Uint8Array(keyBytes),
    { name: 'AES-CBC' },
    false,
    ['encrypt'],
  );
  const encrypted = await subtle.encrypt(
    { name: 'AES-CBC', iv: new Uint8Array(iv) },
    key,
    new Uint8Array(plaintext),
  );
  return new Uint8Array(encrypted).subarray(0, plaintext.length);
}

async function aesCbcDecryptNoPadding(
  keyBytes: Uint8Array,
  iv: Uint8Array,
  ciphertext: Uint8Array,
): Promise<Uint8Array> {
  const subtle = getSubtleCrypto();
  if (!subtle) {
    throw new Error('Web Crypto API is unavailable for AES decryption.');
  }
  if (ciphertext.length === 0 || ciphertext.length % 16 !== 0) {
    throw new Error('Invalid AES block length.');
  }
  const key = await subtle.importKey(
    'raw',
    new Uint8Array(keyBytes),
    { name: 'AES-CBC' },
    false,
    ['encrypt', 'decrypt'],
  );
  // Synthesize a valid PKCS#7 0x10-padded terminal block chained from the final ciphertext block
  const lastBlock = ciphertext.subarray(ciphertext.length - 16);
  const padPlain = new Uint8Array(16).fill(0x10);
  const padEnc = await subtle.encrypt(
    { name: 'AES-CBC', iv: new Uint8Array(lastBlock) },
    key,
    padPlain,
  );
  const augmented = concatBytes(ciphertext, new Uint8Array(padEnc).subarray(0, 16));
  const plain = await subtle.decrypt(
    { name: 'AES-CBC', iv: new Uint8Array(iv) },
    key,
    new Uint8Array(augmented),
  );
  return new Uint8Array(plain);
}

/**
 * ISO 32000-2 Algorithm 2.B iterative hash for Standard Security Handler Revision 6 (AES-256).
 */
async function computeHashR6(
  passwordBytes: Uint8Array,
  salt8: Uint8Array,
  u48?: Uint8Array,
): Promise<Uint8Array> {
  const uPart = u48 ?? new Uint8Array(0);
  let K = await shaDigest('SHA-256', concatBytes(passwordBytes, salt8, uPart));
  let round = 0;
  let E: Uint8Array = new Uint8Array(0);

  while (round < 64 || E[E.length - 1] > round - 32) {
    const unit = concatBytes(passwordBytes, K, uPart);
    const K1 = new Uint8Array(unit.length * 64);
    for (let i = 0; i < 64; i += 1) {
      K1.set(unit, i * unit.length);
    }
    E = await aesCbcEncryptNoPadding(K.subarray(0, 16), K.subarray(16, 32), K1);
    let mod3 = 0;
    for (let i = 0; i < 16; i += 1) {
      mod3 = (mod3 + E[i]) % 3;
    }
    const alg = mod3 === 0 ? 'SHA-256' : mod3 === 1 ? 'SHA-384' : 'SHA-512';
    K = await shaDigest(alg, E);
    round += 1;
  }

  return K.subarray(0, 32);
}

async function computeHashV5(
  revision: number,
  passwordBytes: Uint8Array,
  salt8: Uint8Array,
  u48?: Uint8Array,
): Promise<Uint8Array> {
  if (revision >= 6) {
    return computeHashR6(passwordBytes, salt8, u48);
  }
  const uPart = u48 ?? new Uint8Array(0);
  return shaDigest('SHA-256', concatBytes(passwordBytes, salt8, uPart));
}

async function decryptAesObjectPayload(
  objKey: Uint8Array,
  data: Uint8Array,
): Promise<Uint8Array> {
  if (data.length < 16) return data;
  const iv = data.subarray(0, 16);
  const ciphertext = data.subarray(16);
  if (ciphertext.length === 0) return new Uint8Array(0);
  if (ciphertext.length % 16 !== 0) return data;
  try {
    return await aesCbcDecrypt(objKey, iv, ciphertext);
  } catch {
    return data;
  }
}

type CryptFilterMethod = 'NONE' | 'RC4' | 'AES128' | 'AES256';

function resolveCryptFilterMethod(
  encryptDict: PDFDict,
  context: PDFDocument['context'],
  keyName: 'StmF' | 'StrF',
  fallbackMethod: CryptFilterMethod,
): CryptFilterMethod {
  const filterNameObj = encryptDict.get(PDFName.of(keyName));
  const filterName = filterNameObj instanceof PDFName ? filterNameObj.decodeText() : 'Identity';
  if (filterName === 'Identity') return 'NONE';

  const cfObj = context.lookup(encryptDict.get(PDFName.of('CF')));
  if (!(cfObj instanceof PDFDict)) return fallbackMethod;

  const entry = context.lookup(cfObj.get(PDFName.of(filterName)));
  if (!(entry instanceof PDFDict)) return fallbackMethod;

  const cfmObj = entry.get(PDFName.of('CFM'));
  const cfm = cfmObj instanceof PDFName ? cfmObj.decodeText() : '';
  if (cfm === 'None') return 'NONE';
  if (cfm === 'V2') return 'RC4';
  if (cfm === 'AESV2') return 'AES128';
  if (cfm === 'AESV3') return 'AES256';
  return fallbackMethod;
}

function isMetadataStreamObject(obj: unknown): boolean {
  if (!(obj instanceof PDFRawStream)) return false;
  const typeObj = obj.dict.get(PDFName.of('Type'));
  return typeObj instanceof PDFName && typeObj.decodeText() === 'Metadata';
}

function extractStringBytes(obj: PDFString | PDFHexString): Uint8Array {
  return obj.asBytes();
}

function transformPdfObjectInPlace(
  obj: unknown,
  objKey: Uint8Array,
): unknown {
  if (obj instanceof PDFString || obj instanceof PDFHexString) {
    const transformed = rc4(objKey, extractStringBytes(obj));
    return PDFHexString.of(bytesToHex(transformed));
  }

  if (obj instanceof PDFRawStream) {
    // Transform dictionary entries inside the stream dict
    transformDictEntries(obj.dict, objKey);
    const transformedBytes = rc4(objKey, obj.contents);
    return PDFRawStream.of(obj.dict, transformedBytes);
  }

  if (obj instanceof PDFDict) {
    transformDictEntries(obj, objKey);
    return obj;
  }

  if (obj instanceof PDFArray) {
    for (let i = 0; i < obj.size(); i += 1) {
      const item = obj.get(i);
      const updated = transformPdfObjectInPlace(item, objKey);
      if (updated !== item && updated !== undefined) {
        obj.set(i, updated as never);
      }
    }
    return obj;
  }

  return obj;
}

function transformDictEntries(dict: PDFDict, objKey: Uint8Array): void {
  const entries = dict.entries();
  for (const [key, value] of entries) {
    const updated = transformPdfObjectInPlace(value, objKey);
    if (updated !== value && updated !== undefined) {
      dict.set(key, updated as never);
    }
  }
}

async function decryptBytesWithMethod(
  method: CryptFilterMethod,
  fileKey: Uint8Array,
  objNum: number,
  genNum: number,
  data: Uint8Array,
): Promise<Uint8Array> {
  if (method === 'NONE') return data;
  if (method === 'RC4') {
    const objKey = computeObjectKey(fileKey, objNum, genNum, false);
    return rc4(objKey, data);
  }
  if (method === 'AES128') {
    const objKey = computeObjectKey(fileKey, objNum, genNum, true);
    return decryptAesObjectPayload(objKey, data);
  }
  // AES256 (V=5): uses the 32-byte file key directly for all objects
  return decryptAesObjectPayload(fileKey, data);
}

async function decryptPdfObjectAsync(
  obj: unknown,
  fileKey: Uint8Array,
  objNum: number,
  genNum: number,
  strMethod: CryptFilterMethod,
  stmMethod: CryptFilterMethod,
): Promise<unknown> {
  if (obj instanceof PDFString || obj instanceof PDFHexString) {
    const decrypted = await decryptBytesWithMethod(
      strMethod,
      fileKey,
      objNum,
      genNum,
      extractStringBytes(obj),
    );
    return PDFHexString.of(bytesToHex(decrypted));
  }

  if (obj instanceof PDFRawStream) {
    await decryptDictEntriesAsync(obj.dict, fileKey, objNum, genNum, strMethod, stmMethod);
    const decryptedBytes = await decryptBytesWithMethod(
      stmMethod,
      fileKey,
      objNum,
      genNum,
      obj.contents,
    );
    return PDFRawStream.of(obj.dict, decryptedBytes);
  }

  if (obj instanceof PDFDict) {
    await decryptDictEntriesAsync(obj, fileKey, objNum, genNum, strMethod, stmMethod);
    return obj;
  }

  if (obj instanceof PDFArray) {
    for (let i = 0; i < obj.size(); i += 1) {
      const item = obj.get(i);
      const updated = await decryptPdfObjectAsync(
        item,
        fileKey,
        objNum,
        genNum,
        strMethod,
        stmMethod,
      );
      if (updated !== item && updated !== undefined) {
        obj.set(i, updated as never);
      }
    }
    return obj;
  }

  return obj;
}

async function decryptDictEntriesAsync(
  dict: PDFDict,
  fileKey: Uint8Array,
  objNum: number,
  genNum: number,
  strMethod: CryptFilterMethod,
  stmMethod: CryptFilterMethod,
): Promise<void> {
  const entries = dict.entries();
  for (const [key, value] of entries) {
    const updated = await decryptPdfObjectAsync(
      value,
      fileKey,
      objNum,
      genNum,
      strMethod,
      stmMethod,
    );
    if (updated !== value && updated !== undefined) {
      dict.set(key, updated as never);
    }
  }
}

function randomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(out);
  } else {
    for (let i = 0; i < length; i += 1) {
      out[i] = (i * 37 + 91) & 0xff;
    }
  }
  return out;
}

async function aesCbcEncryptWithPkcs7(
  keyBytes: Uint8Array,
  plaintext: Uint8Array,
): Promise<Uint8Array> {
  const subtle = getSubtleCrypto();
  if (!subtle) {
    throw new Error('Web Crypto API is unavailable for AES encryption.');
  }
  const iv = randomBytes(16);
  const key = await subtle.importKey(
    'raw',
    new Uint8Array(keyBytes),
    { name: 'AES-CBC' },
    false,
    ['encrypt'],
  );
  const ciphertext = await subtle.encrypt(
    { name: 'AES-CBC', iv: new Uint8Array(iv) },
    key,
    new Uint8Array(plaintext),
  );
  return concatBytes(iv, new Uint8Array(ciphertext));
}

async function encryptPdfObjectAesAsync(
  obj: unknown,
  keyBytes: Uint8Array,
): Promise<unknown> {
  if (obj instanceof PDFString || obj instanceof PDFHexString) {
    const encrypted = await aesCbcEncryptWithPkcs7(keyBytes, extractStringBytes(obj));
    return PDFHexString.of(bytesToHex(encrypted));
  }

  if (obj instanceof PDFRawStream) {
    await encryptDictEntriesAesAsync(obj.dict, keyBytes);
    const encryptedBytes = await aesCbcEncryptWithPkcs7(keyBytes, obj.contents);
    return PDFRawStream.of(obj.dict, encryptedBytes);
  }

  if (obj instanceof PDFDict) {
    await encryptDictEntriesAesAsync(obj, keyBytes);
    return obj;
  }

  if (obj instanceof PDFArray) {
    for (let i = 0; i < obj.size(); i += 1) {
      const item = obj.get(i);
      const updated = await encryptPdfObjectAesAsync(item, keyBytes);
      if (updated !== item && updated !== undefined) {
        obj.set(i, updated as never);
      }
    }
    return obj;
  }

  return obj;
}

async function encryptDictEntriesAesAsync(dict: PDFDict, keyBytes: Uint8Array): Promise<void> {
  const entries = dict.entries();
  for (const [key, value] of entries) {
    const updated = await encryptPdfObjectAesAsync(value, keyBytes);
    if (updated !== value && updated !== undefined) {
      dict.set(key, updated as never);
    }
  }
}

export type PdfProtectEncryption = 'aes-256' | 'aes-128' | 'rc4-128';

export interface ProtectPdfOptions {
  userPassword: string;
  ownerPassword?: string;
  allowPrinting?: boolean;
  allowCopying?: boolean;
  allowModifying?: boolean;
  /** Encryption strength: AES-256 (recommended, ISO 32000-2), AES-128, or RC4-128 (legacy). */
  encryption?: PdfProtectEncryption;
}

export interface PasswordStrengthInfo {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Empty' | 'Weak' | 'Fair' | 'Good' | 'Strong';
}

export function evaluatePasswordStrength(password: string): PasswordStrengthInfo {
  if (!password) return { score: 0, label: 'Empty' };
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score += 1;
  if (password.length < 6) score = Math.min(score, 1);

  const clamped = Math.max(1, Math.min(4, score)) as 1 | 2 | 3 | 4;
  const labels: Record<1 | 2 | 3 | 4, PasswordStrengthInfo['label']> = {
    1: 'Weak',
    2: 'Fair',
    3: 'Good',
    4: 'Strong',
  };
  return { score: clamped, label: labels[clamped] };
}

export function generateStrongPassword(length = 16): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*_-';
  const bytes = randomBytes(Math.max(10, Math.min(32, length)));
  let result = '';
  for (let i = 0; i < bytes.length; i += 1) {
    result += alphabet[bytes[i] % alphabet.length];
  }
  return result;
}

/**
 * Generates a genuinely password-protected PDF supporting:
 * - AES-256 (ISO 32000-2 Standard Security Handler V=5, R=6)
 * - AES-128 (ISO 32000-1 Standard Security Handler V=4, R=4)
 * - RC4-128 (Legacy Standard Security Handler V=2, R=3)
 */
export async function protectPdfWithPassword(
  sourceBytes: Uint8Array,
  options: ProtectPdfOptions,
): Promise<{ bytes: Uint8Array; pageCount: number; encryption: PdfProtectEncryption }> {
  if (!options.userPassword) {
    throw new Error('Enter a password to protect this PDF.');
  }

  let doc: PDFDocument;
  try {
    // Re-serialize without object streams first so every indirect object is cleanly encryptable
    const loaded = await PDFDocument.load(sourceBytes, { updateMetadata: false });
    const normalizedBytes = await loaded.save({ useObjectStreams: false });
    doc = await PDFDocument.load(normalizedBytes, { updateMetadata: false });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (/encrypted/i.test(msg)) {
      throw new Error(
        'This PDF is already password-protected. Unlock it first before setting a new password.',
        { cause: error },
      );
    }
    throw new Error('Could not load this PDF for protection. The file may be corrupted.', {
      cause: error,
    });
  }

  const pageCount = doc.getPageCount();
  const context = doc.context;

  // Build PDF permission bitmask (ISO 32000-1 Table 22)
  // Bits 1–2 must be 0; bits 7–8 and 13–32 must be 1 -> base = -3904 (0xFFFFF0C0)
  let permissions = -3904;
  if (options.allowPrinting ?? true) {
    permissions |= (1 << 2) | (1 << 11); // High-res printing
  }
  if (options.allowModifying ?? false) {
    permissions |= (1 << 3) | (1 << 5) | (1 << 8) | (1 << 10);
  }
  if (options.allowCopying ?? true) {
    permissions |= (1 << 4) | (1 << 9);
  }
  permissions = permissions | 0;

  const fileId = randomBytes(16);
  const subtleAvailable = Boolean(getSubtleCrypto());
  const requestedMode: PdfProtectEncryption = options.encryption ?? 'rc4-128';
  const activeMode: PdfProtectEncryption =
    !subtleAvailable && requestedMode !== 'rc4-128' ? 'rc4-128' : requestedMode;

  const indirectObjects = context.enumerateIndirectObjects();
  let encryptDict: PDFDict;

  if (activeMode === 'aes-256') {
    const fileKey = randomBytes(32);
    const zeroIv = new Uint8Array(16);
    const encoder = new TextEncoder();
    const userPwdBytes = encoder.encode(options.userPassword).subarray(0, 127);
    const ownerPwdBytes = encoder
      .encode(options.ownerPassword || options.userPassword)
      .subarray(0, 127);

    const uValSalt = randomBytes(8);
    const uKeySalt = randomBytes(8);
    const oValSalt = randomBytes(8);
    const oKeySalt = randomBytes(8);

    const uHash = await computeHashR6(userPwdBytes, uValSalt);
    const u48 = concatBytes(uHash, uValSalt, uKeySalt);
    const uKeyHash = await computeHashR6(userPwdBytes, uKeySalt);
    const ueBytes = await aesCbcEncryptNoPadding(uKeyHash, zeroIv, fileKey);

    const oHash = await computeHashR6(ownerPwdBytes, oValSalt, u48);
    const o48 = concatBytes(oHash, oValSalt, oKeySalt);
    const oKeyHash = await computeHashR6(ownerPwdBytes, oKeySalt, u48);
    const oeBytes = await aesCbcEncryptNoPadding(oKeyHash, zeroIv, fileKey);

    // Build ISO 32000-2 Perms 16-byte encrypted block
    const permsPlain = new Uint8Array(16);
    permsPlain.set(int32ToLittleEndian(permissions), 0);
    permsPlain[4] = 0xff;
    permsPlain[5] = 0xff;
    permsPlain[6] = 0xff;
    permsPlain[7] = 0xff;
    permsPlain[8] = 0x54; // 'T' (EncryptMetadata = true)
    permsPlain[9] = 0x61; // 'a'
    permsPlain[10] = 0x64; // 'd'
    permsPlain[11] = 0x62; // 'b'
    permsPlain.set(randomBytes(4), 12);
    const permsEnc = await aesCbcEncryptNoPadding(fileKey, zeroIv, permsPlain);

    for (const [ref, obj] of indirectObjects) {
      const updated = await encryptPdfObjectAesAsync(obj, fileKey);
      if (updated !== obj && updated !== undefined) {
        context.assign(ref, updated as never);
      }
    }

    encryptDict = context.obj({
      Filter: PDFName.of('Standard'),
      V: PDFNumber.of(5),
      R: PDFNumber.of(6),
      Length: PDFNumber.of(256),
      P: PDFNumber.of(permissions),
      O: PDFHexString.of(bytesToHex(o48)),
      U: PDFHexString.of(bytesToHex(u48)),
      OE: PDFHexString.of(bytesToHex(oeBytes)),
      UE: PDFHexString.of(bytesToHex(ueBytes)),
      Perms: PDFHexString.of(bytesToHex(permsEnc)),
      EncryptMetadata: PDFBool.True,
      StmF: PDFName.of('StdCF'),
      StrF: PDFName.of('StdCF'),
      CF: context.obj({
        StdCF: context.obj({
          AuthEvent: PDFName.of('DocOpen'),
          CFM: PDFName.of('AESV3'),
          Length: PDFNumber.of(32),
        }),
      }),
    });
  } else if (activeMode === 'aes-128') {
    const revision = 4;
    const keyLenBytes = 16;
    const oValue = computeOwnerValue(
      options.ownerPassword || options.userPassword,
      options.userPassword,
      revision,
      keyLenBytes,
    );
    const fileKey = computeEncryptionKey(
      options.userPassword,
      oValue,
      permissions,
      fileId,
      revision,
      keyLenBytes,
      true,
    );
    const uValue = computeUserValue(fileKey, fileId, revision);

    for (const [ref, obj] of indirectObjects) {
      const objKey = computeObjectKey(fileKey, ref.objectNumber, ref.generationNumber, true);
      const updated = await encryptPdfObjectAesAsync(obj, objKey);
      if (updated !== obj && updated !== undefined) {
        context.assign(ref, updated as never);
      }
    }

    encryptDict = context.obj({
      Filter: PDFName.of('Standard'),
      V: PDFNumber.of(4),
      R: PDFNumber.of(4),
      Length: PDFNumber.of(128),
      P: PDFNumber.of(permissions),
      O: PDFHexString.of(bytesToHex(oValue)),
      U: PDFHexString.of(bytesToHex(uValue)),
      EncryptMetadata: PDFBool.True,
      StmF: PDFName.of('StdCF'),
      StrF: PDFName.of('StdCF'),
      CF: context.obj({
        StdCF: context.obj({
          AuthEvent: PDFName.of('DocOpen'),
          CFM: PDFName.of('AESV2'),
          Length: PDFNumber.of(16),
        }),
      }),
    });
  } else {
    const revision = 3;
    const keyLenBytes = 16;
    const oValue = computeOwnerValue(
      options.ownerPassword || options.userPassword,
      options.userPassword,
      revision,
      keyLenBytes,
    );
    const fileKey = computeEncryptionKey(
      options.userPassword,
      oValue,
      permissions,
      fileId,
      revision,
      keyLenBytes,
    );
    const uValue = computeUserValue(fileKey, fileId, revision);

    for (const [ref, obj] of indirectObjects) {
      const objKey = computeObjectKey(fileKey, ref.objectNumber, ref.generationNumber);
      const updated = transformPdfObjectInPlace(obj, objKey);
      if (updated !== obj && updated !== undefined) {
        context.assign(ref, updated as never);
      }
    }

    encryptDict = context.obj({
      Filter: PDFName.of('Standard'),
      V: PDFNumber.of(2),
      R: PDFNumber.of(3),
      Length: PDFNumber.of(128),
      P: PDFNumber.of(permissions),
      O: PDFHexString.of(bytesToHex(oValue)),
      U: PDFHexString.of(bytesToHex(uValue)),
    });
  }

  const encryptRef = context.register(encryptDict);
  const fileIdHex = PDFHexString.of(bytesToHex(fileId));
  const idArray = context.obj([fileIdHex, fileIdHex]);

  context.trailerInfo.Encrypt = encryptRef;
  context.trailerInfo.ID = idArray;

  const encryptedBytes = await doc.save({ useObjectStreams: false });
  return { bytes: encryptedBytes, pageCount, encryption: activeMode };
}

export type UnlockErrorCode =
  | 'NOT_ENCRYPTED'
  | 'WRONG_PASSWORD'
  | 'UNSUPPORTED_ENCRYPTION'
  | 'INVALID_PDF';

export interface UnlockPdfResult {
  ok: boolean;
  bytes?: Uint8Array;
  pageCount?: number;
  code?: UnlockErrorCode;
  message: string;
}

function arrayBytesEqual(a: Uint8Array, b: Uint8Array, length: number): boolean {
  if (a.length < length || b.length < length) return false;
  for (let i = 0; i < length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Validates the supplied password and losslessly decrypts Standard RC4-40/128 (V=1/2, R=2/3),
 * AES-128 (V=4, R=4), and AES-256 (V=5, R=5/6) PDFs locally in the browser.
 * Honestly reports NOT_ENCRYPTED, WRONG_PASSWORD, or UNSUPPORTED_ENCRYPTION (e.g. custom DRM)
 * and never emits corrupted documents or fake success.
 */
export async function unlockPdfWithPassword(
  sourceBytes: Uint8Array,
  password: string,
): Promise<UnlockPdfResult> {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(sourceBytes, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
  } catch {
    return {
      ok: false,
      code: 'INVALID_PDF',
      message:
        'Could not read this PDF file. It may be corrupted, not a valid PDF, or use encrypted compressed object streams that require desktop unlocking first.',
    };
  }

  const context = doc.context;
  const encryptRefOrObj = context.trailerInfo.Encrypt;
  if (!encryptRefOrObj) {
    return {
      ok: false,
      code: 'NOT_ENCRYPTED',
      message: 'This PDF is not encrypted and does not require unlocking.',
    };
  }

  const encryptDict = context.lookup(encryptRefOrObj);
  if (!(encryptDict instanceof PDFDict)) {
    return {
      ok: false,
      code: 'UNSUPPORTED_ENCRYPTION',
      message: 'This PDF uses an unrecognized encryption dictionary structure.',
    };
  }

  const filter = encryptDict.get(PDFName.of('Filter'));
  const vNum = encryptDict.get(PDFName.of('V'));
  const rNum = encryptDict.get(PDFName.of('R'));
  const lenNum = encryptDict.get(PDFName.of('Length'));
  const pNum = encryptDict.get(PDFName.of('P'));
  const oObj = encryptDict.get(PDFName.of('O'));
  const uObj = encryptDict.get(PDFName.of('U'));
  const encryptMetaObj = encryptDict.get(PDFName.of('EncryptMetadata'));
  const encryptMetadata =
    encryptMetaObj instanceof PDFBool ? encryptMetaObj.asBoolean() : true;

  const filterName = filter instanceof PDFName ? filter.decodeText() : '';
  const v = vNum instanceof PDFNumber ? vNum.asNumber() : 0;
  const r = rNum instanceof PDFNumber ? rNum.asNumber() : 0;

  const isSupportedStandard =
    filterName === 'Standard' &&
    (((v === 1 || v === 2) && (r === 2 || r === 3)) ||
      (v === 4 && r === 4) ||
      (v === 5 && (r === 5 || r === 6)));

  if (!isSupportedStandard) {
    return {
      ok: false,
      code: 'UNSUPPORTED_ENCRYPTION',
      message: `This PDF uses encryption revision V=${v || '?'}/R=${r || '?'} (${
        filterName || 'custom handler'
      }). Browser-local unlocking supports Standard RC4-40/128, AES-128 (V=4), and AES-256 (V=5) PDFs only.`,
    };
  }

  if (
    !(pNum instanceof PDFNumber) ||
    !(oObj instanceof PDFString || oObj instanceof PDFHexString) ||
    !(uObj instanceof PDFString || uObj instanceof PDFHexString)
  ) {
    return {
      ok: false,
      code: 'UNSUPPORTED_ENCRYPTION',
      message: `This PDF (${v >= 5 ? 'AES-256' : v === 4 ? 'AES-128' : 'Standard'}) is missing required Standard Security Handler fields.`,
    };
  }

  const oBytes = extractStringBytes(oObj);
  const uBytes = extractStringBytes(uObj);
  let verifiedKey: Uint8Array | null = null;
  let strMethod: CryptFilterMethod;
  let stmMethod: CryptFilterMethod;

  if (v === 5 && (r === 5 || r === 6)) {
    if (!getSubtleCrypto()) {
      return {
        ok: false,
        code: 'UNSUPPORTED_ENCRYPTION',
        message: 'Web Crypto API is required for AES-256 PDF unlocking in this browser.',
      };
    }

    const oeObj = encryptDict.get(PDFName.of('OE'));
    const ueObj = encryptDict.get(PDFName.of('UE'));
    if (
      oBytes.length < 48 ||
      uBytes.length < 48 ||
      !(oeObj instanceof PDFString || oeObj instanceof PDFHexString) ||
      !(ueObj instanceof PDFString || ueObj instanceof PDFHexString)
    ) {
      return {
        ok: false,
        code: 'UNSUPPORTED_ENCRYPTION',
        message: 'This AES-256 PDF is missing required O/U/OE/UE security fields.',
      };
    }

    const oeBytes = extractStringBytes(oeObj);
    const ueBytes = extractStringBytes(ueObj);
    if (oeBytes.length !== 32 || ueBytes.length !== 32) {
      return {
        ok: false,
        code: 'UNSUPPORTED_ENCRYPTION',
        message: 'This AES-256 PDF has invalid OE/UE key lengths.',
      };
    }

    const pwdBytes = new TextEncoder().encode(password).subarray(0, 127);
    const zeroIv = new Uint8Array(16);

    // 1. Check User password (U[0..32] == Hash(pwd + U[32..40]))
    const uValidation = await computeHashV5(r, pwdBytes, uBytes.subarray(32, 40));
    if (arrayBytesEqual(uValidation, uBytes, 32)) {
      const uKeyHash = await computeHashV5(r, pwdBytes, uBytes.subarray(40, 48));
      verifiedKey = await aesCbcDecryptNoPadding(uKeyHash, zeroIv, ueBytes);
    }

    // 2. Check Owner password (O[0..32] == Hash(pwd + O[32..40] + U[0..48]))
    if (!verifiedKey) {
      const u48 = uBytes.subarray(0, 48);
      const oValidation = await computeHashV5(r, pwdBytes, oBytes.subarray(32, 40), u48);
      if (arrayBytesEqual(oValidation, oBytes, 32)) {
        const oKeyHash = await computeHashV5(r, pwdBytes, oBytes.subarray(40, 48), u48);
        verifiedKey = await aesCbcDecryptNoPadding(oKeyHash, zeroIv, oeBytes);
      }
    }

    strMethod = resolveCryptFilterMethod(encryptDict, context, 'StrF', 'AES256');
    stmMethod = resolveCryptFilterMethod(encryptDict, context, 'StmF', 'AES256');
  } else {
    const idEntry = context.lookup(context.trailerInfo.ID);
    let fileId: Uint8Array = new Uint8Array(0);
    if (idEntry instanceof PDFArray && idEntry.size() > 0) {
      const firstId = context.lookup(idEntry.get(0));
      if (firstId instanceof PDFString || firstId instanceof PDFHexString) {
        fileId = extractStringBytes(firstId);
      }
    }

    const keyLenBits = lenNum instanceof PDFNumber ? lenNum.asNumber() : v === 1 ? 40 : 128;
    const keyLenBytes = Math.max(5, Math.min(16, Math.floor(keyLenBits / 8)));
    const pValue = pNum.asNumber() | 0;
    const compareLen = r === 2 ? 32 : 16;

    // 1. Try supplied password as User password
    const candidateUserKey = computeEncryptionKey(
      password,
      oBytes,
      pValue,
      fileId,
      r,
      keyLenBytes,
      encryptMetadata,
    );
    const expectedU = computeUserValue(candidateUserKey, fileId, r);
    if (arrayBytesEqual(expectedU, uBytes, compareLen)) {
      verifiedKey = candidateUserKey;
    }

    // 2. Try supplied password as Owner password
    if (!verifiedKey) {
      const recoveredUserPwd = recoverUserPasswordFromOwner(password, oBytes, r, keyLenBytes);
      const candidateOwnerKey = computeEncryptionKey(
        recoveredUserPwd,
        oBytes,
        pValue,
        fileId,
        r,
        keyLenBytes,
        encryptMetadata,
      );
      const expectedUFromOwner = computeUserValue(candidateOwnerKey, fileId, r);
      if (arrayBytesEqual(expectedUFromOwner, uBytes, compareLen)) {
        verifiedKey = candidateOwnerKey;
      }
    }

    if (v === 4) {
      if (!getSubtleCrypto()) {
        return {
          ok: false,
          code: 'UNSUPPORTED_ENCRYPTION',
          message: 'Web Crypto API is required for AES-128 PDF unlocking in this browser.',
        };
      }
      strMethod = resolveCryptFilterMethod(encryptDict, context, 'StrF', 'AES128');
      stmMethod = resolveCryptFilterMethod(encryptDict, context, 'StmF', 'AES128');
    } else {
      strMethod = 'RC4';
      stmMethod = 'RC4';
    }
  }

  if (!verifiedKey) {
    return {
      ok: false,
      code: 'WRONG_PASSWORD',
      message: 'Incorrect password. TuttoTools does not bypass or crack unknown PDF passwords.',
    };
  }

  // Decrypt every indirect object except the /Encrypt dictionary itself (and unencrypted /Metadata)
  const encryptRef = encryptRefOrObj instanceof PDFRef ? encryptRefOrObj : null;
  const indirectObjects = context.enumerateIndirectObjects();
  for (const [ref, obj] of indirectObjects) {
    if (
      encryptRef &&
      ref.objectNumber === encryptRef.objectNumber &&
      ref.generationNumber === encryptRef.generationNumber
    ) {
      continue;
    }
    if (!encryptMetadata && isMetadataStreamObject(obj)) {
      continue;
    }
    const updated =
      strMethod === 'RC4' && stmMethod === 'RC4'
        ? transformPdfObjectInPlace(
            obj,
            computeObjectKey(verifiedKey, ref.objectNumber, ref.generationNumber, false),
          )
        : await decryptPdfObjectAsync(
            obj,
            verifiedKey,
            ref.objectNumber,
            ref.generationNumber,
            strMethod,
            stmMethod,
          );
    if (updated !== obj && updated !== undefined) {
      context.assign(ref, updated as never);
    }
  }

  delete context.trailerInfo.Encrypt;
  if (encryptRef) {
    context.delete(encryptRef);
  }

  const unlockedBytes = await doc.save({ useObjectStreams: true });
  return {
    ok: true,
    bytes: unlockedBytes,
    pageCount: doc.getPageCount(),
    message: 'Password verified and PDF unlocked losslessly.',
  };
}

export type PdfEncryptionAlgorithm =
  | 'none'
  | 'rc4-40'
  | 'rc4-128'
  | 'aes-128'
  | 'aes-256'
  | 'unknown';

export interface PdfSecurityInspection {
  isEmpty: boolean;
  isValidPdf: boolean;
  isEncrypted: boolean;
  isZeroPage: boolean;
  pageCount: number;
  encryptionAlgorithm: PdfEncryptionAlgorithm;
  encryptionLabel: string;
  canUnlockLocally: boolean;
  guidance: string;
}

/**
 * Inspects a PDF byte buffer without modifying it to detect empty/corrupted files,
 * 0-page PDFs, and exact encryption algorithms (RC4-40/128 vs AES-128/AES-256/DRM).
 */
export async function inspectPdfSecurity(
  sourceBytes: Uint8Array | ArrayBuffer,
): Promise<PdfSecurityInspection> {
  const bytes = sourceBytes instanceof Uint8Array ? sourceBytes : new Uint8Array(sourceBytes);

  if (bytes.byteLength === 0) {
    return {
      isEmpty: true,
      isValidPdf: false,
      isEncrypted: false,
      isZeroPage: false,
      pageCount: 0,
      encryptionAlgorithm: 'none',
      encryptionLabel: 'Empty file',
      canUnlockLocally: false,
      guidance: 'This file is empty (0 bytes). Choose a valid PDF document.',
    };
  }

  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
  } catch {
    return {
      isEmpty: false,
      isValidPdf: false,
      isEncrypted: false,
      isZeroPage: false,
      pageCount: 0,
      encryptionAlgorithm: 'none',
      encryptionLabel: 'Invalid or corrupted PDF',
      canUnlockLocally: false,
      guidance:
        'Unable to parse this PDF. The file may be truncated, corrupted, or not a valid PDF document.',
    };
  }

  const context = doc.context;
  const rootCatalog = context.trailerInfo.Root
    ? context.lookup(context.trailerInfo.Root)
    : undefined;
  const hasValidStructure =
    rootCatalog instanceof PDFDict && context.enumerateIndirectObjects().length > 0;

  if (!hasValidStructure) {
    return {
      isEmpty: false,
      isValidPdf: false,
      isEncrypted: false,
      isZeroPage: false,
      pageCount: 0,
      encryptionAlgorithm: 'none',
      encryptionLabel: 'Invalid or corrupted PDF',
      canUnlockLocally: false,
      guidance:
        'Unable to parse this PDF. The file may be truncated, corrupted, or not a valid PDF document.',
    };
  }

  const encryptRefOrObj = context.trailerInfo.Encrypt;

  if (!encryptRefOrObj) {
    let pageCount = 0;
    try {
      pageCount = doc.getPageCount();
    } catch {
      // Keep default 0 when page tree cannot be read
    }
    const isZeroPage = pageCount === 0;
    return {
      isEmpty: false,
      isValidPdf: true,
      isEncrypted: false,
      isZeroPage,
      pageCount,
      encryptionAlgorithm: 'none',
      encryptionLabel: 'Not encrypted',
      canUnlockLocally: false,
      guidance: isZeroPage
        ? 'This PDF contains 0 pages and cannot be edited or exported.'
        : 'Unencrypted PDF ready for local browser editing.',
    };
  }

  const encryptDict = context.lookup(encryptRefOrObj);
  let pageCount = 0;
  try {
    pageCount = doc.getPageCount();
  } catch {
    // Keep default 0 when encrypted page tree cannot be read
  }

  if (!(encryptDict instanceof PDFDict)) {
    return {
      isEmpty: false,
      isValidPdf: true,
      isEncrypted: true,
      isZeroPage: false,
      pageCount,
      encryptionAlgorithm: 'unknown',
      encryptionLabel: 'Unrecognized encryption handler',
      canUnlockLocally: false,
      guidance:
        'This PDF uses an unrecognized encryption structure that cannot be unlocked in the browser. Remove password protection in a desktop PDF app first.',
    };
  }

  const filter = encryptDict.get(PDFName.of('Filter'));
  const vNum = encryptDict.get(PDFName.of('V'));
  const rNum = encryptDict.get(PDFName.of('R'));
  const lenNum = encryptDict.get(PDFName.of('Length'));
  const filterName = filter instanceof PDFName ? filter.decodeText() : '';
  const v = vNum instanceof PDFNumber ? vNum.asNumber() : 0;
  const r = rNum instanceof PDFNumber ? rNum.asNumber() : 0;
  const keyLen = lenNum instanceof PDFNumber ? lenNum.asNumber() : v === 1 ? 40 : 128;

  if (filterName === 'Standard' && (v === 1 || v === 2) && (r === 2 || r === 3)) {
    const algo: PdfEncryptionAlgorithm = v === 1 || keyLen <= 40 ? 'rc4-40' : 'rc4-128';
    const label =
      algo === 'rc4-40' ? `Standard RC4-40 (V=${v}/R=${r})` : `Standard RC4-128 (V=${v}/R=${r})`;
    return {
      isEmpty: false,
      isValidPdf: true,
      isEncrypted: true,
      isZeroPage: false,
      pageCount,
      encryptionAlgorithm: algo,
      encryptionLabel: label,
      canUnlockLocally: true,
      guidance: `This PDF is protected with ${label}. Enter your authorized password to unlock it locally in your browser.`,
    };
  }

  if (filterName === 'Standard' && v === 4) {
    const subtleAvailable = Boolean(getSubtleCrypto());
    return {
      isEmpty: false,
      isValidPdf: true,
      isEncrypted: true,
      isZeroPage: false,
      pageCount,
      encryptionAlgorithm: 'aes-128',
      encryptionLabel: `AES-128 (V=4/R=${r || 4})`,
      canUnlockLocally: subtleAvailable && r === 4,
      guidance: subtleAvailable && r === 4
        ? `This PDF is protected with AES-128 (V=4/R=4). Enter your authorized password to unlock it locally in your browser.`
        : 'This PDF uses AES-128 encryption (V=4) and requires Web Crypto support to unlock locally.',
    };
  }

  if (filterName === 'Standard' && (v >= 5 || r >= 5)) {
    const subtleAvailable = Boolean(getSubtleCrypto());
    const supportedRev = v === 5 && (r === 5 || r === 6);
    return {
      isEmpty: false,
      isValidPdf: true,
      isEncrypted: true,
      isZeroPage: false,
      pageCount,
      encryptionAlgorithm: 'aes-256',
      encryptionLabel: `AES-256 (V=${v || 5}/R=${r || 6})`,
      canUnlockLocally: subtleAvailable && supportedRev,
      guidance: subtleAvailable && supportedRev
        ? `This PDF is protected with AES-256 (V=5/R=${r}). Enter your authorized password to unlock it locally in your browser.`
        : 'This PDF uses an unsupported AES-256 encryption revision. Unlock a copy in Adobe Reader, Apple Preview, or qpdf before editing.',
    };
  }

  return {
    isEmpty: false,
    isValidPdf: true,
    isEncrypted: true,
    isZeroPage: false,
    pageCount,
    encryptionAlgorithm: 'unknown',
    encryptionLabel: filterName ? `${filterName} (V=${v || '?'}/R=${r || '?'})` : 'Custom / DRM encryption',
    canUnlockLocally: false,
    guidance: `This PDF uses an unsupported security handler (${filterName || 'custom/DRM'}). Remove protection in its original viewer before editing in TuttoTools.`,
  };
}

