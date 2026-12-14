import { ArrowLeft, Clock } from 'lucide-react';
import { Suspense, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CATEGORY_MAP } from '../categories/categories';
import { FileUploader, ToolWorkspace } from '../components/engine';
import { SeoHead } from '../components/seo/SeoHead';
import { ToolCardSkeleton } from '../components/ui/ToolCardSkeleton';
import { ToolErrorBoundary } from '../components/ui/ToolErrorBoundary';
import { useProcessingLifecycle } from '../hooks/useProcessingLifecycle';
import { useRecentTools } from '../hooks/useRecentTools';
import { useToast } from '../hooks/useToast';
import {
  getToolBySlug,
  getToolEngineSpec,
  isToolExecutable,
  TOTAL_TOOLS_COUNT,
} from '../registry/toolRegistry';
import { formatFileSize } from '../services/fileService';
import {
  buildBreadcrumbListSchema,
  buildFaqPageSchema,
  buildSoftwareApplicationSchema,
  resolveSiteOrigin,
} from '../services/seo/structuredData';
import type { ToolEngineSpec } from '../types/engine';
import type { ToolDefinition } from '../types/tool';
import { NotFoundPage } from './NotFoundPage';

function EngineBackedToolRunner({
  tool,
  spec,
}: {
  tool: ToolDefinition;
  spec: ToolEngineSpec;
}) {
  const { showToast } = useToast();
  const isMultiple = spec.inputMode === 'multiple-files';

  const lifecycle = useProcessingLifecycle({
    validation: spec.validation,
    multiple: isMultiple,
    defaultConfig: spec.defaultConfig,
    processor: spec.processor,
    onComplete: (outputs) => {
      showToast({
        title: `${tool.name} completed`,
        description: `Generated ${outputs.length} ${outputs.length === 1 ? 'output' : 'outputs'} locally.`,
        variant: 'success',
      });
    },
  });

  return (
    <ToolWorkspace
      tool={tool}
      status={lifecycle.status}
      progress={lifecycle.progress}
      error={lifecycle.error}
      outputs={lifecycle.outputs}
      primaryActionLabel={`Run ${tool.name}`}
      primaryActionDisabled={
        lifecycle.status !== 'ready' && lifecycle.status !== 'completed'
      }
      supportsCancel={spec.supportsCancel}
      supportsZipDownload={spec.supportsZipDownload}
      onPrimaryAction={() => void lifecycle.startProcessing()}
      onCancel={lifecycle.cancelProcessing}
      onRetry={lifecycle.retryProcessing}
      onReset={lifecycle.resetWorkspace}
      onRemoveOutput={lifecycle.removeOutput}
      inputPanel={
        <FileUploader
          files={lifecycle.files}
          onFilesSelected={lifecycle.addFiles}
          onRemoveFile={lifecycle.removeFile}
          onClearAll={lifecycle.clearFiles}
          onReorderFiles={isMultiple ? lifecycle.reorderFiles : undefined}
          validationRules={spec.validation}
          validationErrors={lifecycle.validationErrors}
          validationWarnings={lifecycle.validationWarnings}
          multiple={isMultiple}
          disabled={lifecycle.status === 'processing'}
          isValidating={lifecycle.status === 'validating'}
        />
      }
    />
  );
}

export function ToolDetailPage() {
  const { toolSlug } = useParams<{ toolSlug: string }>();
  const tool = toolSlug ? getToolBySlug(toolSlug) : undefined;
  const { addRecentTool } = useRecentTools();

  useEffect(() => {
    if (tool && tool.status === 'available') {
      addRecentTool(tool.id);
    }
  }, [tool, addRecentTool]);

  if (!tool) {
    return <NotFoundPage />;
  }

  const category = CATEGORY_MAP[tool.category];
  const engineSpec = getToolEngineSpec(tool);
  const executable = isToolExecutable(tool);
  const ToolComponent = tool.component;

  const formatsSummary = engineSpec.validation?.allowedExtensions?.length
    ? engineSpec.validation.allowedExtensions
        .map((ext) => ext.replace(/^\./, '').toUpperCase())
        .join(', ')
    : null;
  const maxSizeSummary = engineSpec.validation?.maxFileSizeBytes
    ? formatFileSize(engineSpec.validation.maxFileSizeBytes)
    : null;

  const origin = resolveSiteOrigin();

  return (
    <>
      <SeoHead
        title={tool.seo.title}
        description={tool.seo.description}
        canonicalPath={`/tools/${tool.slug}`}
        structuredData={[
          buildSoftwareApplicationSchema(origin, tool, category),
          buildBreadcrumbListSchema(origin, [
            { label: 'Home', to: '/' },
            { label: 'All Tools', to: '/tools' },
            { label: category.name, to: category.route },
            { label: tool.name, to: `/tools/${tool.slug}` },
          ]),
          buildFaqPageSchema(tool.faqs),
        ]}
      />

      {executable && ToolComponent ? (
        <ToolErrorBoundary toolName={tool.name} resetKey={tool.slug}>
          <Suspense
            fallback={
              <div
                role="status"
                aria-live="polite"
                aria-label={`Loading ${tool.name} workspace`}
                className="mx-auto max-w-6xl space-y-4 px-4 py-10 sm:px-6 lg:px-8"
              >
                <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
                  Loading {tool.name}…
                </p>
                <ToolCardSkeleton />
              </div>
            }
          >
            <ToolComponent key={tool.slug} tool={tool} />
          </Suspense>
        </ToolErrorBoundary>
      ) : executable && engineSpec.processor ? (
        <ToolErrorBoundary toolName={tool.name} resetKey={tool.slug}>
          <EngineBackedToolRunner tool={tool} spec={engineSpec} />
        </ToolErrorBoundary>
      ) : (
        <ToolWorkspace
          tool={tool}
          workspaceOverride={
            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-7 sm:p-10 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="mx-auto max-w-2xl text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-400">
                  <Clock className="h-6 w-6" aria-hidden="true" />
                </div>
                <h2 className="font-display mt-4 text-xl font-bold text-slate-950 dark:text-white">
                  Coming Soon — Scheduled for Phase {tool.phase}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {tool.name} is connected to TuttoTools&apos;s Tool Engine and scheduled for
                  genuine, tested browser-based implementation in Phase {tool.phase}. TuttoTools
                  never shows fake processing buttons or simulated results before a utility is built
                  and verified.
                </p>

                {(formatsSummary || maxSizeSummary) && (
                  <p className="mt-4 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    Planned engine spec:
                    {formatsSummary ? ` ${formatsSummary}` : ''}
                    {formatsSummary && maxSizeSummary ? ' · ' : ''}
                    {maxSizeSummary ? `Max ${maxSizeSummary} per file` : ''}
                    {engineSpec.usesWorker ? ' · Background Web Worker' : ' · Local Browser Engine'}
                  </p>
                )}

                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <Link
                    to={category.route}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Back to {category.name}
                  </Link>
                  <Link
                    to="/tools"
                    className="inline-flex min-h-[40px] items-center rounded-lg border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    Browse All {TOTAL_TOOLS_COUNT} Tools
                  </Link>
                </div>
              </div>
            </div>
          }
        />
      )}
    </>
  );
}
