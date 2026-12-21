import JSZip from 'jszip';

export type DocxThemeId = 'blue' | 'slate' | 'emerald' | 'minimal';

export interface DocxThemePalette {
  id: DocxThemeId;
  label: string;
  headingColor: string;
  headerBg: string;
  headerText: string;
  stripeBg: string;
  borderColor: string;
}

export const DOCX_THEMES: Record<DocxThemeId, DocxThemePalette> = {
  blue: {
    id: 'blue',
    label: 'Corporate Blue',
    headingColor: '1D4ED8',
    headerBg: '1E40AF',
    headerText: 'FFFFFF',
    stripeBg: 'EFF6FF',
    borderColor: 'CBD5E1',
  },
  slate: {
    id: 'slate',
    label: 'Classic Slate',
    headingColor: '0F172A',
    headerBg: '1E293B',
    headerText: 'FFFFFF',
    stripeBg: 'F8FAFC',
    borderColor: 'CBD5E1',
  },
  emerald: {
    id: 'emerald',
    label: 'Emerald Ledger',
    headingColor: '047857',
    headerBg: '065F46',
    headerText: 'FFFFFF',
    stripeBg: 'ECFDF5',
    borderColor: 'A7F3D0',
  },
  minimal: {
    id: 'minimal',
    label: 'Minimal Gray',
    headingColor: '111827',
    headerBg: 'F1F5F9',
    headerText: '0F172A',
    stripeBg: 'FAFAFA',
    borderColor: 'D1D5DB',
  },
};

export type DocxBlock =
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'paragraph'; text: string; bold?: boolean; italic?: boolean; muted?: boolean }
  | { type: 'bullet'; text: string }
  | { type: 'pageBreak' }
  | {
      type: 'table';
      headers?: string[];
      rows: string[][];
      repeatHeader?: boolean;
      striped?: boolean;
    };

export interface BuildDocxOptions {
  title?: string;
  author?: string;
  orientation?: 'portrait' | 'landscape';
  /** Optional page dimensions in twips (1 PDF point = 20 twips). */
  pageWidthTwips?: number;
  pageHeightTwips?: number;
  theme?: DocxThemeId;
  blocks: DocxBlock[];
}

export interface ParsedDocxImage {
  name: string;
  mimeType: string;
  bytes: Uint8Array;
}

export type ParsedDocxElement =
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'paragraph'; text: string; bold?: boolean }
  | { type: 'bullet'; text: string }
  | { type: 'table'; rows: string[][] }
  | { type: 'image'; imageIndex: number };

export interface ParsedDocxDocument {
  fileName: string;
  elements: ParsedDocxElement[];
  images: ParsedDocxImage[];
  wordCount: number;
  paragraphCount: number;
  tableCount: number;
}

export const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/**
 * Escapes XML special characters and strips invalid XML 1.0 control characters
 * so generated Word .docx files always open cleanly in Word, Google Docs, and LibreOffice.
 */
export function escapeXml(raw: string): string {
  let cleaned = '';
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (
      code === 0x09 ||
      code === 0x0a ||
      code === 0x0d ||
      (code >= 0x20 && code <= 0xd7ff) ||
      (code >= 0xe000 && code <= 0xfffd)
    ) {
      const ch = raw[i];
      if (ch === '&') cleaned += '&amp;';
      else if (ch === '<') cleaned += '&lt;';
      else if (ch === '>') cleaned += '&gt;';
      else if (ch === '"') cleaned += '&quot;';
      else if (ch === "'") cleaned += '&apos;';
      else cleaned += ch;
    }
  }
  return cleaned;
}

function renderMultilineRuns(text: string): string {
  const lines = text.split(/\r?\n/);
  return lines
    .map((line, idx) => {
      const prefix = idx > 0 ? '<w:br/>' : '';
      return `${prefix}<w:t xml:space="preserve">${escapeXml(line)}</w:t>`;
    })
    .join('');
}

