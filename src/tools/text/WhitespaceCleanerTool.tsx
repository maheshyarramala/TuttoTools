import { useEffect, useMemo, useState } from 'react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { TextActionToolbar } from '../../components/text/TextToolShared';
import { readFileAsText } from '../../services/fileService';
import {
  cleanWhitespace,
  type WhitespaceCleanerOptions,
} from '../../services/text/textProcessingService';
import { consumeToolHandoff } from '../../services/toolHandoffService';
import type { ToolDefinition } from '../../types/tool';

const SAMPLE_MESSY = `   First   line    with   extra   spaces   


   Second\t\tline  after  multiple blank lines   
Third line with trailing spaces    `;

export default function WhitespaceCleanerTool({ tool }: { tool: ToolDefinition }) {
  const [input, setInput] = useState(SAMPLE_MESSY);
  const [opts, setOpts] = useState<WhitespaceCleanerOptions>({
    removeLeadingLineSpaces: true,
    removeTrailingLineSpaces: true,
    collapseMultipleSpaces: true,
    removeExtraBlankLines: true,
    trimDocument: true,
    lineEnding: 'lf',
    tabMode: 'single-space',
  });

  useEffect(() => {
    const handoff = consumeToolHandoff(tool.slug);
    if (!handoff) return;
    let active = true;
    void readFileAsText(handoff.file).then((content) => {
      if (active) setInput(content);
    });
    return () => {
      active = false;
    };
  }, [tool.slug]);

  const output = useMemo(() => cleanWhitespace(input, opts), [input, opts]);

  return (
    <ToolWorkspace tool={tool} hideResetButton>
      <div className="space-y-4">
        <TextActionToolbar
          onLoadExample={() => setInput(SAMPLE_MESSY)}
          onUploadText={setInput}
          onClear={() => setInput('')}
          onCopy={() => output}
          copyDisabled={!output}
          onDownload={() => output}
          downloadDisabled={!output}
          downloadFileName="cleaned-text.txt"
        />

        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-xs dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap gap-4">
            {(
              [
                ['removeLeadingLineSpaces', 'Remove leading line spaces'],
                ['removeTrailingLineSpaces', 'Remove trailing line spaces'],
                ['collapseMultipleSpaces', 'Collapse multiple spaces'],
                ['removeExtraBlankLines', 'Remove extra blank lines'],
                ['trimDocument', 'Trim start & end of text'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={opts[key]}
                  onChange={(e) => setOpts({ ...opts, [key]: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                {label}
              </label>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4 border-t border-slate-100 pt-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <label htmlFor="ws-tabs" className="font-semibold text-slate-600 dark:text-slate-400">
                Tabs:
              </label>
              <select
                id="ws-tabs"
                value={opts.tabMode}
                onChange={(e) =>
                  setOpts({ ...opts, tabMode: e.target.value as WhitespaceCleanerOptions['tabMode'] })
                }
                className="min-h-[32px] rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="single-space">Convert to single space</option>
                <option value="two-spaces">Convert to 2 spaces</option>
                <option value="remove">Remove tabs</option>
                <option value="preserve">Preserve tabs</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="ws-eol" className="font-semibold text-slate-600 dark:text-slate-400">
                Line Endings:
              </label>
              <select
                id="ws-eol"
                value={opts.lineEnding}
                onChange={(e) =>
                  setOpts({
                    ...opts,
                    lineEnding: e.target.value as WhitespaceCleanerOptions['lineEnding'],
                  })
                }
                className="min-h-[32px] rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="lf">Unix / macOS (LF)</option>
                <option value="crlf">Windows (CRLF)</option>
                <option value="preserve">Preserve original</option>
              </select>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div>
            <label htmlFor="ws-input" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">
              Original Text
            </label>
            <textarea
              id="ws-input"
              rows={10}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white p-3.5 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="ws-output" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">
              Cleaned Output
            </label>
            <textarea
              id="ws-output"
              data-testid="ws-cleaned-output"
              readOnly
              rows={10}
              value={output}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
}
