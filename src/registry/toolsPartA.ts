import { lazy } from 'react';
import type { ToolDefinition } from '../types/tool';

const ACTIVE_LOCAL_PRIVACY_NOTE =
  'Runs 100% locally in your browser. Your PDF documents stay on your device and are never uploaded to any external server.';

const ACTIVE_IMAGE_PRIVACY_NOTE =
  'Runs 100% locally in your browser. Your images stay on your device and are never uploaded to any external server.';

const ACTIVE_DEVELOPER_PRIVACY_NOTE =
  'Runs 100% locally in your browser. Your code, JSON, tokens, hashes, and text stay strictly in memory on your device and are never uploaded or saved to localStorage.';

const ACTIVE_DATA_PRIVACY_NOTE =
  'Runs 100% locally in your browser. Your CSV, JSON, and Excel files are parsed in memory on your device and are never uploaded or saved to localStorage.';

const ACTIVE_BUSINESS_PRIVACY_NOTE =
  'Runs 100% locally in your browser. Your business documents, client details, logos, and receipts stay strictly in browser memory and are never uploaded to any server.';

const ACTIVE_CALCULATOR_PRIVACY_NOTE =
  'Runs 100% locally in your browser. Your financial figures and dates never leave your device.';

const PdfMergerTool = lazy(() => import('../tools/pdf/PdfMergerTool'));
const PdfSplitterTool = lazy(() => import('../tools/pdf/PdfSplitterTool'));
const PdfCompressorTool = lazy(() => import('../tools/pdf/PdfCompressorTool'));
const PdfRotatorTool = lazy(() => import('../tools/pdf/PdfRotatorTool'));
const PdfPageReorderTool = lazy(() => import('../tools/pdf/PdfPageReorderTool'));
const ExtractPdfPagesTool = lazy(() => import('../tools/pdf/ExtractPdfPagesTool'));
const AddPageNumbersTool = lazy(() => import('../tools/pdf/AddPageNumbersTool'));
const PdfWatermarkTool = lazy(() => import('../tools/pdf/PdfWatermarkTool'));
const PdfSignerTool = lazy(() => import('../tools/pdf/PdfSignerTool'));
const PdfToImageTool = lazy(() => import('../tools/pdf/PdfToImageTool'));
const PdfProtectUnlockTool = lazy(() => import('../tools/pdf/PdfProtectUnlockTool'));
const PdfViewerMetadataTool = lazy(() => import('../tools/pdf/PdfViewerMetadataTool'));

const ImageCompressorTool = lazy(() => import('../tools/image/ImageCompressorTool'));
const ImageResizerTool = lazy(() => import('../tools/image/ImageResizerTool'));
const ImageCropperTool = lazy(() => import('../tools/image/ImageCropperTool'));
const ImageConverterTool = lazy(() => import('../tools/image/ImageConverterTool'));
const ImageRotatorTool = lazy(() => import('../tools/image/ImageRotatorTool'));
const ImageWatermarkTool = lazy(() => import('../tools/image/ImageWatermarkTool'));
const ImageFiltersTool = lazy(() => import('../tools/image/ImageFiltersTool'));
const ColorExtractorTool = lazy(() => import('../tools/image/ColorExtractorTool'));
const BackgroundRemovalTool = lazy(() => import('../tools/image/BackgroundRemovalTool'));
const ImageMetadataViewerTool = lazy(() => import('../tools/image/ImageMetadataViewerTool'));
const ImageToBase64Tool = lazy(() => import('../tools/image/ImageToBase64Tool'));
const Base64ToImageTool = lazy(() => import('../tools/image/Base64ToImageTool'));

const JsonFormatterTool = lazy(() => import('../tools/developer/JsonFormatterTool'));
const XmlFormatterTool = lazy(() => import('../tools/developer/XmlFormatterTool'));
const HtmlFormatterTool = lazy(() => import('../tools/developer/HtmlFormatterTool'));
const CssFormatterTool = lazy(() => import('../tools/developer/CssFormatterTool'));
const JavaScriptFormatterTool = lazy(() => import('../tools/developer/JavaScriptFormatterTool'));
const SqlFormatterTool = lazy(() => import('../tools/developer/SqlFormatterTool'));
const RegexTesterTool = lazy(() => import('../tools/developer/RegexTesterTool'));
const UuidGeneratorTool = lazy(() => import('../tools/developer/UuidGeneratorTool'));
const HashGeneratorTool = lazy(() => import('../tools/developer/HashGeneratorTool'));
const UrlEncoderDecoderTool = lazy(() => import('../tools/developer/UrlEncoderDecoderTool'));
const JwtDecoderTool = lazy(() => import('../tools/developer/JwtDecoderTool'));
const TimestampConverterTool = lazy(() => import('../tools/developer/TimestampConverterTool'));
const YamlFormatterTool = lazy(() => import('../tools/developer/YamlFormatterTool'));
const MarkdownEditorTool = lazy(() => import('../tools/developer/MarkdownEditorTool'));
const TextDiffCheckerTool = lazy(() => import('../tools/developer/TextDiffCheckerTool'));

const CsvViewerEditorTool = lazy(() => import('../tools/data/CsvViewerEditorTool'));
const CsvToJsonTool = lazy(() => import('../tools/data/CsvToJsonTool'));
const JsonToCsvTool = lazy(() => import('../tools/data/JsonToCsvTool'));
const ExcelViewerTool = lazy(() => import('../tools/data/ExcelViewerTool'));
const ExcelToCsvTool = lazy(() => import('../tools/data/ExcelToCsvTool'));
const CsvMergerTool = lazy(() => import('../tools/data/CsvMergerTool'));
const CsvColumnExtractorTool = lazy(() => import('../tools/data/CsvColumnExtractorTool'));
const DataValidatorTool = lazy(() => import('../tools/data/DataValidatorTool'));

const InvoiceGeneratorTool = lazy(() => import('../tools/business/InvoiceGeneratorTool'));
const QuotationGeneratorTool = lazy(() => import('../tools/business/QuotationGeneratorTool'));
const ReceiptGeneratorTool = lazy(() => import('../tools/business/ReceiptGeneratorTool'));
const PurchaseOrderGeneratorTool = lazy(() => import('../tools/business/PurchaseOrderGeneratorTool'));
const BusinessCardMakerTool = lazy(() => import('../tools/business/BusinessCardMakerTool'));
const PayslipGeneratorTool = lazy(() => import('../tools/business/PayslipGeneratorTool'));
const ExpenseReportGeneratorTool = lazy(() => import('../tools/business/ExpenseReportGeneratorTool'));
const ProfitLossStatementTool = lazy(() => import('../tools/business/ProfitLossStatementTool'));

const PercentageCalculatorTool = lazy(() => import('../tools/calculators/PercentageCalculatorTool'));
const DiscountCalculatorTool = lazy(() => import('../tools/calculators/DiscountCalculatorTool'));
const GstCalculatorTool = lazy(() => import('../tools/calculators/GstCalculatorTool'));
const ProfitMarginCalculatorTool = lazy(() => import('../tools/calculators/ProfitMarginCalculatorTool'));
const ProfitLossCalculatorTool = lazy(() => import('../tools/calculators/ProfitLossCalculatorTool'));
const LoanEmiCalculatorTool = lazy(() => import('../tools/calculators/LoanEmiCalculatorTool'));
const CompoundInterestCalculatorTool = lazy(() => import('../tools/calculators/CompoundInterestCalculatorTool'));
const SimpleInterestCalculatorTool = lazy(() => import('../tools/calculators/SimpleInterestCalculatorTool'));
const AgeCalculatorTool = lazy(() => import('../tools/calculators/AgeCalculatorTool'));
const DateDifferenceCalculatorTool = lazy(() => import('../tools/calculators/DateDifferenceCalculatorTool'));