function buildParagraphXml(
  text: string,
  options: {
    bold?: boolean;
    italic?: boolean;
    color?: string;
    sizeHalfPt?: number;
    spaceBefore?: number;
    spaceAfter?: number;
    bullet?: boolean;
    styleId?: string;
  } = {},
): string {
  const {
    bold = false,
    italic = false,
    color = '1E293B',
    sizeHalfPt = 22,
    spaceBefore = 0,
    spaceAfter = 140,
    bullet = false,
    styleId,
  } = options;

  const pStyleXml = styleId
    ? `<w:pStyle w:val="${styleId}"/>`
    : bullet
      ? '<w:pStyle w:val="ListParagraph"/>'
      : '';
  const indentXml = bullet ? '<w:ind w:left="420" w:hanging="220"/>' : '';
  const rPr = [
    bold ? '<w:b/>' : '',
    italic ? '<w:i/>' : '',
    `<w:color w:val="${color}"/>`,
    `<w:sz w:val="${sizeHalfPt}"/>`,
    `<w:szCs w:val="${sizeHalfPt}"/>`,
  ].join('');

  const prefixText = bullet ? '•  ' : '';
  return `<w:p><w:pPr>${pStyleXml}<w:spacing w:before="${spaceBefore}" w:after="${spaceAfter}" w:line="276" w:lineRule="auto"/>${indentXml}</w:pPr><w:r><w:rPr>${rPr}</w:rPr>${renderMultilineRuns(prefixText + text)}</w:r></w:p>`;
}

function buildTableXml(
  block: Extract<DocxBlock, { type: 'table' }>,
  palette: DocxThemePalette,
  contentWidthTwips: number,
): string {
  const allRows: string[][] = [];
  const hasHeader = Boolean(block.headers && block.headers.length > 0);
  if (hasHeader && block.headers) {
    allRows.push(block.headers);
  }
  for (const row of block.rows) {
    allRows.push(row);
  }

  if (allRows.length === 0) {
    return buildParagraphXml('(Empty table)', { italic: true, color: '64748B' });
  }

  const colCount = Math.max(
    1,
    allRows.reduce((max, r) => Math.max(max, r.length), 0),
  );
  const colWidth = Math.max(480, Math.floor(contentWidthTwips / colCount));
  const gridCols = Array.from({ length: colCount }, () => `<w:gridCol w:w="${colWidth}"/>`).join('');

  const borderAttrs = `w:val="single" w:sz="4" w:space="0" w:color="${palette.borderColor}"`;
  const tblPr = `<w:tblPr>
    <w:tblW w:w="${contentWidthTwips}" w:type="dxa"/>
    <w:tblLayout w:type="fixed"/>
    <w:tblBorders>
      <w:top ${borderAttrs}/>
      <w:left ${borderAttrs}/>
      <w:bottom ${borderAttrs}/>
      <w:right ${borderAttrs}/>
      <w:insideH ${borderAttrs}/>
      <w:insideV ${borderAttrs}/>
    </w:tblBorders>
    <w:tblCellMar>
      <w:top w:w="80" w:type="dxa"/>
      <w:left w:w="110" w:type="dxa"/>
      <w:bottom w:w="80" w:type="dxa"/>
      <w:right w:w="110" w:type="dxa"/>
    </w:tblCellMar>
  </w:tblPr>`;

  const fontSizeHalfPt = colCount > 8 ? 16 : colCount > 5 ? 18 : 20;

  const rowXmls = allRows.map((row, rowIdx) => {
    const isHeaderRow = hasHeader && rowIdx === 0;
    const isStripedRow = !isHeaderRow && Boolean(block.striped) && rowIdx % 2 === 0;
    const fillHex = isHeaderRow ? palette.headerBg : isStripedRow ? palette.stripeBg : '';
    const textColor = isHeaderRow ? palette.headerText : '1E293B';
    const trPr = isHeaderRow && block.repeatHeader !== false ? '<w:trPr><w:tblHeader/></w:trPr>' : '';

    const cellsXml = Array.from({ length: colCount }, (_, colIdx) => {
      const value = row[colIdx] ?? '';
      const shd = fillHex ? `<w:shd w:val="clear" w:color="auto" w:fill="${fillHex}"/>` : '';
      const rPr = [
        isHeaderRow ? '<w:b/>' : '',
        `<w:color w:val="${textColor}"/>`,
        `<w:sz w:val="${fontSizeHalfPt}"/>`,
        `<w:szCs w:val="${fontSizeHalfPt}"/>`,
      ].join('');
      return `<w:tc><w:tcPr><w:tcW w:w="${colWidth}" w:type="dxa"/>${shd}</w:tcPr><w:p><w:pPr><w:spacing w:before="20" w:after="20"/></w:pPr><w:r><w:rPr>${rPr}</w:rPr>${renderMultilineRuns(value)}</w:r></w:p></w:tc>`;
    }).join('');

    return `<w:tr>${trPr}${cellsXml}</w:tr>`;
  });

  return `<w:tbl>${tblPr}<w:tblGrid>${gridCols}</w:tblGrid>${rowXmls.join('')}</w:tbl><w:p><w:pPr><w:spacing w:before="0" w:after="120"/></w:pPr></w:p>`;
}

