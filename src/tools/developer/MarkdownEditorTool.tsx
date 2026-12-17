import { Check, Copy, Download, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { DevCodeEditor } from '../../components/developer/DevCodePanel';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { useToast } from '../../hooks/useToast';
import {
  buildStandaloneHtmlDocument,
  renderSafeMarkdown,
  SAMPLE_MARKDOWN,
} from '../../services/developer/markdownService';
import { downloadBlob, readFileAsText } from '../../services/fileService';
import { consumeToolHandoff } from '../../services/toolHandoffService';
import type { ToolDefinition } from '../../types/tool';

export default function MarkdownEditorTool({ tool }: { tool: ToolDefinition }) {
  const [markdown, setMarkdown] = useState(SAMPLE_MARKDOWN);
  const [copiedTarget, setCopiedTarget] = useState<'md' | 'html' | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    const handoff = consumeToolHandoff(tool.slug);
    if (!handoff) return;
    let active = true;
    void readFileAsText(handoff.file).then((content) => {
      if (active) setMarkdown(content);
    });
    return () => {
      active = false;
    };
  }, [tool.slug]);

  const rendered = useMemo(() => renderSafeMarkdown(markdown), [markdown]);

  const handleCopy = async (content: string, target: 'md' | 'html', label: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedTarget(target);
      showToast({ title: 'Copied', description: `${label} copied to clipboard.`, variant: 'success' });
      window.setTimeout(() => setCopiedTarget(null), 1500);
    } catch {
      showToast({
        title: 'Clipboard unavailable',
        description: 'Copy the text directly from the editor.',
        variant: 'error',
      });
    }
  };

  const handleDownloadMarkdown = () => {
    const fileName = downloadBlob(
      new Blob([markdown], { type: 'text/markdown;charset=utf-8' }),
      'document.md',
    );
    showToast({ title: 'Markdown exported', description: `Saved ${fileName}.`, variant: 'success' });
  };

  const handleDownloadHtml = () => {
    const fullDoc = buildStandaloneHtmlDocument('TuttoTools Markdown Export', rendered.safeHtml);
    const fileName = downloadBlob(
      new Blob([fullDoc], { type: 'text/html;charset=utf-8' }),
      'document.html',
    );
    showToast({
      title: 'Sanitized HTML exported',
      description: `Saved ${fileName}.`,
      variant: 'success',
    });
  };

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 tabular-nums dark:text-slate-300">
              <ShieldCheck
                className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <span>DOMPurify XSS Sanitization Active</span>
              <span aria-hidden="true">·</span>
              <span>{rendered.wordCount.toLocaleString()} words</span>
              <span aria-hidden="true">·</span>
              <span>{rendered.lineCount.toLocaleString()} lines</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!markdown}
                onClick={() => handleCopy(markdown, 'md', 'Markdown')}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                {copiedTarget === 'md' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Copy Markdown
              </button>
              <button
                type="button"
                disabled={!rendered.safeHtml}
                onClick={() => handleCopy(rendered.safeHtml, 'html', 'Sanitized HTML')}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                {copiedTarget === 'html' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Copy HTML
              </button>
              <button
                type="button"
                disabled={!markdown}
                onClick={handleDownloadMarkdown}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export .md
              </button>
              <button
                type="button"
                disabled={!rendered.safeHtml}
                onClick={handleDownloadHtml}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 dark:bg-indigo-600"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export .html
              </button>
            </div>
          </div>

          {/* Split-Screen Editor & Sanitized Preview */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <DevCodeEditor
              label="Markdown Editor"
              value={markdown}
              onChange={setMarkdown}
              rows={20}
              acceptFileTypes=".md,.markdown,.txt,text/markdown,text/plain"
              placeholder="Write CommonMark or GitHub-Flavored Markdown..."
              onLoadExample={() => setMarkdown(SAMPLE_MARKDOWN)}
            />

            <div className="flex flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70">
              <div className="border-b border-slate-200 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:text-slate-300">
                Sanitized Live Preview
              </div>
              <article
                aria-label="Sanitized Markdown preview"
                className="min-h-[380px] flex-1 overflow-auto p-5 text-sm leading-relaxed text-slate-800 dark:text-slate-200 [&_a]:text-indigo-700 [&_a]:underline dark:[&_a]:text-indigo-400 [&_blockquote]:my-3 [&_blockquote]:border-l-4 [&_blockquote]:border-indigo-400 [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:text-slate-600 dark:[&_blockquote]:text-slate-400 [&_code]:rounded [&_code]:bg-slate-100 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs dark:[&_code]:bg-slate-800 [&_h1]:mb-3 [&_h1]:text-2xl [&_h1]:font-extrabold [&_h1]:text-slate-950 dark:[&_h1]:text-white [&_h2]:mb-2 [&_h2]:mt-5 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-slate-950 dark:[&_h2]:text-white [&_h3]:mb-2 [&_h3]:mt-4 [&_h3]:text-base [&_h3]:font-bold [&_h3]:text-slate-900 dark:[&_h3]:text-slate-100 [&_li]:my-1 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-2.5 [&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-slate-900 [&_pre]:p-3.5 [&_pre]:text-slate-100 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_table]:my-4 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-slate-200 [&_td]:px-3 [&_td]:py-1.5 dark:[&_td]:border-slate-700 [&_th]:border [&_th]:border-slate-200 [&_th]:bg-slate-50 [&_th]:px-3 [&_th]:py-1.5 [&_th]:font-semibold dark:[&_th]:border-slate-700 dark:[&_th]:bg-slate-800 [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6"
                dangerouslySetInnerHTML={{ __html: rendered.safeHtml }}
              />
            </div>
          </div>
        </div>
      }
    />
  );
}
