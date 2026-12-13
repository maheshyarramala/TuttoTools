export type XmlIndentOption = 2 | 4 | '\t';

export interface XmlErrorInfo {
  message: string;
  line?: number;
  column?: number;
}

export interface XmlProcessResult {
  valid: boolean;
  output?: string;
  rootTag?: string;
  elementCount?: number;
  error?: XmlErrorInfo;
}

const MAX_XML_INPUT_BYTES = 10 * 1024 * 1024; // 10 MB safe browser cap

export const SAMPLE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<catalog xmlns:meta="https://tuttotools.app/ns/meta" version="1.0">
  <!-- Sample browser-local XML payload -->
  <tool id="xml-formatter" meta:phase="5">
    <name>XML Formatter &amp; Validator</name>
    <processing mode="local">Zero server uploads</processing>
    <notes><![CDATA[Preserves <CDATA> sections & namespaces safely]]></notes>
  </tool>
</catalog>`;

function parseLineColumnFromParserError(text: string): { line?: number; column?: number } {
  const lineMatch = /line\s*(?:number\s*)?(\d+)/i.exec(text);
  const colMatch = /col(?:umn)?\s*(?:number\s*)?(\d+)/i.exec(text);
  return {
    line: lineMatch ? Number.parseInt(lineMatch[1], 10) : undefined,
    column: colMatch ? Number.parseInt(colMatch[1], 10) : undefined,
  };
}

/**
 * Validates XML well-formedness strictly in-memory using DOMParser('application/xml').
 * Never injects XML into the live document, never executes scripts, and blocks
 * external entity network resolution.
 */
export function validateXml(input: string): XmlProcessResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: { message: 'Input is empty. Paste or upload an XML document to validate.' },
    };
  }
  if (new TextEncoder().encode(input).byteLength > MAX_XML_INPUT_BYTES) {
    return {
      valid: false,
      error: { message: 'XML input exceeds the 10 MB browser-safe limit.' },
    };
  }

  // Reject external DTD/ENTITY declarations for defense-in-depth against XXE patterns.
  if (/<!ENTITY\b/i.test(trimmed)) {
    return {
      valid: false,
      error: {
        message:
          'XML ENTITY declarations are blocked for security. Remove <!ENTITY ...> definitions before validating.',
      },
    };
  }

  if (typeof DOMParser === 'undefined') {
    return {
      valid: false,
      error: { message: 'XML parsing requires a browser environment with DOMParser support.' },
    };
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(trimmed, 'application/xml');

  const parserErrors = doc.getElementsByTagName('parsererror');
  if (parserErrors.length > 0) {
    const rawMsg = (parserErrors[0].textContent ?? 'XML syntax error detected.')
      .replace(/\s+/g, ' ')
      .trim();
    const { line, column } = parseLineColumnFromParserError(rawMsg);
    return {
      valid: false,
      error: {
        message: rawMsg || 'XML is not well-formed.',
        line,
        column,
      },
    };
  }

  // Check Firefox/XHTML namespace parsererror as well
  const nsErrors = doc.getElementsByTagNameNS(
    'http://www.mozilla.org/newlayout/xml/parsererror.xml',
    'parsererror',
  );
  if (nsErrors.length > 0) {
    const rawMsg = (nsErrors[0].textContent ?? 'XML syntax error detected.')
      .replace(/\s+/g, ' ')
      .trim();
    const { line, column } = parseLineColumnFromParserError(rawMsg);
    return {
      valid: false,
      error: {
        message: rawMsg || 'XML is not well-formed.',
        line,
        column,
      },
    };
  }

  const root = doc.documentElement;
  if (!root || root.localName === 'parsererror') {
    return {
      valid: false,
      error: { message: 'XML document is missing a valid root element.' },
    };
  }

  return {
    valid: true,
    rootTag: root.tagName,
    elementCount: doc.getElementsByTagName('*').length,
  };
}

interface XmlToken {
  type: 'declaration' | 'doctype' | 'comment' | 'cdata' | 'open' | 'close' | 'self-closing' | 'text';
  raw: string;
}

/**
 * Tokenizes a validated XML string without losing declarations, namespaces, attributes,
 * comments, or CDATA sections.
 */
function tokenizeXml(xml: string): XmlToken[] {
  const tokens: XmlToken[] = [];
  const length = xml.length;
  let index = 0;

  while (index < length) {
    if (xml[index] === '<') {
      if (xml.startsWith('<!--', index)) {
        const end = xml.indexOf('-->', index + 4);
        const sliceEnd = end === -1 ? length : end + 3;
        tokens.push({ type: 'comment', raw: xml.slice(index, sliceEnd) });
        index = sliceEnd;
      } else if (xml.startsWith('<![CDATA[', index)) {
        const end = xml.indexOf(']]>', index + 9);
        const sliceEnd = end === -1 ? length : end + 3;
        tokens.push({ type: 'cdata', raw: xml.slice(index, sliceEnd) });
        index = sliceEnd;
      } else if (xml.startsWith('<?', index)) {
        const end = xml.indexOf('?>', index + 2);
        const sliceEnd = end === -1 ? length : end + 2;
        tokens.push({ type: 'declaration', raw: xml.slice(index, sliceEnd) });
        index = sliceEnd;
      } else if (xml.startsWith('<!', index)) {
        const end = xml.indexOf('>', index + 2);
        const sliceEnd = end === -1 ? length : end + 1;
        tokens.push({ type: 'doctype', raw: xml.slice(index, sliceEnd) });
        index = sliceEnd;
      } else {
        // Read tag respecting quoted attribute values
        let cursor = index + 1;
        let quote: '"' | "'" | null = null;
        while (cursor < length) {
          const ch = xml[cursor];
          if (quote) {
            if (ch === quote) quote = null;
          } else if (ch === '"' || ch === "'") {
            quote = ch;
          } else if (ch === '>') {
            break;
          }
          cursor += 1;
        }
        const sliceEnd = Math.min(length, cursor + 1);
        const rawTag = xml.slice(index, sliceEnd);
        if (rawTag.startsWith('</')) {
          tokens.push({ type: 'close', raw: rawTag });
        } else if (rawTag.endsWith('/>')) {
          tokens.push({ type: 'self-closing', raw: rawTag });
        } else {
          tokens.push({ type: 'open', raw: rawTag });
        }
        index = sliceEnd;
      }
    } else {
      const nextTag = xml.indexOf('<', index);
      const sliceEnd = nextTag === -1 ? length : nextTag;
      tokens.push({ type: 'text', raw: xml.slice(index, sliceEnd) });
      index = sliceEnd;
    }
  }

  return tokens;
}

export function formatXml(input: string, indentOption: XmlIndentOption = 2): XmlProcessResult {
  const validation = validateXml(input);
  if (!validation.valid) {
    return validation;
  }

  const indentUnit = indentOption === '\t' ? '\t' : ' '.repeat(indentOption);
  const tokens = tokenizeXml(input.trim());
  const lines: string[] = [];
  let depth = 0;

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];

    if (token.type === 'text') {
      const trimmedText = token.raw.trim();
      if (!trimmedText) continue;
      lines.push(`${indentUnit.repeat(depth)}${trimmedText}`);
      continue;
    }

    if (token.type === 'open') {
      const next = tokens[i + 1];
      const afterNext = tokens[i + 2];

      // Compact inline element when it contains only a single text or CDATA node: <name>Value</name>
      if (
        next &&
        afterNext &&
        afterNext.type === 'close' &&
        (next.type === 'text' || next.type === 'cdata')
      ) {
        const inner = next.type === 'text' ? next.raw.trim() : next.raw;
        lines.push(`${indentUnit.repeat(depth)}${token.raw}${inner}${afterNext.raw}`);
        i += 2;
        continue;
      }

      // Empty element pair: <empty></empty>
      if (next && next.type === 'close') {
        lines.push(`${indentUnit.repeat(depth)}${token.raw}${next.raw}`);
        i += 1;
        continue;
      }

      lines.push(`${indentUnit.repeat(depth)}${token.raw}`);
      depth += 1;
      continue;
    }

    if (token.type === 'close') {
      depth = Math.max(0, depth - 1);
      lines.push(`${indentUnit.repeat(depth)}${token.raw}`);
      continue;
    }

    lines.push(`${indentUnit.repeat(depth)}${token.raw}`);
  }

  return {
    valid: true,
    output: lines.join('\n'),
    rootTag: validation.rootTag,
    elementCount: validation.elementCount,
  };
}

export function minifyXml(input: string): XmlProcessResult {
  const validation = validateXml(input);
  if (!validation.valid) {
    return validation;
  }

  const tokens = tokenizeXml(input.trim());
  const parts: string[] = [];

  for (const token of tokens) {
    if (token.type === 'text') {
      const trimmed = token.raw.trim();
      if (trimmed) {
        parts.push(trimmed);
      }
    } else if (token.type === 'comment') {
      // Remove comments during XML minification
      continue;
    } else {
      parts.push(token.raw);
    }
  }

  return {
    valid: true,
    output: parts.join(''),
    rootTag: validation.rootTag,
    elementCount: validation.elementCount,
  };
}