/**
 * Generates a valid, standards-compliant Microsoft Word OOXML (.docx) file locally in browser memory.
 */
export async function buildDocxBlob(options: BuildDocxOptions): Promise<Blob> {
  const palette = DOCX_THEMES[options.theme ?? 'blue'];
  const isLandscape = options.orientation === 'landscape';
  // A4 dimensions in twips (1 inch = 1440 twips): 11906 x 16838 portrait
  const defaultPageWidth = isLandscape ? 16838 : 11906;
  const defaultPageHeight = isLandscape ? 11906 : 16838;
  const pageWidth = Number.isFinite(options.pageWidthTwips) && (options.pageWidthTwips ?? 0) >= 3600
    ? Math.round(options.pageWidthTwips!)
    : defaultPageWidth;
  const pageHeight = Number.isFinite(options.pageHeightTwips) && (options.pageHeightTwips ?? 0) >= 3600
    ? Math.round(options.pageHeightTwips!)
    : defaultPageHeight;
  const marginTwips = 1080; // 0.75 in
  const contentWidthTwips = pageWidth - marginTwips * 2;

  const bodyParts: string[] = [];

  for (const block of options.blocks) {
    if (block.type === 'pageBreak') {
      bodyParts.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
    } else if (block.type === 'heading') {
      const sizeHalfPt = block.level === 1 ? 36 : block.level === 2 ? 28 : 24;
      const spaceBefore = block.level === 1 ? 120 : 200;
      bodyParts.push(
        buildParagraphXml(block.text, {
          bold: true,
          color: palette.headingColor,
          sizeHalfPt,
          spaceBefore,
          spaceAfter: 120,
          styleId: `Heading${block.level}`,
        }),
      );
    } else if (block.type === 'bullet') {
      bodyParts.push(buildParagraphXml(block.text, { bullet: true, spaceAfter: 80 }));
    } else if (block.type === 'paragraph') {
      bodyParts.push(
        buildParagraphXml(block.text, {
          bold: block.bold,
          italic: block.italic,
          color: block.muted ? '64748B' : '1E293B',
        }),
      );
    } else if (block.type === 'table') {
      bodyParts.push(buildTableXml(block, palette, contentWidthTwips));
    }
  }

  if (bodyParts.length === 0) {
    bodyParts.push(buildParagraphXml(''));
  }

  const orientAttr = isLandscape ? ' w:orient="landscape"' : '';
  const sectPr = `<w:sectPr><w:pgSz w:w="${pageWidth}" w:h="${pageHeight}"${orientAttr}/><w:pgMar w:top="${marginTwips}" w:right="${marginTwips}" w:bottom="${marginTwips}" w:left="${marginTwips}" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${bodyParts.join('\n    ')}
    ${sectPr}
  </w:body>
</w:document>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
</Relationships>`;

  const documentRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>
        <w:sz w:val="22"/>
        <w:szCs w:val="22"/>
      </w:rPr>
    </w:rPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
  </w:style>
</w:styles>`;

  const nowIso = new Date().toISOString();
  const safeTitle = escapeXml(options.title ?? 'TuttoTools Document');
  const safeAuthor = escapeXml(options.author ?? 'TuttoTools');
  const coreXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>${safeTitle}</dc:title>
  <dc:creator>${safeAuthor}</dc:creator>
  <dcterms:created xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:modified>
</cp:coreProperties>`;

  const zip = new JSZip();
  zip.file('[Content_Types].xml', contentTypesXml);
  zip.file('_rels/.rels', rootRelsXml);
  zip.file('word/document.xml', documentXml);
  zip.file('word/_rels/document.xml.rels', documentRelsXml);
  zip.file('word/styles.xml', stylesXml);
  zip.file('docProps/core.xml', coreXml);

  const uint8 = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  return new Blob([uint8.buffer as ArrayBuffer], { type: DOCX_MIME });
}

