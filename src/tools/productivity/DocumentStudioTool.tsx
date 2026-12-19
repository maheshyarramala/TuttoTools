import { Download, FileDown, FileUp, FileText, Printer, RotateCcw, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { useToast } from '../../hooks/useToast';
import {
  buildStandaloneHtmlDocument,
  renderSafeMarkdown,
} from '../../services/developer/markdownService';
import {
  buildDocxBlob,
  parseDocxBuffer,
  type DocxBlock,
  type ParsedDocxDocument,
} from '../../services/documents/docxService';
import { downloadBlob, readFileAsArrayBuffer, readFileAsText, sanitizeFilename } from '../../services/fileService';
import {
  isWinAnsiEncodable,
  renderUnicodeTextToPng,
  toWinAnsiFallback,
} from '../../services/pdf/pdfRenderHelpers';
import { analyzeReadabilityAndKeywords } from '../../services/text/textProcessingService';
import { consumeToolHandoff } from '../../services/toolHandoffService';
import type { ToolDefinition } from '../../types/tool';

type TemplateId = 'blank' | 'letter' | 'report' | 'meeting' | 'resume';

const TEMPLATES: Record<TemplateId, { label: string; title: string; body: string }> = {
  blank: { label: 'Blank document', title: 'Untitled document', body: '' },
  letter: {
    label: 'Formal letter',
    title: 'Formal Letter',
    body: 'Date: [Date]\n\n**To,**\n[Recipient Name]\n[Address]\n\n**Subject: [Subject]**\n\nDear [Recipient Name],\n\nWrite your letter here. Keep the message clear, concise, and professional.\n\nSincerely,\n[Your Name]',
  },
  report: {
    label: 'Project report',
    title: 'Project Report',
    body: '# Project Report\n\n**Prepared by:** [Name]  \n**Date:** [Date]\n\n## Executive Summary\n\nSummarize the purpose, key findings, and recommendations.\n\n## Background\n\nDescribe the context and objectives.\n\n## Findings\n\nPresent the important details and evidence.\n\n## Recommendations\n\nList practical next steps.\n\n## Conclusion\n\nSummarize the outcome.',
  },
  meeting: {
    label: 'Meeting notes',
    title: 'Meeting Notes',
    body: '# Meeting Notes\n\n**Date:** [Date]  \n**Time:** [Time]  \n**Attendees:** [Names]\n\n## Agenda\n\n- [Agenda item]\n\n## Discussion\n\n- [Discussion point]\n\n## Decisions\n\n- [Decision]\n\n## Action Items\n\n| Task | Owner | Due date |\n| --- | --- | --- |\n| [Task] | [Owner] | [Date] |',
  },
  resume: {
    label: 'Resume / CV outline',
    title: 'Resume',
    body: '# [Your Full Name]\n\n[City] · [Phone] · [Email] · [Portfolio]\n\n## Professional Summary\n\nWrite a short summary of your experience and strengths.\n\n## Work Experience\n\n### [Job Title] — [Company]\n\n[Month Year] – [Month Year]\n\n- Describe a measurable achievement.\n- Describe a key responsibility.\n\n## Education\n\n### [Qualification] — [Institution]\n\n[Year]\n\n## Skills\n\n- [Skill 1] · [Skill 2] · [Skill 3]\n\n## Certifications\n\n- [Certification and year]',
  },
};

function wrapTextByCanvas(text: string, maxWidthPt: number, sizePt: number, bold: boolean, fontFamily: string): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  if (typeof document === 'undefined') return [text];
  const canvas = document.createElement('canvas');
  const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
  if (!ctx) return [text];
  ctx.font = `${bold ? '700' : '500'} ${sizePt}px "${fontFamily}", "Noto Sans", system-ui, sans-serif`;
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidthPt && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  canvas.width = 0;
  canvas.height = 0;
  return lines;
}