export const TOOLS_PART_A: ToolDefinition[] = [
  // =========================================================================
  // CATEGORY 1: PDF TOOLS (12) — Phase 3 (Available)
  // =========================================================================
  {
    id: 'pdf-merger',
    number: 1,
    name: 'PDF Merger',
    slug: 'pdf-merger',
    category: 'pdf',
    shortDescription: 'Combine multiple PDF documents into one ordered file.',
    description:
      'Combine two or more PDF files into a single document directly in your browser. Reorder documents before merging and download the unified PDF without uploading sensitive files.',
    keywords: ['merge pdf', 'combine pdf', 'join pdf', 'pdf combiner', 'documents'],
    iconName: 'FileStack',
    status: 'available',
    phase: 3,
    popular: true,
    processingMode: 'browser-local',
    component: PdfMergerTool,
    seo: {
      title: 'PDF Merger — Combine PDF Files Online Free | TuttoTools',
      description: 'Merge multiple PDF documents into a single file directly in your browser with TuttoTools. Free, private, and no registration required.',
    },
    instructions: [
      'Select or drag and drop two or more PDF files into the workspace.',
      'Drag files or use the arrow buttons to arrange them in your preferred output order.',
      'Click Merge PDFs to combine all pages locally in your browser.',
      'Preview the merged output and download your unified PDF file.',
    ],
    faqs: [
      {
        question: 'Will my PDF files be uploaded to a server?',
        answer: 'No. PDF merging runs completely inside your browser using pdf-lib so your documents never leave your device.',
      },
      {
        question: 'Are my original PDF files altered?',
        answer: 'Never. TuttoTools reads your selected files in memory and generates a brand-new merged PDF for download.',
      },
    ],
    privacyNote: ACTIVE_LOCAL_PRIVACY_NOTE,
  },
  {
    id: 'pdf-splitter',
    number: 2,
    name: 'PDF Splitter',
    slug: 'pdf-splitter',
    category: 'pdf',
    shortDescription: 'Split a PDF by page ranges or into individual pages.',
    description:
      'Divide a large PDF document into separate files by custom page ranges, selected thumbnails, or individual pages packaged into a convenient ZIP archive.',
    keywords: ['split pdf', 'separate pdf pages', 'cut pdf', 'pdf divider'],
    iconName: 'Scissors',
    status: 'available',
    phase: 3,
    popular: true,
    processingMode: 'browser-local',
    component: PdfSplitterTool,
    seo: {
      title: 'PDF Splitter — Split PDF Pages Online Free | TuttoTools',
      description: 'Split PDF files by page ranges or into individual pages locally in your browser with TuttoTools.',
    },
    instructions: [
      'Upload a PDF file from your device.',
      'Choose custom page ranges (e.g. 1-3, 4-6), click specific page thumbnails, or split every page.',
      'Run the local split process and download individual files or all parts as a ZIP archive.',
    ],
    faqs: [
      {
        question: 'Can I split specific page ranges like 1-3 and 5-8?',
        answer: 'Yes. Custom range syntax outputs each comma-separated range as its own standalone PDF file.',
      },
    ],
    privacyNote: ACTIVE_LOCAL_PRIVACY_NOTE,
  },
  {
    id: 'pdf-compressor',
    number: 3,
    name: 'PDF Compressor',
    slug: 'pdf-compressor',
    category: 'pdf',
    shortDescription: 'Optimize PDF structure losslessly and compare actual file size.',
    description:
      'Rebuild PDF structure, drop orphaned objects, pack compressed object streams, and optionally strip optional metadata locally without silently degrading text or vector quality.',
    keywords: ['compress pdf', 'reduce pdf size', 'shrink pdf', 'optimize pdf'],
    iconName: 'Minimize2',
    status: 'available',
    phase: 3,
    popular: true,
    processingMode: 'browser-local',
    component: PdfCompressorTool,
    seo: {
      title: 'PDF Compressor — Optimize PDF File Size Free | TuttoTools',
      description: 'Losslessly optimize PDF document structure in your browser without uploading files to external servers.',
    },
    instructions: [
      'Choose a PDF document from your device.',
      'Select Standard Structural Rebuild or Rebuild + Strip Metadata.',
      'Compare actual original vs. output file size and download the optimized PDF.',
    ],
    faqs: [
      {
        question: 'Why do some PDFs shrink only slightly or not at all?',
        answer: 'Browser-local lossless optimization removes unused objects and packs object streams without silently rasterizing crisp text into blurry images. Already-compressed PDFs or files dominated by compressed photos may show modest or zero savings.',
      },
    ],
    privacyNote: ACTIVE_LOCAL_PRIVACY_NOTE,
    limitationsNote:
      'Performs lossless structural rebuilding and object-stream packing in your browser. It does not destructively rasterize pages, so already-compressed PDFs may not shrink further.',
  },
  {
    id: 'pdf-rotator',
    number: 4,
    name: 'PDF Rotator',
    slug: 'pdf-rotator',
    category: 'pdf',
    shortDescription: 'Rotate individual or all PDF pages by 90°, 180°, or 270°.',
    description:
      'Fix sideways or upside-down scans by rotating specific pages, selected pages, or an entire PDF document permanently while preserving original content and dimensions.',
    keywords: ['rotate pdf', 'turn pdf pages', 'fix upside down pdf'],
    iconName: 'RotateCw',
    status: 'available',
    phase: 3,
    processingMode: 'browser-local',
    component: PdfRotatorTool,
    seo: {
      title: 'PDF Rotator — Rotate PDF Pages Online Free | TuttoTools',
      description: 'Rotate single or all pages in a PDF document permanently inside your browser.',
    },
    instructions: [
      'Open a PDF file in the workspace to preview its pages.',
      'Rotate individual thumbnails or select pages and apply 90°, 180°, or 270° rotation.',
      'Export and download the permanently rotated PDF.',
    ],
    faqs: [
      {
        question: 'Does rotating a PDF reduce visual quality?',
        answer: 'No. Rotation updates page orientation metadata losslessly without re-rasterizing text or graphics.',
      },
    ],
    privacyNote: ACTIVE_LOCAL_PRIVACY_NOTE,
  },
  {
    id: 'pdf-page-reorder',
    number: 5,
    name: 'PDF Page Reorder',
    slug: 'pdf-page-reorder',
    category: 'pdf',
    shortDescription: 'Drag and drop PDF pages into a new sequence, rotate, or delete pages.',
    description:
      'Preview every page thumbnail of your PDF, rearrange pages via drag-and-drop or arrow controls, rotate or delete unwanted pages with undo support, and export a clean updated file.',
    keywords: ['reorder pdf', 'rearrange pdf pages', 'organize pdf', 'delete pdf pages'],
    iconName: 'ArrowUpDown',
    status: 'available',
    phase: 3,
    processingMode: 'browser-local',
    component: PdfPageReorderTool,
    seo: {
      title: 'PDF Page Reorder — Rearrange PDF Pages Free | TuttoTools',
      description: 'Visually rearrange, rotate, or delete PDF pages in your browser with drag-and-drop simplicity.',
    },
    instructions: [
      'Load your PDF to generate local page thumbnails.',
      'Drag thumbnails or use move, rotate, delete, and undo controls.',
      'Export the reordered PDF document.',
    ],
    faqs: [
      {
        question: 'Can I undo an accidental page deletion or move?',
        answer: 'Yes. Every reorder, rotation, and deletion is tracked in an undo stack so you can revert changes before exporting.',
      },
    ],
    privacyNote: ACTIVE_LOCAL_PRIVACY_NOTE,
  },
  {
    id: 'extract-pdf-pages',
    number: 6,
    name: 'Extract PDF Pages',
    slug: 'extract-pdf-pages',
    category: 'pdf',
    shortDescription: 'Pull selected pages out of a PDF into a new document.',
    description:
      'Pick exact pages visually or enter ranges like 1, 3, 5-8 to export only those pages as a clean, standalone PDF file.',
    keywords: ['extract pdf pages', 'save selected pdf pages', 'export pdf pages'],
    iconName: 'FileOutput',
    status: 'available',
    phase: 3,
    processingMode: 'browser-local',
    component: ExtractPdfPagesTool,
    seo: {
      title: 'Extract PDF Pages — Export Selected Pages Free | TuttoTools',
      description: 'Extract specific pages from any PDF into a new file locally in your browser.',
    },
    instructions: [
      'Select your source PDF document.',
      'Enter page numbers/ranges (such as 1, 3, 5-8) or click page thumbnails visually.',
      'Download a new PDF containing only the selected pages.',
    ],
    faqs: [
      {
        question: 'Does extraction preserve selectable text and vector graphics?',
        answer: 'Yes. Pages are copied structurally so vector text, fonts, and layout stay intact.',
      },
    ],
    privacyNote: ACTIVE_LOCAL_PRIVACY_NOTE,
  },
  {
    id: 'add-pdf-page-numbers',
    number: 7,
    name: 'Add Page Numbers',
    slug: 'add-pdf-page-numbers',
    category: 'pdf',
    shortDescription: 'Stamp clean customizable page numbers onto PDF pages.',
    description:
      'Add configurable page numbers with custom position, font size, color, margins, starting number, skip pages, and format (such as "Page 1 of 10") across your PDF document.',
    keywords: ['pdf page numbers', 'number pdf pages', 'paginate pdf'],
    iconName: 'Hash',
    status: 'available',
    phase: 3,
    processingMode: 'browser-local',
    component: AddPageNumbersTool,
    seo: {
      title: 'Add Page Numbers to PDF Online Free | TuttoTools',
      description: 'Insert custom formatted page numbers into PDF headers or footers directly in your browser.',
    },
    instructions: [
      'Select the PDF you want to paginate.',
      'Choose position, number format, font size, color, margin, starting number, and optional skipped pages.',
      'Apply numbering, inspect the preview, and download the updated PDF.',
    ],
    faqs: [
      {
        question: 'Can I skip numbering the cover page?',
        answer: 'Yes. Enter "1" (or any comma-separated list/range) in the Skip Pages field to omit cover or divider pages.',
      },
    ],
    privacyNote: ACTIVE_LOCAL_PRIVACY_NOTE,
  },
  {
    id: 'pdf-watermark',
    number: 8,
    name: 'PDF Watermark',
    slug: 'pdf-watermark',
    category: 'pdf',
    shortDescription: 'Apply custom text watermarks with opacity, angle, and tiling.',
    description:
      'Overlay semi-transparent text watermarks with configurable font size, color, opacity, rotation angle, tiled or corner/center placement, and page targeting.',
    keywords: ['watermark pdf', 'stamp pdf', 'confidential pdf', 'brand pdf'],
    iconName: 'Stamp',
    status: 'available',
    phase: 3,
    processingMode: 'browser-local',
    component: PdfWatermarkTool,
    seo: {
      title: 'PDF Watermark — Add Text Watermarks Free | TuttoTools',
      description: 'Stamp customizable text watermarks onto PDF files securely inside your browser.',
    },
    instructions: [
      'Choose a PDF file to watermark.',
      'Enter watermark text and adjust placement, font size, color, opacity, rotation, and target pages.',
      'Apply the watermark, preview the output, and download.',
    ],
    faqs: [
      {
        question: 'Can I watermark only selected pages instead of the whole file?',
        answer: 'Yes. Switch Target Pages to Selected Pages and enter a range like "1, 3-5".',
      },
    ],
    privacyNote: ACTIVE_LOCAL_PRIVACY_NOTE,
  },
  {
    id: 'pdf-signer',
    number: 9,
    name: 'PDF Signer',
    slug: 'pdf-signer',
    category: 'pdf',
    shortDescription: 'Draw, type, or upload a visual signature and place it on a PDF.',
    description:
      'Place a drawn, typed, or uploaded visual electronic signature onto any page of a PDF document, position and resize it visually, and download the signed copy locally.',
    keywords: ['sign pdf', 'pdf signature', 'esign pdf', 'draw signature'],
    iconName: 'PenTool',
    status: 'available',
    phase: 3,
    processingMode: 'browser-local',
    component: PdfSignerTool,
    seo: {
      title: 'PDF Signer — Sign PDF Documents in Your Browser | TuttoTools',
      description: 'Add a drawn, typed, or uploaded visual signature to PDF documents privately in your browser.',
    },
    instructions: [
      'Open the PDF document you need to sign and select the target page.',
      'Draw with mouse or touch, type your name, or upload a PNG/JPEG signature image.',
      'Click on the page preview or use sliders to position and resize your signature, then export.',
    ],
    faqs: [
      {
        question: 'Is this a cryptographic digital certificate signature?',
        answer: 'No. This tool creates a visual electronic signature embedded on the PDF page. It does not issue certificate-authority (PKI) cryptographic digital signatures.',
      },
    ],
    privacyNote: ACTIVE_LOCAL_PRIVACY_NOTE,
    limitationsNote:
      'Creates a visual electronic signature embedded onto the PDF page locally. It does not automatically create a legally certified PKI/CA cryptographic digital signature.',
  },
  {
    id: 'pdf-to-image',
    number: 10,
    name: 'PDF to Image',
    slug: 'pdf-to-image',
    category: 'pdf',
    shortDescription: 'Render PDF pages as crisp PNG or JPEG images.',
    description:
      'Convert individual pages, custom ranges, or an entire PDF into PNG or JPEG images using browser-local PDF.js rendering with quality controls, image previews, and ZIP export.',
    keywords: ['pdf to png', 'pdf to jpg', 'pdf to image', 'convert pdf to picture'],
    iconName: 'FileImage',
    status: 'available',
    phase: 3,
    popular: true,
    processingMode: 'browser-local',
    component: PdfToImageTool,
    seo: {
      title: 'PDF to Image — Convert PDF Pages to PNG or JPG Free | TuttoTools',
      description: 'Render PDF pages as PNG or JPEG images locally in your browser with selectable DPI resolution.',
    },
    instructions: [
      'Select a PDF document to render.',
      'Choose PNG or JPEG format, JPEG quality, resolution scale, and page range.',
      'Preview rendered images and download individual files or all images as a ZIP archive.',
    ],
    faqs: [
      {
        question: 'Can I choose the image quality and resolution?',
        answer: 'Yes. Select 1x (72 DPI), 1.5x (108 DPI), or 2x (144 DPI) rendering scale and adjust JPEG quality.',
      },
    ],
    privacyNote: ACTIVE_LOCAL_PRIVACY_NOTE,
  },
  {
    id: 'pdf-protect-unlock',
    number: 11,
    name: 'PDF Protection & Unlocking',
    slug: 'pdf-protect-unlock',
    category: 'pdf',
    shortDescription: 'Password-protect PDFs or unlock supported encrypted files with your password.',
    description:
      'Apply browser-local Standard RC4-128 password protection with permission controls, or verify your password to losslessly unlock supported RC4-40/RC4-128 PDF documents.',
    keywords: ['protect pdf', 'password pdf', 'unlock pdf', 'decrypt pdf'],
    iconName: 'Lock',
    status: 'available',
    phase: 3,
    processingMode: 'browser-local',
    component: PdfProtectUnlockTool,
    seo: {
      title: 'PDF Protection & Unlocking for Supported Files | TuttoTools',
      description: 'Protect or unlock supported PDF files locally in your browser with transparent encryption disclosures.',
    },
    instructions: [
      'Choose Protect PDF or Unlock PDF mode and select a local PDF file.',
      'In Protect mode, enter a document password and choose viewer permissions.',
      'In Unlock mode, enter the valid user or owner password to generate a clean decrypted copy.',
    ],
    faqs: [
      {
        question: 'Can this tool crack or bypass unknown PDF passwords?',
        answer: 'No. TuttoTools never attempts password cracking. Unlocking strictly validates your supplied password and supports Standard RC4-40 and RC4-128 PDFs (AES-128/AES-256 files are clearly reported as unsupported).',
      },
    ],
    privacyNote: ACTIVE_LOCAL_PRIVACY_NOTE,
    limitationsNote:
      'Applies Standard RC4-128 (V=2, R=3) encryption locally and losslessly unlocks supported RC4-40/RC4-128 PDFs only when you provide the valid password. Cannot crack unknown passwords or decrypt AES-128/AES-256/DRM PDFs.',
  },
  {
    id: 'pdf-viewer-metadata',
    number: 12,
    name: 'PDF Viewer and Metadata',
    slug: 'pdf-viewer-metadata',
    category: 'pdf',
    shortDescription: 'View PDF pages with zoom & text search, and inspect full metadata.',
    description:
      'Open and browse PDF documents locally with page navigation, zoom, fit-to-width/page, thumbnails, and in-document text search alongside complete document metadata and page dimensions.',
    keywords: ['pdf viewer', 'pdf metadata', 'inspect pdf', 'pdf info'],
    iconName: 'FileSearch',
    status: 'available',
    phase: 3,
    processingMode: 'browser-local',
    component: PdfViewerMetadataTool,
    seo: {
      title: 'PDF Viewer & Metadata Inspector Online Free | TuttoTools',
      description: 'View PDF files, search document text, and inspect PDF metadata properties directly in your browser.',
    },
    instructions: [
      'Open any local PDF file (encrypted PDFs prompt for your authorized password).',
      'Navigate pages, adjust zoom or fit modes, toggle thumbnails, and search document text.',
      'Switch to Metadata & Dimensions to inspect document properties and per-page sizes.',
    ],
    faqs: [
      {
        question: 'What metadata fields are displayed?',
        answer: 'Title, author, subject, keywords, creator, producer, creation/modification dates, encryption status, page count, and per-page dimensions in points, inches, and millimeters.',
      },
    ],
    privacyNote: ACTIVE_LOCAL_PRIVACY_NOTE,
  },

  // =========================================================================
  // CATEGORY 2: IMAGE TOOLS (12) — Phase 4 (Available)
  // =========================================================================
  {
    id: 'image-compressor',
    number: 13,
    name: 'Image Compressor',
    slug: 'image-compressor',
    category: 'image',
    shortDescription: 'Shrink JPEG, PNG, WebP, and AVIF file sizes with quality control.',
    description:
      'Compress one or multiple images in your browser with adjustable quality sliders, transparent alpha preservation, side-by-side comparison, and honest size-change metrics.',
    keywords: ['compress image', 'reduce image size', 'jpg compressor', 'png compressor', 'webp'],
    iconName: 'Minimize2',
    status: 'available',
    phase: 4,
    popular: true,
    processingMode: 'browser-local',
    component: ImageCompressorTool,
    seo: {
      title: 'Image Compressor — Reduce Image File Size Free | TuttoTools',
      description: 'Compress JPG, PNG, WebP, and AVIF images locally in your browser with instant visual previews and batch ZIP download.',
    },
    instructions: [
      'Drop one or up to 25 images into the workspace.',
      'Choose your output format and adjust compression quality.',
      'Compare original vs compressed previews and actual file sizes.',
      'Download individual compressed images or all files as a ZIP archive.',
    ],
    faqs: [
      {
        question: 'Will every image always become smaller after compression?',
        answer: 'Not always. Already-compressed images or lossless PNG exports can stay similar or grow at high quality settings. TuttoTools always displays the true byte delta honestly.',
      },
      {
        question: 'Does compression preserve transparency?',
        answer: 'Yes when exporting to PNG, WebP, or AVIF. For JPEG outputs, you can pick a clean background matte color.',
      },
    ],
    privacyNote: ACTIVE_IMAGE_PRIVACY_NOTE,
  },
  {
    id: 'image-resizer',
    number: 14,
    name: 'Image Resizer',
    slug: 'image-resizer',
    category: 'image',
    shortDescription: 'Resize images by exact pixels, percentage, or social presets.',
    description:
      'Scale single or batch images up or down by exact width, height, or percentage with aspect-ratio lock, safe dimension guards, and crisp resampling directly in your browser.',
    keywords: ['resize image', 'scale photo', 'change image dimensions', 'pixel resizer'],
    iconName: 'Maximize2',
    status: 'available',
    phase: 4,
    popular: true,
    processingMode: 'browser-local',
    component: ImageResizerTool,
    seo: {
      title: 'Image Resizer — Resize Photos by Pixels or Percent | TuttoTools',
      description: 'Resize images to exact pixel dimensions, presets, or percentages locally in your browser.',
    },
    instructions: [
      'Upload one or multiple images from your computer or phone.',
      'Choose exact pixel dimensions, a quick preset, or a percentage scale.',
      'Select your preferred output format and click Resize.',
      'Preview and download individual resized images or a ZIP bundle.',
    ],
    faqs: [
      {
        question: 'Can I keep the original aspect ratio locked?',
        answer: 'Yes. Aspect ratio lock is enabled by default and can be toggled off whenever exact non-proportional dimensions are required.',
      },
    ],
    privacyNote: ACTIVE_IMAGE_PRIVACY_NOTE,
  },
  {
    id: 'image-cropper',
    number: 15,
    name: 'Image Cropper',
    slug: 'image-cropper',
    category: 'image',
    shortDescription: 'Crop images freely or with preset aspect ratios like 1:1 and 16:9.',
    description:
      'Interactively frame and crop photos using touch- and mouse-friendly handles, locked aspect ratios (1:1, 4:5, 9:16, 16:9, 4:3, 3:2), or exact pixel coordinates.',
    keywords: ['crop image', 'trim photo', 'aspect ratio crop', 'cut image'],
    iconName: 'Crop',
    status: 'available',
    phase: 4,
    processingMode: 'browser-local',
    component: ImageCropperTool,
    seo: {
      title: 'Image Cropper — Crop Photos Online Free | TuttoTools',
      description: 'Crop images with interactive drag handles, aspect ratio presets, and pixel coordinates locally in your browser.',
    },
    instructions: [
      'Select an image to load into the interactive crop frame.',
      'Choose an aspect ratio preset or drag the frame and corners freely.',
      'Fine-tune exact X, Y, width, and height values if desired.',
      'Click Crop & Export Image to preview and download the cropped result.',
    ],
    faqs: [
      {
        question: 'Can I crop on a phone or touchscreen?',
        answer: 'Yes. The crop frame and corner handles use unified pointer events with touch-friendly hit targets.',
      },
    ],
    privacyNote: ACTIVE_IMAGE_PRIVACY_NOTE,
  },
  {
    id: 'image-converter',
    number: 16,
    name: 'Image Converter',
    slug: 'image-converter',
    category: 'image',
    shortDescription: 'Convert between PNG, JPEG, WebP, AVIF, GIF, BMP, and SVG locally.',
    description:
      'Convert single or batch images between modern browser-supported formats (PNG, JPEG, WebP, and AVIF where supported) with transparency controls and quality settings.',
    keywords: ['convert image', 'png to jpg', 'webp to png', 'jpg to webp', 'avif converter'],
    iconName: 'RefreshCw',
    status: 'available',
    phase: 4,
    popular: true,
    processingMode: 'browser-local',
    component: ImageConverterTool,
    seo: {
      title: 'Image Converter — Convert PNG, JPG, WebP & AVIF Free | TuttoTools',
      description: 'Convert images between PNG, JPEG, WebP, and AVIF formats privately in your browser.',
    },
    instructions: [
      'Select one or up to 25 source image files.',
      'Choose your target output format and quality settings.',
      'If converting transparent images to JPEG, pick a background matte color.',
      'Convert and download individually or as a single ZIP archive.',
    ],
    faqs: [
      {
        question: 'What happens to transparency when converting PNG to JPEG?',
        answer: 'JPEG does not support alpha transparency, so transparent pixels are filled cleanly with your selected background matte color.',
      },
      {
        question: 'Why might AVIF export be disabled in some browsers?',
        answer: 'Canvas AVIF encoding depends on browser support. TuttoTools detects encoder support automatically and clearly indicates unavailable formats.',
      },
    ],
    privacyNote: ACTIVE_IMAGE_PRIVACY_NOTE,
  },
  {
    id: 'image-rotator',
    number: 17,
    name: 'Image Rotator',
    slug: 'image-rotator',
    category: 'image',
    shortDescription: 'Rotate images 90°, 180°, 270° or flip horizontally and vertically.',
    description:
      'Rotate photos in crisp 90-degree increments, mirror horizontally or vertically with live preview, and apply batch transforms across multiple images without uploading.',
    keywords: ['rotate image', 'flip image', 'mirror photo', 'straighten image'],
    iconName: 'RotateCw',
    status: 'available',
    phase: 4,
    processingMode: 'browser-local',
    component: ImageRotatorTool,
    seo: {
      title: 'Image Rotator & Flipper Online Free | TuttoTools',
      description: 'Rotate 90/180/270 degrees or flip images horizontally and vertically directly inside your browser.',
    },
    instructions: [
      'Load one or more images into the workspace.',
      'Use the 90°/180°/270° rotation controls and horizontal/vertical flip buttons.',
      'Verify the live preview and click Apply Rotation & Export.',
      'Download your transformed image or batch ZIP archive.',
    ],
    faqs: [
      {
        question: 'Can I rotate and flip a batch of photos at once?',
        answer: 'Yes. Up to 25 images can be rotated and flipped with the same settings and downloaded together as a ZIP.',
      },
    ],
    privacyNote: ACTIVE_IMAGE_PRIVACY_NOTE,
  },
  {
    id: 'image-watermark',
    number: 18,
    name: 'Image Watermark',
    slug: 'image-watermark',
    category: 'image',
    shortDescription: 'Stamp text or logo watermarks onto images with opacity control.',
    description:
      'Protect and brand images with customizable text or uploaded transparent PNG/SVG logo watermarks, corner or tiled placement, rotation, margin, and live preview.',
    keywords: ['watermark image', 'add logo to photo', 'photo copyright stamp'],
    iconName: 'Stamp',
    status: 'available',
    phase: 4,
    processingMode: 'browser-local',
    component: ImageWatermarkTool,
    seo: {
      title: 'Image Watermark — Add Text or Logo to Photos Free | TuttoTools',
      description: 'Apply text or logo image watermarks to photos privately in your browser.',
    },
    instructions: [
      'Upload one or multiple base images.',
      'Choose Text or Logo Image watermark mode and customize styling.',
      'Adjust position (center, corners, or tiled grid), opacity, rotation, and margins.',
      'Inspect the live preview and export your watermarked images.',
    ],
    faqs: [
      {
        question: 'Can I tile a watermark across the entire image?',
        answer: 'Yes. Select the Tiled Grid position to repeat your text or logo evenly across the full image.',
      },
    ],
    privacyNote: ACTIVE_IMAGE_PRIVACY_NOTE,
  },
  {
    id: 'image-filters',
    number: 19,
    name: 'Image Filters',
    slug: 'image-filters',
    category: 'image',
    shortDescription: 'Adjust brightness, contrast, saturation, tone, blur, and sharpen.',
    description:
      'Fine-tune photos non-destructively with real-time pixel sliders for brightness, contrast, saturation, warm/cool tone, grayscale, sepia, invert, blur, and sharpen.',
    keywords: ['image filters', 'photo editor', 'brightness contrast', 'grayscale image'],
    iconName: 'Sliders',
    status: 'available',
    phase: 4,
    processingMode: 'browser-local',
    component: ImageFiltersTool,
    seo: {
      title: 'Image Filters & Photo Adjustments Online Free | TuttoTools',
      description: 'Apply brightness, contrast, saturation, grayscale, sepia, blur, sharpen, and tone adjustments in your browser.',
    },
    instructions: [
      'Load an image into the non-destructive canvas preview.',
      'Use quick presets or fine-tune any of the 9 pixel adjustment sliders.',
      'Toggle Compare Original anytime or click Reset Filters to start over.',
      'Click Export Filtered Image to download the full-resolution result.',
    ],
    faqs: [
      {
        question: 'Does editing modify my original image file?',
        answer: 'No. All slider adjustments are non-destructive and applied to a fresh exported copy only when you export.',
      },
    ],
    privacyNote: ACTIVE_IMAGE_PRIVACY_NOTE,
  },
  {
    id: 'color-extractor',
    number: 20,
    name: 'Color Extractor',
    slug: 'color-extractor',
    category: 'image',
    shortDescription: 'Extract dominant color palettes and HEX/RGB/HSL values from images.',
    description:
      'Analyze any uploaded image locally using K-Means++ pixel clustering to extract 4 to 12 dominant colors with copyable HEX, RGB, and HSL codes plus CSS/JSON palette export.',
    keywords: ['extract colors from image', 'image color palette', 'eyedropper image'],
    iconName: 'Pipette',
    status: 'available',
    phase: 4,
    processingMode: 'browser-local',
    component: ColorExtractorTool,
    seo: {
      title: 'Image Color Extractor — Palette from Photo Free | TuttoTools',
      description: 'Extract dominant color palettes and copy HEX, RGB, HSL, CSS, or JSON codes from any image in your browser.',
    },
    instructions: [
      'Upload an image to analyze locally.',
      'Choose how many dominant swatches (4 to 12) you want to extract.',
      'Copy individual HEX, RGB, or HSL color values with one click.',
      'Copy or download the full palette as CSS custom properties or JSON.',
    ],
    faqs: [
      {
        question: 'How are dominant colors selected?',
        answer: 'TuttoTools runs deterministic K-Means++ color clustering over opaque sampled pixels directly in your browser.',
      },
    ],
    privacyNote: ACTIVE_IMAGE_PRIVACY_NOTE,
  },
  {
    id: 'background-removal',
    number: 21,
    name: 'Background Removal',
    slug: 'background-removal',
    category: 'image',
    shortDescription: 'Remove photo backgrounds locally using open-source browser ONNX AI.',
    description:
      'Remove image backgrounds directly inside your browser using an open-source ONNX neural segmentation model via WebAssembly. Preview on a transparency grid and download as PNG with zero server uploads.',
    keywords: ['remove background', 'transparent png', 'background eraser', 'cutout', 'local ai'],
    iconName: 'Eraser',
    status: 'available',
    phase: 4,
    processingMode: 'browser-local',
    component: BackgroundRemovalTool,
    seo: {
      title: 'Free Browser-Local Background Removal Tool | TuttoTools',
      description: 'Remove image backgrounds locally in your browser with open-source WebAssembly segmentation and transparent PNG export.',
    },
    instructions: [
      'Upload a raster photo (PNG, JPEG, WebP, AVIF, GIF, or BMP).',
      'Choose Balanced & Fast (Quantized) or High Precision (FP16) local model mode.',
      'Click Remove Background Locally and wait while the browser runs WebAssembly inference.',
      'Inspect the transparent PNG cutout over checkerboard or color backdrops and download.',
    ],
    faqs: [
      {
        question: 'Are my photos uploaded to a cloud AI service?',
        answer: 'Never. On your first run, the browser downloads open-source ONNX model weights into local browser cache, and all segmentation runs 100% on your device.',
      },
      {
        question: 'Why does the first run take longer than later runs?',
        answer: 'The first run downloads and caches the open-source neural model locally in your browser. Subsequent photos run immediately from local cache.',
      },
    ],
    privacyNote: ACTIVE_IMAGE_PRIVACY_NOTE,
    limitationsNote:
      'Runs open-source ONNX neural segmentation locally in your browser via WebAssembly (no paid cloud API). First-time execution downloads model weights into browser cache and requires sufficient device memory.',
  },
  {
    id: 'image-metadata-viewer',
    number: 22,
    name: 'Image Metadata Viewer',
    slug: 'image-metadata-viewer',
    category: 'image',
    shortDescription: 'Inspect dimensions, transparency, EXIF camera data, and strip metadata.',
    description:
      'Examine technical image properties—format, resolution, megapixels, aspect ratio, alpha transparency, and genuine EXIF/GPS camera fields—plus export a clean metadata-stripped copy.',
    keywords: ['exif viewer', 'image metadata', 'photo info', 'camera metadata', 'strip exif'],
    iconName: 'Info',
    status: 'available',
    phase: 4,
    processingMode: 'browser-local',
    component: ImageMetadataViewerTool,
    seo: {
      title: 'Image Metadata & EXIF Viewer Online Free | TuttoTools',
      description: 'Inspect image dimensions, format, and real EXIF/GPS metadata locally, or export a metadata-stripped clean copy.',
    },
    instructions: [
      'Choose an image file to inspect locally.',
      'Review measured file properties and any genuine EXIF/GPS metadata present.',
      'Optionally select a clean export format and click Export Metadata-Stripped Copy.',
    ],
    faqs: [
      {
        question: 'Why do some images show no camera EXIF data?',
        answer: 'Screenshots, exported web graphics, and images shared through messaging or social apps usually have EXIF headers removed already. TuttoTools never invents missing metadata.',
      },
    ],
    privacyNote: ACTIVE_IMAGE_PRIVACY_NOTE,
  },
  {
    id: 'image-to-base64',
    number: 23,
    name: 'Image to Base64',
    slug: 'image-to-base64',
    category: 'image',
    shortDescription: 'Encode images into Base64 strings, Data URIs, HTML, and CSS snippets.',
    description:
      'Convert PNG, JPEG, WebP, AVIF, GIF, BMP, or sanitized SVG files into copyable Data URIs, raw Base64, HTML <img> tags, or CSS background snippets, with .txt download for large files.',
    keywords: ['image to base64', 'data uri', 'encode image', 'base64 encoder'],
    iconName: 'Binary',
    status: 'available',
    phase: 4,
    processingMode: 'browser-local',
    component: ImageToBase64Tool,
    seo: {
      title: 'Image to Base64 & Data URI Converter | TuttoTools',
      description: 'Convert images to Base64 strings and HTML/CSS Data URIs locally in your browser.',
    },
    instructions: [
      'Select or drop an image file into the workspace.',
      'Switch between Data URI, Raw Base64, HTML <img>, and CSS Background formats.',
      'Copy the full encoded output with one click or download it as a .txt file.',
    ],
    faqs: [
      {
        question: 'Is Base64 good for large photos?',
        answer: 'Base64 increases payload size by roughly 33%, so it is best for icons and small inline assets. Very large outputs are safely truncated in the preview box while Copy and Download preserve the full string.',
      },
    ],
    privacyNote: ACTIVE_IMAGE_PRIVACY_NOTE,
  },
  {
    id: 'base64-to-image',
    number: 24,
    name: 'Base64 to Image',
    slug: 'base64-to-image',
    category: 'image',
    shortDescription: 'Decode Base64 image strings back into previewable downloadable files.',
    description:
      'Paste a raw Base64 string or full Data URI to validate binary image signatures, sanitize SVGs, preview the decoded image immediately, and download the real image file.',
    keywords: ['base64 to image', 'decode base64 image', 'data uri to png'],
    iconName: 'FileImage',
    status: 'available',
    phase: 4,
    processingMode: 'browser-local',
    component: Base64ToImageTool,
    seo: {
      title: 'Base64 to Image Decoder Online Free | TuttoTools',
      description: 'Validate, preview, and download images decoded from Base64 or Data URI strings locally.',
    },
    instructions: [
      'Paste your raw Base64 string or full data:image/... URI into the input box.',
      'Click Decode Base64 to Image to validate its binary signature.',
      'Inspect the detected format, dimensions, and preview, then download the image file.',
    ],
    faqs: [
      {
        question: 'Does it work with or without the data:image prefix?',
        answer: 'Yes. Both complete Data URIs and raw Base64 payloads are detected automatically using binary file signatures.',
      },
    ],
    privacyNote: ACTIVE_IMAGE_PRIVACY_NOTE,
  },

  // =========================================================================
  // CATEGORY 3: DEVELOPER TOOLS (15) — Phase 5 (Available)
  // =========================================================================
  {
    id: 'json-formatter',
    number: 25,
    name: 'JSON Formatter & Validator',
    slug: 'json-formatter',
    category: 'developer',
    shortDescription: 'Format, minify, sort keys, and validate JSON with exact error positions.',
    description:
      'Beautify JSON payloads with 2-space, 4-space, or tab indentation, minify for production, sort keys alphabetically, and pinpoint syntax errors with line and column numbers right in your browser.',
    keywords: [
      'json formatter',
      'json validator',
      'json beautifier',
      'pretty print json',
      'minify json',
      'validate json',
    ],
    iconName: 'Braces',
    status: 'available',
    phase: 5,
    popular: true,
    processingMode: 'browser-local',
    component: JsonFormatterTool,
    seo: {
      title: 'JSON Formatter & Validator Online Free | TuttoTools',
      description:
        'Format, minify, sort keys, and validate JSON payloads locally in your browser with line and column syntax diagnostics.',
    },
    instructions: [
      'Paste JSON text or upload a local .json file into the editor.',
      'Choose indentation (2 spaces, 4 spaces, or tabs) and optionally enable alphabetical key sorting.',
      'Click Format JSON, Minify, or Validate to inspect structure and syntax errors.',
      'Copy the result or download it as a formatted .json file.',
    ],
    faqs: [
      {
        question: 'Is my JSON payload logged or sent anywhere?',
        answer:
          'Never. Parsing, validation, and formatting happen strictly in memory inside your browser tab.',
      },
      {
        question: 'Does it report exact syntax error locations?',
        answer:
          'Yes. Invalid JSON reports the parser error message along with line and column coordinates whenever available.',
      },
    ],
    privacyNote: ACTIVE_DEVELOPER_PRIVACY_NOTE,
  },
  {
    id: 'xml-formatter',
    number: 26,
    name: 'XML Formatter & Validator',
    slug: 'xml-formatter',
    category: 'developer',
    shortDescription: 'Format, minify, and validate XML documents while preserving namespaces and CDATA.',
    description:
      'Beautify or minify XML feeds, sitemaps, and configuration files while checking well-formedness via DOMParser—preserving XML declarations, attributes, namespaces, and CDATA safely.',
    keywords: ['xml formatter', 'xml validator', 'xml beautifier', 'minify xml', 'pretty xml'],
    iconName: 'Code2',
    status: 'available',
    phase: 5,
    processingMode: 'browser-local',
    component: XmlFormatterTool,
    seo: {
      title: 'XML Formatter & Validator Online Free | TuttoTools',
      description:
        'Format, minify, and validate XML files locally in your browser without executing scripts or external entities.',
    },
    instructions: [
      'Paste XML markup or upload an .xml file.',
      'Choose 2 spaces, 4 spaces, or tab indentation.',
      'Click Format XML, Minify, or Validate to verify well-formedness.',
      'Copy or download the resulting XML document.',
    ],
    faqs: [
      {
        question: 'Does it execute scripts or fetch external DTD entities?',
        answer:
          'No. Validation runs in memory via DOMParser("application/xml"), blocks <!ENTITY> declarations, and never mounts XML into the page DOM.',
      },
    ],
    privacyNote: ACTIVE_DEVELOPER_PRIVACY_NOTE,
  },
  {
    id: 'html-formatter',
    number: 27,
    name: 'HTML Formatter & Minifier',
    slug: 'html-formatter',
    category: 'developer',
    shortDescription: 'Format and minify HTML markup cleanly without executing scripts.',
    description:
      'Re-indent messy HTML with Prettier or minify HTML while preserving <pre>, <code>, <textarea>, <script>, and <style> whitespace—processed strictly as plain text.',
    keywords: ['html formatter', 'html minifier', 'beautify html', 'pretty html', 'indent html'],
    iconName: 'FileCode',
    status: 'available',
    phase: 5,
    processingMode: 'browser-local',
    component: HtmlFormatterTool,
    seo: {
      title: 'HTML Formatter & Minifier Online Free | TuttoTools',
      description:
        'Format and minify HTML code cleanly in your browser as plain text without running embedded scripts.',
    },
    instructions: [
      'Paste HTML markup or upload an .html file.',
      'Choose 2-space or 4-space indentation for formatting.',
      'Click Format HTML or Minify HTML to inspect byte savings.',
      'Copy or download the clean HTML output.',
    ],
    faqs: [
      {
        question: 'Is pasted HTML rendered or executed in the browser?',
        answer:
          'Never. HTML is parsed and transformed strictly as text so embedded <script> tags and event handlers never execute.',
      },
    ],
    privacyNote: ACTIVE_DEVELOPER_PRIVACY_NOTE,
  },
  {
    id: 'css-formatter',
    number: 28,
    name: 'CSS Formatter & Minifier',
    slug: 'css-formatter',
    category: 'developer',
    shortDescription: 'Format or minify CSS stylesheets while preserving selectors and media queries.',
    description:
      'Beautify compressed CSS with Prettier PostCSS or minify valid CSS for lightweight delivery while keeping @media queries, strings, and calc() spacing intact.',
    keywords: ['css formatter', 'css minifier', 'css beautifier', 'minify css', 'pretty css'],
    iconName: 'Palette',
    status: 'available',
    phase: 5,
    processingMode: 'browser-local',
    component: CssFormatterTool,
    seo: {
      title: 'CSS Formatter & Minifier Online Free | TuttoTools',
      description: 'Beautify or minify CSS stylesheets locally inside your browser with syntax checking.',
    },
    instructions: [
      'Paste CSS rules or upload a local .css file.',
      'Select indentation width and click Format CSS or Minify CSS.',
      'Review syntax diagnostics or byte reduction and copy/download the output.',
    ],
    faqs: [
      {
        question: 'Does minification preserve @media queries and calc() expressions?',
        answer:
          'Yes. Quoted strings, calc() operator spacing, and media query keywords are protected during minification.',
      },
    ],
    privacyNote: ACTIVE_DEVELOPER_PRIVACY_NOTE,
  },
  {
    id: 'javascript-formatter',
    number: 29,
    name: 'JavaScript Formatter & Minifier',
    slug: 'javascript-formatter',
    category: 'developer',
    shortDescription: 'Format JavaScript with Prettier or minify with Terser without executing code.',
    description:
      'Format modern ES2022+/ESM JavaScript snippets cleanly with Prettier or minify via Terser AST compression—with syntax error line/column reporting and zero code evaluation.',
    keywords: [
      'js formatter',
      'javascript minifier',
      'javascript beautifier',
      'terser',
      'pretty print js',
    ],
    iconName: 'Terminal',
    status: 'available',
    phase: 5,
    processingMode: 'browser-local',
    component: JavaScriptFormatterTool,
    limitationsNote:
      'Minification removes comments and mangles local variable names to reduce file size, which decreases readability. Always retain your formatted source code for ongoing development.',
    seo: {
      title: 'JavaScript Formatter & Minifier Online Free | TuttoTools',
      description:
        'Format or minify JavaScript snippets locally in your browser using Prettier and Terser without executing user code.',
    },
    instructions: [
      'Paste JavaScript or upload a .js / .mjs file.',
      'Select 2-space or 4-space indentation for formatting.',
      'Click Format JS or Minify JS to transform via AST pipelines.',
      'Copy or download the resulting JavaScript file.',
    ],
    faqs: [
      {
        question: 'Does formatting or minifying execute my JavaScript?',
        answer:
          'Never. TuttoTools never uses eval() or Function() on user input; all transformations are static AST operations.',
      },
    ],
    privacyNote: ACTIVE_DEVELOPER_PRIVACY_NOTE,
  },
  {
    id: 'sql-formatter',
    number: 30,
    name: 'SQL Formatter',
    slug: 'sql-formatter',
    category: 'developer',
    shortDescription: 'Format SQL queries across dialects with keyword casing and indentation controls.',
    description:
      'Turn single-line SELECT, INSERT, UPDATE, DELETE, JOIN, GROUP BY, and ORDER BY queries into clean, structured SQL across Standard SQL, PostgreSQL, MySQL, SQLite, and T-SQL.',
    keywords: ['sql formatter', 'sql beautifier', 'format sql query', 'pretty sql', 'postgresql'],
    iconName: 'Database',
    status: 'available',
    phase: 5,
    processingMode: 'browser-local',
    component: SqlFormatterTool,
    seo: {
      title: 'SQL Formatter — Beautify SQL Queries Online Free | TuttoTools',
      description:
        'Format SQL queries with dialect presets, keyword casing, and clean indentation locally in your browser.',
    },
    instructions: [
      'Paste a SQL query or upload a .sql file.',
      'Choose your SQL dialect, keyword casing (UPPERCASE, lowercase, preserve), and indentation width.',
      'Click Format SQL and copy or download the structured query.',
    ],
    faqs: [
      {
        question: 'Does this tool connect to or execute queries on any database?',
        answer:
          'No. Formatting is strictly text-based and runs offline inside your browser tab.',
      },
    ],
    privacyNote: ACTIVE_DEVELOPER_PRIVACY_NOTE,
  },
  {
    id: 'regex-tester',
    number: 31,
    name: 'Regex Tester',
    slug: 'regex-tester',
    category: 'developer',
    shortDescription: 'Test regular expressions safely with Web Worker timeout protection and capture groups.',
    description:
      'Build and test ECMAScript regular expressions with flag toggles (g, i, m, s, u), highlighted match previews, numbered and named capture group tables, example presets, and Web Worker ReDoS timeout protection.',
    keywords: ['regex tester', 'regular expression', 'regexp debugger', 'match groups', 'redos'],
    iconName: 'Regex',
    status: 'available',
    phase: 5,
    popular: true,
    processingMode: 'browser-local',
    component: RegexTesterTool,
    limitationsNote:
      'To protect browser responsiveness from catastrophic backtracking (ReDoS), regex evaluation runs in an isolated Web Worker with a strict 1.5-second timeout and a 2,000-match display cap.',
    seo: {
      title: 'Regex Tester — Test Regular Expressions Safely | TuttoTools',
      description:
        'Test regular expressions with match highlighting, flags, capture group tables, and ReDoS timeout protection locally in your browser.',
    },
    instructions: [
      'Enter a regex pattern or select one of the built-in examples.',
      'Toggle any combination of g, i, m, s, and u flags.',
      'Paste test text and click Test Regex to view highlighted matches and capture groups.',
    ],
    faqs: [
      {
        question: 'How does TuttoTools prevent a slow regex from freezing my browser?',
        answer:
          'Patterns are evaluated inside a dedicated Web Worker with a 1.5-second timeout and an instant Cancel button. Timed-out workers are terminated immediately.',
      },
    ],
    privacyNote: ACTIVE_DEVELOPER_PRIVACY_NOTE,
  },
  {
    id: 'uuid-generator',
    number: 32,
    name: 'UUID Generator',
    slug: 'uuid-generator',
    category: 'developer',
    shortDescription: 'Generate cryptographically secure RFC 4122 UUID v4 identifiers individually or in bulk.',
    description:
      'Create 1 to 1,000 standards-compliant UUID v4 identifiers using the browser Web Crypto API (crypto.randomUUID / crypto.getRandomValues) with uppercase, hyphenless, TXT, and CSV export options.',
    keywords: ['uuid generator', 'guid generator', 'uuid v4', 'random id', 'csprng'],
    iconName: 'Fingerprint',
    status: 'available',
    phase: 5,
    processingMode: 'browser-local',
    component: UuidGeneratorTool,
    seo: {
      title: 'UUID v4 Generator — Bulk Cryptographic UUIDs | TuttoTools',
      description:
        'Generate secure random UUID v4 values individually or in bulk using the browser Web Crypto API and export as TXT or CSV.',
    },
    instructions: [
      'Choose how many UUIDs to generate (1 to 1,000) and toggle uppercase or hyphen formatting.',
      'Click Generate UUIDs to produce fresh cryptographically random v4 IDs.',
      'Copy individual UUIDs, copy all values, or download as TXT or CSV.',
    ],
    faqs: [
      {
        question: 'Does this generator ever use Math.random()?',
        answer:
          'Never. It relies exclusively on crypto.randomUUID() with a strict RFC 4122 v4 crypto.getRandomValues() fallback.',
      },
    ],
    privacyNote: ACTIVE_DEVELOPER_PRIVACY_NOTE,
  },
  {
    id: 'hash-generator',
    number: 33,
    name: 'Hash Generator',
    slug: 'hash-generator',
    category: 'developer',
    shortDescription: 'Compute SHA-256, SHA-384, and SHA-512 cryptographic digests for text or files.',
    description:
      'Calculate native Web Crypto API message digests (SHA-256, SHA-384, SHA-512) for UTF-8 text or local files up to 150 MB without uploading anything.',
    keywords: ['hash generator', 'sha256', 'sha384', 'sha512', 'checksum', 'file hash'],
    iconName: 'ShieldCheck',
    status: 'available',
    phase: 5,
    processingMode: 'browser-local',
    component: HashGeneratorTool,
    limitationsNote:
      'Requires a secure browser context (HTTPS or localhost) for SubtleCrypto.digest. File hashing buffers up to 150 MB in memory. Legacy MD5 and SHA-1 are intentionally excluded as cryptographically broken.',
    seo: {
      title: 'Hash Generator — SHA-256, SHA-384 & SHA-512 Online Free | TuttoTools',
      description:
        'Compute SHA-256, SHA-384, and SHA-512 hashes for text and local files using the browser Web Crypto API.',
    },
    instructions: [
      'Choose Text Input or File Input and select desired SHA-2 algorithms.',
      'Enter text or pick a local file (up to 150 MB).',
      'Click Generate Hashes and copy digests in lowercase or uppercase hexadecimal.',
    ],
    faqs: [
      {
        question: 'Why are MD5 and SHA-1 not included?',
        answer:
          'Both MD5 and SHA-1 suffer from practical collision attacks and are unsafe for integrity or security checks. TuttoTools focuses on modern SHA-2 digests via native Web Crypto.',
      },
    ],
    privacyNote: ACTIVE_DEVELOPER_PRIVACY_NOTE,
  },
  {
    id: 'url-encoder-decoder',
    number: 34,
    name: 'URL Encoder & Decoder',
    slug: 'url-encoder-decoder',
    category: 'developer',
    shortDescription: 'Percent-encode query values or decode full URLs with malformed sequence detection.',
    description:
      'Encode or decode query parameter components (encodeURIComponent) and full URLs (encodeURI) locally in your browser with exact position diagnostics for malformed %XX sequences.',
    keywords: ['url encode', 'url decode', 'percent encoding', 'query string', 'encodeuricomponent'],
    iconName: 'Link2',
    status: 'available',
    phase: 5,
    processingMode: 'browser-local',
    component: UrlEncoderDecoderTool,
    seo: {
      title: 'URL Encoder & Decoder Online Free | TuttoTools',
      description:
        'Encode and decode URLs and query string parameters locally in your browser with malformed percent-encoding detection.',
    },
    instructions: [
      'Paste a URL or query parameter value, or load one of the quick examples.',
      'Choose Component (encodeURIComponent) or Full URL (encodeURI) mode.',
      'Click Encode or Decode and copy or download the transformed string.',
    ],
    faqs: [
      {
        question: 'When should I use Component mode vs. Full URL mode?',
        answer:
          'Use Component mode for individual query parameter values so characters like &, =, ?, and # are percent-encoded. Use Full URL mode when you want to keep https://, /, ?, and & intact.',
      },
    ],
    privacyNote: ACTIVE_DEVELOPER_PRIVACY_NOTE,
  },
  {
    id: 'jwt-decoder',
    number: 35,
    name: 'JWT Decoder',
    slug: 'jwt-decoder',
    category: 'developer',
    shortDescription: 'Inspect JSON Web Token headers, payloads, and exp/iat/nbf timestamps privately.',
    description:
      'Base64URL-decode JWT header and payload claims strictly in browser memory with readable UTC/local expiration statuses—without verifying signatures or transmitting tokens anywhere.',
    keywords: ['jwt decoder', 'json web token', 'inspect jwt', 'decode token', 'jwt claims'],
    iconName: 'KeyRound',
    status: 'available',
    phase: 5,
    popular: true,
    processingMode: 'browser-local',
    component: JwtDecoderTool,
    limitationsNote:
      'Inspection only: this tool does NOT cryptographically verify JWT signatures and cannot prove whether a token is authentic or untampered. Never paste active production secrets on shared machines.',
    seo: {
      title: 'JWT Decoder — Inspect JSON Web Tokens Privately | TuttoTools',
      description:
        'Decode JWT headers, payload claims, and expiration timestamps locally in your browser without sending tokens to any server.',
    },
    instructions: [
      'Paste a three-part JWT string (or click Load sample JWT).',
      'Click Decode JWT to inspect formatted header and payload JSON.',
      'Review parsed exp, iat, and nbf dates and copy JSON outputs if needed.',
    ],
    faqs: [
      {
        question: 'Does decoding a JWT verify its cryptographic signature?',
        answer:
          'No. Decoding only Base64URL-decodes the header and payload for debugging. Always verify signatures on your trusted backend using your signing key.',
      },
      {
        question: 'Are pasted JWTs stored in localStorage?',
        answer:
          'Never. Tokens exist only in volatile React component state and disappear when you clear the field or close the tab.',
      },
    ],
    privacyNote: ACTIVE_DEVELOPER_PRIVACY_NOTE,
  },
  {
    id: 'timestamp-converter',
    number: 36,
    name: 'Unix Timestamp Converter',
    slug: 'timestamp-converter',
    category: 'developer',
    shortDescription: 'Convert Unix timestamps (seconds/ms) to UTC, Local, and ISO 8601 dates and back.',
    description:
      'Track the live Unix epoch clock and convert between Unix seconds/milliseconds and human-readable UTC, local timezone, relative, and ISO 8601 dates with auto-detection.',
    keywords: ['unix timestamp', 'epoch converter', 'iso 8601', 'time converter', 'milliseconds'],
    iconName: 'Clock',
    status: 'available',
    phase: 5,
    processingMode: 'browser-local',
    component: TimestampConverterTool,
    seo: {
      title: 'Unix Timestamp Converter — Epoch to Date Free | TuttoTools',
      description:
        'Convert Unix epoch seconds and milliseconds to UTC, ISO 8601, and local dates instantly in your browser.',
    },
    instructions: [
      'View or copy the live current Unix epoch time at the top of the workspace.',
      'Enter any Unix timestamp in seconds or milliseconds to view ISO 8601, UTC, local, and relative time.',
      'Or enter an ISO 8601 / RFC 2822 date string on the right to compute Unix seconds and milliseconds.',
    ],
    faqs: [
      {
        question: 'How does auto-detection tell seconds from milliseconds?',
        answer:
          'Values with magnitude >= 100,000,000,000 (12+ digits) are interpreted as milliseconds, while smaller epoch values are treated as seconds. You can override this anytime with the unit selector.',
      },
    ],
    privacyNote: ACTIVE_DEVELOPER_PRIVACY_NOTE,
  },
  {
    id: 'yaml-formatter',
    number: 37,
    name: 'YAML Formatter & Validator',
    slug: 'yaml-formatter',
    category: 'developer',
    shortDescription: 'Validate and format YAML 1.2 documents and convert between YAML and JSON.',
    description:
      'Check YAML syntax with exact line/column error reporting, format cleanly with 2-space or 4-space indentation, and convert seamlessly between YAML and JSON using safe data-only parsing.',
    keywords: ['yaml formatter', 'yaml validator', 'yaml to json', 'json to yaml', 'yml'],
    iconName: 'FileText',
    status: 'available',
    phase: 5,
    processingMode: 'browser-local',
    component: YamlFormatterTool,
    seo: {
      title: 'YAML Formatter, Validator & YAML to JSON Converter | TuttoTools',
      description:
        'Validate and format YAML files and convert between YAML and JSON safely in your browser.',
    },
    instructions: [
      'Paste YAML (or JSON) text or upload a .yaml, .yml, or .json file.',
      'Select 2-space or 4-space indentation.',
      'Click Format YAML, Validate, YAML → JSON, or JSON → YAML.',
      'Copy or download the formatted or converted output.',
    ],
    faqs: [
      {
        question: 'Can YAML input execute code in this tool?',
        answer:
          'Never. TuttoTools uses js-yaml v4 safe data schema parsing and explicitly blocks !!js/* custom execution tags.',
      },
    ],
    privacyNote: ACTIVE_DEVELOPER_PRIVACY_NOTE,
  },
  {
    id: 'markdown-editor-previewer',
    number: 38,
    name: 'Markdown Editor & Preview',
    slug: 'markdown-editor-previewer',
    category: 'developer',
    shortDescription: 'Write GitHub-Flavored Markdown with a DOMPurify-sanitized live preview and exports.',
    description:
      'Draft documentation, README files, and technical notes in a split-screen Markdown editor with GFM tables, code blocks, blockquotes, DOMPurify XSS sanitization, and .md / standalone .html exports.',
    keywords: ['markdown editor', 'markdown preview', 'md to html', 'readme editor', 'gfm'],
    iconName: 'BookOpen',
    status: 'available',
    phase: 5,
    popular: true,
    processingMode: 'browser-local',
    component: MarkdownEditorTool,
    seo: {
      title: 'Markdown Editor & Sanitized Live Preview Online Free | TuttoTools',
      description:
        'Write and preview GitHub-Flavored Markdown locally with DOMPurify XSS protection and .md / .html export.',
    },
    instructions: [
      'Write or paste Markdown in the left editor pane, or upload a local .md file.',
      'Inspect live sanitized HTML rendering in the right preview pane.',
      'Copy Markdown, copy sanitized HTML, or export as .md or standalone .html.',
    ],
    faqs: [
      {
        question: 'How is untrusted HTML inside Markdown handled?',
        answer:
          'All rendered HTML is passed through DOMPurify with strict tag, attribute, and URI allowlists—stripping <script>, <iframe>, inline event handlers, and javascript: links automatically.',
      },
    ],
    privacyNote: ACTIVE_DEVELOPER_PRIVACY_NOTE,
  },
  {
    id: 'text-code-diff',
    number: 39,
    name: 'Text / Code Diff Checker',
    slug: 'text-code-diff',
    category: 'developer',
    shortDescription: 'Compare two text or code snippets side-by-side or as a unified diff patch.',
    description:
      'Compare original and modified text or source code with accurate Myers line diffs, Side-by-Side and Unified views, ignore-whitespace/case options, Web Worker offloading for large files, and .diff export.',
    keywords: ['diff checker', 'code diff', 'text diff', 'compare code', 'unified diff', 'patch'],
    iconName: 'GitCompare',
    status: 'available',
    phase: 5,
    popular: true,
    processingMode: 'browser-local',
    component: TextDiffCheckerTool,
    seo: {
      title: 'Text & Code Diff Checker — Side-by-Side & Unified Diff | TuttoTools',
      description:
        'Compare text and source code locally in your browser with side-by-side and unified diff views and .diff patch export.',
    },
    instructions: [
      'Paste or upload original and modified text or source code into the two editors.',
      'Choose Side-by-Side or Unified Diff view and optional whitespace or case sensitivity flags.',
      'Click Compare Texts to inspect added, removed, and unchanged line counts.',
      'Copy the unified diff patch or download it as a .diff file.',
    ],
    faqs: [
      {
        question: 'Can it handle large code files without freezing my tab?',
        answer:
          'Yes. Comparisons above 40 KB are automatically offloaded to a dedicated Web Worker with cancellation support.',
      },
    ],
    privacyNote: ACTIVE_DEVELOPER_PRIVACY_NOTE,
  },

  // =========================================================================
  // CATEGORY 4: DATA TOOLS (8) — Phase 6 (Available)
  // =========================================================================
  {
    id: 'csv-viewer-editor',
    number: 40,
    name: 'CSV Viewer & Editor',
    slug: 'csv-viewer-editor',
    category: 'data',
    shortDescription: 'View, search, sort, edit cells, add or remove rows and columns, and export clean CSV.',
    description:
      'Open local CSV or TSV files or paste CSV text into a paginated spreadsheet grid. Search across rows, sort columns, edit cell values and headers inline, add or delete rows and columns, and download RFC 4180 CSV with formula-injection protection and UTF-8 BOM support.',
    keywords: ['csv viewer', 'csv editor', 'edit csv online', 'open csv', 'spreadsheet editor'],
    iconName: 'Table',
    status: 'available',
    phase: 6,
    popular: true,
    processingMode: 'browser-local',
    component: CsvViewerEditorTool,
    seo: {
      title: 'CSV Viewer & Editor — View and Edit CSV Files Online Free | TuttoTools',
      description: 'Inspect, search, sort, edit cells, add/remove rows and columns, and download clean CSV files locally in your browser.',
    },
    instructions: [
      'Upload a local CSV/TSV file or switch to Paste CSV Text and load your dataset.',
      'Auto-detect the delimiter (comma, semicolon, tab, or pipe) or pick one manually.',
      'Search rows, sort columns, edit cells or headers inline, and add or remove rows/columns.',
      'Copy or download the updated CSV with formula-injection protection and optional UTF-8 BOM.',
    ],
    faqs: [
      {
        question: 'Will leading zeros in postal codes or IDs be stripped?',
        answer: 'No. TuttoTools keeps all cell values as exact strings without silent numeric conversion so values like "00101" stay intact.',
      },
      {
        question: 'What does formula-injection protection do on CSV export?',
        answer: 'When enabled, cells starting with spreadsheet formula triggers (=, +, @, Tab, CR, or formula-style -) are prefixed with a single quote so Excel and Google Sheets treat them as plain text.',
      },
    ],
    limitationsNote:
      'Supports CSV/TSV files up to 25 MB in browser memory with paginated preview. Original uploaded files are never modified on disk.',
    privacyNote: ACTIVE_DATA_PRIVACY_NOTE,
  },
  {
    id: 'csv-to-json',
    number: 41,
    name: 'CSV to JSON Converter',
    slug: 'csv-to-json',
    category: 'data',
    shortDescription: 'Convert CSV files or text into structured JSON arrays with exact string fidelity.',
    description:
      'Transform CSV spreadsheets into clean JSON arrays of objects directly in your browser. Supports delimiter auto-detection, custom headers, configurable empty-cell handling (empty string, null, or omit), and pretty or compact JSON output without silently altering leading zeros.',
    keywords: ['csv to json', 'convert csv to json', 'spreadsheet to json', 'csv json converter'],
    iconName: 'ArrowLeftRight',
    status: 'available',
    phase: 6,
    popular: true,
    processingMode: 'browser-local',
    component: CsvToJsonTool,
    seo: {
      title: 'CSV to JSON Converter Online Free | TuttoTools',
      description: 'Convert CSV files or pasted CSV text into structured JSON arrays locally in your browser with leading-zero preservation.',
    },
    instructions: [
      'Upload a CSV file or paste CSV text into the input editor.',
      'Choose delimiter handling, header mode (first row or custom headers), empty-cell representation, and pretty vs compact JSON.',
      'Review any duplicate header notices or row-indexed parse warnings.',
      'Copy the JSON output or download it as a .json file.',
    ],
    faqs: [
      {
        question: 'How are duplicate or empty CSV headers handled?',
        answer: 'Empty headers are named column_1, column_2, etc., and duplicate headers receive deterministic numeric suffixes (for example name_2) with a clear notice.',
      },
      {
        question: 'How can I represent empty CSV cells in JSON?',
        answer: 'You can keep empty cells as empty strings (""), convert them to null, or omit empty keys from each JSON object.',
      },
    ],
    privacyNote: ACTIVE_DATA_PRIVACY_NOTE,
  },
  {
    id: 'json-to-csv',
    number: 42,
    name: 'JSON to CSV Converter',
    slug: 'json-to-csv',
    category: 'data',
    shortDescription: 'Convert JSON arrays of objects into clean, spreadsheet-ready CSV files.',
    description:
      'Flatten JSON arrays of objects into RFC 4180 CSV spreadsheets locally. Choose dot-notation flattening or JSON stringification for nested objects, select which columns to export, preview the resulting table, and download with formula-injection protection.',
    keywords: ['json to csv', 'convert json to csv', 'export json to excel', 'flatten json'],
    iconName: 'FileSpreadsheet',
    status: 'available',
    phase: 6,
    processingMode: 'browser-local',
    component: JsonToCsvTool,
    seo: {
      title: 'JSON to CSV Converter Online Free | TuttoTools',
      description: 'Convert JSON arrays of objects into clean CSV spreadsheets directly in your browser with nested flattening and column selection.',
    },
    instructions: [
      'Paste a JSON array of objects or upload a .json file.',
      'Choose how nested objects should be handled (dot notation or JSON string) and pick your CSV delimiter.',
      'Uncheck any columns you want to exclude from the CSV output.',
      'Inspect the table preview and copy or download the generated CSV.',
    ],
    faqs: [
      {
        question: 'What happens if some JSON objects are missing a field or contain null?',
        answer: 'Missing and null fields are exported as empty CSV cells—never replaced with 0.',
      },
      {
        question: 'What JSON structures are supported?',
        answer: 'Top-level JSON arrays of objects (such as API responses and record exports). Non-array JSON or arrays of raw primitives show a clear error explaining why.',
      },
    ],
    privacyNote: ACTIVE_DATA_PRIVACY_NOTE,
  },
  {
    id: 'excel-viewer',
    number: 43,
    name: 'Excel Viewer',
    slug: 'excel-viewer',
    category: 'data',
    shortDescription: 'Inspect .xlsx and .xls workbooks, switch sheets, view values or formulas, and export CSV.',
    description:
      'Open Microsoft Excel (.xlsx and .xls) workbooks directly in your browser without uploading files. Switch between worksheets, search rows, sort columns, toggle evaluated cell values versus raw formulas, and export any active worksheet to CSV.',
    keywords: ['excel viewer', 'view xlsx online', 'open xls file', 'spreadsheet viewer'],
    iconName: 'FileSearch',
    status: 'available',
    phase: 6,
    processingMode: 'browser-local',
    component: ExcelViewerTool,
    seo: {
      title: 'Excel Viewer (.xlsx / .xls) — Inspect Spreadsheets Locally Free | TuttoTools',
      description: 'View multi-sheet Excel XLSX and XLS workbooks locally in your browser with search, sort, formula inspection, and CSV export.',
    },
    instructions: [
      'Upload a local .xlsx or .xls workbook (up to 25 MB).',
      'Click any worksheet tab to switch sheets and view row/column dimensions.',
      'Search across cells, sort columns, or toggle between evaluated values and formulas.',
      'Export the currently viewed worksheet as a clean UTF-8 CSV file.',
    ],
    faqs: [
      {
        question: 'Are Excel macros (VBA) ever executed?',
        answer: 'No. TuttoTools reads spreadsheet data strictly in memory with VBA/macro loading disabled and renders cells strictly as plain text.',
      },
      {
        question: 'Are charts, pivot tables, and visual cell formatting shown?',
        answer: 'No. Excel Viewer focuses on cell values, formulas, and tabular data; macros, charts, pivot tables, and styling are not rendered.',
      },
    ],
    limitationsNote:
      'Supports .xlsx and .xls files up to 25 MB (capped at 50,000 rows × 500 columns per sheet for browser stability). Macros (VBA), embedded charts, pivot tables, images, and custom styling are not executed or rendered.',
    privacyNote: ACTIVE_DATA_PRIVACY_NOTE,
  },
  {
    id: 'excel-to-csv',
    number: 44,
    name: 'Excel to CSV Converter',
    slug: 'excel-to-csv',
    category: 'data',
    shortDescription: 'Convert single or multiple .xlsx and .xls worksheets to CSV or a batch ZIP archive.',
    description:
      'Convert Microsoft Excel (.xlsx and .xls) workbooks to RFC 4180 CSV files 100% locally. Select one worksheet or multiple sheets, choose delimiter and formula/value mode, preview output rows, and download individual CSV files or a combined ZIP archive.',
    keywords: ['excel to csv', 'xlsx to csv', 'xls to csv', 'batch excel converter'],
    iconName: 'FileOutput',
    status: 'available',
    phase: 6,
    popular: true,
    processingMode: 'browser-local',
    component: ExcelToCsvTool,
    seo: {
      title: 'Excel to CSV Converter (.xlsx / .xls to CSV & ZIP) Free | TuttoTools',
      description: 'Convert single or multi-sheet Excel XLSX and XLS workbooks into UTF-8 CSV files or a ZIP archive privately in your browser.',
    },
    instructions: [
      'Upload a local .xlsx or .xls workbook.',
      'Select which worksheets to convert and pick your CSV delimiter and export safety options.',
      'Preview any worksheet as CSV text and as a table before downloading.',
      'Download a single worksheet as CSV or export all selected worksheets together as a ZIP archive.',
    ],
    faqs: [
      {
        question: 'Can I convert all sheets of a multi-tab Excel workbook at once?',
        answer: 'Yes. Select multiple or all sheets and click Download as ZIP to bundle each worksheet as its own cleanly named CSV file.',
      },
      {
        question: 'How are Excel dates and formatted numbers converted?',
        answer: 'Displayed cell text is preserved by default, and you can switch to raw formula strings where formulas exist.',
      },
    ],
    limitationsNote:
      'Macros (VBA), charts, pivot tables, and styling are excluded from CSV output. Formatted Excel dates export using their displayed cell text.',
    privacyNote: ACTIVE_DATA_PRIVACY_NOTE,
  },
  {
    id: 'csv-merger',
    number: 45,
    name: 'CSV Merger',
    slug: 'csv-merger',
    category: 'data',
    shortDescription: 'Combine two or more CSV files vertically with strict or flexible header matching.',
    description:
      'Merge multiple CSV files in custom order right inside your browser. Enforce strict header matching or combine mismatched schemas with flexible union mode, optionally remove exact duplicates with advance warning, and inspect per-file row summaries before downloading.',
    keywords: ['csv merger', 'merge csv files', 'combine csv', 'join csv spreadsheets'],
    iconName: 'FileStack',
    status: 'available',
    phase: 6,
    processingMode: 'browser-local',
    component: CsvMergerTool,
    seo: {
      title: 'CSV Merger — Combine Multiple CSV Files Online Free | TuttoTools',
      description: 'Merge two or more CSV files locally in your browser with strict or flexible header matching, reordering, and duplicate detection.',
    },
    instructions: [
      'Upload two or more CSV files (or load the built-in example pair).',
      'Reorder files using the up/down buttons to control output row order.',
      'Choose Flexible Union or Strict Header Match, case sensitivity, and optional exact-duplicate removal.',
      'Preview the merged table and download the combined CSV file.',
    ],
    faqs: [
      {
        question: 'What is the difference between Strict Match and Flexible Union mode?',
        answer: 'Strict Match verifies all files share the exact same columns and reports any missing or extra headers. Flexible Union combines all columns across files and leaves missing cells empty.',
      },
      {
        question: 'Will duplicate rows be removed automatically?',
        answer: 'No. Duplicate rows are preserved by default and a warning shows the exact count detected before you choose to remove them.',
      },
    ],
    privacyNote: ACTIVE_DATA_PRIVACY_NOTE,
  },
  {
    id: 'csv-column-extractor',
    number: 46,
    name: 'CSV Column Extractor',
    slug: 'csv-column-extractor',
    category: 'data',
    shortDescription: 'Select, reorder, rename, filter, and export specific columns from any CSV file.',
    description:
      'Extract only the columns you need from a CSV dataset locally. Reorder output columns, rename headers inline, filter empty rows, optionally remove duplicate extracted rows with clear counts, and export clean RFC 4180 CSV.',
    keywords: ['csv column extractor', 'extract csv columns', 'select csv columns', 'reorder csv'],
    iconName: 'ListFilter',
    status: 'available',
    phase: 6,
    processingMode: 'browser-local',
    component: CsvColumnExtractorTool,
    seo: {
      title: 'CSV Column Extractor — Select, Reorder & Rename CSV Columns Free | TuttoTools',
      description: 'Pick specific columns from a CSV file, reorder and rename headers, filter empty rows, and download clean CSV locally.',
    },
    instructions: [
      'Upload a CSV file or paste CSV text.',
      'Check the columns you want to extract.',
      'Reorder output columns with up/down buttons and rename any header inline.',
      'Optionally filter empty rows or deduplicate extracted rows, then copy or download the resulting CSV.',
    ],
    faqs: [
      {
        question: 'Does renaming a column alter my original CSV file?',
        answer: 'Never. Column renaming applies only to the newly exported CSV file while your original source file stays untouched.',
      },
    ],
    privacyNote: ACTIVE_DATA_PRIVACY_NOTE,
  },
  {
    id: 'data-validator',
    number: 47,
    name: 'Data Validator',
    slug: 'data-validator',
    category: 'data',
    shortDescription: 'Validate CSV columns against required, email, phone, date, numeric, unique, and allowlist rules.',
    description:
      'Check CSV datasets against multiple customizable rules per column without mutating your original data. Highlight invalid cells inline, filter to invalid rows, review error counts, and export invalid rows or full JSON/CSV validation reports.',
    keywords: ['data validator', 'csv validator', 'validate spreadsheet', 'data quality check'],
    iconName: 'FileCheck',
    status: 'available',
    phase: 6,
    processingMode: 'browser-local',
    component: DataValidatorTool,
    seo: {
      title: 'CSV Data Validator — Check Email, Phone, Date, Numeric & Unique Rules | TuttoTools',
      description: 'Validate CSV files locally against 12 column rules, highlight invalid cells, and export invalid rows or JSON/CSV error reports.',
    },
    instructions: [
      'Upload a CSV file, paste CSV text, or click Load Example & Rules to see validation in action.',
      'Select a column, pick a validation rule (required, email, phone, numeric, integer, date, range, length, unique, or allowed values), and click Add Rule.',
      'Inspect the summary counts and highlighted cells, or toggle Show invalid rows only.',
      'Download invalid rows as CSV or export the full validation report as CSV or JSON.',
    ],
    faqs: [
      {
        question: 'Does Data Validator modify or auto-correct my CSV values?',
        answer: 'No. Validation is strictly read-only so your original dataset values are never altered.',
      },
      {
        question: 'Can I attach multiple rules to the same column?',
        answer: 'Yes. For example, you can require an age column to be required, an integer, and at least 18, and every failing reason is reported per cell.',
      },
    ],
    privacyNote: ACTIVE_DATA_PRIVACY_NOTE,
  },

  // =========================================================================
  // CATEGORY 5: BUSINESS TOOLS (8) — Phase 7 (Available)
  // =========================================================================
  {
    id: 'invoice-generator',
    number: 48,
    name: 'Invoice Generator',
    slug: 'invoice-generator',
    category: 'business',
    shortDescription: 'Create clean, printable PDF invoices with line items, discounts, and tax/GST totals.',
    description:
      'Build itemized client invoices with your business details, logo upload, line items, discounts, flat tax or GST (CGST/SGST/IGST) splits, live print preview, opt-in local template storage, and clean PDF export directly in your browser.',
    keywords: ['invoice generator', 'free invoice maker', 'pdf invoice', 'billing', 'gst invoice'],
    iconName: 'FileText',
    status: 'available',
    phase: 7,
    popular: true,
    processingMode: 'browser-local',
    component: InvoiceGeneratorTool,
    seo: {
      title: 'Free Invoice Generator — Printable PDF Invoices | TuttoTools',
      description: 'Create clean, itemized PDF invoices directly in your browser with decimal-safe totals and no watermarks.',
    },
    instructions: [
      'Enter your business details, client details, invoice number, dates, and currency.',
      'Add line items, optional discounts, and flat tax or GST (CGST+SGST / IGST) settings.',
      'Inspect the live print preview, then print or export a clean A4 PDF.',
    ],
    faqs: [
      {
        question: 'Are my invoice details saved automatically?',
        answer: 'No. Invoice data stays strictly in browser memory unless you explicitly click Save Template Locally to store your reusable sender details.',
      },
    ],
    privacyNote: ACTIVE_BUSINESS_PRIVACY_NOTE,
    limitationsNote:
      'Generates standard business document drafts for convenience. Verify tax and statutory e-invoicing compliance for your jurisdiction.',
  },
  {
    id: 'quotation-generator',
    number: 49,
    name: 'Quotation Generator',
    slug: 'quotation-generator',
    category: 'business',
    shortDescription: 'Prepare itemized client estimates and convert approved quotes into invoices in one click.',
    description:
      'Generate structured commercial quotations with validity dates, itemized pricing, discounts, taxes, terms, printable preview, PDF export, and one-click Convert to Invoice handoff.',
    keywords: ['quotation generator', 'quote maker', 'estimate pdf', 'client proposal'],
    iconName: 'FileCheck',
    status: 'available',
    phase: 7,
    processingMode: 'browser-local',
    component: QuotationGeneratorTool,
    seo: {
      title: 'Quotation Generator — Free Business Quotes & Estimates PDF | TuttoTools',
      description: 'Create itemized business quotations with validity dates, PDF export, and one-click invoice conversion.',
    },
    instructions: [
      'Fill in your company and client details along with quotation number and validity date.',
      'Add itemized scope, discounts, and optional tax rates.',
      'Export to PDF, print, or click Convert to Invoice once the client approves.',
    ],
    faqs: [
      {
        question: 'How does Convert to Invoice work?',
        answer: 'Your quotation details transfer strictly in memory to the Invoice Generator with a fresh invoice number and due date—nothing is written to a server.',
      },
    ],
    privacyNote: ACTIVE_BUSINESS_PRIVACY_NOTE,
  },
  {
    id: 'receipt-generator',
    number: 50,
    name: 'Receipt Generator',
    slug: 'receipt-generator',
    category: 'business',
    shortDescription: 'Issue clean payment receipts with payment method, reference ID, and optional balance due.',
    description:
      'Generate printable payment receipts featuring business branding, payer details, amount received, payment method, transaction reference number, optional outstanding balance, and PDF download.',
    keywords: ['receipt generator', 'payment receipt', 'cash receipt', 'pdf receipt'],
    iconName: 'Receipt',
    status: 'available',
    phase: 7,
    processingMode: 'browser-local',
    component: ReceiptGeneratorTool,
    seo: {
      title: 'Receipt Generator — Free Printable Payment Receipts | TuttoTools',
      description: 'Generate clean payment receipts with method, reference number, and instant PDF export locally.',
    },
    instructions: [
      'Enter receipt number, payment date, currency, amount received, and payment method.',
      'Add business details, optional customer details, and any remaining balance.',
      'Preview, print, or download the receipt as PDF.',
    ],
    faqs: [
      {
        question: 'Can I record partial payments with a remaining balance?',
        answer: 'Yes. Enter an optional Balance Due amount to display the outstanding balance clearly on the receipt.',
      },
    ],
    privacyNote: ACTIVE_BUSINESS_PRIVACY_NOTE,
  },
  {
    id: 'purchase-order-generator',
    number: 51,
    name: 'Purchase Order Generator',
    slug: 'purchase-order-generator',
    category: 'business',
    shortDescription: 'Draft formal purchase orders with buyer, supplier, delivery address, and itemized totals.',
    description:
      'Create procurement purchase orders complete with buyer and vendor details, ship-to delivery address, expected delivery date, itemized quantities, taxes, terms, and vector PDF export.',
    keywords: ['purchase order generator', 'po maker', 'supplier order', 'procurement pdf'],
    iconName: 'Briefcase',
    status: 'available',
    phase: 7,
    processingMode: 'browser-local',
    component: PurchaseOrderGeneratorTool,
    seo: {
      title: 'Purchase Order Generator — Free Printable PO PDFs | TuttoTools',
      description: 'Draft itemized purchase orders with supplier details, delivery addresses, and instant PDF export.',
    },
    instructions: [
      'Enter buyer details, supplier details, PO number, and ship-to delivery address.',
      'List ordered items, quantities, unit prices, and applicable taxes.',
      'Print or export the formatted Purchase Order as PDF.',
    ],
    faqs: [
      {
        question: 'Can I specify a separate delivery warehouse address?',
        answer: 'Yes. The Deliver To section appears cleanly alongside vendor details on both the print layout and PDF.',
      },
    ],
    privacyNote: ACTIVE_BUSINESS_PRIVACY_NOTE,
  },
  {
    id: 'business-card-maker',
    number: 52,
    name: 'Business Card Maker',
    slug: 'business-card-maker',
    category: 'business',
    shortDescription: 'Design print-ready 3.5" × 2" front and back business cards with PNG and PDF export.',
    description:
      'Customize double-sided business cards using three clean templates, custom brand colors, typography styles, and logo uploads. Export 300 DPI PNG images or a 2-page 3.5" × 2" PDF locally.',
    keywords: ['business card maker', 'visiting card', 'print ready business card', 'card designer'],
    iconName: 'Contact',
    status: 'available',
    phase: 7,
    processingMode: 'browser-local',
    component: BusinessCardMakerTool,
    seo: {
      title: 'Business Card Maker — 300 DPI PNG & PDF Print Export | TuttoTools',
      description: 'Design front and back business cards locally and download high-resolution PNG or 3.5x2 inch print PDFs.',
    },
    instructions: [
      'Pick a template, customize colors and font style, and optionally upload a PNG/JPG logo.',
      'Fill in your name, designation, business name, tagline, and contact details.',
      'Toggle Front/Back preview and export 300 DPI PNGs or a 2-page print PDF.',
    ],
    faqs: [
      {
        question: 'What print dimensions are exported?',
        answer: 'PNG exports render at 1050×600 px (3.5" × 2" at 300 DPI) and PDFs use exact 252×144 pt (3.5" × 2") pages.',
      },
    ],
    privacyNote: ACTIVE_BUSINESS_PRIVACY_NOTE,
  },
  {
    id: 'payslip-generator',
    number: 53,
    name: 'Payslip Generator',
    slug: 'payslip-generator',
    category: 'business',
    shortDescription: 'Generate user-created salary slips with itemized earnings, deductions, and net pay.',
    description:
      'Create clean monthly payslip summaries with employer/employee metadata, dynamic earnings and deductions, automatic decimal-safe gross/net totals, print layout, and PDF download.',
    keywords: ['payslip generator', 'salary slip', 'pay stub', 'payroll draft'],
    iconName: 'Wallet',
    status: 'available',
    phase: 7,
    processingMode: 'browser-local',
    component: PayslipGeneratorTool,
    limitationsNote:
      'Generates user-created payslip templates only. Not a verified statutory payroll record or official tax filing.',
    seo: {
      title: 'Payslip Generator — Free Printable Salary Slip PDF | TuttoTools',
      description: 'Create itemized monthly payslips with earnings, deductions, net salary, and PDF export locally.',
    },
    instructions: [
      'Enter employer, employee, salary month, payment date, and currency.',
      'Add or customize earnings and deductions rows.',
      'Review automatic gross and net pay totals, then print or export to PDF.',
    ],
    faqs: [
      {
        question: 'Is this an official statutory payroll system?',
        answer: 'No. It generates user-authored payslip documents locally in your browser. Verify all statutory tax and social withholdings independently.',
      },
    ],
    privacyNote: ACTIVE_BUSINESS_PRIVACY_NOTE,
  },
  {
    id: 'expense-report-generator',
    number: 54,
    name: 'Expense Report Generator',
    slug: 'expense-report-generator',
    category: 'business',
    shortDescription: 'Log itemized expenses with category totals, local receipt images, PDF, and CSV export.',
    description:
      'Organize business expenses by date and category, attach session-only PNG/JPG receipt images embedded directly into appendix pages of your exported PDF, and download clean CSV summaries.',
    keywords: ['expense report generator', 'reimbursement report', 'travel expense pdf', 'expense csv'],
    iconName: 'Receipt',
    status: 'available',
    phase: 7,
    processingMode: 'browser-local',
    component: ExpenseReportGeneratorTool,
    seo: {
      title: 'Expense Report Generator — Category Totals, Receipts PDF & CSV | TuttoTools',
      description: 'Build itemized expense reports with local receipt attachments, category subtotals, PDF, and CSV export.',
    },
    instructions: [
      'Enter report metadata, reporting period, and currency.',
      'Add expense rows and optionally attach local PNG/JPG receipt images.',
      'Inspect category totals and export as Print, PDF (including receipts), or CSV.',
    ],
    faqs: [
      {
        question: 'Are attached receipt photos uploaded anywhere?',
        answer: 'Never. Receipt images stay strictly in browser memory for your current session and are embedded only inside your local PDF export.',
      },
    ],
    privacyNote: ACTIVE_BUSINESS_PRIVACY_NOTE,
  },
  {
    id: 'profit-loss-statement-generator',
    number: 55,
    name: 'Business Profit & Loss Statement Generator',
    slug: 'profit-loss-statement-generator',
    category: 'business',
    shortDescription: 'Generate structured Profit & Loss management summaries with gross and net margins.',
    description:
      'Build internal Profit & Loss (Income) Statements with itemized revenue, COGS, operating expenses, other income/expenses, automatic gross and net profit margins, PDF, and CSV exports.',
    keywords: ['profit and loss statement', 'p&l generator', 'income statement', 'business summary'],
    iconName: 'TrendingUp',
    status: 'available',
    phase: 7,
    processingMode: 'browser-local',
    component: ProfitLossStatementTool,
    limitationsNote:
      'User-generated management summary only. Not an audited financial statement or statutory accounting filing.',
    seo: {
      title: 'Profit & Loss Statement Generator — Free P&L PDF & CSV | TuttoTools',
      description: 'Create structured business Profit & Loss summaries with gross/net margins, PDF, and CSV export locally.',
    },
    instructions: [
      'Enter your business name, reporting period, and currency.',
      'Fill in Revenue, Cost of Goods Sold, Operating Expenses, and Other Income/Expenses.',
      'Review gross profit, operating income, and net profit/loss margins, then export to PDF or CSV.',
    ],
    faqs: [
      {
        question: 'Does this replace an audited financial statement?',
        answer: 'No. This tool produces internal management summaries; consult a qualified accountant for statutory or audited filings.',
      },
    ],
    privacyNote: ACTIVE_BUSINESS_PRIVACY_NOTE,
  },

  // =========================================================================
  // CATEGORY 6: CALCULATORS (10) — Phase 7 (Available)
  // =========================================================================
  {
    id: 'percentage-calculator',
    number: 56,
    name: 'Percentage Calculator',
    slug: 'percentage-calculator',
    category: 'calculators',
    shortDescription: 'Compute X% of Y, what % X is of Y, percentage change, and percentage difference.',
    description:
      'Solve everyday percentage problems instantly with live transparent formulas for percentage of a number, ratio-to-percent, percentage increase/decrease, and symmetric percentage difference.',
    keywords: ['percentage calculator', 'percent increase', 'percent change', 'percent difference'],
    iconName: 'Percent',
    status: 'available',
    phase: 7,
    popular: true,
    processingMode: 'browser-local',
    component: PercentageCalculatorTool,
    seo: {
      title: 'Percentage Calculator — % Of, % Change & % Difference | TuttoTools',
      description: 'Calculate percentages, percentage increase/decrease, and percentage difference with live formulas.',
    },
    instructions: [
      'Select one of the four percentage modes.',
      'Enter your numbers to view the instant result and exact formula.',
    ],
    faqs: [
      {
        question: 'What is the difference between percentage change and percentage difference?',
        answer: 'Percentage change measures relative change from a starting value to a new value, whereas percentage difference compares two symmetric values against their average.',
      },
    ],
    privacyNote: ACTIVE_CALCULATOR_PRIVACY_NOTE,
  },
  {
    id: 'discount-calculator',
    number: 57,
    name: 'Discount Calculator',
    slug: 'discount-calculator',
    category: 'calculators',
    shortDescription: 'Calculate sale prices, stacked multi-discounts, total savings, and optional tax.',
    description:
      'Find exact savings and final payable price after single or multiple stacked percentage discounts, plus optional post-discount sales tax using decimal-safe arithmetic.',
    keywords: ['discount calculator', 'sale price', 'stacked discount', 'percent off'],
    iconName: 'Tag',
    status: 'available',
    phase: 7,
    processingMode: 'browser-local',
    component: DiscountCalculatorTool,
    seo: {
      title: 'Discount Calculator — Stacked Discounts & Final Sale Price | TuttoTools',
      description: 'Compute final sale price, savings, effective discount %, and optional tax with stacked discounts.',
    },
    instructions: [
      'Enter the original price and select your currency.',
      'Adjust the primary discount or add stacked discounts and optional tax.',
      'Review savings, effective discount %, and final payable total.',
    ],
    faqs: [
      {
        question: 'How do stacked discounts work?',
        answer: 'Each additional discount is applied sequentially to the reduced price—for example, 20% off followed by 10% off equals an effective 28% discount, not 30%.',
      },
    ],
    privacyNote: ACTIVE_CALCULATOR_PRIVACY_NOTE,
  },
  {
    id: 'gst-calculator',
    number: 58,
    name: 'GST Calculator',
    slug: 'gst-calculator',
    category: 'calculators',
    shortDescription: 'Calculate Indian GST (0%, 5%, 12%, 18%, 28% or custom) with CGST, SGST, and IGST splits.',
    description:
      'Add GST (exclusive) or extract GST (inclusive) using decimal-safe integer arithmetic with Indian GST slab presets, custom rates, intra-state CGST+SGST split, and inter-state IGST.',
    keywords: ['gst calculator', 'indian gst', 'cgst', 'sgst', 'igst', 'gst inclusive', 'gst exclusive'],
    iconName: 'Calculator',
    status: 'available',
    phase: 7,
    popular: true,
    processingMode: 'browser-local',
    component: GstCalculatorTool,
    limitationsNote:
      'Informational GST calculation estimate only. Verify applicable HSN/SAC rates and statutory rounding rules with a tax professional.',
    seo: {
      title: 'GST Calculator — Indian CGST, SGST & IGST Inclusive/Exclusive | TuttoTools',
      description: 'Calculate Indian GST (5%, 12%, 18%, 28% or custom) in inclusive or exclusive mode with CGST/SGST/IGST splits.',
    },
    instructions: [
      'Enter the amount and pick an Indian GST slab (0%, 5%, 12%, 18%, 28%) or custom rate.',
      'Choose Add GST (Exclusive) or Remove GST (Inclusive).',
      'Toggle Intra-state (CGST + SGST) or Inter-state (IGST) to inspect the exact split.',
    ],
    faqs: [
      {
        question: 'How is GST extracted from an inclusive price?',
        answer: 'Base Amount = Total ÷ (1 + Rate/100), and GST = Total − Base Amount.',
      },
    ],
    privacyNote: ACTIVE_CALCULATOR_PRIVACY_NOTE,
  },
  {
    id: 'profit-margin-calculator',
    number: 59,
    name: 'Profit Margin Calculator',
    slug: 'profit-margin-calculator',
    category: 'calculators',
    shortDescription: 'Compute gross margin %, markup %, and required selling price for a target margin.',
    description:
      'Analyze product pricing by calculating gross profit, profit margin %, and markup % from cost and selling price—or reverse-calculate the selling price needed to hit a target margin.',
    keywords: ['profit margin calculator', 'markup calculator', 'gross margin', 'target margin'],
    iconName: 'TrendingUp',
    status: 'available',
    phase: 7,
    processingMode: 'browser-local',
    component: ProfitMarginCalculatorTool,
    seo: {
      title: 'Profit Margin Calculator — Margin %, Markup & Target Price | TuttoTools',
      description: 'Calculate gross profit margin, markup percentage, and required selling price for any target margin.',
    },
    instructions: [
      'Choose between calculating margin from prices or solving selling price from a target margin %.',
      'Enter cost and selling price (or target margin %) to view margin, markup, and gross profit.',
    ],
    faqs: [
      {
        question: 'What is the difference between margin and markup?',
        answer: 'Margin is profit divided by selling price, whereas markup is profit divided by cost. A 50% markup produces a 33.33% gross margin.',
      },
    ],
    privacyNote: ACTIVE_CALCULATOR_PRIVACY_NOTE,
  },
  {
    id: 'profit-loss-calculator',
    number: 60,
    name: 'Profit & Loss Calculator',
    slug: 'profit-loss-calculator',
    category: 'calculators',
    shortDescription: 'Calculate total cost, revenue, net profit or loss, and percentage return across units.',
    description:
      'Evaluate single-item or multi-quantity trades by entering unit cost, unit selling price, and quantity to see total investment, revenue, net profit/loss, and % return on cost and revenue.',
    keywords: ['profit loss calculator', 'gain loss percent', 'cost selling price', 'break even'],
    iconName: 'TrendingUp',
    status: 'available',
    phase: 7,
    processingMode: 'browser-local',
    component: ProfitLossCalculatorTool,
    seo: {
      title: 'Profit & Loss Calculator — Net Gain, Loss & Return % | TuttoTools',
      description: 'Compute profit or loss amount and percentages for single or multi-unit sales instantaneously.',
    },
    instructions: [
      'Enter unit cost price, unit selling price, and quantity.',
      'View total investment, total revenue, net profit/loss, and percentage on cost & revenue.',
    ],
    faqs: [
      {
        question: 'Does it support decimal quantities and multiple currencies?',
        answer: 'Yes. Select your preferred currency and enter whole or decimal unit counts.',
      },
    ],
    privacyNote: ACTIVE_CALCULATOR_PRIVACY_NOTE,
  },
  {
    id: 'loan-emi-calculator',
    number: 61,
    name: 'Loan EMI Calculator',
    slug: 'loan-emi-calculator',
    category: 'calculators',
    shortDescription: 'Calculate monthly EMI, total interest, SVG breakdown, and month-by-month amortization.',
    description:
      'Estimate monthly equated installments (EMI), total interest payable, principal-vs-interest split, and a complete reducing-balance amortization schedule closing cleanly at zero—including 0% interest loans.',
    keywords: ['loan emi calculator', 'emi calculator', 'amortization schedule', 'mortgage calculator'],
    iconName: 'Landmark',
    status: 'available',
    phase: 7,
    popular: true,
    processingMode: 'browser-local',
    component: LoanEmiCalculatorTool,
    limitationsNote:
      'Informational repayment estimate only. Actual lender schedules may include fees, insurance, or differing day-count conventions.',
    seo: {
      title: 'Loan EMI Calculator — Monthly Payment & Amortization Schedule | TuttoTools',
      description: 'Compute loan EMI, total interest, visual principal/interest split, and full monthly amortization schedule.',
    },
    instructions: [
      'Enter loan principal, annual interest rate (supports 0%), and duration in years or months.',
      'Review monthly EMI, total interest, visual breakdown, and monthly amortization rows.',
    ],
    faqs: [
      {
        question: 'Does the EMI calculator handle 0% interest loans?',
        answer: 'Yes. At 0% interest, the monthly installment divides the principal evenly across the tenure with zero interest.',
      },
    ],
    privacyNote: ACTIVE_CALCULATOR_PRIVACY_NOTE,
  },
  {
    id: 'compound-interest-calculator',
    number: 62,
    name: 'Compound Interest Calculator',
    slug: 'compound-interest-calculator',
    category: 'calculators',
    shortDescription: 'Project investment growth with compounding frequencies, monthly deposits, and SVG chart.',
    description:
      'Model long-term compound growth across annual, semi-annual, quarterly, monthly, or daily compounding with optional monthly contributions, an inline SVG growth chart, and year-by-year table.',
    keywords: ['compound interest calculator', 'investment growth', 'compounding frequency', 'savings calculator'],
    iconName: 'LineChart',
    status: 'available',
    phase: 7,
    processingMode: 'browser-local',
    component: CompoundInterestCalculatorTool,
    seo: {
      title: 'Compound Interest Calculator — Growth Chart & Yearly Breakdown | TuttoTools',
      description: 'Calculate compound interest with custom compounding frequency, monthly contributions, and growth visualization.',
    },
    instructions: [
      'Enter initial principal, optional monthly contribution, annual rate, duration, and compounding frequency.',
      'Explore total contributions, compound interest earned, the growth chart, and yearly schedule.',
    ],
    faqs: [
      {
        question: 'Does compounding frequency affect total returns?',
        answer: 'Yes. More frequent compounding (such as monthly or daily vs. annually) earns interest on interest slightly sooner, increasing the effective annual yield.',
      },
    ],
    privacyNote: ACTIVE_CALCULATOR_PRIVACY_NOTE,
  },
  {
    id: 'simple-interest-calculator',
    number: 63,
    name: 'Simple Interest Calculator',
    slug: 'simple-interest-calculator',
    category: 'calculators',
    shortDescription: 'Compute simple interest (P × R × T ÷ 100) and final maturity amount in years or months.',
    description:
      'Calculate linear simple interest and total maturity value for short-term loans or notes with transparent formula steps supporting durations in years or months.',
    keywords: ['simple interest calculator', 'si calculator', 'prt formula', 'interest calculator'],
    iconName: 'Calculator',
    status: 'available',
    phase: 7,
    processingMode: 'browser-local',
    component: SimpleInterestCalculatorTool,
    seo: {
      title: 'Simple Interest Calculator — Fast P×R×T Formula | TuttoTools',
      description: 'Calculate simple interest and total maturity amount cleanly in years or months.',
    },
    instructions: [
      'Enter principal amount, annual interest rate %, and duration in years or months.',
      'View simple interest, total maturity value, and the live formula.',
    ],
    faqs: [
      {
        question: 'How does simple interest differ from compound interest?',
        answer: 'Simple interest is earned strictly on the original principal, whereas compound interest also earns interest on accumulated prior interest.',
      },
    ],
    privacyNote: ACTIVE_CALCULATOR_PRIVACY_NOTE,
  },
  {
    id: 'age-calculator',
    number: 64,
    name: 'Age Calculator',
    slug: 'age-calculator',
    category: 'calculators',
    shortDescription: 'Calculate exact chronological age in years, months, days, and next birthday countdown.',
    description:
      'Compute precise local calendar age between a date of birth and today (or any custom target date) with full leap-year accuracy, Feb 29 handling, total days lived, and next birthday countdown.',
    keywords: ['age calculator', 'birthday calculator', 'exact age', 'how old am i'],
    iconName: 'Calendar',
    status: 'available',
    phase: 7,
    popular: true,
    processingMode: 'browser-local',
    component: AgeCalculatorTool,
    seo: {
      title: 'Age Calculator — Exact Years, Months & Days | TuttoTools',
      description: 'Calculate exact chronological age, total days lived, and days until next birthday with leap-year accuracy.',
    },
    instructions: [
      'Select your date of birth and optional target reference date.',
      'View exact years, months, days, total months/weeks/days lived, and next birthday countdown.',
    ],
    faqs: [
      {
        question: 'Does the age calculator avoid timezone off-by-one bugs?',
        answer: 'Yes. It uses pure integer local calendar arithmetic rather than UTC timestamp subtraction, ensuring consistent dates across every timezone.',
      },
    ],
    privacyNote: ACTIVE_CALCULATOR_PRIVACY_NOTE,
  },
  {
    id: 'date-difference-calculator',
    number: 65,
    name: 'Date Difference Calculator',
    slug: 'date-difference-calculator',
    category: 'calculators',
    shortDescription: 'Measure exact days, weeks, calendar duration, and working days between two dates.',
    description:
      'Calculate exact calendar years/months/days, total days, weeks, weekend days, and Monday–Friday working days between any two dates—with optional end-date inclusion and custom holiday exclusions.',
    keywords: ['date difference', 'days between dates', 'working days calculator', 'business days'],
    iconName: 'CalendarDays',
    status: 'available',
    phase: 7,
    processingMode: 'browser-local',
    component: DateDifferenceCalculatorTool,
    seo: {
      title: 'Date Difference Calculator — Days & Working Days Between Dates | TuttoTools',
      description: 'Find exact calendar days, weeks, and working days excluding weekends and custom holidays.',
    },
    instructions: [
      'Choose a start date and an end date.',
      'Optionally check Include end date or add custom holiday dates to exclude from working days.',
      'Inspect total calendar duration, weeks, working days, and weekend days.',
    ],
    faqs: [
      {
        question: 'Can I exclude custom public holidays from working days?',
        answer: 'Yes. Add any number of custom holiday dates and weekday holidays inside your range will automatically be excluded from the working-days total.',
      },
    ],
    privacyNote: ACTIVE_CALCULATOR_PRIVACY_NOTE,
  },

];