function getLocalName(node: Element): string {
  return (node.localName || node.nodeName.split(':').pop() || '').toLowerCase();
}

function getAttributeByLocalName(el: Element, localName: string): string | null {
  for (let i = 0; i < el.attributes.length; i += 1) {
    const attr = el.attributes[i];
    const attrLocal = (attr.localName || attr.name.split(':').pop() || '').toLowerCase();
    if (attrLocal === localName.toLowerCase()) {
      return attr.value;
    }
  }
  return null;
}

function extractParagraphText(pEl: Element): string {
  const parts: string[] = [];
  const walk = (node: Node) => {
    if (node.nodeType !== 1) return;
    const el = node as Element;
    const name = getLocalName(el);
    if (name === 't') {
      parts.push(el.textContent ?? '');
      return;
    }
    if (name === 'tab') {
      parts.push('\t');
      return;
    }
    if (name === 'br' || name === 'cr') {
      parts.push('\n');
      return;
    }
    for (let i = 0; i < el.childNodes.length; i += 1) {
      walk(el.childNodes[i]);
    }
  };
  walk(pEl);
  return parts.join('');
}

function findEmbedRelIds(pEl: Element): string[] {
  const ids: string[] = [];
  const walk = (node: Node) => {
    if (node.nodeType !== 1) return;
    const el = node as Element;
    const name = getLocalName(el);
    if (name === 'blip') {
      const embed = getAttributeByLocalName(el, 'embed');
      if (embed) ids.push(embed);
    } else if (name === 'imagedata') {
      const id = getAttributeByLocalName(el, 'id');
      if (id) ids.push(id);
    }
    for (let i = 0; i < el.childNodes.length; i += 1) {
      walk(el.childNodes[i]);
    }
  };
  walk(pEl);
  return ids;
}

function guessImageMimeFromPath(targetPath: string): string {
  const lower = targetPath.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  return 'application/octet-stream';
}

/**
 * Parses a local Microsoft Word (.docx) archive into headings, paragraphs, bullets, tables,
 * and embedded images cleanly without uploading or executing macros.
 */