function cleanInlineMarkdown(text: string): string {
  return text
    .replace(/!\[.*?\]\(.*?\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

function markdownToDocxBlocks(title: string, markdown: string): DocxBlock[] {
  const blocks: DocxBlock[] = [];
  const safeTitle = title.trim();
  if (safeTitle) {
    blocks.push({ type: 'heading', level: 1, text: safeTitle });
  }

  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  let i = 0;
  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      i += 1;
      continue;
    }

    if (/^\|.*\|$/.test(trimmed)) {
      const tableLines: string[] = [];
      while (i < lines.length && /^\|.*\|$/.test(lines[i].trim())) {
        const rowLine = lines[i].trim();
        if (!/^\|[\s-:|]+\|$/.test(rowLine)) {
          tableLines.push(rowLine);
        }
        i += 1;
      }
      if (tableLines.length > 0) {
        const parsedRows = tableLines.map((row) =>
          row
            .replace(/^\|/, '')
            .replace(/\|$/, '')
            .split('|')
            .map((cell) => cleanInlineMarkdown(cell)),
        );
        const [headers, ...rows] = parsedRows;
        blocks.push({
          type: 'table',
          headers,
          rows: rows.length > 0 ? rows : [headers.map(() => '')],
          repeatHeader: true,
          striped: true,
        });
      }
      continue;
    }

    if (trimmed.startsWith('### ')) {
      blocks.push({ type: 'heading', level: 3, text: cleanInlineMarkdown(trimmed.slice(4)) });
    } else if (trimmed.startsWith('## ')) {
      blocks.push({ type: 'heading', level: 2, text: cleanInlineMarkdown(trimmed.slice(3)) });
    } else if (trimmed.startsWith('# ')) {
      blocks.push({ type: 'heading', level: 1, text: cleanInlineMarkdown(trimmed.slice(2)) });
    } else if (/^[-*+]\s+/.test(trimmed)) {
      blocks.push({ type: 'bullet', text: cleanInlineMarkdown(trimmed.replace(/^[-*+]\s+/, '')) });
    } else if (/^\d+\.\s+/.test(trimmed)) {
      blocks.push({ type: 'paragraph', text: cleanInlineMarkdown(trimmed) });
    } else {
      const isBold = /^\*\*.*\*\*$/.test(trimmed) || /^__.*__$/.test(trimmed);
      blocks.push({ type: 'paragraph', text: cleanInlineMarkdown(trimmed), bold: isBold });
    }
    i += 1;
  }

  return blocks;
}

function parsedDocxToMarkdown(parsed: ParsedDocxDocument): string {
  const parts: string[] = [];
  for (const el of parsed.elements) {
    if (el.type === 'heading') {
      const prefix = '#'.repeat(el.level);
      parts.push(`${prefix} ${el.text}`);
    } else if (el.type === 'bullet') {
      parts.push(`- ${el.text}`);
    } else if (el.type === 'paragraph') {
      parts.push(el.bold ? `**${el.text}**` : el.text);
    } else if (el.type === 'table' && el.rows.length > 0) {
      const colCount = Math.max(...el.rows.map((r) => r.length));
      const padRow = (row: string[]) =>
        Array.from({ length: colCount }, (_, idx) => (row[idx] ?? '').replace(/\|/g, '\\|').trim());
      const header = padRow(el.rows[0]);
      const sep = Array.from({ length: colCount }, () => '---');
      const body = el.rows.slice(1).map(padRow);
      parts.push(
        [
          `| ${header.join(' | ')} |`,
          `| ${sep.join(' | ')} |`,
          ...body.map((r) => `| ${r.join(' | ')} |`),
        ].join('\n'),
      );
    }
  }
  return parts.join('\n\n').trim();
}

export default function DocumentStudioTool({ tool }: { tool: ToolDefinition }) {
  const [title, setTitle] = useState('Untitled document');
  const [markdown, setMarkdown] = useState('');
  const [pageSize, setPageSize] = useState<'A4' | 'Letter'>('A4');
  const [fontFamily, setFontFamily] = useState<'Arial' | 'Georgia' | 'Times New Roman'>('Arial');
  const [fontSize, setFontSize] = useState('11');
  const [template, setTemplate] = useState<TemplateId>('blank');
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { showToast } = useToast();

  useEffect(() => {
    const handoff = consumeToolHandoff(tool.slug);
    if (!handoff) return;
    let active = true;
    const lower = handoff.file.name.toLowerCase();
    if (lower.endsWith('.docx')) {
      void readFileAsArrayBuffer(handoff.file)
        .then((buf) => parseDocxBuffer(buf, handoff.file.name))
        .then((parsed) => {
          if (!active) return;
          setTitle(handoff.file.name.replace(/\.docx$/i, ''));
          setMarkdown(parsedDocxToMarkdown(parsed));
        })
        .catch(() => {});
    } else {
      void readFileAsText(handoff.file).then((text) => {
        if (!active) return;
        setTitle(handoff.file.name.replace(/\.(md|markdown|txt)$/i, '') || 'Imported document');
        setMarkdown(text);
      });
    }
    return () => {
      active = false;
    };
  }, [tool.slug]);

  const rendered = useMemo(() => renderSafeMarkdown(markdown), [markdown]);
  const plainText = useMemo(
    () => markdown
      .replace(/!\[.*?\]\(.*?\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[*_`>#|~-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
    [markdown],
  );
  const wordCount = plainText ? plainText.split(/\s+/).length : 0;
  const pageEstimate = Math.max(1, Math.ceil(wordCount / (pageSize === 'A4' ? 500 : 550)));
  const readability = useMemo(() => analyzeReadabilityAndKeywords(plainText), [plainText]);

  const applyTemplate = (id: TemplateId) => {
    const selected = TEMPLATES[id];
    setTemplate(id);
    setTitle(selected.title);
    setMarkdown(selected.body);
  };

  const exportMarkdown = () => {
    const name = sanitizeFilename(title, 'document');
    downloadBlob(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }), `${name}.md`);
    showToast({ title: 'Markdown exported', description: 'Your editable .md file was downloaded.', variant: 'success' });
  };

  const exportText = () => {
    const text = plainText.replace(/\s+([.,;:!?])/g, '$1');
    const name = sanitizeFilename(title, 'document');
    downloadBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), `${name}.txt`);
    showToast({ title: 'Text exported', description: 'Your plain-text document was downloaded.', variant: 'success' });
  };

  const exportHtml = () => {
    const safeTitle = title.trim() || 'TuttoTools Document';
    const html = buildStandaloneHtmlDocument(safeTitle, rendered.safeHtml).replace(
      '</head>',
      `<style>@page{size:${pageSize};margin:22mm}body{font-family:${fontFamily},sans-serif;font-size:${fontSize}pt;line-height:1.65;color:#172033}h1,h2,h3{break-after:avoid}table{break-inside:avoid}pre{white-space:pre-wrap}</style></head>`,
    );
    const name = sanitizeFilename(safeTitle, 'document');
    downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), `${name}.html`);
    showToast({ title: 'HTML exported', description: 'A standalone, sanitized HTML document was downloaded.', variant: 'success' });
  };

  const exportDirectPdf = async () => {
    if (!markdown.trim() && !title.trim()) return;
    setExportingPdf(true);
    try {
      const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
      const pdfDoc = await PDFDocument.create();
      const useSerif = fontFamily !== 'Arial';
      const regularFont = await pdfDoc.embedFont(
        useSerif ? StandardFonts.TimesRoman : StandardFonts.Helvetica,
      );
      const boldFont = await pdfDoc.embedFont(
        useSerif ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold,
      );

      const dims: [number, number] = pageSize === 'A4' ? [595.28, 841.89] : [612, 792];
      const marginX = 56;
      const marginY = 58;
      const maxWidth = dims[0] - marginX * 2;
      const baseSize = Math.max(9, Math.min(16, Number(fontSize) || 11));

      let page = pdfDoc.addPage(dims);
      let y = dims[1] - marginY;

      const ensureSpace = (needed: number) => {
        if (y - needed < marginY) {
          page = pdfDoc.addPage(dims);
          y = dims[1] - marginY;
        }
      };

      const drawWrappedText = async (text: string, size: number, bold: boolean, extraGap = 4) => {
        const font = bold ? boldFont : regularFont;
        const lineHeight = size * 1.45;
        if (!text.trim()) {
          y -= size * 0.8;
          return;
        }

        if (!isWinAnsiEncodable(text)) {
          const unicodeLines = wrapTextByCanvas(text, maxWidth, size, bold, fontFamily);
          let renderedAll = unicodeLines.length > 0;
          for (const lineText of unicodeLines) {
            const png = await renderUnicodeTextToPng(lineText, {
              fontSizePt: size,
              colorHex: '#172133',
              fontWeight: bold ? 'bold' : 'normal',
              fontFamily: `"${fontFamily}", "Noto Sans", "Segoe UI", system-ui, sans-serif`,
              paddingPt: 1,
            });
            if (!png) {
              renderedAll = false;
              break;
            }
            const embedded = await pdfDoc.embedPng(png.pngBytes);
            const scale = Math.min(1, maxWidth / png.widthPt);
            const drawW = png.widthPt * scale;
            const drawH = png.heightPt * scale;
            ensureSpace(Math.max(lineHeight, drawH));
            page.drawImage(embedded, {
              x: marginX,
              y: y - Math.max(0, drawH - size * 0.85),
              width: drawW,
              height: drawH,
            });
            y -= Math.max(lineHeight, drawH + 1);
          }
          if (renderedAll) {
            y -= extraGap;
            return;
          }
        }

        const safe = isWinAnsiEncodable(text) ? text : toWinAnsiFallback(text);
        const words = safe.split(/\s+/).filter(Boolean);
        if (words.length === 0) {
          y -= size * 0.8;
          return;
        }
        let line = '';
        for (const word of words) {
          const candidate = line ? `${line} ${word}` : word;
          if (font.widthOfTextAtSize(candidate, size) > maxWidth && line) {
            ensureSpace(lineHeight);
            page.drawText(line, { x: marginX, y, size, font, color: rgb(0.09, 0.13, 0.2) });
            y -= lineHeight;
            line = word;
          } else {
            line = candidate;
          }
        }
        if (line) {
          ensureSpace(lineHeight);
          page.drawText(line, { x: marginX, y, size, font, color: rgb(0.09, 0.13, 0.2) });
          y -= lineHeight;
        }
        y -= extraGap;
      };

      // Document Title
      const safeTitle = title.trim() || 'Untitled document';
      await drawWrappedText(safeTitle, Math.min(22, baseSize + 8), true, 8);
      page.drawLine({
        start: { x: marginX, y: y + 4 },
        end: { x: dims[0] - marginX, y: y + 4 },
        thickness: 0.75,
        color: rgb(0.8, 0.84, 0.9),
      });
      y -= 10;

      for (const rawLine of markdown.replace(/\r\n?/g, '\n').split('\n')) {
        const trimmed = rawLine.trim();
        if (!trimmed) {
          y -= baseSize * 0.6;
          continue;
        }
        const cleanedInline = trimmed
          .replace(/!\[.*?\]\(.*?\)/g, '')
          .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
          .replace(/\*\*(.*?)\*\*/g, '$1')
          .replace(/__(.*?)__/g, '$1')
          .replace(/`([^`]+)`/g, '$1');

        if (cleanedInline.startsWith('### ')) {
          await drawWrappedText(cleanedInline.slice(4), baseSize + 2, true, 4);
        } else if (cleanedInline.startsWith('## ')) {
          await drawWrappedText(cleanedInline.slice(3), baseSize + 4, true, 5);
        } else if (cleanedInline.startsWith('# ')) {
          await drawWrappedText(cleanedInline.slice(2), baseSize + 6, true, 6);
        } else if (/^[-*+]\s+/.test(cleanedInline)) {
          await drawWrappedText(`- ${cleanedInline.replace(/^[-*+]\s+/, '')}`, baseSize, false, 2);
        } else if (/^\|.*\|$/.test(cleanedInline)) {
          if (/^\|[\s-:|]+\|$/.test(cleanedInline)) continue;
          const cells = cleanedInline
            .split('|')
            .map((c) => c.trim())
            .filter(Boolean)
            .join('  |  ');
          await drawWrappedText(cells, Math.max(9, baseSize - 1), false, 2);
        } else {
          await drawWrappedText(cleanedInline, baseSize, false, 4);
        }
      }

      // Page footers
      const pages = pdfDoc.getPages();
      pages.forEach((p, idx) => {
        const footer = `Page ${idx + 1} of ${pages.length}`;
        p.drawText(footer, {
          x: dims[0] - marginX - regularFont.widthOfTextAtSize(footer, 9),
          y: 28,
          size: 9,
          font: regularFont,
          color: rgb(0.45, 0.5, 0.58),
        });
      });

      const bytes = await pdfDoc.save();
      const name = sanitizeFilename(safeTitle, 'document');
      downloadBlob(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }), `${name}.pdf`);
      showToast({
        title: 'PDF downloaded',
        description: `Generated ${pages.length}-page ${pageSize} PDF directly in your browser.`,
        variant: 'success',
      });
    } catch {
      showToast({
        title: 'PDF export failed',
        description: 'Could not generate the PDF. Try Print / Save PDF or Export HTML.',
        variant: 'error',
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const exportDocx = async () => {
    if (!markdown.trim() && !title.trim()) return;
    setExportingDocx(true);
    try {
      const safeTitle = title.trim() || 'Untitled document';
      const blocks = markdownToDocxBlocks(safeTitle, markdown);
      const blob = await buildDocxBlob({
        title: safeTitle,
        author: 'TuttoTools Document Studio',
        theme: 'slate',
        blocks,
      });
      const name = sanitizeFilename(safeTitle, 'document');
      downloadBlob(blob, `${name}.docx`);
      showToast({
        title: 'Word (.docx) exported',
        description: `Saved ${name}.docx locally in your browser.`,
        variant: 'success',
      });
    } catch {
      showToast({
        title: 'DOCX export failed',
        description: 'Could not generate the Word file. Try exporting HTML or PDF instead.',
        variant: 'error',
      });
    } finally {
      setExportingDocx(false);
    }
  };

  const printDocument = () => {
    const safeTitle = title.trim() || 'TuttoTools Document';
    const html = buildStandaloneHtmlDocument(safeTitle, rendered.safeHtml).replace(
      '</head>',
      `<style>@page{size:${pageSize};margin:22mm}body{font-family:${fontFamily},sans-serif;font-size:${fontSize}pt;line-height:1.65;color:#172033}h1,h2,h3{break-after:avoid}table{border-collapse:collapse;width:100%;break-inside:avoid}th,td{border:1px solid #cbd5e1;padding:6px 10px;text-align:left}pre{white-space:pre-wrap}</style></head>`,
    );

    const existing = document.getElementById('toolora-doc-print-frame');
    if (existing) existing.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'toolora-doc-print-frame';
    iframe.title = 'Document print preview';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';

    let cleanedUp = false;
    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      iframe.remove();
    };

    iframe.onload = () => {
      try {
        const win = iframe.contentWindow;
        if (!win) {
          cleanup();
          showToast({
            title: 'Print unavailable',
            description: 'Use Download PDF directly to save your document.',
            variant: 'error',
          });
          return;
        }
        win.addEventListener('afterprint', cleanup, { once: true });
        win.focus();
        win.print();
        window.setTimeout(cleanup, 15000);
      } catch {
        cleanup();
        showToast({
          title: 'Print dialog unavailable',
          description: 'Use Download PDF directly to export your document.',
          variant: 'error',
        });
      }
    };

    iframe.srcdoc = html;
    document.body.appendChild(iframe);
  };

  const importFile = async (file?: File) => {
    if (!file) return;
    const extension = file.name.split('.').pop()?.toLowerCase();
    const maxBytes = extension === 'docx' ? 10 * 1024 * 1024 : 5 * 1024 * 1024;
    if (file.size > maxBytes) {
      showToast({
        title: 'File too large',
        description: `Import ${extension === 'docx' ? '.docx files up to 10 MB' : 'text files up to 5 MB'}.`,
        variant: 'error',
      });
      return;
    }
    try {
      let nextMarkdown = '';
      if (extension === 'docx') {
        const buffer = await file.arrayBuffer();
        const parsed = await parseDocxBuffer(buffer, file.name);
        nextMarkdown = parsedDocxToMarkdown(parsed);
      } else if (extension === 'html' || extension === 'htm') {
        const source = await file.text();
        const safeHtml = (await import('dompurify')).default.sanitize(source, { USE_PROFILES: { html: true } });
        const parsed = new DOMParser().parseFromString(safeHtml, 'text/html');
        nextMarkdown = (parsed.body.innerText || parsed.body.textContent || '').trim();
      } else if (extension === 'txt') {
        const source = await file.text();
        nextMarkdown = source.replace(/\r\n?/g, '\n').split('\n').map((line) => line.trim() ? line : '').join('\n');
      } else if (extension === 'md' || extension === 'markdown') {
        nextMarkdown = await file.text();
      } else {
        showToast({
          title: 'Unsupported file',
          description: 'Import a .docx, .txt, .md, .markdown, .html, or .htm file.',
          variant: 'error',
        });
        return;
      }
      setTitle(file.name.replace(/\.[^.]+$/, '') || 'Imported document');
      setMarkdown(nextMarkdown);
      setTemplate('blank');
      showToast({
        title: 'Document imported',
        description: `Loaded ${file.name} locally in your browser.`,
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Import failed',
        description: err instanceof Error ? err.message : 'This file could not be read.',
        variant: 'error',
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
            <span className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> Document content stays in this browser. No account or upload.</span>
            <span>
              {wordCount.toLocaleString()} words · {rendered.characterCount.toLocaleString()} characters · about {pageEstimate} page(s)
              {wordCount > 0 ? ` · Readability: ${readability.readingLevelLabel}` : ''}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <button type="button" onClick={() => fileInputRef.current?.click()} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"><FileUp className="h-4 w-4" /> Import file</button>
            <input ref={fileInputRef} type="file" accept=".docx,.txt,.md,.markdown,.html,.htm,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown,text/html" className="hidden" aria-label="Import a document file" onChange={(event) => void importFile(event.target.files?.[0])} />
            <select aria-label="Document template" value={template} onChange={(event) => applyTemplate(event.target.value as TemplateId)} className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100">
              {Object.entries(TEMPLATES).map(([id, item]) => <option key={id} value={id}>{item.label}</option>)}
            </select>
            <span className="hidden h-6 w-px bg-slate-200 sm:block dark:bg-slate-700" />
            <select aria-label="Page size" value={pageSize} onChange={(event) => setPageSize(event.target.value as 'A4' | 'Letter')} className="min-h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"><option value="A4">A4 page</option><option value="Letter">US Letter</option></select>
            <select aria-label="Document font" value={fontFamily} onChange={(event) => setFontFamily(event.target.value as typeof fontFamily)} className="min-h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"><option>Arial</option><option>Georgia</option><option>Times New Roman</option></select>
            <select aria-label="Font size" value={fontSize} onChange={(event) => setFontSize(event.target.value)} className="min-h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"><option value="10">10 pt</option><option value="11">11 pt</option><option value="12">12 pt</option><option value="14">14 pt</option></select>
            <div className="ml-auto flex flex-wrap gap-2">
              <button type="button" onClick={exportMarkdown} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"><Download className="h-3.5 w-3.5" /> .MD</button>
              <button type="button" onClick={exportText} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"><Download className="h-3.5 w-3.5" /> .TXT</button>
              <button type="button" onClick={exportHtml} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"><Download className="h-3.5 w-3.5" /> .HTML</button>
              <button type="button" onClick={() => void exportDocx()} disabled={(!markdown.trim() && !title.trim()) || exportingDocx} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-3 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:bg-blue-950/70"><Download className="h-3.5 w-3.5" /> {exportingDocx ? 'Building DOCX…' : '.DOCX'}</button>
              <button type="button" onClick={() => void exportDirectPdf()} disabled={!markdown.trim() || exportingPdf} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"><FileDown className="h-3.5 w-3.5" /> {exportingPdf ? 'Building PDF…' : 'Download PDF'}</button>
              <button type="button" onClick={printDocument} disabled={!markdown.trim()} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"><Printer className="h-3.5 w-3.5" /> Print / Save PDF</button>
            </div>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Document title</span>
            <input aria-label="Document title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} className="min-h-11 w-full rounded-xl border border-zinc-300 bg-white px-3 text-sm font-semibold text-zinc-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
          </label>

          <div className="grid gap-4 xl:grid-cols-2">
            <section className="min-w-0 space-y-2">
              <div className="flex items-center justify-between"><h3 className="text-sm font-semibold text-slate-900 dark:text-white">Editor</h3><span className="text-[11px] text-slate-500">Markdown supported</span></div>
              <textarea aria-label="Document content" value={markdown} onChange={(event) => { setMarkdown(event.target.value); setTemplate('blank'); }} spellCheck className="min-h-[560px] w-full resize-y rounded-xl border border-zinc-300 bg-white p-4 font-mono text-sm leading-6 text-zinc-800 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" placeholder="Start writing your document… Use # for headings, **bold**, lists, links, and tables." />
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500"><span>Changes update the preview automatically.</span><button type="button" onClick={() => { setTitle('Untitled document'); setMarkdown(''); setTemplate('blank'); }} className="inline-flex items-center gap-1 hover:text-rose-600"><RotateCcw className="h-3 w-3" /> Clear document</button></div>
            </section>
            <section className="min-w-0 space-y-2">
              <div className="flex items-center justify-between"><h3 className="text-sm font-semibold text-slate-900 dark:text-white">Live document preview</h3><span className="text-[11px] text-slate-500">{pageSize} · {fontSize} pt</span></div>
              <article className="min-h-[560px] overflow-hidden rounded-xl border border-slate-200 bg-white p-6 text-slate-900 shadow-sm dark:border-slate-700 dark:bg-white sm:p-10" style={{ fontFamily, fontSize: `${fontSize}pt`, lineHeight: 1.65 }}>
                <h2 className="mb-6 border-b border-slate-200 pb-3 text-2xl font-bold">{title || 'Untitled document'}</h2>
                {rendered.safeHtml ? <div className="document-studio-preview max-w-none" dangerouslySetInnerHTML={{ __html: rendered.safeHtml }} /> : <div className="flex min-h-[380px] flex-col items-center justify-center text-center text-slate-400"><FileText className="mb-3 h-10 w-10" /><p className="text-sm">Your document preview will appear here.</p></div>}
              </article>
            </section>
          </div>

          <p className="text-xs leading-5 text-slate-500">Import supports Microsoft Word (.docx up to 10 MB) as well as plain text, Markdown, and HTML files up to 5 MB. Export supports .DOCX, Markdown, plain text, sanitized HTML, direct browser-generated PDF, and print dialog output.</p>
        </div>
      }
    />
  );
}
