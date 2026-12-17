import type { ToolEngineSpec } from '../types/engine';
import type { ToolCategoryId, ToolDefinition } from '../types/tool';

const MB = 1024 * 1024;

/**
 * Default browser-safe engine contracts by category.
 * Individual tools in Phases 3–9 override these directly on their ToolDefinition.engine
 * when they require specialized formats, file limits, config options, or processors.
 */
export const CATEGORY_DEFAULT_ENGINE_SPECS: Record<ToolCategoryId, ToolEngineSpec> = {
  pdf: {
    inputMode: 'multiple-files',
    outputMode: 'file',
    validation: {
      allowedExtensions: ['.pdf'],
      allowedMimeTypes: ['application/pdf'],
      maxFileSizeBytes: 50 * MB,
      maxTotalSizeBytes: 150 * MB,
      maxFiles: 25,
      verifySignature: true,
    },
    supportsZipDownload: true,
    supportsCancel: true,
    usesWorker: true,
  },
  image: {
    inputMode: 'multiple-files',
    outputMode: 'multiple-files',
    validation: {
      allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp'],
      allowedMimeTypes: [
        'image/png',
        'image/jpeg',
        'image/webp',
        'image/gif',
        'image/bmp',
      ],
      maxFileSizeBytes: 25 * MB,
      maxTotalSizeBytes: 100 * MB,
      maxFiles: 20,
      verifySignature: true,
    },
    supportsZipDownload: true,
    supportsCancel: true,
    usesWorker: true,
  },
  developer: {
    inputMode: 'text',
    outputMode: 'text',
    supportsZipDownload: false,
    supportsCancel: false,
    usesWorker: false,
  },
  data: {
    inputMode: 'single-file',
    outputMode: 'file',
    validation: {
      allowedExtensions: ['.csv', '.tsv', '.json', '.xlsx', '.xls'],
      allowedMimeTypes: [
        'text/csv',
        'text/plain',
        'application/json',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.ms-excel',
      ],
      maxFileSizeBytes: 25 * MB,
      maxFiles: 1,
      verifySignature: true,
    },
    supportsZipDownload: false,
    supportsCancel: true,
    usesWorker: true,
  },
  business: {
    inputMode: 'form',
    outputMode: 'file',
    supportsZipDownload: false,
    supportsCancel: false,
    usesWorker: false,
  },
  calculators: {
    inputMode: 'form',
    outputMode: 'preview',
    supportsZipDownload: false,
    supportsCancel: false,
    usesWorker: false,
  },
  text: {
    inputMode: 'text',
    outputMode: 'text',
    supportsZipDownload: false,
    supportsCancel: false,
    usesWorker: false,
  },
  design: {
    inputMode: 'form',
    outputMode: 'preview',
    supportsZipDownload: false,
    supportsCancel: false,
    usesWorker: false,
  },
  qr: {
    inputMode: 'form',
    outputMode: 'file',
    supportsZipDownload: false,
    supportsCancel: false,
    usesWorker: false,
  },
  media: {
    inputMode: 'single-file',
    outputMode: 'file',
    validation: {
      allowedExtensions: ['.mp3', '.wav', '.ogg', '.m4a', '.mp4', '.webm', '.mov'],
      allowedMimeTypes: ['audio/*', 'video/*'],
      maxFileSizeBytes: 100 * MB,
      maxFiles: 1,
      verifySignature: true,
    },
    supportsZipDownload: false,
    supportsCancel: true,
    usesWorker: true,
  },
  social: {
    inputMode: 'single-file',
    outputMode: 'file',
    validation: {
      allowedExtensions: ['.mp4', '.webm', '.mov', '.m4v', '.ogg'],
      allowedMimeTypes: ['video/*'],
      maxFileSizeBytes: 100 * MB,
      maxFiles: 1,
      verifySignature: true,
    },
    supportsZipDownload: true,
    supportsCancel: true,
    usesWorker: false,
  },
  security: {
    inputMode: 'text',
    outputMode: 'text',
    supportsZipDownload: false,
    supportsCancel: false,
    usesWorker: false,
  },
  productivity: {
    inputMode: 'form',
    outputMode: 'preview',
    supportsZipDownload: false,
    supportsCancel: false,
    usesWorker: false,
  },
  education: {
    inputMode: 'form',
    outputMode: 'preview',
    supportsZipDownload: false,
    supportsCancel: false,
    usesWorker: false,
  },
};

/**
 * Tool-specific overrides where a single tool differs from its category default.
 */
const TOOL_ENGINE_OVERRIDES: Partial<Record<string, Partial<ToolEngineSpec>>> = {
  'pdf-merger': {
    inputMode: 'multiple-files',
    validation: {
      allowedExtensions: ['.pdf'],
      allowedMimeTypes: ['application/pdf'],
      minFiles: 2,
      maxFiles: 30,
      maxFileSizeBytes: 50 * MB,
      maxTotalSizeBytes: 150 * MB,
      verifySignature: true,
    },
  },
  'pdf-splitter': {
    inputMode: 'single-file',
    outputMode: 'multiple-files',
    validation: {
      allowedExtensions: ['.pdf'],
      allowedMimeTypes: ['application/pdf'],
      maxFiles: 1,
      maxFileSizeBytes: 50 * MB,
      verifySignature: true,
    },
    supportsZipDownload: true,
  },
  'base64-to-image': {
    inputMode: 'text',
    outputMode: 'file',
    validation: undefined,
  },
  'qr-code-scanner': {
    inputMode: 'single-file',
    outputMode: 'text',
    validation: {
      allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp'],
      allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
      maxFiles: 1,
      maxFileSizeBytes: 15 * MB,
      verifySignature: true,
    },
  },
  'file-signature-inspector': {
    inputMode: 'single-file',
    outputMode: 'text',
    validation: {
      maxFiles: 1,
      verifySignature: false,
    },
  },
  'file-checksum-calculator': {
    inputMode: 'single-file',
    outputMode: 'text',
    validation: {
      maxFiles: 1,
      maxFileSizeBytes: 150 * MB,
      verifySignature: false,
    },
  },
};

export function resolveToolEngineSpec(tool: ToolDefinition): ToolEngineSpec {
  const categoryDefault = CATEGORY_DEFAULT_ENGINE_SPECS[tool.category];
  const slugOverride = TOOL_ENGINE_OVERRIDES[tool.slug];
  return {
    ...categoryDefault,
    ...slugOverride,
    ...tool.engine,
    validation:
      tool.engine?.validation !== undefined
        ? tool.engine.validation
        : slugOverride && 'validation' in slugOverride
          ? slugOverride.validation
          : categoryDefault.validation,
  };
}