export async function parseDocxBuffer(
  buffer: ArrayBuffer | Uint8Array,
  fileName: string,
): Promise<ParsedDocxDocument> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch (err) {
    throw new Error(
      `"${fileName}" is not a valid Word (.docx) archive. Legacy binary .doc files must be saved as .docx first.`,
      { cause: err },
    );
  }

  const docEntry = zip.file('word/document.xml');
  if (!docEntry) {
    throw new Error(`"${fileName}" does not contain word/document.xml. Please upload a valid .docx file.`);
  }

  const docXmlText = await docEntry.async('string');
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(docXmlText, 'application/xml');
  if (xmlDoc.getElementsByTagName('parsererror').length > 0) {
    throw new Error(`Unable to parse XML content inside "${fileName}".`);
  }

  // Resolve embedded image relationships if present
  const relMap = new Map<string, string>();
  const relsEntry = zip.file('word/_rels/document.xml.rels');
  if (relsEntry) {
    const relsXmlText = await relsEntry.async('string');
    const relsDoc = parser.parseFromString(relsXmlText, 'application/xml');
    const relEls = Array.from(relsDoc.getElementsByTagName('*')).filter(
      (el) => getLocalName(el) === 'relationship',
    );
    for (const rel of relEls) {
      const id = rel.getAttribute('Id');
      const target = rel.getAttribute('Target');
      if (id && target) {
        relMap.set(id, target);
      }
    }
  }

  const images: ParsedDocxImage[] = [];
  const relIdToImageIdx = new Map<string, number>();

  for (const [relId, rawTarget] of relMap.entries()) {
    const normalized = rawTarget.replace(/^\/+/, '');
    const fullPath = normalized.startsWith('word/') ? normalized : `word/${normalized}`;
    const mime = guessImageMimeFromPath(fullPath);
    if (!mime.startsWith('image/')) continue;
    const entry = zip.file(fullPath);
    if (!entry) continue;
    const bytes = await entry.async('uint8array');
    const idx = images.length;
    images.push({
      name: fullPath.split('/').pop() ?? `image-${idx + 1}`,
      mimeType: mime,
      bytes,
    });
    relIdToImageIdx.set(relId, idx);
  }

  const bodyEl = Array.from(xmlDoc.getElementsByTagName('*')).find((el) => getLocalName(el) === 'body');
  if (!bodyEl) {
    throw new Error(`"${fileName}" has no readable document body.`);
  }

  const elements: ParsedDocxElement[] = [];
  let wordCount = 0;
  let paragraphCount = 0;
  let tableCount = 0;

  for (let i = 0; i < bodyEl.childNodes.length; i += 1) {
    const child = bodyEl.childNodes[i];
    if (child.nodeType !== 1) continue;
    const el = child as Element;
    const localName = getLocalName(el);

    if (localName === 'p') {
      // Check embedded images first
      const embedIds = findEmbedRelIds(el);
      for (const relId of embedIds) {
        const imgIdx = relIdToImageIdx.get(relId);
        if (imgIdx !== undefined) {
          elements.push({ type: 'image', imageIndex: imgIdx });
        }
      }

      const text = extractParagraphText(el).trim();
      if (!text) continue;

      wordCount += text.split(/\s+/).filter(Boolean).length;
      paragraphCount += 1;

      const pPr = Array.from(el.childNodes).find(
        (n) => n.nodeType === 1 && getLocalName(n as Element) === 'ppr',
      ) as Element | undefined;

      let headingLevel: 1 | 2 | 3 | null = null;
      let isBullet = false;

      if (pPr) {
        const pStyle = Array.from(pPr.childNodes).find(
          (n) => n.nodeType === 1 && getLocalName(n as Element) === 'pstyle',
        ) as Element | undefined;
        const styleVal = (pStyle ? getAttributeByLocalName(pStyle, 'val') : '') ?? '';
        const lowerStyle = styleVal.toLowerCase();
        if (lowerStyle.includes('title') || lowerStyle === 'heading1' || lowerStyle === '1') {
          headingLevel = 1;
        } else if (lowerStyle === 'heading2' || lowerStyle === '2') {
          headingLevel = 2;
        } else if (lowerStyle.startsWith('heading') || lowerStyle === '3') {
          headingLevel = 3;
        }

        const hasNumPr = Array.from(pPr.childNodes).some(
          (n) => n.nodeType === 1 && getLocalName(n as Element) === 'numpr',
        );
        if (hasNumPr || lowerStyle.includes('list')) {
          isBullet = true;
        }
      }

      if (!headingLevel && /^[•▪◦]\s+/.test(text)) {
        isBullet = true;
      }

      if (headingLevel) {
        elements.push({ type: 'heading', level: headingLevel, text });
      } else if (isBullet) {
        const cleanedBulletText = text.replace(/^[•▪◦]\s+/, '').trim();
        if (cleanedBulletText) {
          elements.push({ type: 'bullet', text: cleanedBulletText });
        }
      } else {
        elements.push({ type: 'paragraph', text });
      }
    } else if (localName === 'tbl') {
      const tableRows: string[][] = [];
      const trs = Array.from(el.childNodes).filter(
        (n) => n.nodeType === 1 && getLocalName(n as Element) === 'tr',
      ) as Element[];

      for (const tr of trs) {
        const rowCells: string[] = [];
        const tcs = Array.from(tr.childNodes).filter(
          (n) => n.nodeType === 1 && getLocalName(n as Element) === 'tc',
        ) as Element[];
        for (const tc of tcs) {
          const ps = Array.from(tc.childNodes).filter(
            (n) => n.nodeType === 1 && getLocalName(n as Element) === 'p',
          ) as Element[];
          const cellText = ps.map((p) => extractParagraphText(p).trim()).filter(Boolean).join('\n');
          rowCells.push(cellText);
          wordCount += cellText.split(/\s+/).filter(Boolean).length;
        }
        if (rowCells.length > 0) {
          tableRows.push(rowCells);
        }
      }

      if (tableRows.length > 0) {
        tableCount += 1;
        elements.push({ type: 'table', rows: tableRows });
      }
    }
  }

  return {
    fileName,
    elements,
    images,
    wordCount,
    paragraphCount,
    tableCount,
  };
}
