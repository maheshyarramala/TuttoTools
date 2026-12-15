import DOMPurify from 'dompurify';
import { marked } from 'marked';

export interface MarkdownRenderResult {
  safeHtml: string;
  wordCount: number;
  characterCount: number;
  lineCount: number;
}

export const SAMPLE_MARKDOWN = `## TuttoTools Markdown Preview

Write **GitHub-Flavored Markdown** on the left and inspect the sanitized live preview on the right.

### Key Features

- 100% browser-local rendering with [DOMPurify](https://github.com/cure53/DOMPurify) XSS sanitization
- Tables, fenced code blocks, blockquotes, and task lists
- Export to \`.md\` or standalone \`.html\`

> Tip: Embedded \`<script>\` tags, inline event handlers, and \`javascript:\` links are automatically stripped for your safety.

#### Supported Syntax Matrix

| Feature | Supported | Sanitized |
| :--- | :---: | :---: |
| Headings & Lists | Yes | Yes |
| GFM Tables | Yes | Yes |
| Fenced Code | Yes | Yes |

\`\`\`ts
export function greet(name: string): string {
  return \`Hello, \${name}!\`;
}
\`\`\`

- [x] Live split-screen preview
- [x] Export sanitized HTML
- [ ] Share with your team
`;

const FORBIDDEN_TAGS = [
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'applet',
  'form',
  'input',
  'button',
  'textarea',
  'select',
  'option',
  'meta',
  'link',
  'base',
  'svg',
  'math',
];

const FORBIDDEN_ATTRS = [
  'onerror',
  'onload',
  'onclick',
  'onmouseover',
  'onfocus',
  'onblur',
  'style',
  'srcdoc',
  'formaction',
];

const SAFE_URI_REGEX = /^(?:(?:https?|mailto):|\/(?!\/)|#)/i;

let purifyHookRegistered = false;

function ensurePurifyHooks(): void {
  if (purifyHookRegistered || typeof DOMPurify.addHook !== 'function') {
    return;
  }
  purifyHookRegistered = true;

  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    const tag = node.tagName?.toUpperCase();
    if (tag === 'A') {
      const href = node.getAttribute('href');
      if (href && !SAFE_URI_REGEX.test(href.trim())) {
        node.removeAttribute('href');
      } else if (href && /^https?:\/\//i.test(href.trim())) {
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer');
      }
    }
    if (tag === 'IMG') {
      const src = node.getAttribute('src');
      if (src && !/^https?:\/\//i.test(src.trim()) && !src.trim().startsWith('/')) {
        node.removeAttribute('src');
      }
    }
  });
}

/**
 * Renders Markdown (CommonMark + GFM) to strictly sanitized HTML via DOMPurify.
 * Guarantees embedded scripts, iframes, inline event handlers, and javascript:/data:
 * URIs are stripped before any rendering or export.
 */
export function renderSafeMarkdown(markdown: string): MarkdownRenderResult {
  ensurePurifyHooks();

  const rawHtml = marked.parse(markdown, {
    async: false,
    gfm: true,
    breaks: false,
  });

  const safeHtml = DOMPurify.sanitize(typeof rawHtml === 'string' ? rawHtml : '', {
    USE_PROFILES: { html: true },
    ADD_ATTR: ['target', 'rel'],
    FORBID_TAGS: FORBIDDEN_TAGS,
    FORBID_ATTR: FORBIDDEN_ATTRS,
    ALLOWED_URI_REGEXP: SAFE_URI_REGEX,
    ALLOW_DATA_ATTR: false,
  });

  const trimmed = markdown.trim();
  const wordCount = trimmed ? trimmed.split(/\s+/).length : 0;
  const lineCount = markdown ? markdown.split(/\r\n|\r|\n/).length : 0;

  return {
    safeHtml,
    wordCount,
    characterCount: markdown.length,
    lineCount,
  };
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildStandaloneHtmlDocument(title: string, safeBodyHtml: string): string {
  const safeTitle = escapeHtmlText(title || 'TuttoTools Markdown Document');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; line-height: 1.65; max-width: 780px; margin: 2rem auto; padding: 0 1.25rem; color: #0f172a; }
    pre { background: #f1f5f9; padding: 1rem; border-radius: 8px; overflow-x: auto; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.9em; }
    blockquote { border-left: 3px solid #6366f1; margin: 1rem 0; padding: 0.25rem 1rem; color: #475569; }
    table { border-collapse: collapse; width: 100%; margin: 1rem 0; }
    th, td { border: 1px solid #cbd5e1; padding: 0.5rem 0.75rem; text-align: left; }
    th { background: #f8fafc; }
  </style>
</head>
<body>
${safeBodyHtml}
</body>
</html>`;
}
