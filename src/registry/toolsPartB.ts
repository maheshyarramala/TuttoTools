import { lazy } from 'react';
import type { ToolDefinition } from '../types/tool';

const ACTIVE_TEXT_PRIVACY_NOTE =
  'Runs 100% locally in your browser. Your text is processed strictly in memory and never transmitted to any external server.';

const ACTIVE_DESIGN_PRIVACY_NOTE =
  'Runs 100% locally in your browser. Your color tokens, palettes, and CSS styles stay strictly in your current browser session.';

const ACTIVE_QR_PRIVACY_NOTE =
  'Runs 100% locally in your browser. QR codes, Wi-Fi credentials, vCards, barcodes, and scanned images/camera frames never leave your device.';

const ACTIVE_PRODUCTIVITY_PRIVACY_NOTE =
  'Runs 100% locally in your browser. All calculations, timers, clocks, and schedules execute directly on your device with zero server uploads.';

const ACTIVE_MEDIA_PRIVACY_NOTE =
  'Runs 100% locally in your browser using Web Audio, Canvas, MediaRecorder, and a local GIF89a Web Worker. Audio and video files never leave your device.';

const ACTIVE_MEDIA_STUDIO_PRIVACY_NOTE =
  'Runs on demand in a browser Web Worker using Mediabunny and browser codecs. Your media stays on this device and is never uploaded; results are created only when you explicitly download them.';

const ACTIVE_DEVELOPER_NETWORK_NOTE = 'Requests are sent directly from your browser to the API endpoint you choose. Request data and authorization headers are shared with that endpoint; TuttoTools does not proxy or store them. Browser CORS rules apply.';

const ACTIVE_SECURITY_PRIVACY_NOTE =
  'Runs 100% locally in your browser using native Web Crypto APIs and local header inspection. Passwords, keys, checksums, and files are never stored or transmitted.';

const ACTIVE_ADVANCED_DATA_PRIVACY_NOTE =
  'Runs 100% locally in your browser. CSV, JSON, XML, Excel and SQLite files are processed on this device and are never uploaded.';

const JsonDiffCheckerTool = lazy(() => import('../tools/developer/JsonDiffCheckerTool'));
const ApiRequestBuilderTool = lazy(() => import('../tools/developer/ApiRequestBuilderTool'));
const CreativeStudioCanvasTool = lazy(() => import('../tools/image/CreativeStudioCanvasTool'));
const YouTubeThumbnailStudio = lazy(
  () => import('../tools/image/thumbnail/YouTubeThumbnailStudio'),
);

const WordCounterTool = lazy(() => import('../tools/text/WordCounterTool'));
const CharacterCounterTool = lazy(() => import('../tools/text/CharacterCounterTool'));
const CaseConverterTool = lazy(() => import('../tools/text/CaseConverterTool'));
const RemoveDuplicateLinesTool = lazy(() => import('../tools/text/RemoveDuplicateLinesTool'));
const TextSorterTool = lazy(() => import('../tools/text/TextSorterTool'));
const FindReplaceTool = lazy(() => import('../tools/text/FindReplaceTool'));
const WhitespaceCleanerTool = lazy(() => import('../tools/text/WhitespaceCleanerTool'));
const LineCounterTool = lazy(() => import('../tools/text/LineCounterTool'));
const LoremIpsumGeneratorTool = lazy(() => import('../tools/text/LoremIpsumGeneratorTool'));
const TextReverserTool = lazy(() => import('../tools/text/TextReverserTool'));

// Phase 8 — Design Tools (#76–#83)
const ColorPickerTool = lazy(() => import('../tools/design/ColorPickerTool'));
const ColorPaletteGeneratorTool = lazy(() => import('../tools/design/ColorPaletteGeneratorTool'));
const GradientGeneratorTool = lazy(() => import('../tools/design/GradientGeneratorTool'));
const CssShadowGeneratorTool = lazy(() => import('../tools/design/CssShadowGeneratorTool'));
const BorderRadiusGeneratorTool = lazy(() => import('../tools/design/BorderRadiusGeneratorTool'));
const CssButtonGeneratorTool = lazy(() => import('../tools/design/CssButtonGeneratorTool'));
const ContrastCheckerTool = lazy(() => import('../tools/design/ContrastCheckerTool'));
const ColorConverterTool = lazy(() => import('../tools/design/ColorConverterTool'));

// Phase 8 — QR & Barcode Tools (#84–#88)
const QrCodeGeneratorTool = lazy(() => import('../tools/qr/QrCodeGeneratorTool'));
const QrCodeScannerTool = lazy(() => import('../tools/qr/QrCodeScannerTool'));
const WifiQrGeneratorTool = lazy(() => import('../tools/qr/WifiQrGeneratorTool'));
const VCardQrGeneratorTool = lazy(() => import('../tools/qr/VCardQrGeneratorTool'));
const BarcodeGeneratorTool = lazy(() => import('../tools/qr/BarcodeGeneratorTool'));
const UpiQrGeneratorTool = lazy(() => import('../tools/qr/UpiQrGeneratorTool'));

// Phase 8 — Productivity Tools (#99–#106)
const UnitConverterTool = lazy(() => import('../tools/productivity/UnitConverterTool'));
const CurrencyCalculatorTool = lazy(() => import('../tools/productivity/CurrencyCalculatorTool'));
const StopwatchTool = lazy(() => import('../tools/productivity/StopwatchTool'));
const CountdownTimerTool = lazy(() => import('../tools/productivity/CountdownTimerTool'));
const PassportPhotoMakerTool = lazy(() => import('../tools/image/PassportPhotoMakerTool'));
const DateCalculatorTool = lazy(() => import('../tools/productivity/DateCalculatorTool'));
const CalendarGeneratorTool = lazy(() => import('../tools/productivity/CalendarGeneratorTool'));
const WorldClockTool = lazy(() => import('../tools/productivity/WorldClockTool'));
const DailyPlannerTool = lazy(() => import('../tools/productivity/DailyPlannerTool'));
const BatchFileRenamerTool = lazy(() => import('../tools/productivity/BatchFileRenamerTool'));
const AdvancedPdfStudioTool = lazy(() => import('../tools/pdf/AdvancedPdfStudioTool'));
const PdfRedactionStudioTool = lazy(() => import('../tools/pdf/PdfRedactionStudioTool'));
const PhotoEditorStudioTool = lazy(() => import('../tools/image/PhotoEditorStudioTool'));
const MemeMakerTool = lazy(() => import('../tools/image/MemeMakerTool'));
const MediaStudioTool = lazy(() => import('../tools/media/MediaStudioTool'));
const DocumentStudioTool = lazy(() => import('../tools/productivity/DocumentStudioTool'));
const AdvancedDataStudioTool = lazy(() => import('../tools/data/AdvancedDataStudioTool'));
const ExcelToWordTool = lazy(() => import('../tools/data/ExcelToWordTool'));
const ExcelCsvToJsonHtmlTool = lazy(() => import('../tools/data/ExcelCsvToJsonHtmlTool'));
const WordImagesToPdfTool = lazy(() => import('../tools/pdf/WordImagesToPdfTool'));
const PdfToWordTextTool = lazy(() => import('../tools/pdf/PdfToWordTextTool'));
const WebsiteSeoStudioTool = lazy(() => import('../tools/seo/WebsiteSeoStudioTool'));
const GstinValidatorTool = lazy(() => import('../tools/business/GstinValidatorTool'));
const HsnSacFinderTool = lazy(() => import('../tools/business/HsnSacFinderTool'));
const InventoryLabelMakerTool = lazy(() => import('../tools/business/InventoryLabelMakerTool'));
const PdfTableExtractorTool = lazy(() => import('../tools/pdf/PdfTableExtractorTool'));
const PdfBookletMakerTool = lazy(() => import('../tools/pdf/PdfBookletMakerTool'));

// Phase 9 — Media Tools (#89–#93)
const AudioConverterTool = lazy(() => import('../tools/media/AudioConverterTool'));
const AudioTrimmerTool = lazy(() => import('../tools/media/AudioTrimmerTool'));
const VideoTrimmerTool = lazy(() => import('../tools/media/VideoTrimmerTool'));
const VideoToGifTool = lazy(() => import('../tools/media/VideoToGifTool'));
const VideoCompressorTool = lazy(() => import('../tools/media/VideoCompressorTool'));

// Phase 30 — Social Media Tools (#132–#140)
const VideoToAudioConverterTool = lazy(() => import('../tools/social/VideoToAudioConverterTool'));
const VideoFormatConverterTool = lazy(() => import('../tools/social/VideoFormatConverterTool'));
const SocialMediaImageSaverTool = lazy(() => import('../tools/social/SocialMediaImageSaverTool'));

// Phase 9 — Security Tools (#94–#98)
const PasswordGeneratorTool = lazy(() => import('../tools/security/PasswordGeneratorTool'));
const FileSignatureInspectorTool = lazy(() => import('../tools/security/FileSignatureInspectorTool'));
const FileChecksumCalculatorTool = lazy(() => import('../tools/security/FileChecksumCalculatorTool'));
const SecureRandomGeneratorTool = lazy(() => import('../tools/security/SecureRandomGeneratorTool'));
const TextEncodingDecodingTool = lazy(() => import('../tools/security/TextEncodingDecodingTool'));

// Phase 32 — Expanded Investment, Interest, Stock & Forex Calculators (#141–#144)
const SipMutualFundCalculatorTool = lazy(
  () => import('../tools/calculators/SipMutualFundCalculatorTool'),
);
const FdRdPpfCalculatorTool = lazy(
  () => import('../tools/calculators/FdRdPpfCalculatorTool'),
);
const StockMarketCalculatorTool = lazy(
  () => import('../tools/calculators/StockMarketCalculatorTool'),
);
const MultiCurrencyForexCalculatorTool = lazy(
  () => import('../tools/calculators/MultiCurrencyForexCalculatorTool'),
);

// Phase 33 — Screen Recorder, ZIP Archive & Resume Builder (#145–#147)
const ScreenRecorderTool = lazy(() => import('../tools/media/ScreenRecorderTool'));
const ZipArchiveTool = lazy(() => import('../tools/productivity/ZipArchiveTool'));
const ResumeBuilderTool = lazy(() => import('../tools/business/ResumeBuilderTool'));

// Phase 34 — Converters, Math, Finance, Health & Date Calculators (#148–#159)
const BytesConverterTool = lazy(() => import('../tools/productivity/BytesConverterTool'));
const AspectRatioCalculatorTool = lazy(
  () => import('../tools/calculators/AspectRatioCalculatorTool'),
);
const ScientificCalculatorProTool = lazy(
  () => import('../tools/calculators/ScientificCalculatorProTool'),
);
const TipCalculatorTool = lazy(() => import('../tools/calculators/TipCalculatorTool'));
const SplitBillCalculatorTool = lazy(() => import('../tools/calculators/SplitBillCalculatorTool'));
const AreaConverterTool = lazy(() => import('../tools/productivity/AreaConverterTool'));
const PrimeNumberCheckerTool = lazy(() => import('../tools/calculators/PrimeNumberCheckerTool'));
const EventCountdownTool = lazy(() => import('../tools/productivity/EventCountdownTool'));
const AddSubtractDaysCalculatorTool = lazy(
  () => import('../tools/calculators/AddSubtractDaysCalculatorTool'),
);
const BmiCalculatorTool = lazy(() => import('../tools/calculators/BmiCalculatorTool'));
const RoiCalculatorTool = lazy(() => import('../tools/calculators/RoiCalculatorTool'));
const FreelanceRateCalculatorTool = lazy(
  () => import('../tools/calculators/FreelanceRateCalculatorTool'),
);

// Phase 35 — Education Tools (#160–#169)
const StudyPlannerTool = lazy(() => import('../tools/education/StudyPlannerTool'));
const FlashcardMakerTool = lazy(() => import('../tools/education/FlashcardMakerTool'));
const QuizMakerTool = lazy(() => import('../tools/education/QuizMakerTool'));
const ExamPreparationTrackerTool = lazy(
  () => import('../tools/education/ExamPreparationTrackerTool'),
);
const StudyFocusTimerTool = lazy(() => import('../tools/education/StudyFocusTimerTool'));
const CgpaToPercentageTool = lazy(() => import('../tools/education/CgpaToPercentageTool'));
const SgpaToCgpaTool = lazy(() => import('../tools/education/SgpaToCgpaTool'));
const StudentGradeCalculatorTool = lazy(
  () => import('../tools/education/StudentGradeCalculatorTool'),
);
const ExamMarksPercentageTool = lazy(
  () => import('../tools/education/ExamMarksPercentageTool'),
);
const AttendanceCalculatorTool = lazy(
  () => import('../tools/education/AttendanceCalculatorTool'),
);
const SmartNotesOrganizerTool = lazy(
  () => import('../tools/education/SmartNotesOrganizerTool'),
);
const AssignmentWorksheetMakerTool = lazy(
  () => import('../tools/education/AssignmentWorksheetMakerTool'),
);
const CitationGeneratorTool = lazy(() => import('../tools/education/CitationGeneratorTool'));
const EssayReadabilityCheckerTool = lazy(
  () => import('../tools/education/EssayReadabilityCheckerTool'),
);
const ScienceMathTool = lazy(() => import('../tools/education/ScienceMathTool'));
const TeacherClassroomTool = lazy(() => import('../tools/education/TeacherClassroomTool'));

export const TOOLS_PART_B: ToolDefinition[] = [
  // =========================================================================
  // CATEGORY 7: TEXT TOOLS (10) — Phase 7 (Available)
  // =========================================================================
  {
    id: 'word-counter',
    number: 66,
    name: 'Word Counter',
    slug: 'word-counter',
    category: 'text',
    shortDescription: 'Count words, characters, sentences, paragraphs, and reading/speaking times live.',
    description:
      'Analyze any passage of text instantaneously for word count, grapheme-safe character counts (with and without spaces), sentences, paragraphs, and estimated reading (~200 wpm) and speaking (~130 wpm) times.',
    keywords: ['word counter', 'word count', 'reading time', 'essay counter'],
    iconName: 'Type',
    status: 'available',
    phase: 7,
    popular: true,
    processingMode: 'browser-local',
    component: WordCounterTool,
    seo: {
      title: 'Word Counter — Words, Sentences & Reading Time Free | TuttoTools',
      description: 'Count words, characters, sentences, paragraphs, and reading time privately in your browser.',
    },
    instructions: [
      'Type, paste, or import a .txt file into the editor.',
      'Review live word, character, sentence, paragraph, and reading/speaking time metrics.',
    ],
    faqs: [
      {
        question: 'How is reading time estimated?',
        answer: 'Reading time uses ~200 words per minute and speaking time uses ~130 words per minute.',
      },
    ],
    privacyNote: ACTIVE_TEXT_PRIVACY_NOTE,
  },
  {
    id: 'character-counter',
    number: 67,
    name: 'Character Counter',
    slug: 'character-counter',
    category: 'text',
    shortDescription: 'Count Unicode graphemes, UTF-8 bytes, and custom or preset character limits.',
    description:
      'Measure exact Unicode grapheme character counts (with and without spaces), UTF-8 byte lengths, UTF-16 code units, and custom character limit deltas with optional preset buttons.',
    keywords: ['character counter', 'char count', 'utf8 bytes', 'letter counter', 'meta length'],
    iconName: 'AlignLeft',
    status: 'available',
    phase: 7,
    processingMode: 'browser-local',
    component: CharacterCounterTool,
    seo: {
      title: 'Character Counter — Unicode Graphemes & UTF-8 Bytes | TuttoTools',
      description: 'Count characters accurately with Unicode grapheme support, UTF-8 byte counts, and custom limits.',
    },
    instructions: [
      'Enter or paste text into the editor.',
      'Optionally enter a custom character limit or click a preset.',
      'Inspect grapheme count, without-spaces count, UTF-8 bytes, and remaining characters.',
    ],
    faqs: [
      {
        question: 'Are emoji and accented characters counted accurately?',
        answer: 'Yes. Grapheme segmentation counts multi-codepoint emoji and combining marks as single visible characters while separately showing exact UTF-8 byte length.',
      },
    ],
    privacyNote: ACTIVE_TEXT_PRIVACY_NOTE,
  },
  {
    id: 'case-converter',
    number: 68,
    name: 'Case Converter',
    slug: 'case-converter',
    category: 'text',
    shortDescription: 'Convert text between UPPER, lower, Title, Sentence, camelCase, PascalCase, snake_case, kebab-case, and Toggle.',
    description:
      'Transform prose, headings, or code identifiers across 9 text casing modes cleanly in your browser with instant copy and .txt export.',
    keywords: ['case converter', 'uppercase', 'title case', 'camelcase', 'snake case', 'kebab case'],
    iconName: 'CaseSensitive',
    status: 'available',
    phase: 7,
    processingMode: 'browser-local',
    component: CaseConverterTool,
    seo: {
      title: 'Case Converter — Title, Upper, Lower & Code Cases | TuttoTools',
      description: 'Convert text between sentence case, title case, uppercase, camelCase, PascalCase, snake_case, and kebab-case.',
    },
    instructions: [
      'Paste or import your source text.',
      'Click any of the 9 case transformation modes.',
      'Copy or download the converted result.',
    ],
    faqs: [
      {
        question: 'Does it preserve line breaks for code identifiers?',
        answer: 'Yes. camelCase, PascalCase, snake_case, and kebab-case transform each line independently so multi-line identifier lists stay aligned.',
      },
    ],
    privacyNote: ACTIVE_TEXT_PRIVACY_NOTE,
  },
  {
    id: 'remove-duplicate-lines',
    number: 69,
    name: 'Remove Duplicate Lines',
    slug: 'remove-duplicate-lines',
    category: 'text',
    shortDescription: 'Deduplicate multi-line lists while preserving original order and showing removed counts.',
    description:
      'Strip duplicate lines from lists, emails, or logs while keeping original order intact. Supports case sensitivity, whitespace trimming, and keeping first or last occurrences.',
    keywords: ['remove duplicate lines', 'deduplicate list', 'unique lines', 'dedup text'],
    iconName: 'ListFilter',
    status: 'available',
    phase: 7,
    processingMode: 'browser-local',
    component: RemoveDuplicateLinesTool,
    seo: {
      title: 'Remove Duplicate Lines — Order-Preserving List Deduplicator | TuttoTools',
      description: 'Remove duplicate lines from text lists with case sensitivity, whitespace trim, and exact removed counts.',
    },
    instructions: [
      'Paste or import one item per line.',
      'Configure case sensitivity, whitespace trimming, and Keep First vs. Keep Last.',
      'Review original, unique, and removed counts, then copy or download.',
    ],
    faqs: [
      {
        question: 'Does it preserve the original line order?',
        answer: 'Yes. Unique lines remain in their exact original sequence.',
      },
    ],
    privacyNote: ACTIVE_TEXT_PRIVACY_NOTE,
  },
  {
    id: 'text-sorter',
    number: 70,
    name: 'Text Sorter',
    slug: 'text-sorter',
    category: 'text',
    shortDescription: 'Sort lines alphabetically, numerically, naturally, or in reverse order.',
    description:
      'Order multi-line lists A–Z, Z–A, numerically, naturally (Item 2 before Item 10), or in reverse with optional case sensitivity, deduplication, and blank-line preservation.',
    keywords: ['text sorter', 'sort lines', 'alphabetize list', 'natural sort', 'numeric sort'],
    iconName: 'ArrowDownAZ',
    status: 'available',
    phase: 7,
    processingMode: 'browser-local',
    component: TextSorterTool,
    seo: {
      title: 'Text Sorter — Alphabetical, Natural & Numeric Line Sorter | TuttoTools',
      description: 'Sort text lines naturally, alphabetically, numerically, or in reverse locally in your browser.',
    },
    instructions: [
      'Paste your lines into the input area.',
      'Choose natural, alphabetical, numeric, or reverse sorting plus case/dedup options.',
      'Copy or download the sorted list.',
    ],
    faqs: [
      {
        question: 'What is natural sorting?',
        answer: 'Natural sorting compares embedded numbers by numeric value so "Item 2" appears before "Item 10".',
      },
    ],
    privacyNote: ACTIVE_TEXT_PRIVACY_NOTE,
  },
  {
    id: 'find-replace',
    number: 71,
    name: 'Find & Replace Text',
    slug: 'find-replace',
    category: 'text',
    shortDescription: 'Search and replace across text with match highlighting, preview, and safe regex mode.',
    description:
      'Bulk search and replace plain text or safe regular expressions with case-sensitive and whole-word toggles, live match counts, highlighted matches, and replacement preview before applying.',
    keywords: ['find and replace', 'find replace text', 'bulk replace', 'regex replace'],
    iconName: 'Replace',
    status: 'available',
    phase: 7,
    processingMode: 'browser-local',
    component: FindReplaceTool,
    seo: {
      title: 'Find & Replace Text — Highlight Matches & Safe Regex | TuttoTools',
      description: 'Search and replace words or safe regex patterns with live match highlighting and preview before applying.',
    },
    instructions: [
      'Paste or import your source text.',
      'Enter Find and Replace values and toggle Case-sensitive, Whole word, or Safe Regex.',
      'Inspect highlighted matches and preview output, then click Apply Replace All.',
    ],
    faqs: [
      {
        question: 'How does safe regex mode prevent browser freezes?',
        answer: 'Patterns with nested quantifiers, excessive lengths, or runaway execution times are cleanly rejected with an informative message.',
      },
    ],
    privacyNote: ACTIVE_TEXT_PRIVACY_NOTE,
  },
  {
    id: 'whitespace-cleaner',
    number: 72,
    name: 'Whitespace Cleaner',
    slug: 'whitespace-cleaner',
    category: 'text',
    shortDescription: 'Strip leading/trailing spaces, collapse repeated spaces, compress blank lines, and normalize tabs/EOLs.',
    description:
      'Clean up messy copied text from PDFs, emails, or code with fine-grained controls for leading/trailing line spaces, repeated spaces, extra blank lines, tabs, and LF/CRLF line endings.',
    keywords: ['whitespace cleaner', 'remove extra spaces', 'trim lines', 'normalize line endings'],
    iconName: 'RemoveFormatting',
    status: 'available',
    phase: 7,
    processingMode: 'browser-local',
    component: WhitespaceCleanerTool,
    seo: {
      title: 'Whitespace Cleaner — Strip Extra Spaces, Tabs & Blank Lines | TuttoTools',
      description: 'Clean redundant spaces, tabs, blank lines, and line endings locally in your browser.',
    },
    instructions: [
      'Paste messy text into the input editor.',
      'Toggle leading/trailing trim, space collapse, blank line compaction, tab handling, and LF/CRLF endings.',
      'Copy or download the cleaned text.',
    ],
    faqs: [
      {
        question: 'Can I normalize Windows CRLF line endings to Unix LF?',
        answer: 'Yes. Choose Unix/macOS (LF), Windows (CRLF), or Preserve original line endings.',
      },
    ],
    privacyNote: ACTIVE_TEXT_PRIVACY_NOTE,
  },
  {
    id: 'line-counter',
    number: 73,
    name: 'Line Counter',
    slug: 'line-counter',
    category: 'text',
    shortDescription: 'Count total lines, non-empty lines, blank lines, and longest/shortest/average line length.',
    description:
      'Inspect multi-line documents, logs, and lists instantaneously to measure total line count, non-empty lines, blank lines, longest line length, shortest non-empty line, and average line length.',
    keywords: ['line counter', 'count lines', 'non empty lines', 'blank lines'],
    iconName: 'Hash',
    status: 'available',
    phase: 7,
    processingMode: 'browser-local',
    component: LineCounterTool,
    seo: {
      title: 'Line Counter — Count Total, Non-Empty & Blank Lines | TuttoTools',
      description: 'Count total lines, non-empty lines, blank lines, and longest/shortest line statistics locally.',
    },
    instructions: [
      'Paste or import multi-line text.',
      'View live total, non-empty, blank, longest, shortest, and average line metrics.',
    ],
    faqs: [
      {
        question: 'Are lines containing only spaces counted as blank?',
        answer: 'Yes. Whitespace-only lines are classified as blank lines so your non-empty count reflects meaningful content.',
      },
    ],
    privacyNote: ACTIVE_TEXT_PRIVACY_NOTE,
  },
  {
    id: 'lorem-ipsum-generator',
    number: 74,
    name: 'Lorem Ipsum Generator',
    slug: 'lorem-ipsum-generator',
    category: 'text',
    shortDescription: 'Generate classic Lorem Ipsum or neutral English placeholder paragraphs, sentences, or words.',
    description:
      'Create configurable placeholder copy by exact paragraph, sentence, or word count in either classic Latin Lorem Ipsum or clean neutral English layout copy.',
    keywords: ['lorem ipsum generator', 'placeholder text', 'dummy copy', 'mockup text'],
    iconName: 'TextQuote',
    status: 'available',
    phase: 7,
    processingMode: 'browser-local',
    component: LoremIpsumGeneratorTool,
    seo: {
      title: 'Lorem Ipsum Generator — Classic & Neutral Placeholder Copy | TuttoTools',
      description: 'Generate configurable Lorem Ipsum or neutral English placeholder paragraphs, sentences, and words.',
    },
    instructions: [
      'Choose Paragraphs, Sentences, or Words and enter your desired count.',
      'Pick Classic Lorem Ipsum or Neutral English placeholder copy.',
      'Copy or download the generated text.',
    ],
    faqs: [
      {
        question: 'When should I use Neutral English instead of classic Lorem Ipsum?',
        answer: 'Neutral English copy helps stakeholders evaluate real English word lengths and readability without distracting Latin words.',
      },
    ],
    privacyNote: ACTIVE_TEXT_PRIVACY_NOTE,
  },
  {
    id: 'text-reverser',
    number: 75,
    name: 'Text Reverser',
    slug: 'text-reverser',
    category: 'text',
    shortDescription: 'Reverse text, word order, line order, or each word safely with Unicode grapheme support.',
    description:
      'Reverse entire text strings, flip word order, reverse line order, or reverse characters within each word using Unicode grapheme segmentation so emoji and accented glyphs never corrupt.',
    keywords: ['text reverser', 'reverse string', 'reverse words', 'reverse lines', 'unicode safe'],
    iconName: 'ArrowLeftRight',
    status: 'available',
    phase: 7,
    processingMode: 'browser-local',
    component: TextReverserTool,
    seo: {
      title: 'Text Reverser — Unicode Grapheme-Safe String & Word Reverser | TuttoTools',
      description: 'Reverse full text, word order, lines, or characters per word safely without breaking Unicode emoji.',
    },
    instructions: [
      'Paste text into the input box.',
      'Choose Reverse Entire Text, Reverse Word Order, Reverse Line Order, or Reverse Each Word.',
      'Copy or download the reversed output.',
    ],
    faqs: [
      {
        question: 'Why does naive string reversal break emoji?',
        answer: 'Many emoji and ZWJ sequences consist of multiple UTF-16 code units. TuttoTools uses Intl.Segmenter grapheme clusters so every symbol stays intact when reversed.',
      },
    ],
    privacyNote: ACTIVE_TEXT_PRIVACY_NOTE,
  },

  // =========================================================================
  // CATEGORY 8: DESIGN TOOLS (8) — Phase 8 (Available)
  // =========================================================================
  {
    id: 'color-picker',
    number: 76,
    name: 'Color Picker',
    slug: 'color-picker',
    category: 'design',
    shortDescription: 'Pick colors interactively and copy HEX, RGB, HSL, and CSS values.',
    description:
      'Explore hue, saturation, and lightness visually, sample colors, inspect tints and shades, and copy CSS-ready color tokens.',
    keywords: ['color picker', 'hex color', 'rgb picker', 'hsl color'],
    iconName: 'Pipette',
    status: 'available',
    phase: 8,
    processingMode: 'browser-local',
    component: ColorPickerTool,
    seo: {
      title: 'Color Picker — HEX, RGB & HSL Values Free | TuttoTools',
      description: 'Pick colors visually and copy HEX, RGB, HSL, and shade ramps in one click.',
    },
    instructions: [
      'Select a color visually or paste an existing color code.',
      'Inspect generated tints, shades, and format conversions.',
      'Copy any color value or export the ramp as SVG/PNG.',
    ],
    faqs: [
      {
        question: 'Does it support alpha transparency?',
        answer: 'Yes. RGBA, HSLA, and 8-digit HEX formats are supported.',
      },
    ],
    privacyNote: ACTIVE_DESIGN_PRIVACY_NOTE,
  },
  {
    id: 'color-palette-generator',
    number: 77,
    name: 'Color Palette Generator',
    slug: 'color-palette-generator',
    category: 'design',
    shortDescription: 'Build harmonious complementary, analogous, and triadic color palettes.',
    description:
      'Generate balanced UI palettes from a base brand color using color theory rules, lock favorite swatches, and export CSS variables or JSON.',
    keywords: ['color palette', 'color scheme', 'brand colors', 'ui palette'],
    iconName: 'SwatchBook',
    status: 'available',
    phase: 8,
    processingMode: 'browser-local',
    component: ColorPaletteGeneratorTool,
    seo: {
      title: 'Color Palette Generator — Harmonious UI Schemes | TuttoTools',
      description: 'Generate harmonious color palettes from any seed color and export CSS variables.',
    },
    instructions: [
      'Pick a base color or shuffle a fresh palette.',
      'Switch between complementary, analogous, triadic, or monochrome harmonies.',
      'Export swatches as CSS custom properties, JSON, SVG, or PNG.',
    ],
    faqs: [
      {
        question: 'Can I lock specific swatches while regenerating the rest?',
        answer: 'Yes. Each swatch has a lock toggle so you can iterate cleanly.',
      },
    ],
    privacyNote: ACTIVE_DESIGN_PRIVACY_NOTE,
  },
  {
    id: 'gradient-generator',
    number: 78,
    name: 'Gradient Generator',
    slug: 'gradient-generator',
    category: 'design',
    shortDescription: 'Design linear and radial CSS gradients with multi-stop controls.',
    description:
      'Visually configure color stops, angle, and linear/radial/conic gradient types with instant live preview and copyable CSS code.',
    keywords: ['css gradient', 'gradient generator', 'linear gradient', 'background gradient'],
    iconName: 'Blend',
    status: 'available',
    phase: 8,
    processingMode: 'browser-local',
    component: GradientGeneratorTool,
    seo: {
      title: 'CSS Gradient Generator — Linear & Radial Gradients | TuttoTools',
      description: 'Design multi-stop CSS linear and radial gradients visually and copy clean CSS.',
    },
    instructions: [
      'Add or adjust color stops and angle.',
      'Preview the gradient at full scale.',
      'Copy the generated CSS `background` declaration or export PNG/SVG.',
    ],
    faqs: [
      {
        question: 'Can I add more than two color stops?',
        answer: 'Yes. Multi-stop gradients with adjustable stop positions (up to 8 stops) are supported.',
      },
    ],
    privacyNote: ACTIVE_DESIGN_PRIVACY_NOTE,
  },
  {
    id: 'css-shadow-generator',
    number: 79,
    name: 'CSS Shadow Generator',
    slug: 'css-shadow-generator',
    category: 'design',
    shortDescription: 'Craft layered box-shadow values visually and copy clean CSS.',
    description:
      'Adjust horizontal offset, vertical offset, blur, spread, opacity, and inset options to build soft modern elevation shadows.',
    keywords: ['box shadow generator', 'css shadow', 'elevation shadow'],
    iconName: 'Layers',
    status: 'available',
    phase: 8,
    processingMode: 'browser-local',
    component: CssShadowGeneratorTool,
    seo: {
      title: 'CSS Box Shadow Generator Online Free | TuttoTools',
      description: 'Visually design single or layered CSS box shadows and copy production CSS.',
    },
    instructions: [
      'Tune offset, blur, spread, and shadow color sliders.',
      'Stack multiple layers if desired.',
      'Copy the generated `box-shadow` CSS rule.',
    ],
    faqs: [
      {
        question: 'Can I preview shadows on both light and dark surfaces?',
        answer: 'Yes. Preview canvas background is adjustable so you can check contrast in light and dark themes.',
      },
    ],
    privacyNote: ACTIVE_DESIGN_PRIVACY_NOTE,
  },
  {
    id: 'border-radius-generator',
    number: 80,
    name: 'Border Radius Generator',
    slug: 'border-radius-generator',
    category: 'design',
    shortDescription: 'Adjust per-corner CSS border-radius values with instant visual feedback.',
    description:
      'Configure uniform or independent corner radii in pixels or percentages and copy concise shorthand CSS `border-radius` code.',
    keywords: ['border radius', 'rounded corners css', 'corner radius generator'],
    iconName: 'Square',
    status: 'available',
    phase: 8,
    processingMode: 'browser-local',
    component: BorderRadiusGeneratorTool,
    seo: {
      title: 'CSS Border Radius Generator Online Free | TuttoTools',
      description: 'Visually configure per-corner CSS border-radius rules and copy clean shorthand code.',
    },
    instructions: [
      'Drag sliders for all corners together or individually.',
      'Switch between px and % units or enable 8-value elliptical organic mode.',
      'Copy the resulting CSS.',
    ],
    faqs: [
      {
        question: 'Does it simplify identical corners into clean shorthand?',
        answer: 'Yes. When all four corners match, it outputs concise single-value shorthand.',
      },
    ],
    privacyNote: ACTIVE_DESIGN_PRIVACY_NOTE,
  },
  {
    id: 'css-button-generator',
    number: 81,
    name: 'CSS Button Generator',
    slug: 'css-button-generator',
    category: 'design',
    shortDescription: 'Style accessible buttons with hover states and export clean CSS.',
    description:
      'Configure button padding, typography, borders, radius, colors, and hover states visually, then copy semantic HTML and CSS.',
    keywords: ['css button generator', 'button maker', 'ui button css'],
    iconName: 'MousePointerClick',
    status: 'available',
    phase: 8,
    processingMode: 'browser-local',
    component: CssButtonGeneratorTool,
    seo: {
      title: 'CSS Button Generator — Accessible Button Styles | TuttoTools',
      description: 'Customize button styles, hover states, and focus rings visually and copy clean CSS.',
    },
    instructions: [
      'Customize button text, colors, padding, and border radius.',
      'Test hover and focus states in the live preview.',
      'Copy the HTML and CSS snippet.',
    ],
    faqs: [
      {
        question: 'Does the generated button include focus-visible styles?',
        answer: 'Yes. Keyboard focus outlines are included by default for accessibility.',
      },
    ],
    privacyNote: ACTIVE_DESIGN_PRIVACY_NOTE,
  },
  {
    id: 'contrast-checker',
    number: 82,
    name: 'Contrast Checker',
    slug: 'contrast-checker',
    category: 'design',
    shortDescription: 'Test foreground and background color contrast against WCAG AA and AAA.',
    description:
      'Verify exact WCAG 2.1 luminance contrast ratios for normal text, large text, and UI components so every interface stays readable.',
    keywords: ['contrast checker', 'wcag contrast', 'accessibility color', 'a11y'],
    iconName: 'Contrast',
    status: 'available',
    phase: 8,
    processingMode: 'browser-local',
    component: ContrastCheckerTool,
    seo: {
      title: 'WCAG Color Contrast Checker Online Free | TuttoTools',
      description: 'Check text and background color contrast ratios against WCAG AA and AAA accessibility standards.',
    },
    instructions: [
      'Enter foreground text color and background surface color.',
      'Review the exact contrast ratio and AA/AAA pass status.',
      'Adjust lightness or use Suggest Accessible Color until your target standard passes.',
    ],
    faqs: [
      {
        question: 'What ratio is required for WCAG AA normal text?',
        answer: 'At least 4.5:1 for normal body text and 3.0:1 for large text (18pt or 14pt bold).',
      },
    ],
    privacyNote: ACTIVE_DESIGN_PRIVACY_NOTE,
  },
  {
    id: 'color-converter',
    number: 83,
    name: 'HEX / RGB / HSL Converter',
    slug: 'color-converter',
    category: 'design',
    shortDescription: 'Convert color codes accurately between HEX, RGB, HSL, and HSV.',
    description:
      'Enter any valid HEX, RGB, or HSL color string to see instant synchronized conversions across all web color formats.',
    keywords: ['hex to rgb', 'rgb to hsl', 'color converter', 'css color format'],
    iconName: 'ArrowLeftRight',
    status: 'available',
    phase: 8,
    processingMode: 'browser-local',
    component: ColorConverterTool,
    seo: {
      title: 'HEX, RGB & HSL Color Converter Online Free | TuttoTools',
      description: 'Convert colors accurately between HEX, RGB, HSL, and HSV formats in your browser.',
    },
    instructions: [
      'Paste or type any HEX, RGB, or HSL value.',
      'Review the live swatch and synchronized format conversions.',
      'Copy any format with one click.',
    ],
    faqs: [
      {
        question: 'Does it accept 3-digit shorthand HEX like #36f?',
        answer: 'Yes. Both 3-digit and 6-digit (plus 4-digit and 8-digit alpha) HEX strings are expanded and converted cleanly.',
      },
    ],
    privacyNote: ACTIVE_DESIGN_PRIVACY_NOTE,
  },

  // =========================================================================
  // CATEGORY 9: QR AND BARCODE TOOLS (5) — Phase 8 (Available)
  // =========================================================================
  {
    id: 'qr-code-generator',
    number: 84,
    name: 'QR Code Generator',
    slug: 'qr-code-generator',
    category: 'qr',
    shortDescription: 'Create crisp SVG and PNG QR codes for URLs and plain text.',
    description:
      'Generate static, non-expiring QR codes locally with configurable size, quiet zone margin, colors, and error correction levels (L, M, Q, H).',
    keywords: ['qr code generator', 'create qr code', 'svg qr', 'free qr'],
    iconName: 'QrCode',
    status: 'available',
    phase: 8,
    popular: true,
    processingMode: 'browser-local',
    component: QrCodeGeneratorTool,
    seo: {
      title: 'QR Code Generator — Free Static PNG & SVG QR Codes | TuttoTools',
      description: 'Generate non-expiring PNG and SVG QR codes locally in your browser with no tracking redirects.',
    },
    instructions: [
      'Enter a URL, text message, email, phone, or SMS payload.',
      'Customize error correction level, size, and foreground/background colors.',
      'Download as high-resolution PNG or vector SVG.',
    ],
    faqs: [
      {
        question: 'Do TuttoTools QR codes expire or include tracking links?',
        answer: 'Never. Generated QR codes encode your exact destination directly and work forever without any intermediary server.',
      },
    ],
    privacyNote: ACTIVE_QR_PRIVACY_NOTE,
  },
  {
    id: 'qr-code-scanner',
    number: 85,
    name: 'QR Code Scanner',
    slug: 'qr-code-scanner',
    category: 'qr',
    shortDescription: 'Decode QR codes from uploaded images or your device camera locally.',
    description:
      'Scan QR codes from saved screenshots/photos or live webcam feed directly in your browser without sending camera frames to any server.',
    keywords: ['qr scanner', 'read qr code', 'decode qr from image'],
    iconName: 'ScanLine',
    status: 'available',
    phase: 8,
    processingMode: 'browser-local',
    component: QrCodeScannerTool,
    seo: {
      title: 'QR Code Scanner — Scan from Image or Camera Free | TuttoTools',
      description: 'Decode QR codes from uploaded images or your camera privately inside your browser.',
    },
    instructions: [
      'Upload an image containing a QR code or explicitly click Start Camera for local webcam scanning.',
      'View the safely escaped decoded text or URL.',
      'Copy the decoded payload or choose to open verified web links manually.',
    ],
    faqs: [
      {
        question: 'Will it automatically open scanned URLs?',
        answer: 'No. Decoded URLs are shown as plain text first so you can inspect them safely before deciding whether to visit.',
      },
    ],
    privacyNote: ACTIVE_QR_PRIVACY_NOTE,
    limitationsNote:
      'Live camera scanning requires HTTPS (or localhost) and explicit browser camera permission. Camera tracks stop automatically when a code is scanned, when you click Stop, or when you leave the page.',
  },
  {
    id: 'wifi-qr-generator',
    number: 86,
    name: 'Wi-Fi QR Generator',
    slug: 'wifi-qr-generator',
    category: 'qr',
    shortDescription: 'Generate scannable Wi-Fi login QR codes for guests and offices.',
    description:
      'Encode your network SSID, encryption type (WPA/WPA2, WEP, or Open), and password into a printable QR card locally—never transmitting Wi-Fi credentials.',
    keywords: ['wifi qr code', 'share wifi qr', 'guest wifi card'],
    iconName: 'Wifi',
    status: 'available',
    phase: 8,
    processingMode: 'browser-local',
    component: WifiQrGeneratorTool,
    seo: {
      title: 'Wi-Fi QR Code Generator — Private Local Creation | TuttoTools',
      description: 'Create printable Wi-Fi access QR codes locally in your browser without sending passwords online.',
    },
    instructions: [
      'Enter Wi-Fi network name (SSID), security type, and password.',
      'Preview the scannable QR code.',
      'Download as PNG or SVG or print your guest Wi-Fi card.',
    ],
    faqs: [
      {
        question: 'Is my Wi-Fi password sent to any server?',
        answer: 'No. The QR code is rendered entirely on your device and never stored in browser localStorage.',
      },
    ],
    privacyNote: ACTIVE_QR_PRIVACY_NOTE,
  },
  {
    id: 'vcard-qr-generator',
    number: 87,
    name: 'vCard QR Generator',
    slug: 'vcard-qr-generator',
    category: 'qr',
    shortDescription: 'Create scannable digital contact card QR codes for business cards.',
    description:
      'Package your name, organization, phone, email, website, and address into a standard vCard QR code that phones save directly to contacts.',
    keywords: ['vcard qr', 'contact qr code', 'business card qr'],
    iconName: 'Contact',
    status: 'available',
    phase: 8,
    processingMode: 'browser-local',
    component: VCardQrGeneratorTool,
    seo: {
      title: 'vCard QR Code Generator — Digital Contact QR Free | TuttoTools',
      description: 'Generate standard vCard QR codes for business cards locally in your browser.',
    },
    instructions: [
      'Enter the contact fields you want to share.',
      'Generate the vCard QR code and test-scan it with your phone.',
      'Download PNG or SVG for print or digital use.',
    ],
    faqs: [
      {
        question: 'Does it work on both iOS and Android cameras?',
        answer: 'Yes. Standard vCard 3.0 formatting is natively recognized by modern iOS and Android camera apps.',
      },
    ],
    privacyNote: ACTIVE_QR_PRIVACY_NOTE,
  },
  {
    id: 'barcode-generator',
    number: 88,
    name: 'Barcode Generator',
    slug: 'barcode-generator',
    category: 'qr',
    shortDescription: 'Generate Code 128, EAN-13, UPC, and Code 39 barcodes as SVG or PNG.',
    description:
      'Create standards-compliant linear barcodes with automatic check-digit validation, customizable labels, and sharp vector SVG or PNG export.',
    keywords: ['barcode generator', 'code 128', 'ean 13', 'upc barcode'],
    iconName: 'Barcode',
    status: 'available',
    phase: 8,
    processingMode: 'browser-local',
    component: BarcodeGeneratorTool,
    seo: {
      title: 'Barcode Generator — Code 128, EAN-13 & UPC Free | TuttoTools',
      description: 'Generate crisp linear barcodes (Code 128, EAN-13, UPC, Code 39) as SVG or PNG locally.',
    },
    instructions: [
      'Choose the barcode symbology (Code 128, EAN-13, EAN-8, UPC-A, Code 39, or ITF-14).',
      'Enter valid data and adjust bar width/height.',
      'Download as vector SVG or high-resolution PNG.',
    ],
    faqs: [
      {
        question: 'Does it validate EAN-13 and UPC check digits?',
        answer: 'Yes. GS1 Mod-10 check digits are validated or automatically appended when you provide the base data digits.',
      },
    ],
    privacyNote: ACTIVE_QR_PRIVACY_NOTE,
    limitationsNote:
      'Supports 6 linear barcode standards: Code 128, EAN-13, EAN-8, UPC-A, Code 39, and ITF-14.',
  },

  // =========================================================================
  // CATEGORY 10: MEDIA TOOLS (5) — Phase 9 (Available)
  // =========================================================================
  {
    id: 'audio-converter',
    number: 89,
    name: 'Audio Converter',
    slug: 'audio-converter',
    category: 'media',
    shortDescription: 'Convert supported audio files to lossless WAV or browser-supported WebM/OGG/M4A locally.',
    description:
      'Decode browser-supported audio files locally via the Web Audio API, optionally resample or mix Mono/Stereo, and encode genuine 16/32-bit PCM WAV or browser-supported MediaRecorder formats with batch ZIP export.',
    keywords: ['audio converter', 'convert audio', 'mp3 to wav', 'browser audio', 'wav converter'],
    iconName: 'Music',
    status: 'available',
    phase: 9,
    processingMode: 'browser-local',
    component: AudioConverterTool,
    seo: {
      title: 'Audio Converter — Browser-Based WAV & Audio Conversion | TuttoTools',
      description: 'Convert supported audio clips locally to PCM WAV or browser-encoded WebM/OGG/M4A using Web Audio APIs.',
    },
    instructions: [
      'Drop one or more audio files supported by your browser (MP3, WAV, OGG, M4A, FLAC, WebM).',
      'Choose target output format, sample rate, channels, and bitrate (for compressed formats).',
      'Convert locally and download individual files or a batch ZIP archive.',
    ],
    faqs: [
      {
        question: 'Are all audio codecs supported in every browser?',
        answer: 'Input decoding depends on codecs built into your browser. Lossless 16-bit and 32-bit PCM WAV export works universally offline; compressed WebM/OGG/M4A formats appear only when natively supported by your browser’s MediaRecorder.',
      },
    ],
    privacyNote: ACTIVE_MEDIA_PRIVACY_NOTE,
    limitationsNote:
      'TuttoTools performs genuine decoding and re-encoding (never fake renaming). WAV encodes instantaneously offline; compressed MediaRecorder formats encode in real time. MP3 encoding is omitted because browsers lack a native MP3 encoder.',
  },
  {
    id: 'audio-trimmer',
    number: 90,
    name: 'Audio Trimmer',
    slug: 'audio-trimmer',
    category: 'media',
    shortDescription: 'Cut start and end points on audio clips with a decoded waveform preview.',
    description:
      'Visualize your decoded audio waveform locally, set exact start and end timestamps, audition the selected segment, and export sample-accurate trimmed WAV or browser-supported audio.',
    keywords: ['audio trimmer', 'cut audio', 'trim mp3', 'clip audio', 'waveform trimmer'],
    iconName: 'AudioWaveform',
    status: 'available',
    phase: 9,
    processingMode: 'browser-local',
    component: AudioTrimmerTool,
    seo: {
      title: 'Audio Trimmer — Cut Audio Clips in Your Browser | TuttoTools',
      description: 'Trim audio files visually with a waveform preview locally in your browser.',
    },
    instructions: [
      'Load a browser-decodable audio file (up to 100 MB).',
      'Adjust start and end timestamps and preview the highlighted waveform segment.',
      'Export the trimmed clip as lossless WAV or a supported compressed format.',
    ],
    faqs: [
      {
        question: 'Does trimming preserve audio quality?',
        answer: 'Yes. Exporting as 16-bit or 32-bit PCM WAV preserves the full decoded sample accuracy without lossy re-compression.',
      },
    ],
    privacyNote: ACTIVE_MEDIA_PRIVACY_NOTE,
    limitationsNote:
      'Relies on browser Web Audio decoding; supported input codecs vary slightly across Chrome, Firefox, and Safari. Recommended for clips under 30 minutes.',
  },
  {
    id: 'video-trimmer',
    number: 91,
    name: 'Video Trimmer',
    slug: 'video-trimmer',
    category: 'media',
    shortDescription: 'Trim start and end segments of supported browser video files locally.',
    description:
      'Preview a local video, choose exact start and end timestamps, audition the selected segment, and re-encode the trimmed clip locally in a browser-supported container with optional audio preservation.',
    keywords: ['video trimmer', 'cut video', 'clip video online', 'trim mp4'],
    iconName: 'Film',
    status: 'available',
    phase: 9,
    processingMode: 'browser-local',
    component: VideoTrimmerTool,
    seo: {
      title: 'Video Trimmer — Trim Video Clips Locally | TuttoTools',
      description: 'Trim supported video files directly in your browser without uploading large files.',
    },
    instructions: [
      'Select a browser-playable video file (MP4, WebM, or MOV up to 200 MB).',
      'Set start and end timestamps and preview the selected segment.',
      'Choose an available container/codec and export the trimmed video locally.',
    ],
    faqs: [
      {
        question: 'Is this lossless stream-copy trimming or re-encoding?',
        answer: 'Browser-local trimming re-encodes the selected segment in real time using Canvas + MediaRecorder so it works with zero server uploads and zero heavy WASM downloads.',
      },
    ],
    privacyNote: ACTIVE_MEDIA_PRIVACY_NOTE,
    limitationsNote:
      'Uses real-time browser Canvas + MediaRecorder re-encoding (not lossless stream-copy). Output formats (WebM/MP4) and audio capture support vary by browser; capped at 3 minutes per export.',
  },
  {
    id: 'video-to-gif',
    number: 92,
    name: 'Video to GIF',
    slug: 'video-to-gif',
    category: 'media',
    shortDescription: 'Turn short video segments into looping animated GIF89a files in a Web Worker.',
    description:
      'Extract a short time range from a local video, configure frame rate, width, color palette, and quantization quality, and encode a genuine animated GIF89a off the main thread in a Web Worker.',
    keywords: ['video to gif', 'mp4 to gif', 'gif maker', 'animated gif'],
    iconName: 'Clapperboard',
    status: 'available',
    phase: 9,
    processingMode: 'browser-local',
    component: VideoToGifTool,
    seo: {
      title: 'Video to GIF Converter — Browser-Based GIF Maker | TuttoTools',
      description: 'Convert short video clips into animated GIFs locally with adjustable FPS, width, and palette.',
    },
    instructions: [
      'Load a browser-playable video clip (up to 200 MB).',
      'Choose a segment up to 15 seconds, frame rate (2–20 FPS), width, and color count.',
      'Generate the GIF89a in a background worker, preview it, and download.',
    ],
    faqs: [
      {
        question: 'Why are clips capped at 15 seconds and 300 frames?',
        answer: 'Animated GIFs store indexed frames and grow quickly in memory. Hard limits (15s, 300 frames, 960px max width) keep your browser responsive and prevent out-of-memory crashes.',
      },
    ],
    privacyNote: ACTIVE_MEDIA_PRIVACY_NOTE,
    limitationsNote:
      'Capped at 15 seconds, 300 frames, and 960px width for browser memory safety. Video decoding depends on codecs supported natively by your browser.',
  },
  {
    id: 'video-compressor',
    number: 93,
    name: 'Video Compressor',
    slug: 'video-compressor',
    category: 'media',
    shortDescription: 'Re-encode supported browser videos at lower bitrate or resolution with honest size reporting.',
    description:
      'Reduce video file size locally by scaling dimensions and lowering target video/audio bitrate via Canvas + MediaRecorder, reporting actual measured output size and true percentage reduction.',
    keywords: ['video compressor', 'shrink video', 'reduce video size', 'compress mp4'],
    iconName: 'Video',
    status: 'available',
    phase: 9,
    processingMode: 'browser-local',
    component: VideoCompressorTool,
    seo: {
      title: 'Video Compressor — Browser-Based Video Compression | TuttoTools',
      description: 'Shrink supported video files locally in your browser by adjusting resolution and bitrate.',
    },
    instructions: [
      'Select a browser-playable video file (up to 200 MB, 4 minutes max).',
      'Pick target resolution (720p, 480p, 360p, or Original) and bitrate preset.',
      'Compress locally, review the measured before/after size, and download.',
    ],
    faqs: [
      {
        question: 'Why might an already compressed video not get smaller?',
        answer: 'If your source video already uses a very low bitrate, re-encoding at a higher preset can produce a larger file. TuttoTools always measures the real output and tells you honestly if it did not shrink.',
      },
    ],
    privacyNote: ACTIVE_MEDIA_PRIVACY_NOTE,
    limitationsNote:
      'Runs in real time via browser MediaRecorder (capped at 4 minutes / 200 MB). Available output containers (WebM VP9/VP8 or MP4 H.264) vary by browser.',
  },

  // =========================================================================
  // CATEGORY 11: SECURITY TOOLS (5) — Phase 9 (Available)
  // =========================================================================
  {
    id: 'password-generator',
    number: 94,
    name: 'Password Generator',
    slug: 'password-generator',
    category: 'security',
    shortDescription: 'Generate cryptographically strong passwords locally with unbiased Web Crypto sampling.',
    description:
      'Create high-entropy passwords with configurable length, character classes, ambiguity exclusion, custom sets, and batch output using `crypto.getRandomValues()` with rejection sampling—never stored or transmitted.',
    keywords: ['password generator', 'strong password', 'random password', 'web crypto'],
    iconName: 'Key',
    status: 'available',
    phase: 9,
    popular: true,
    processingMode: 'browser-local',
    component: PasswordGeneratorTool,
    seo: {
      title: 'Password Generator — Secure Web Crypto Passwords | TuttoTools',
      description: 'Generate strong cryptographic passwords locally using the browser Web Crypto API.',
    },
    instructions: [
      'Set desired password length (4–128), quantity, character classes, or a custom character set.',
      'Review entropy bits and strength assumptions.',
      'Copy any individual password, Copy All, or download as .txt.',
    ],
    faqs: [
      {
        question: 'Does TuttoTools save generated passwords anywhere?',
        answer: 'Never. Passwords exist strictly in volatile browser memory, are never written to localStorage, and vanish when you clear or close the page.',
      },
    ],
    privacyNote: ACTIVE_SECURITY_PRIVACY_NOTE,
  },
  {
    id: 'file-signature-inspector',
    number: 95,
    name: 'File Type & Signature Inspector',
    slug: 'file-signature-inspector',
    category: 'security',
    shortDescription: 'Inspect local binary magic bytes, detect extension mismatches, and preview hex headers.',
    description:
      'Examine the first 256 bytes of any local file to identify its true binary magic-byte signature, compare against its filename extension and browser MIME type, flag disguised executables, and view a safe hex/ASCII header dump.',
    keywords: [
      'file signature inspector',
      'magic bytes',
      'file type detector',
      'hex header viewer',
      'extension mismatch',
    ],
    iconName: 'FileSearch',
    status: 'available',
    phase: 9,
    processingMode: 'browser-local',
    component: FileSignatureInspectorTool,
    seo: {
      title: 'File Type & Signature Inspector — Local Magic-Byte Checker | TuttoTools',
      description: 'Inspect local file magic bytes, detect spoofed extensions, and view hex headers without uploading or executing files.',
    },
    instructions: [
      'Drop or select any local file (only the first 256 header bytes are read).',
      'Review the detected magic-byte format, reliable MIME type, and extension match/mismatch status.',
      'Inspect the hexadecimal and safe ASCII header dump or copy the report.',
    ],
    faqs: [
      {
        question: 'Does a matching file signature mean the file is safe from malware?',
        answer: 'No. Magic-byte inspection only verifies container header consistency and spots renamed extensions—it does not scan for viruses, macros, or embedded exploits.',
      },
      {
        question: 'Where is the SHA Hash Generator?',
        answer: 'SHA-256, SHA-384, and SHA-512 text & file hashing is provided by TuttoTools’s Hash Generator (/tools/hash-generator) and File Checksum Calculator (/tools/file-checksum-calculator) to avoid duplicate tools.',
      },
    ],
    privacyNote: ACTIVE_SECURITY_PRIVACY_NOTE,
    limitationsNote:
      'Identifies common container magic bytes only; does not execute, extract, or scan files for malware. Matching headers do not prove file safety.',
  },
  {
    id: 'file-checksum-calculator',
    number: 96,
    name: 'File Checksum Calculator',
    slug: 'file-checksum-calculator',
    category: 'security',
    shortDescription: 'Compute and verify SHA-256, SHA-384, and SHA-512 file checksums locally.',
    description:
      'Hash local downloads or release archives inside your browser via Web Crypto, compare against an expected reference digest for instant match/mismatch verification, and export a checksum report.',
    keywords: ['file checksum', 'sha256 file', 'sha512 verify', 'verify download', 'file hash'],
    iconName: 'FileDigit',
    status: 'available',
    phase: 9,
    processingMode: 'browser-local',
    component: FileChecksumCalculatorTool,
    seo: {
      title: 'File Checksum Calculator — Verify SHA-256 / SHA-512 Locally | TuttoTools',
      description: 'Calculate and verify SHA-256, SHA-384, and SHA-512 checksums for local files without uploading them.',
    },
    instructions: [
      'Drop or select a local file (up to 150 MB single-buffer Web Crypto limit).',
      'Optionally paste an expected SHA-256, SHA-384, or SHA-512 hex digest to verify an exact match.',
      'Copy individual digests or download a formatted checksum report.',
    ],
    faqs: [
      {
        question: 'Does a matching checksum prove a file is malware-free?',
        answer: 'No. A matching hash confirms byte-for-byte equality against the reference checksum you supplied; it does not scan the file for malware.',
      },
    ],
    privacyNote: ACTIVE_SECURITY_PRIVACY_NOTE,
    limitationsNote:
      'Uses native Web Crypto SubtleCrypto.digest (150 MB single-buffer browser safeguard). Legacy MD5 and SHA-1 are intentionally excluded from security verification.',
  },
  {
    id: 'secure-random-generator',
    number: 97,
    name: 'Secure Random Generator',
    slug: 'secure-random-generator',
    category: 'security',
    shortDescription: 'Generate cryptographic hex keys, Base64URL tokens, bytes, UUID v4, and unbiased integers.',
    description:
      'Produce unbiased bounded integers via rejection sampling, cryptographic hex keys, Base64/Base64URL tokens, raw byte arrays, and RFC 4122 UUID v4 identifiers using `crypto.getRandomValues()`.',
    keywords: ['secure random', 'hex token generator', 'random bytes', 'secret key', 'csprng'],
    iconName: 'Dices',
    status: 'available',
    phase: 9,
    processingMode: 'browser-local',
    component: SecureRandomGeneratorTool,
    seo: {
      title: 'Secure Random Token & Number Generator | TuttoTools',
      description: 'Generate cryptographically secure hex keys, Base64URL tokens, random bytes, UUID v4, and unbiased integers via Web Crypto.',
    },
    instructions: [
      'Select output mode: Bounded Integers, Hex Tokens, Base64URL, Base64, Random Bytes, or UUID v4.',
      'Configure quantity, byte length, or min/max integer bounds and generate.',
      'Copy or download values directly from your browser.',
    ],
    faqs: [
      {
        question: 'Why does TuttoTools use rejection sampling instead of modulo (%) for integers?',
        answer: 'Simple modulo introduces slight statistical bias when 2^32 is not evenly divisible by the range size. Rejection sampling discards out-of-range draws so every integer has exact uniform probability.',
      },
    ],
    privacyNote: ACTIVE_SECURITY_PRIVACY_NOTE,
  },
  {
    id: 'text-encoding-decoding',
    number: 98,
    name: 'Text Encoding / Decoding Tool',
    slug: 'text-encoding-decoding',
    category: 'security',
    shortDescription: 'Encode and decode Base64, URL, HTML entities, Unicode escapes, and UTF-8 Hex.',
    description:
      'Safely transform UTF-8 text across Base64/Base64URL, URL encoding, HTML entities, Unicode escapes, and hexadecimal byte strings with strict invalid-input diagnostics and clear encoding-vs-encryption guidance.',
    keywords: ['text encoder', 'base64 decode', 'html entities', 'hex decoder', 'unicode escape'],
    iconName: 'Binary',
    status: 'available',
    phase: 9,
    processingMode: 'browser-local',
    component: TextEncodingDecodingTool,
    seo: {
      title: 'Text Encoding & Decoding Tool — Base64, URL, HTML, Unicode & Hex | TuttoTools',
      description: 'Encode and decode Base64, URL encoding, HTML entities, Unicode escapes, and UTF-8 hex locally.',
    },
    instructions: [
      'Choose the encoding format (Base64, URL, HTML Entities, Unicode Escapes, or Hex) and Encode/Decode direction.',
      'Paste UTF-8 text to view live transformed output and byte counts.',
      'Swap input/output, copy to clipboard, or download as .txt.',
    ],
    faqs: [
      {
        question: 'Does encoding protect confidential data?',
        answer: 'No. Encoding is completely reversible without a secret key and only transforms data representation for transport or escaping—never use it for confidentiality or password storage.',
      },
    ],
    privacyNote: ACTIVE_SECURITY_PRIVACY_NOTE,
  },

  // =========================================================================
  // CATEGORY 12: PRODUCTIVITY TOOLS (8) — Phase 8 (Available)
  // =========================================================================
  {
    id: 'unit-converter',
    number: 99,
    name: 'Unit Converter',
    slug: 'unit-converter',
    category: 'productivity',
    shortDescription: 'Convert length, weight, temperature, area, volume, speed, and data units.',
    description:
      'Accurate multi-category unit converter covering metric, imperial, temperature, area, volume, time, speed, and digital storage units.',
    keywords: ['unit converter', 'metric to imperial', 'kg to lbs', 'celsius to fahrenheit'],
    iconName: 'Ruler',
    status: 'available',
    phase: 8,
    popular: true,
    processingMode: 'browser-local',
    component: UnitConverterTool,
    seo: {
      title: 'Unit Converter — Length, Weight, Temp & Data Free | TuttoTools',
      description: 'Convert metric, imperial, temperature, area, volume, speed, and storage units accurately.',
    },
    instructions: [
      'Select a measurement category (e.g., Length, Weight, or Digital Data).',
      'Enter a value and choose source and target units.',
      'Read exact converted values and full-category equivalents immediately.',
    ],
    faqs: [
      {
        question: 'Are conversion factors based on international standards?',
        answer: 'Yes. Standard SI, NIST, and IEC binary/decimal conversion constants are used throughout.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
  },
  {
    id: 'currency-calculator',
    number: 100,
    name: 'Currency Calculator',
    slug: 'currency-calculator',
    category: 'productivity',
    shortDescription: 'Manual-rate currency converter with transparent custom exchange rates.',
    description:
      'Convert amounts across currencies using your own exact exchange rate (such as your bank or invoice rate) with instant inverse conversion and conversion table—never fabricated live rates.',
    keywords: ['currency calculator', 'exchange rate calculator', 'manual currency converter'],
    iconName: 'Coins',
    status: 'available',
    phase: 8,
    processingMode: 'browser-local',
    component: CurrencyCalculatorTool,
    seo: {
      title: 'Manual-Rate Currency Calculator Online Free | TuttoTools',
      description: 'Calculate exact currency conversions using your own bank or invoice exchange rate with zero fabricated quotes.',
    },
    instructions: [
      'Select source and target currency codes.',
      'Enter your exact exchange rate (for example from your bank or card statement).',
      'Calculate forward and reverse amounts plus a quick reference table.',
    ],
    faqs: [
      {
        question: 'Why does this calculator use manual exchange rates?',
        answer: 'Reliable real-time FX feeds require paid APIs. TuttoTools never displays fake or stale "live" rates—letting you enter the exact rate you actually receive.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote:
      'Manual-rate calculation tool. TuttoTools does not display fabricated live market exchange rates; always enter your actual transaction or reference rate.',
  },
  {
    id: 'stopwatch',
    number: 101,
    name: 'Stopwatch',
    slug: 'stopwatch',
    category: 'productivity',
    shortDescription: 'High-precision stopwatch with lap splits, pause/resume, and CSV export.',
    description:
      'Track elapsed time to the millisecond using high-resolution browser timing with unlimited lap recording and exportable split logs.',
    keywords: ['stopwatch', 'lap timer', 'online timer', 'chronometer'],
    iconName: 'Timer',
    status: 'available',
    phase: 8,
    processingMode: 'browser-local',
    component: StopwatchTool,
    seo: {
      title: 'Online Stopwatch with Lap Splits & Export | TuttoTools',
      description: 'Precision browser stopwatch with lap splits, keyboard shortcuts, and CSV export.',
    },
    instructions: [
      'Click Start (or press Space) to begin timing.',
      'Record laps as needed and pause or reset anytime.',
      'Export recorded laps as formula-safe CSV if desired.',
    ],
    faqs: [
      {
        question: 'Does the stopwatch drift if I switch tabs?',
        answer: 'No. Elapsed time is derived from high-resolution performance timestamps rather than frame counters.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
  },
  {
    id: 'countdown-timer',
    number: 102,
    name: 'Countdown Timer',
    slug: 'countdown-timer',
    category: 'productivity',
    shortDescription: 'Set custom countdown timers with optional gentle Web Audio alerts.',
    description:
      'Run focused countdown sessions for work sprints, cooking, or presentations with quick presets, pause/resume, and optional synthesized end chime.',
    keywords: ['countdown timer', 'pomodoro timer', 'alarm timer', 'focus timer'],
    iconName: 'Hourglass',
    status: 'available',
    phase: 8,
    processingMode: 'browser-local',
    component: CountdownTimerTool,
    seo: {
      title: 'Countdown Timer — Focus & Session Timer Free | TuttoTools',
      description: 'Simple browser countdown timer with presets and optional synthesized audio chime.',
    },
    instructions: [
      'Set hours, minutes, and seconds or choose a quick preset.',
      'Start the countdown and toggle audio chime on or off.',
    ],
    faqs: [
      {
        question: 'Does the timer work offline once the page is loaded?',
        answer: 'Yes. Timing and Web Audio chime synthesis run completely locally.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
  },
  {
    id: 'date-calculator',
    number: 103,
    name: 'Date Calculator',
    slug: 'date-calculator',
    category: 'productivity',
    shortDescription: 'Add or subtract days, weeks, months, or business days from any date.',
    description:
      'Find exact past or future calendar dates by adding or subtracting days, weeks, months, years, or Monday–Friday business days.',
    keywords: ['date calculator', 'add days to date', 'business days calculator'],
    iconName: 'CalendarDays',
    status: 'available',
    phase: 8,
    processingMode: 'browser-local',
    component: DateCalculatorTool,
    seo: {
      title: 'Date Calculator — Add or Subtract Days & Business Days | TuttoTools',
      description: 'Add or subtract calendar days, weeks, months, or weekdays from any starting date.',
    },
    instructions: [
      'Pick a starting date.',
      'Choose Add or Subtract and specify days, weeks, months, years, or business days.',
      'Read the resulting date, ISO format, and day of the week.',
    ],
    faqs: [
      {
        question: 'Can it calculate a deadline 15 business days from today?',
        answer: 'Yes. Business-day mode automatically skips Saturdays, Sundays, and any optional holiday dates you enter.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
  },
  {
    id: 'calendar-generator',
    number: 104,
    name: 'Calendar Generator',
    slug: 'calendar-generator',
    category: 'productivity',
    shortDescription: 'Generate clean printable monthly or yearly calendars for any year.',
    description:
      'Create minimalist monthly or 12-month printable calendars with Monday or Sunday week start and week number options.',
    keywords: ['calendar generator', 'printable calendar', 'monthly calendar', 'yearly calendar'],
    iconName: 'Calendar',
    status: 'available',
    phase: 8,
    processingMode: 'browser-local',
    component: CalendarGeneratorTool,
    seo: {
      title: 'Printable Calendar Generator — Monthly & Yearly | TuttoTools',
      description: 'Generate clean, printable monthly or full-year calendars directly in your browser.',
    },
    instructions: [
      'Choose any year and monthly or full-year layout.',
      'Select Sunday or Monday as the first day of the week and optional ISO week numbers.',
      'Download vector SVG or print / save as PDF cleanly from your browser.',
    ],
    faqs: [
      {
        question: 'Can I generate calendars for future or past years?',
        answer: 'Yes. Any Gregorian calendar year between 1900 and 2200 is supported accurately.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
  },
  {
    id: 'world-clock',
    number: 105,
    name: 'World Clock',
    slug: 'world-clock',
    category: 'productivity',
    shortDescription: 'Track live local times across global cities and compare time zones.',
    description:
      'Add cities worldwide to monitor current local times, UTC offsets, daylight saving status, and working-hour overlaps using standard browser `Intl` time zones.',
    keywords: ['world clock', 'time zone converter', 'utc time', 'meeting planner'],
    iconName: 'Globe',
    status: 'available',
    phase: 8,
    processingMode: 'browser-local',
    component: WorldClockTool,
    seo: {
      title: 'World Clock & Time Zone Comparison Online Free | TuttoTools',
      description: 'Monitor live local times across cities worldwide and compare time zone offsets.',
    },
    instructions: [
      'Browse default major cities or add curated IANA time zones.',
      'Toggle 12-hour or 24-hour display.',
      'Use the meeting time shift slider to preview working-hour overlaps.',
    ],
    faqs: [
      {
        question: 'Are daylight saving changes handled automatically?',
        answer: 'Yes. Standard browser IANA `Intl.DateTimeFormat` timezone data handles DST rules accurately.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
  },
  {
    id: 'daily-planner',
    number: 106,
    name: 'Daily Planner',
    slug: 'daily-planner',
    category: 'productivity',
    shortDescription: 'Organize top priorities, time blocks, and tasks stored privately in your browser.',
    description:
      'Plan your day with top priorities, hourly time blocks, quick notes, and a printable summary—session-only by default with optional local browser persistence.',
    keywords: ['daily planner', 'day schedule', 'time blocking', 'local task planner'],
    iconName: 'CheckSquare',
    status: 'available',
    phase: 8,
    processingMode: 'browser-local',
    component: DailyPlannerTool,
    seo: {
      title: 'Daily Planner — Local Time Blocking & Tasks | TuttoTools',
      description: 'Plan daily priorities and time blocks privately in your browser with printable output.',
    },
    instructions: [
      'Add your top 3 priorities, action tasks, and hourly time blocks.',
      'Optionally enable "Save plan in this browser" or export/import JSON backups.',
      'Print cleanly anytime.',
    ],
    faqs: [
      {
        question: 'Where are my daily planner entries saved?',
        answer: 'Entries stay in current tab memory by default. If you opt into browser storage, data stays strictly in your own browser localStorage and can be cleared in one click.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote:
      'Session-only by default. Opt-in local storage keeps data only on this browser and device; export JSON if you want a portable backup.',
  },
  {
    id: 'advanced-pdf-studio',
    number: 107,
    name: 'Advanced PDF Studio',
    slug: 'advanced-pdf-studio',
    category: 'pdf',
    shortDescription: 'View, search, OCR, annotate, fill forms, compare, crop, and edit PDF metadata locally.',
    description:
      'A browser-local PDF workspace with page thumbnails, selectable-text search and extraction, scanned-page OCR, flattened annotations, image/text placement, AcroForm filling, side-by-side comparison, crop-box editing, metadata updates, and explicit export.',
    keywords: ['advanced pdf studio', 'pdf editor', 'pdf ocr', 'scanned pdf text', 'pdf annotations', 'pdf forms', 'compare pdf'],
    iconName: 'FileSearch',
    status: 'available',
    phase: 10,
    processingMode: 'browser-local',
    component: AdvancedPdfStudioTool,
    seo: {
      title: 'Advanced PDF Studio — OCR, Annotate & Fill PDFs | TuttoTools',
      description: 'Search, OCR, annotate, compare and fill PDF forms in a private browser workspace. Files stay on your device.',
    },
    instructions: [
      'Open a PDF up to 50 MB. Browse page thumbnails, search selectable text, or extract it to a text file.',
      'Choose an OCR language to recognize scanned pages. OCR uses a local worker and downloads/caches language assets on first use.',
      'Add flattened marks, text or images; fill supported AcroForm fields; crop a page or edit metadata.',
      'Optionally open a second PDF for side-by-side comparison, then explicitly export your edited copy.',
    ],
    faqs: [
      {
        question: 'Are my PDF pages uploaded for OCR?',
        answer: 'No. PDF pages are rendered locally and processed by Tesseract.js in a browser worker. The OCR worker, WebAssembly engine, and selected language data may be downloaded from their public distribution host; your document and extracted text are never sent there.',
      },
      {
        question: 'Does OCR preserve the original document formatting?',
        answer: 'No. OCR produces plain text from scanned page images and does not recreate the original layout, fonts, tables, or formatting.',
      },
      {
        question: 'Are annotations editable after export?',
        answer: 'Annotations, text, and added images are flattened into a page image layer in the exported PDF. They are not editable PDF annotation objects.',
      },
      {
        question: 'Does cropping erase the hidden page content?',
        answer: 'No. Cropping changes the PDF page crop box and hides content outside the visible area; it is not secure redaction.',
      },
    ],
    privacyNote:
      'PDFs are processed locally and are never uploaded. OCR fetches the worker, WebAssembly runtime, and selected language data on first use; the files and recognized text remain on this device.',
    limitationsNote:
      'OCR returns plain text and does not preserve formatting. Form support targets AcroForm fields; XFA/custom widgets may not be detected. Encryption must be removed with the existing unlock tool before editing. Annotations are flattened, crop boxes do not erase hidden content, and PDF page comparison is visual only.',
  },
  {
    id: 'photo-editor-studio',
    number: 108,
    name: 'Photo Editor Studio',
    slug: 'photo-editor-studio',
    category: 'image',
    shortDescription: 'Create layered photo edits with text, shapes, filters, crop, and local project files.',
    description:
      'Edit photos and screenshots in a browser-local canvas workspace with movable image layers, text, shapes, drawing, image adjustments, canvas presets, crop, undo/redo, and PNG/JPEG/WebP export.',
    keywords: ['photo editor', 'image editor', 'layers', 'screenshot editor', 'image annotation', 'social media graphics'],
    iconName: 'Image',
    status: 'available',
    phase: 11,
    processingMode: 'browser-local',
    component: PhotoEditorStudioTool,
    seo: {
      title: 'Photo Editor Studio — Free Layered Image Editor | TuttoTools',
      description: 'Edit photos and screenshots locally with layers, text, shapes, filters, social presets, and PNG/JPEG/WebP export.',
    },
    instructions: [
      'Drop, paste, or add local images to create image layers. SVG uploads are not supported in this editor.',
      'Add and arrange text, shapes, drawings, overlays, and watermark text; use the properties panel for adjustments.',
      'Choose a social canvas preset or custom dimensions, adjust filters, background, or crop, then export an image.',
      'Save a portable project JSON file to reopen and continue editing later.',
    ],
    faqs: [
      {
        question: 'Are my images uploaded or saved to browser storage?',
        answer: 'No. Images are processed in the browser and are not uploaded or written to localStorage. Save project downloads a local JSON file containing embedded image data so you can reopen it later.',
      },
      {
        question: 'Can I edit a screenshot?',
        answer: 'Yes. Paste an image from the clipboard or drag a screenshot file onto the canvas workspace.',
      },
      {
        question: 'Does the editor support transparent exports?',
        answer: 'Yes. Select Transparent background and export PNG or WebP. JPEG does not support transparency and is flattened against white.',
      },
    ],
    privacyNote:
      'Photo Editor Studio processes images locally in your browser. Images are never uploaded or saved to browser storage; project export embeds image data in a file you explicitly download.',
    limitationsNote:
      'SVG files are intentionally unsupported. Animated GIFs are edited and exported as a still image. Filter performance depends on browser WebGL support and device memory. Project JSON embeds images and may be large; projects are limited to 100 MB and 500 layers. Screenshot capture is not performed automatically; paste or import a screenshot.',
  },
  {
    id: 'media-studio',
    number: 109,
    name: 'Media Studio',
    slug: 'media-studio',
    category: 'media',
    shortDescription: 'Convert, trim, merge, transform, and inspect audio and video locally.',
    description:
      'A browser-local media workspace for audio and video conversion, compression, trimming, merging, mute, rotation, speed, audio extraction, GIFs, frame export, thumbnails, and metadata inspection.',
    keywords: ['media studio', 'video converter', 'audio converter', 'video trimmer', 'audio trimmer', 'video merger', 'audio merger', 'video to gif'],
    iconName: 'Film',
    status: 'available',
    phase: 12,
    processingMode: 'browser-local',
    component: MediaStudioTool,
    seo: {
      title: 'Media Studio — Local Audio & Video Tools | TuttoTools',
      description: 'Convert, trim, merge, compress, and inspect media locally in your browser. Codec support varies by device.',
    },
    instructions: [
      'Choose Audio or Video and select an operation. The processing engine loads only when you start a task.',
      'Select one file, or choose multiple compatible files for merging. Inputs are limited to 100 MB audio / 200 MB video and 5 minutes per file; merge batches also have a combined size and duration limit.',
      'Choose an output format and settings, then process locally. Re-encoded results are measured after completion; compression does not guarantee a smaller file.',
      'Download the output explicitly. Original files are not changed.',
    ],
    faqs: [
      {
        question: 'Are my media files uploaded?',
        answer: 'No. The selected files are decoded and encoded locally in a dedicated browser worker. No media content is sent to a server.',
      },
      {
        question: 'Does every browser support every format?',
        answer: 'No. Media Studio relies on codecs available in the current browser and operating system. An unsupported decode or encode is reported rather than silently changing the requested format.',
      },
      {
        question: 'Can I extract embedded subtitles?',
        answer: 'Not currently. The selected browser media engine does not expose subtitle tracks for extraction.',
      },
      {
        question: 'Does merging copy the original streams?',
        answer: 'No. Files are decoded and re-encoded to the selected output format. This can take time and may affect quality; it is not stream-copy merging.',
      },
    ],
    privacyNote: ACTIVE_MEDIA_STUDIO_PRIVACY_NOTE,
    limitationsNote:
      'Mediabunny uses browser-native WebCodecs and codec support varies by browser/device. Processing is memory intensive and capped at 5 minutes per input and merge, 100 MB audio / 200 MB video per file and per merge batch, and 1280 pixels per side for video output. Embedded subtitle extraction is not supported. Output is re-encoded, not stream-copied; compression may produce larger files. MP3 encoding uses the separately licensed browser encoder.',
  },
  {
    id: 'document-studio',
    number: 110,
    name: 'Document Studio',
    slug: 'document-studio',
    category: 'productivity',
    shortDescription: 'Create, import, edit, preview, and export polished Word, Markdown, and PDF documents locally.',
    description:
      'A browser-local writing workspace with formal letter, report, meeting notes, and resume templates; Markdown editing; sanitized live preview; Word (.docx), Markdown, text, HTML, and direct PDF export.',
    keywords: ['document studio', 'document editor', 'write document', 'markdown editor', 'docx editor', 'word editor', 'letter template', 'report template', 'meeting notes', 'resume builder', 'text document'],
    iconName: 'FileText',
    status: 'available',
    phase: 13,
    processingMode: 'browser-local',
    component: DocumentStudioTool,
    seo: {
      title: 'Document Studio — Create & Export Word, Markdown & PDF Documents Free | TuttoTools',
      description: 'Write, import, and export Word (.docx), Markdown, HTML, and PDF documents privately in your browser.',
    },
    instructions: [
      'Start with a blank document or choose a letter, report, meeting notes, or resume template.',
      'Import a .docx (up to 10 MB), .txt, .md, .markdown, .html, or .htm file, or write directly using Markdown syntax.',
      'Edit the title, page size, font family, and font size while checking the live formatted preview.',
      'Export directly as Word (.docx), PDF, Markdown, plain text, or standalone HTML, or open the print dialog.',
    ],
    faqs: [
      {
        question: 'Are my documents uploaded or saved automatically?',
        answer: 'No. Editing, preview, import, and export run in your browser. TuttoTools does not upload your document or save it to localStorage.',
      },
      {
        question: 'Can I create a PDF?',
        answer: 'Yes. Click Download PDF for direct browser-generated PDF export, or use Print / Save PDF for custom browser print settings.',
      },
      {
        question: 'Can I open and save Microsoft Word DOCX files?',
        answer: 'Yes. Document Studio imports structured headings, paragraphs, lists, and tables from .docx files locally and exports formatted .docx files ready for Word, Google Docs, and LibreOffice.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote:
      'Document Studio focuses on clean structured documents (headings, paragraphs, lists, and tables). Complex multi-column Word layouts, tracked changes, embedded macros, and real-time multi-user editing are not supported.',
  },

  {
    id: 'advanced-data-studio',
    number: 111,
    name: 'Advanced Data Studio',
    slug: 'advanced-data-studio',
    category: 'data',
    shortDescription: 'Profile and transform CSV data, edit JSON/XML trees, query SQLite read-only, and compare Excel workbooks locally.',
    description: 'A browser-local data workspace with CSV profiling, pivot charts, duplicate detection, cleaning, column filtering/sorting, editable JSON/XML trees, SQLite table browsing and read-only SQL queries, multi-sheet Excel comparison, formula inspection, JSON/XLSX conversion, validation and safe exports.',
    keywords: ['advanced data studio','csv profiler','csv statistics','csv pivot','csv duplicate finder','csv cleaner','json tree editor','xml tree editor','sqlite viewer','sqlite query runner','excel comparison','excel formula inspector','json to excel','excel to json','sql export'],
    iconName: 'BarChart3',
    status: 'available',
    phase: 15,
    processingMode: 'browser-local',
    component: AdvancedDataStudioTool,
    seo: {
      title: 'Advanced Data Studio — Profile, Clean & Analyze Data | TuttoTools',
      description: 'Analyze CSV, JSON, XML, Excel and SQLite files locally with profiling, duplicate detection, pivot summaries and safe exports.',
    },
    instructions: [
      'Open a CSV, TSV, JSON, XML, Excel, or SQLite file. CSV and workbook/database files are limited to 50 MB; CSV retains up to 100,000 rows and 500 columns.',
      'Use the profiler, pivot charts, duplicate finder, column filters, sorting, and cleaner for tabular data.',
      'Edit JSON/XML trees, inspect SQLite tables, and run read-only SQL queries in a dedicated worker.',
      'Compare all Excel worksheets, inspect formula source/cached values without execution, and export workbook sheets or rows to JSON.',
      'Export cleaned datasets as formula-safe CSV, JSON, SQL, or XLSX.',
    ],
    faqs: [
      {
        question: 'Are uploaded formulas or macros executed?',
        answer: 'No. Spreadsheet formulas are inspected as text, VBA macros are not loaded, and uploaded JSON/XML is parsed as data only.',
      },
      {
        question: 'Can I run SQL queries against SQLite files?',
        answer: 'Yes. The browser loads a pinned SQLite WebAssembly engine on demand and supports read-only SELECT/WITH/EXPLAIN queries plus approved inspection PRAGMAs. Database files are not uploaded or modified; first use requires an internet connection to fetch the engine.',
      },
    ],
    limitationsNote: 'SQLite is read-only and limited to 50 MB with 1,000 displayed result rows; its pinned WebAssembly runtime is fetched from cdnjs on first use. CSV is limited to 50 MB, 100,000 retained data rows, and 500 columns. Excel comparison covers sheet names, row values, and formula counts, not styles or advanced workbook objects. JSON/XML tree editors do not preserve XML comments, processing instructions, declarations, or mixed-content ordering.',
    privacyNote: ACTIVE_ADVANCED_DATA_PRIVACY_NOTE,
  },

  {
    id: 'website-seo-studio',
    number: 112,
    name: 'Website & SEO Studio',
    slug: 'website-seo-studio',
    category: 'developer',
    shortDescription: 'Generate SEO metadata, robots.txt, sitemaps, JSON-LD and favicons, then audit HTML and content locally.',
    description: 'A browser-local website optimization workspace with meta and social preview tags, robots.txt and XML sitemap generators, Schema.org JSON-LD creation and basic validation, SVG favicon generation, pasted-HTML on-page SEO checks, and keyword density/readability analysis.',
    keywords: ['website seo studio','seo tools','meta tag generator','open graph preview','twitter card generator','robots txt generator','sitemap generator','schema markup','json-ld generator','structured data validator','favicon generator','html seo audit','keyword density checker','readability checker'],
    iconName: 'Globe',
    status: 'available',
    phase: 16,
    processingMode: 'browser-local',
    component: WebsiteSeoStudioTool,
    seo: {
      title: 'Website & SEO Studio — Free Meta, Sitemap & Schema Tools | TuttoTools',
      description: 'Generate meta tags, robots.txt, XML sitemaps, Schema.org JSON-LD and favicons. Audit pasted HTML and analyze keywords privately in your browser.',
    },
    instructions: [
      'Choose one of the SEO Studio tabs: Meta & Social, Robots.txt, Sitemap, Schema JSON-LD, Favicon, HTML Audit, or Keywords.',
      'Enter your page details or paste HTML/content. Generators validate URL formats and escape markup before creating output.',
      'Review the generated code or local audit report, then copy it or download the output file.',
      'Add generated tags or files to your own website and test structured data with official search-engine testing tools before publishing.',
    ],
    faqs: [
      { question: 'Does this tool check my live website or Google ranking?', answer: 'No. It generates code from the values you enter and audits HTML source you paste. It does not crawl external websites, connect to Google Search Console, or predict rankings.' },
      { question: 'Is the structured-data validator equivalent to Google Rich Results Test?', answer: 'No. It checks JSON syntax and basic JSON-LD context/type fields only. It does not verify every Schema.org property, Google eligibility rule, or rich-result requirement.' },
      { question: 'Are my website content and URLs uploaded?', answer: 'No. Inputs are processed in the current browser session and are not sent to TuttoTools servers.' },
    ],
    privacyNote: 'All generators and analyzers run locally in your browser. HTML source, website text, URLs, and metadata are not uploaded or saved automatically.',
    limitationsNote: 'SEO recommendations are general guidance, not ranking guarantees. Search snippet lengths and display vary by search engine and device. The HTML audit checks pasted source only, not rendered pages, JavaScript behavior, backlinks, performance, mobile usability, or live HTTP headers. Keyword density is descriptive, not a target to optimize toward; Flesch readability is an approximate English-only heuristic. JSON-LD validation is structural and is not a replacement for Schema.org or Google Rich Results testing.',
  },

  {
    id: 'pdf-redaction-studio',
    number: 113,
    name: 'PDF Redaction Studio',
    slug: 'pdf-redaction-studio',
    category: 'pdf',
    shortDescription: 'Permanently redact sensitive PDF content by rebuilding pages as flattened images locally.',
    description: 'Draw redaction boxes over sensitive information, review every marked page, and export a sanitized image-only PDF. The export rasterizes all pages and applies opaque black pixels before rebuilding the document, removing original selectable text and hidden PDF objects rather than placing a cosmetic overlay.',
    keywords: ['pdf redaction', 'secure pdf redaction', 'remove sensitive pdf text', 'blackout pdf', 'sanitize pdf', 'flatten pdf'],
    iconName: 'ShieldCheck',
    status: 'available',
    phase: 17,
    processingMode: 'browser-local',
    component: PdfRedactionStudioTool,
    seo: {
      title: 'PDF Redaction Studio — Permanently Remove Sensitive Content | TuttoTools',
      description: 'Redact sensitive PDF content by applying black pixels and rebuilding image-only pages locally. No PDF uploads.',
    },
    instructions: [
      'Open a PDF up to 50 MiB and navigate through its pages.',
      'Drag over each sensitive area that must be removed. Add boxes to every page where needed.',
      'Choose 150, 200, or 300 DPI, review all boxes at high zoom, and confirm the destructive export.',
      'Download and inspect the new flattened PDF before sharing it.',
    ],
    faqs: [
      { question: 'Does this just place a black rectangle over text?', answer: 'No. Export renders each page to pixels, applies opaque black boxes to those pixels, and rebuilds a new PDF from those images. The original text objects are not copied.' },
      { question: 'Can I still select or search text after redaction?', answer: 'No. Every page is rasterized, so the exported PDF is image-only. Text selection, forms, links, comments, bookmarks, attachments, accessibility tags, and digital signatures are not preserved.' },
      { question: 'Is this a legal or forensic redaction guarantee?', answer: 'No. Review every page carefully and ensure each box fully covers the intended content. This tool is not a legal certification or substitute for professional review.' },
    ],
    privacyNote: 'The source PDF is processed in your browser and is never uploaded. PDF.js renders pages locally and pdf-lib builds the output locally.',
    limitationsNote: 'Selective mode permanently rasterizes redacted pages while keeping untouched pages as crisp vector PDFs; Full Document mode rasterizes every page for maximum sanitization. Maximum 100 pages per export and 20 megapixels per page. Encrypted PDFs must first be unlocked. Redaction is not legally certified; inspect the exported PDF before sharing.',
  },

  {
    id: 'meme-maker',
    number: 114,
    name: 'Meme Maker',
    slug: 'meme-maker',
    category: 'image',
    shortDescription: 'Create photo & video memes, collages, Telugu/English news cards with scrolling tickers, and branded social reels.',
    description: 'Design viral photo memes, video memes (MP4/WebM/GIF), multi-panel collages (1 to 6 slots), Breaking News cards with animated scrolling Telugu/English tickers, and Facebook/Instagram Info posts. Features 22 pre-loaded photo & video templates, 8 Telugu fonts and 7 English creator fonts, offline English-to-Telugu typing, timed video captions, background music/SFX mixing, page logo watermarking, reusable local Brand Kits, and HD PNG/JPEG/WebP/Video/GIF export.',
    keywords: [
      'meme maker',
      'video meme maker',
      'telugu meme maker',
      'telugu video meme template',
      'telugu news template',
      'instagram reel meme generator',
      'facebook news card maker',
      'photo collage meme',
      'scrolling news ticker video',
      'telugu fonts poster maker',
      'logo watermark meme',
    ],
    iconName: 'Sparkles',
    status: 'available',
    phase: 18,
    popular: true,
    processingMode: 'browser-local',
    component: MemeMakerTool,
    seo: {
      title: 'Meme Maker — Telugu & English Photo + Video Memes, Collages & News Cards | TuttoTools',
      description: 'Create Facebook & Instagram photo memes, video memes with pre-loaded Telugu templates, scrolling news tickers, collages, and branded posts locally in your browser.',
    },
    instructions: [
      'Switch between Photo Mode and Video Mode, then pick from 22 ready-made Meme, Video Reel, Breaking News, or Info Card templates (Telugu, English, or Bilingual).',
      'Upload 1 to 6 photos or MP4/WebM/MOV video clips into collage slots (or drop media onto the canvas) and adjust zoom, pan, fit, trim, and clip audio.',
      'Customize Telugu or English captions (with offline English-to-Telugu phonetic typing), set caption timing or animated scrolling news tickers, add callout stickers, and drag overlays on canvas.',
      'Upload your page logo, enable the social footer bar, save your Brand Kit locally, and export as HD PNG/JPEG/WebP, MP4/WebM Video, or Animated GIF.',
    ],
    faqs: [
      {
        question: 'Does Meme Maker support both Photo Memes and Video Memes with pre-loaded templates?',
        answer: 'Yes. Switch to Video Mode to pick from 6 pre-loaded Telugu & English video templates (9:16 Viral Reel, Breaking News with animated scrolling ticker, Split Reaction Duet, Cinema Hype Reel, Cricket Highlight, and WhatsApp Status), drop in MP4/WebM/MOV clips or photos, and export locally as Video or Animated GIF.',
      },
      {
        question: 'Does Meme Maker support Telugu fonts properly without cutting off vowel signs?',
        answer: 'Yes. It loads 8 curated Telugu fonts (Ramabhadra, Noto Sans Telugu, Baloo Tammudu 2, Anek Telugu, Mandali, Noto Serif Telugu, Tiro Telugu, and Mallanna) with generous Telugu-safe line height so matras and conjuncts render cleanly.',
      },
      {
        question: 'Can I save my page logo and social handle for future posts?',
        answer: 'Yes. Use the Brand Kit button in the Logo & Brand tab to save your logo, page name, handle, and colors locally in your browser so you can apply them to any template in one click.',
      },
      {
        question: 'Are my photos, video clips, or logos uploaded to a server?',
        answer: 'No. Every photo, video clip, audio track, logo, and exported file is processed 100% locally on your device using HTML5 Canvas, Web Audio, and MediaRecorder.',
      },
    ],
    privacyNote: 'Runs 100% locally in your browser using HTML5 Canvas, Web Audio, and MediaRecorder. Photos, videos, audio tracks, logos, Brand Kits, and custom templates stay strictly on your device and are never uploaded.',
    limitationsNote: 'Video export runs in real time locally up to 60 seconds using browser MediaRecorder (MP4 or WebM depending on browser codec support); Animated GIF export is capped at 10 seconds. Telugu and English web fonts load from Google Fonts when online and fall back to system fonts offline.',
  },

  {
    id: 'excel-to-word',
    number: 115,
    name: 'Excel to Word',
    slug: 'excel-to-word',
    category: 'data',
    shortDescription: 'Convert Excel (.xlsx / .xls) and CSV spreadsheets into formatted Microsoft Word (.docx) tables locally.',
    description: 'Transform multi-sheet Excel workbooks or CSV files into clean, editable Microsoft Word (.docx) documents directly in your browser. Choose specific worksheets, portrait or landscape orientation, header themes, alternating row shading, repeating table headers across pages, and display values or raw formulas.',
    keywords: [
      'excel to word',
      'xlsx to docx',
      'spreadsheet to word',
      'csv to docx',
      'excel table to word document',
      'convert excel to docx online',
    ],
    iconName: 'FileSpreadsheet',
    status: 'available',
    phase: 18,
    popular: true,
    processingMode: 'browser-local',
    component: ExcelToWordTool,
    seo: {
      title: 'Excel to Word Converter (.xlsx / .csv to .docx) — Free & Local | TuttoTools',
      description: 'Convert Excel spreadsheets and CSV files into styled Microsoft Word (.docx) tables locally in your browser with zero uploads.',
    },
    instructions: [
      'Drop or upload an Excel (.xlsx / .xls) or CSV file up to 25 MB, or load the built-in sample sheet.',
      'Select which worksheets to include and choose Portrait or Landscape page orientation and a table color theme.',
      'Configure header styling, repeating headers across pages, striped rows, and page breaks between worksheets.',
      'Review the live preview and click Download Word (.docx) to generate an editable Word document locally.',
    ],
    faqs: [
      {
        question: 'Does the exported .docx file open in Microsoft Word, Google Docs, and LibreOffice?',
        answer: 'Yes. It builds a standard Office Open XML (.docx) archive with native Word tables, borders, cell padding, and header rows.',
      },
      {
        question: 'Are my Excel files uploaded to a server?',
        answer: 'No. Parsing and Word document generation run 100% locally in your browser memory.',
      },
    ],
    privacyNote: ACTIVE_ADVANCED_DATA_PRIVACY_NOTE,
    limitationsNote: 'Exports worksheet cell values or formula text as clean Word tables (capped at 2,500 rows per worksheet for responsive Word editing). Embedded charts, macros/VBA, and custom Excel conditional formatting are not exported.',
  },

  {
    id: 'excel-csv-to-json-html',
    number: 116,
    name: 'Excel / CSV to JSON & HTML Table',
    slug: 'excel-csv-to-json-html',
    category: 'data',
    shortDescription: 'Convert Excel (.xlsx / .xls) or CSV data into structured JSON or responsive HTML tables locally.',
    description: 'Convert multi-sheet Excel workbooks, CSV files, or pasted tabular data into clean JSON (Array of Objects, 2D Array, Keyed Map, or Full Workbook JSON) or XSS-safe HTML tables (Styled Inline, Semantic Raw <table>, or Full HTML5 Page) with live rendered preview, copy, and download.',
    keywords: [
      'excel to json',
      'csv to json',
      'excel to html table',
      'csv to html table',
      'xlsx to json converter',
      'spreadsheet to html',
    ],
    iconName: 'FileSpreadsheet',
    status: 'available',
    phase: 18,
    popular: true,
    processingMode: 'browser-local',
    component: ExcelCsvToJsonHtmlTool,
    seo: {
      title: 'Excel / CSV to JSON & HTML Table Converter — Free & Local | TuttoTools',
      description: 'Convert Excel (.xlsx/.xls) and CSV files into clean JSON or styled, responsive HTML tables with live preview locally in your browser.',
    },
    instructions: [
      'Upload an Excel (.xlsx / .xls) or CSV file, or paste CSV/TSV text directly into the editor.',
      'Switch between JSON Output and HTML Table mode in the top toolbar.',
      'Configure JSON structure (objects, 2D array, keyed map, or all-sheets workbook) or HTML table styling and preview it live.',
      'Copy the generated code to your clipboard or download the .json / .html file.',
    ],
    faqs: [
      {
        question: 'Can it convert multi-sheet Excel workbooks to JSON?',
        answer: 'Yes. You can switch between individual sheets or select the "All Sheets Workbook" structure to export every worksheet into a single JSON object.',
      },
      {
        question: 'Is the generated HTML table safe against script injection?',
        answer: 'Yes. Every cell value, caption, and document title is strictly HTML-escaped before generating markup.',
      },
    ],
    privacyNote: ACTIVE_ADVANCED_DATA_PRIVACY_NOTE,
  },

  {
    id: 'word-images-to-pdf',
    number: 117,
    name: 'Word & Images to PDF',
    slug: 'word-images-to-pdf',
    category: 'pdf',
    shortDescription: 'Convert Microsoft Word (.docx), PNG/JPG/WebP images, and text files into a single PDF locally.',
    description: 'Combine Word (.docx) documents, photos (PNG, JPEG, WebP, GIF, BMP), and text/Markdown files into a single multi-page PDF locally using pdf-lib. Reorder files, rotate images, choose A4/Letter/Legal or Fit-to-Image sizing, customize margins and font size, and add subtle page numbers.',
    keywords: [
      'word to pdf',
      'docx to pdf',
      'images to pdf',
      'jpg to pdf',
      'png to pdf',
      'combine word and images to pdf',
    ],
    iconName: 'FileText',
    status: 'available',
    phase: 18,
    popular: true,
    processingMode: 'browser-local',
    component: WordImagesToPdfTool,
    seo: {
      title: 'Word (.docx) & Images to PDF Converter — Free & Local | TuttoTools',
      description: 'Convert Microsoft Word (.docx) documents and PNG/JPG/WebP images into one print-ready PDF locally in your browser with zero uploads.',
    },
    instructions: [
      'Drop or select one or more Word (.docx) files, images (PNG, JPG, WebP, GIF, BMP), or .txt/.md files.',
      'Arrange the conversion order using Up/Down buttons and rotate any image if needed.',
      'Choose Page Size (A4, Letter, Legal, or Fit to Image), orientation, margins, image scaling, and optional page numbers.',
      'Click Convert & Download PDF to generate your PDF locally on your device.',
    ],
    faqs: [
      {
        question: 'Can I combine a Word (.docx) file and several images into one PDF?',
        answer: 'Yes. Add both .docx documents and images to the queue, reorder them as needed, and TuttoTools builds one combined multi-page PDF locally.',
      },
      {
        question: 'Does it support legacy binary .doc files?',
        answer: 'Only modern .docx archives are supported locally. Open older .doc files in Word, Google Docs, or LibreOffice and save as .docx first.',
      },
    ],
    privacyNote: 'Runs 100% locally in your browser using JSZip and pdf-lib. Your Word documents and images never leave your device.',
    limitationsNote: 'Extracts Word headings, paragraphs, lists, tables, and embedded images into clean PDF pages. Complex multi-column Word layouts, footnotes, tracked changes, and custom Word macros are simplified during conversion.',
  },

  {
    id: 'pdf-to-word-text',
    number: 118,
    name: 'PDF to Word & Text',
    slug: 'pdf-to-word-text',
    category: 'pdf',
    shortDescription: 'Extract text and headings from PDF files and export as editable Word (.docx), Plain Text (.txt), or Markdown.',
    description: 'Convert local PDF documents into editable Microsoft Word (.docx), Plain Text (.txt), or Markdown (.md) files using PDF.js. Reconstructs reading order, paragraphs, and headings, supports page-range selection and password-protected PDFs, flags scanned image-only pages clearly, and lets you preview or copy text instantly.',
    keywords: [
      'pdf to word',
      'pdf to docx',
      'pdf to text',
      'extract text from pdf',
      'pdf to markdown',
      'convert pdf to editable word',
    ],
    iconName: 'FileText',
    status: 'available',
    phase: 18,
    popular: true,
    processingMode: 'browser-local',
    component: PdfToWordTextTool,
    seo: {
      title: 'PDF to Word (.docx) & Text Converter — Free & Local | TuttoTools',
      description: 'Convert PDF files to editable Microsoft Word (.docx), Plain Text (.txt), or Markdown (.md) locally in your browser with zero uploads.',
    },
    instructions: [
      'Drop or upload a PDF file up to 60 MB (enter the open password if the PDF is encrypted).',
      'Optionally filter a specific page range (for example: 1-5, 8) and preview the extracted text or Markdown.',
      'Configure page headers, page breaks, and Word document theme.',
      'Click Download Word (.docx), Download .TXT, Download .MD, or Copy Text.',
    ],
    faqs: [
      {
        question: 'What if my PDF is a scanned document with no selectable text?',
        answer: 'TuttoTools detects image-only scanned pages and alerts you clearly. For scanned PDFs, use TuttoTools’s Advanced PDF Studio OCR tool to recognize text from page images.',
      },
      {
        question: 'Are my confidential PDF documents uploaded anywhere?',
        answer: 'No. PDF.js reads your PDF strictly inside browser memory and builds the .docx or .txt file locally.',
      },
    ],
    privacyNote: 'Runs 100% locally in your browser using PDF.js and JSZip. Your PDF files and extracted text are never uploaded.',
    limitationsNote: 'Extracts embedded PDF text, headings, and paragraphs into clean editable Word/Text output. Complex multi-column graphic layouts, vector illustrations, and embedded PDF images are not reproduced pixel-for-pixel.',
  },

  {
    id: 'passport-photo-maker',
    number: 119,
    name: 'Passport & ID Photo Maker',
    slug: 'passport-photo-maker',
    category: 'image',
    shortDescription: 'Crop, replace backgrounds locally with AI, compress to portal KB limits, and export printable 4×6 or A4 passport photo sheets.',
    description:
      'Create official-size passport, visa, PAN, and exam photos directly in your browser. Includes India (35×45 mm), US (2×2 in), UK/Schengen, PAN/Stamp, and Canada presets, biometric head/eye alignment guides, local AI background removal with solid white/blue fills, target-KB portal export, and 300 DPI printable 4×6, 5×7, and A4 sheets with cut lines.',
    keywords: [
      'passport photo maker',
      'id photo maker',
      'visa photo',
      '35x45mm passport photo',
      '2x2 passport photo',
      'passport photo 4x6 sheet',
      'passport photo under 50kb',
      'pan card photo maker',
    ],
    iconName: 'Image',
    status: 'available',
    phase: 18,
    popular: true,
    processingMode: 'browser-local',
    component: PassportPhotoMakerTool,
    seo: {
      title: 'Passport & ID Photo Maker — Free 4×6 & A4 Printable Sheet | TuttoTools',
      description: 'Make official India, US, UK, Schengen, and Visa passport photos locally with AI background replacement, ≤50KB portal export, and 300 DPI printable sheets.',
    },
    instructions: [
      'Upload a well-lit front-facing portrait photo (JPG, PNG, or WebP).',
      'Select your target country or document preset (India 35×45 mm, US 2×2 in, PAN 25×35 mm, Schengen, Canada, or Japan).',
      'Drag and zoom to center your head inside the oval guide, and optionally click AI Remove Background to apply a clean white, light blue, or gray fill.',
      'Download a single digital JPEG/PNG (with optional ≤20/50/100 KB limit) or a 300 DPI printable 4×6, 5×7, or A4 sheet with scissor cut guides.',
    ],
    faqs: [
      {
        question: 'Is my personal portrait photo uploaded to a server?',
        answer: 'No. Cropping, AI background removal, color replacement, target-KB compression, and 300 DPI print sheet generation all run locally inside your browser.',
      },
      {
        question: 'How should I print the 4×6 or A4 passport sheet?',
        answer: 'Print the exported JPG or PDF at 100% scale ("Actual Size", do not enable Fit-to-Page) at any photo kiosk or color printer so the millimeter dimensions remain exact.',
      },
    ],
    privacyNote: 'Runs 100% locally in your browser using Canvas and WebAssembly background removal. Your personal photos are never uploaded.',
    limitationsNote: 'Always verify current biometric lighting, eyewear, and expression guidelines for your specific passport or visa authority before submission.',
  },

  {
    id: 'upi-qr-generator',
    number: 120,
    name: 'UPI Payment QR Generator',
    slug: 'upi-qr-generator',
    category: 'qr',
    shortDescription: 'Create India-ready NPCI UPI payment QR codes (GPay, PhonePe, Paytm, BHIM) with INR amount presets and printable counter standee.',
    description:
      'Generate standard NPCI upi://pay QR codes locally in your browser with UPI ID validation, payee name, optional fixed ₹ INR amount, transaction note, reference ID, custom branding colors/frames, and a print-ready shop counter standee.',
    keywords: [
      'upi qr generator',
      'upi payment qr code',
      'gpay qr generator',
      'phonepe qr generator',
      'paytm qr maker',
      'bhim upi qr',
      'india payment qr',
      'inr qr code',
    ],
    iconName: 'QrCode',
    status: 'available',
    phase: 25,
    popular: true,
    processingMode: 'browser-local',
    component: UpiQrGeneratorTool,
    seo: {
      title: 'Free UPI Payment QR Generator (GPay, PhonePe, Paytm) | TuttoTools',
      description: 'Generate standard NPCI UPI payment QR codes locally with VPA validation, fixed or open INR amount, PNG/SVG download, and printable counter standee.',
    },
    instructions: [
      'Enter your valid UPI ID (VPA such as merchant@okaxis or name@upi) and payee or shop name.',
      'Optionally enter a fixed amount in ₹ INR, transaction note, reference ID, or 4-digit MCC.',
      'Customize QR colors, logo, or frame text, then download as PNG/SVG or click Print Standee.',
    ],
    faqs: [
      {
        question: 'Does TuttoTools process or verify UPI payments?',
        answer: 'No. TuttoTools only encodes a standard NPCI upi://pay URI into a QR code locally in your browser. Actual payments happen directly inside the payer’s UPI app.',
      },
      {
        question: 'Can customers enter their own amount?',
        answer: 'Yes. Leave the Amount field blank to generate an open-amount UPI QR code suitable for shop counters.',
      },
    ],
    privacyNote: ACTIVE_QR_PRIVACY_NOTE,
    limitationsNote: 'Generates a standard static/dynamic UPI URI QR locally; does not connect to any payment gateway, bank API, or confirm whether a payment succeeded.',
  },

  {
    id: 'batch-file-renamer',
    number: 121,
    name: 'Batch File Renamer',
    slug: 'batch-file-renamer',
    category: 'productivity',
    shortDescription: 'Rename multiple files locally with live preview, prefix/suffix, find & replace, sequential numbering, date stamps, and ZIP export.',
    description:
      'Bulk rename photos, invoices, PDFs, and documents directly in your browser with instant before-and-after previews, case conversion, regex find/replace, sequential numbering, DD-MM-YYYY or ISO date stamps, conflict detection, renamed ZIP export, and .sh/.bat desktop rename scripts.',
    keywords: [
      'batch file renamer',
      'bulk rename files',
      'file renamer online',
      'rename multiple files',
      'sequential file renamer',
      'bulk rename preview',
    ],
    iconName: 'FolderEdit',
    status: 'available',
    phase: 25,
    popular: true,
    processingMode: 'browser-local',
    component: BatchFileRenamerTool,
    seo: {
      title: 'Batch File Renamer with Live Preview & ZIP Export | TuttoTools',
      description: 'Rename multiple files locally in your browser with prefix/suffix, find & replace, numbering, date stamps, collision checks, and ZIP or script export.',
    },
    instructions: [
      'Drop or select up to 200 files from your device.',
      'Configure prefix, suffix, find & replace, case style, date stamp, or sequential numbering and review the live preview table.',
      'Resolve any filename conflicts automatically if needed, then click Download Renamed ZIP or export a .sh / .bat script.',
    ],
    faqs: [
      {
        question: 'Are my files uploaded to a server to be renamed?',
        answer: 'No. Files stay strictly in browser memory and are packaged into a renamed ZIP archive locally on your device.',
      },
      {
        question: 'Can browsers overwrite original filenames directly on disk?',
        answer: 'For browser security, web apps export a renamed ZIP archive or generate a local .sh (macOS/Linux) or .bat (Windows) rename script you can run in your folder.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Browser sandbox restrictions prevent direct in-place renaming of arbitrary disk folders; download the renamed ZIP archive or use the exported .sh/.bat script for large local folders.',
  },


  {
    id: 'gstin-validator', number: 122, name: 'GSTIN Validator', slug: 'gstin-validator', category: 'business',
    shortDescription: 'Check Indian GSTIN structure, state code, PAN pattern and checksum locally.',
    description: 'Validate the structure and checksum of a 15-character Indian GSTIN in your browser. Shows the state code and PAN segment, and clearly distinguishes format checks from live GST registration status.',
    keywords: ['gstin validator','gst number checker','gstin checksum','gst registration format','india gst'],
    iconName: 'ShieldCheck', status: 'available', phase: 27, processingMode: 'browser-local', component: GstinValidatorTool,
    seo: { title: 'GSTIN Validator — Check GST Number Format & Checksum | TuttoTools', description: 'Validate 15-character Indian GSTIN structure, state code, PAN pattern and checksum privately in your browser.' },
    instructions: ['Enter a 15-character GSTIN.','Review the state code, PAN segment and checksum result.','Use the official GST Portal to check live registration status.'],
    faqs: [
      { question: 'Does this confirm that a GSTIN is active?', answer: 'No. It checks format and checksum only. It does not connect to GSTN or confirm registration status.' },
      { question: 'Are GSTIN values uploaded?', answer: 'No. Validation runs locally in your browser.' },
    ],
    privacyNote: 'Runs 100% locally in your browser. GSTIN values are not uploaded or stored.',
    limitationsNote: 'Format and checksum validation only; not live GST registration, legal, or tax verification.',
  },
  {
    id: 'hsn-sac-finder', number: 123, name: 'HSN / SAC Finder', slug: 'hsn-sac-finder', category: 'business',
    shortDescription: 'Search HSN and SAC codes from an official GSTN Excel directory imported locally.',
    description: 'Import the GST Portal HSN/SAC directory workbook and search goods or services by code or description. Search, filter and export results locally without uploading the workbook.',
    keywords: ['hsn code finder','sac code finder','gst hsn search','hsn directory excel','service accounting code'],
    iconName: 'FileSpreadsheet', status: 'available', phase: 27, processingMode: 'browser-local', component: HsnSacFinderTool,
    seo: { title: 'HSN / SAC Code Finder — Search GST Codes Locally | TuttoTools', description: 'Import the official GSTN HSN/SAC Excel directory and search goods or services by code or description in your browser.' },
    instructions: ['Download the HSN/SAC directory Excel workbook from the official GST Portal.','Import the workbook into TuttoTools.','Search by code or description and filter Goods (HSN) or Services (SAC).','Export matching results to Excel if needed.'],
    faqs: [
      { question: 'Does TuttoTools include a preloaded official code list?', answer: 'No. Import the latest directory downloaded from the GST Portal so you can choose the version you trust.' },
      { question: 'Is the Excel workbook uploaded?', answer: 'No. The workbook is parsed and searched locally in your browser.' },
      { question: 'Does this tool determine the legally correct HSN or GST rate?', answer: 'No. It is a searchable reference only. Confirm classification and rates against current official notifications.' },
    ],
    privacyNote: 'Runs 100% locally in your browser using SheetJS. The imported workbook and search queries are never uploaded.',
    limitationsNote: 'The user must import the official GSTN workbook. Results are a reference and do not constitute legal or tax advice.',
  },
  {
    id: 'inventory-label-maker', number: 124, name: 'Inventory Label Maker', slug: 'inventory-label-maker', category: 'business',
    shortDescription: 'Create and print product labels with SKU, Code 128 barcode, product name and price.',
    description: 'Create up to 60 simple inventory labels with product name, SKU or internal barcode value and optional price. Preview labels and print a compact sheet directly from your browser.',
    keywords: ['inventory label maker','product label maker','sku barcode labels','price tag generator','barcode label printing'],
    iconName: 'Barcode', status: 'available', phase: 27, processingMode: 'browser-local', component: InventoryLabelMakerTool,
    seo: { title: 'Inventory Label Maker — SKU & Barcode Price Labels | TuttoTools', description: 'Create printable product labels with SKU, Code 128 barcode, product name and price locally in your browser.' },
    instructions: ['Enter a product name and SKU/barcode value.','Optionally enter a price.','Add more products and review the label sheet.','Print the labels on your preferred label or paper stock.'],
    faqs: [
      { question: 'Can I print multiple labels?', answer: 'Yes. Add up to 60 product labels and print them together.' },
      { question: 'Are these GS1 retail barcodes?', answer: 'No. The tool creates Code 128 labels for internal SKU and inventory identification, not GS1-certified EAN/UPC identifiers.' },
    ],
    privacyNote: 'Runs 100% locally in your browser. Product names, SKUs and prices are not uploaded or stored.',
    limitationsNote: 'Print alignment depends on printer and label stock settings. Code 128 is intended for internal SKU identification, not GS1 retail barcode registration.',
  },


  {
    id: 'pdf-table-extractor',
    number: 125,
    name: 'PDF Table Extractor',
    slug: 'pdf-table-extractor',
    category: 'pdf',
    shortDescription: 'Extract table-like text from PDFs and export it as a CSV file.',
    description: 'Detect positioned text rows and columns in text-based PDF documents, preview candidate table rows, and export the extracted data as a CSV file that opens in spreadsheet applications. All processing stays in your browser.',
    keywords: ['pdf table extractor', 'extract table from pdf', 'pdf to csv', 'pdf to excel', 'table extraction'],
    iconName: 'Table',
    status: 'available',
    phase: 28,
    processingMode: 'browser-local',
    component: PdfTableExtractorTool,
    seo: {
      title: 'PDF Table Extractor — Extract PDF Tables to CSV | TuttoTools',
      description: 'Extract table-like data from text-based PDFs and export CSV locally in your browser. No uploads or registration.',
    },
    instructions: [
      'Select a text-based PDF that contains a table.',
      'Review the detected rows and columns in the preview.',
      'Download the CSV and open it in Excel, LibreOffice, or another spreadsheet app.',
    ],
    faqs: [
      { question: 'Can it extract tables from scanned PDFs?', answer: 'Not directly. Scanned pages contain images rather than selectable text; run OCR first and use a searchable PDF.' },
      { question: 'Will the extracted columns always be perfect?', answer: 'No. PDF layouts do not consistently store table structure. The tool uses text positions and whitespace heuristics, so review the CSV before using it.' },
    ],
    privacyNote: 'Runs 100% locally in your browser. PDF contents and extracted table data are never uploaded.',
    limitationsNote: 'Best for text-based PDFs with clear spacing. Complex merged cells, rotated tables, multi-line cells, and scanned image-only tables may need manual correction or OCR.',
  },
  {
    id: 'pdf-booklet-maker',
    number: 126,
    name: 'PDF Booklet Maker',
    slug: 'pdf-booklet-maker',
    category: 'pdf',
    shortDescription: 'Arrange PDF pages into landscape sheets for duplex booklet printing.',
    description: 'Impose a PDF into booklet order with two source pages per side, proportional scaling, A4 or US Letter landscape sheets, and automatic blank-page padding to complete each four-page signature. Processed locally in your browser.',
    keywords: ['pdf booklet maker', 'booklet printing', 'print pdf as booklet', 'pdf imposition', 'duplex booklet'],
    iconName: 'BookOpen',
    status: 'available',
    phase: 28,
    processingMode: 'browser-local',
    component: PdfBookletMakerTool,
    seo: {
      title: 'PDF Booklet Maker — Prepare PDFs for Duplex Printing | TuttoTools',
      description: 'Arrange PDF pages into print-ready booklet order for A4 or Letter duplex printing. Free browser-local PDF imposition.',
    },
    instructions: [
      'Choose a PDF document with up to 500 pages.',
      'Select A4 or US Letter paper size.',
      'Create and download the imposed booklet PDF.',
      'Print double-sided in landscape, flip on the long edge, and bind on the left. Test your printer settings first.',
    ],
    faqs: [
      { question: 'Why are blank pages added?', answer: 'Booklet signatures require a multiple of four pages. Blank pages are added at the end when needed.' },
      { question: 'Which printer settings should I use?', answer: 'Print double-sided in landscape and flip on the long edge. Printer drivers differ, so print a test copy before a large run.' },
    ],
    privacyNote: 'Runs 100% locally in your browser. Your PDF file is never uploaded to a server.',
    limitationsNote: 'Supports left-bound, two-up booklet imposition on A4 or US Letter landscape sheets. Printer duplex behavior varies; test before printing a large batch.',
  },


  {
    id: 'json-diff-checker',
    number: 127,
    name: 'JSON Diff Checker',
    slug: 'json-diff-checker',
    category: 'developer',
    shortDescription: 'Compare JSON structures and identify added, removed, and changed values by path.',
    description: 'Compare two JSON documents structurally, ignoring whitespace and object key order. Inspect added, removed, and changed values with exact JSON paths, then export the differences as JSON. Processing stays in your browser.',
    keywords: ['json diff', 'json compare', 'compare json files', 'json difference checker', 'structural json diff'],
    iconName: 'GitCompare',
    status: 'available',
    phase: 29,
    processingMode: 'browser-local',
    component: JsonDiffCheckerTool,
    seo: {
      title: 'JSON Diff Checker — Compare JSON Files Online | TuttoTools',
      description: 'Compare JSON documents by structure, find added, removed and changed values, and export a detailed JSON diff locally.',
    },
    instructions: [
      'Paste or load the original JSON document.',
      'Paste or load the updated JSON document.',
      'Click Compare JSON to view structural changes by JSON path.',
      'Export the difference report as a JSON file if needed.',
    ],
    faqs: [
      { question: 'Does whitespace or object key order affect the comparison?', answer: 'No. JSON is parsed before comparison, so whitespace and object property order are ignored. Array order is significant.' },
      { question: 'Are my JSON files uploaded?', answer: 'No. Parsing and comparison run in your browser tab and the tool does not save your inputs.' },
    ],
    privacyNote: 'Runs locally in your browser. JSON documents are not uploaded or stored by TuttoTools.',
    limitationsNote: 'Each input is limited to 1 MB. Comparison is limited to 100 nesting levels and 5,000 differences for browser responsiveness.',
  },
  {
    id: 'api-request-builder',
    number: 128,
    name: 'API Request Builder',
    slug: 'api-request-builder',
    category: 'developer',
    shortDescription: 'Send HTTP requests and inspect API status, headers, timing, and response bodies.',
    description: 'Build GET, POST, PUT, PATCH, DELETE, and HEAD requests with custom JSON headers and JSON or text bodies. Inspect response status, timing, readable headers, and response content. Requests are sent directly from your browser; endpoint CORS policy applies.',
    keywords: ['api request builder', 'rest api tester', 'http client', 'api testing', 'rest client', 'send api request'],
    iconName: 'Globe',
    status: 'available',
    phase: 29,
    processingMode: 'hybrid',
    component: ApiRequestBuilderTool,
    seo: {
      title: 'API Request Builder — Test REST APIs Online | TuttoTools',
      description: 'Build and send HTTP requests, configure headers and JSON bodies, and inspect API responses directly from your browser.',
    },
    instructions: [
      'Enter an HTTP or HTTPS endpoint and select the request method.',
      'Add optional request headers as a JSON object.',
      'For POST, PUT, PATCH, or DELETE, choose JSON or raw text and enter a request body.',
      'Send the request and inspect its status, duration, response headers, and body.',
    ],
    faqs: [
      { question: 'Can this tool bypass CORS restrictions?', answer: 'No. Requests are sent directly from your browser, so the API must allow the origin through its CORS policy. TuttoTools does not use a server-side proxy.' },
      { question: 'Are my API keys sent to TuttoTools?', answer: 'No. Request headers are sent directly to the endpoint you specify. Only use credentials with APIs you trust; the tool does not store them.' },
      { question: 'Are all HTTP methods supported?', answer: 'GET, POST, PUT, PATCH, DELETE, and HEAD are supported. GET and HEAD requests do not send a body.' },
    ],
    privacyNote: ACTIVE_DEVELOPER_NETWORK_NOTE,
    limitationsNote: 'Browser CORS and mixed-content rules apply. Requests time out after 30 seconds, request bodies are limited to 1 MB, and response previews are limited to 2 MB. This is not a server-side API proxy.',
  },


  {
    id: 'photo-collage-maker', number: 129, name: 'Photo Collage Maker', slug: 'photo-collage-maker', category: 'image',
    shortDescription: 'Combine multiple photos into a clean square collage with adjustable spacing and backgrounds.',
    description: 'Create a square photo collage from up to 12 images with automatic balanced grid layouts, adjustable spacing, background color, and PNG, JPEG, or WebP export. Images are decoded and rendered locally in your browser.',
    keywords: ['photo collage maker','picture collage','combine photos','photo grid maker','collage creator'],
    iconName: 'Image', status: 'available', phase: 30, processingMode: 'browser-local', component: CreativeStudioCanvasTool,
    seo: { title: 'Photo Collage Maker — Create Photo Grids Online | TuttoTools', description: 'Combine up to 12 pictures into a square photo collage. Adjust spacing and background, then export locally as PNG, JPEG or WebP.' },
    instructions: ['Add at least two images (up to 12).','Adjust the spacing and background color.','Preview the automatic grid layout and download your collage.'],
    faqs: [
      { question: 'How many photos can I combine?', answer: 'You can add up to 12 images, each up to 20 MB.' },
      { question: 'Are my photos uploaded?', answer: 'No. Image decoding, composition, and export happen locally in your browser.' },
    ],
    privacyNote: 'Runs locally in your browser. Photos are not uploaded, transmitted, or stored by TuttoTools.',
    limitationsNote: 'Supports balanced, portrait-focus, and landscape-focus grid layouts up to 12 photos, multi-platform aspect ratios, clipboard paste, and automatic local draft saving of layout/style settings (uploaded image binaries must be re-selected after a full page reload).',
  },
  {
    id: 'social-media-post-maker', number: 130, name: 'Social Media Post Maker', slug: 'social-media-post-maker', category: 'image',
    shortDescription: 'Create social posts across Square, Portrait, Story, LinkedIn, Pinterest, and X sizes with headlines, cutouts, and templates.',
    description: 'Design social media posts across Instagram Square/Portrait/Story, Facebook/LinkedIn, Pinterest, and X Header presets using uploaded photos, transparent cutouts, draggable headlines, subtitles, badges, and gradients. Export high-resolution PNG, JPEG, or WebP directly from your browser.',
    keywords: ['social media post maker','instagram post maker','facebook post design','social post creator','square post'],
    iconName: 'Image', status: 'available', phase: 30, processingMode: 'browser-local', component: CreativeStudioCanvasTool,
    seo: { title: 'Social Media Post Maker — Create Posts Online | TuttoTools', description: 'Create social media posts across Instagram, LinkedIn, Pinterest, and X sizes with photos, headlines, cutouts and custom backgrounds privately in your browser.' },
    instructions: ['Add or paste (Ctrl+V) a background photo and optional cutout.', 'Choose a platform size preset and edit the headline, subtitle, and badge.', 'Drag text layers directly on the canvas and export PNG, JPEG, or WebP.'],
    faqs: [
      { question: 'Which dimensions are supported?', answer: 'Includes Instagram Square (1080×1080), Portrait (1080×1350), Story/Reel (1080×1920), LinkedIn/Facebook (1200×630), Pinterest Pin (1000×1500), X Header (1500×500), and LinkedIn Banner (1584×396).' },
      { question: 'Can I add text without uploading a photo?', answer: 'Yes. Headlines, subtitles, and badges can be rendered over solid or gradient backgrounds.' },
    ],
    privacyNote: 'Runs locally in your browser. Images and design text are not uploaded or stored by TuttoTools.',
    limitationsNote: 'Automatically saves text, palette, and size preset drafts in your browser; uploaded photo files are kept in memory only and need re-selection after a full page reload.',
  },
  {
    id: 'youtube-thumbnail-maker', number: 131, name: 'YouTube Thumbnail Maker', slug: 'youtube-thumbnail-maker', category: 'image',
    shortDescription: 'Design 1280 × 720 YouTube thumbnails with 12 editable photographic templates, layer controls, and local AI background removal.',
    description: 'Build professional 16:9 YouTube thumbnails at 1280 × 720 using 12 genuinely editable photographic templates across Tech, Gadgets, Business, Motivation, Travel, Food, Education, Gaming, Devotional, Fitness, News, and Cinema. Swap backgrounds, auto-remove subject backgrounds locally in your browser, manage full layers, save/load editable projects, and export watermark-free PNG, JPEG, or WebP.',
    keywords: ['youtube thumbnail maker','youtube thumbnail creator','video thumbnail design','1280x720 thumbnail','thumbnail studio','background removal thumbnail'],
    iconName: 'Image', status: 'available', phase: 30, processingMode: 'browser-local', component: YouTubeThumbnailStudio,
    seo: { title: 'YouTube Thumbnail Maker — Editable Photographic Studio (1280 × 720) | TuttoTools', description: 'Design 16:9 YouTube thumbnails with 12 editable photographic templates, local AI subject background removal, full layer editing, and 1280 × 720 PNG/JPEG export.' },
    instructions: [
      'Choose one of the 12 photographic category templates with independent background and cutout subject layers.',
      'Customize the background photo, colors, blur, zoom, or replace the subject with automatic local AI background removal.',
      'Drag, resize, rotate, reorder layers, edit headlines, badges, and shapes, save/load JSON projects, and export full-resolution 1280 × 720 PNG, JPEG, or WebP.',
    ],
    faqs: [
      { question: 'What size is the exported thumbnail?', answer: 'Every export is rendered at full HD 1280 × 720 pixels (16:9) with no watermark and clean rendering of transparent subject layers.' },
      { question: 'How does automatic subject background removal work?', answer: 'It uses TuttoTools local in-browser background removal so your portraits and product photos are cut out privately on your device without uploading to external servers.' },
      { question: 'Are the templates truly editable?', answer: 'Yes. Every template loads a separate photographic background, an independent transparent foreground subject, and separate editable headline, subtitle, badge, and shape layers.' },
    ],
    privacyNote: 'Runs 100% locally in your browser. Uploaded backgrounds, portraits, cutouts, and exported thumbnails never leave your device.',
    limitationsNote: 'First-time local AI neural background removal downloads open-source ONNX model weights into your browser cache; Instant Offline Smart Edge cutout is also available for solid-backdrop studio photos. Auto-saved drafts and exported JSON projects preserve template assets and all text/shape/badge layers; custom uploaded blob images should be re-attached if reloaded in a new session.',
  },

  {
    id: 'video-to-audio-converter',
    number: 133,
    name: 'Video to Audio Converter',
    slug: 'video-to-audio-converter',
    category: 'social',
    shortDescription: 'Extract clean MP3, WAV, or browser-supported audio tracks from local videos with bitrate, sample rate, and channel controls.',
    description: 'Extract the soundtrack or voiceover from your own local video files into genuine MP3 (via a lazy Web Worker encoder), lossless WAV PCM, or browser-native compressed audio with selectable bitrates (96–320 kbps), audio preview, and cancellation.',
    keywords: ['video to audio converter', 'video to mp3', 'extract audio from video', 'mp4 to wav', 'mp4 to mp3', 'creator audio tool'],
    iconName: 'Music',
    status: 'available',
    phase: 30,
    popular: true,
    processingMode: 'browser-local',
    component: VideoToAudioConverterTool,
    seo: {
      title: 'Video to Audio Converter — Extract MP3 & WAV Audio Locally | TuttoTools',
      description: 'Extract MP3, WAV, and browser-supported audio from local MP4, WebM, MOV, and MKV videos with bitrate options and instant playback preview in your browser.',
    },
    instructions: [
      'Drop or select a local video file up to 100 MB containing an audio track.',
      'Choose MP3 (with 96–320 kbps bitrate), lossless WAV PCM, or a browser-supported compressed format, plus sample rate and channels.',
      'Click Extract Audio, preview the playback, and download your local audio file.',
    ],
    faqs: [
      {
        question: 'Does Video to Audio Converter genuinely encode MP3 or just rename the video?',
        answer: 'It genuinely decodes and encodes the audio track locally — using @mediabunny/mp3-encoder in a lazily loaded Web Worker for MP3 and pure RIFF PCM encoding for WAV.',
      },
      {
        question: 'Are my videos uploaded to extract audio?',
        answer: 'No. Audio decoding and encoding run strictly inside your browser and Web Workers on your device.',
      },
    ],
    privacyNote: ACTIVE_MEDIA_PRIVACY_NOTE,
    limitationsNote: 'Requires a browser-decodable video container with an audio track (up to 100 MB). Videos without an audio stream cannot be decoded into audio.',
  },


  {
    id: 'video-format-converter',
    number: 136,
    name: 'Video Format Converter',
    slug: 'video-format-converter',
    category: 'social',
    shortDescription: 'Convert local videos between browser-supported MP4, WebM, MOV, and MKV formats with live codec capability detection.',
    description: 'Check your browser’s real input decode and output encode codec matrix, then convert local video clips using off-main-thread WebCodecs Worker transcoding (where available) or MediaRecorder fallback with clear unsupported-codec diagnostics.',
    keywords: ['video format converter', 'convert video online', 'mp4 to webm', 'webm to mp4', 'browser video converter'],
    iconName: 'RefreshCw',
    status: 'available',
    phase: 30,
    processingMode: 'browser-local',
    component: VideoFormatConverterTool,
    seo: {
      title: 'Video Format Converter — Convert Local Videos in Browser | TuttoTools',
      description: 'Convert local video files strictly between browser-supported MP4, WebM, MOV, and MKV formats with transparent codec support detection and local privacy.',
    },
    instructions: [
      'Check the detected input decode and output encode support matrix for your current browser.',
      'Drop a local video up to 200 MB (4 minutes max) and choose an available output format, resolution, and quality.',
      'Click Convert Video, preview the converted playback, and download locally.',
    ],
    faqs: [
      {
        question: 'Why do available formats vary between Chrome, Safari, and Firefox?',
        answer: 'TuttoTools runs 100% locally using your browser’s WebCodecs and MediaRecorder encoders rather than uploading files to remote servers, so only supported codecs are offered.',
      },
      {
        question: 'What happens if my video uses an unsupported codec like ProRes or certain HEVC profiles?',
        answer: 'TuttoTools reports the decode limitation clearly instead of pretending the conversion succeeded.',
      },
    ],
    privacyNote: ACTIVE_MEDIA_PRIVACY_NOTE,
    limitationsNote: 'Capped at 4 minutes and 200 MB per clip. Only conversions genuinely supported by your browser’s WebCodecs or MediaRecorder engines are enabled.',
  },



  {
    id: 'social-media-image-saver',
    number: 140,
    name: 'Social Media Image Saver',
    slug: 'social-media-image-saver',
    category: 'social',
    shortDescription: 'Inspect and save verified public images, official YouTube thumbnails, or local images as PNG, JPEG, or WebP in your browser.',
    description: 'Load and magic-byte verify direct public image URLs (.png, .jpg, .webp, .gif, .avif, .bmp, i.redd.it, i.ytimg.com) or official YouTube video thumbnails across 4 resolutions, preview real pixel dimensions, convert locally to PNG, JPEG, or WebP, or upload a local device image with zero server uploads.',
    keywords: ['social media image saver', 'youtube thumbnail downloader', 'public image converter', 'png jpeg webp saver', 'save social image'],
    iconName: 'FileImage',
    status: 'available',
    phase: 31,
    processingMode: 'browser-local',
    component: SocialMediaImageSaverTool,
    seo: {
      title: 'Social Media Image Saver — Public Image & YouTube Thumbnail Converter | TuttoTools',
      description: 'Verify and download direct public image URLs, save official YouTube thumbnails in 4 resolutions, and convert locally to PNG, JPEG, or WebP with zero API keys.',
    },
    instructions: [
      'Paste a direct public image URL (.png, .jpg, .webp, .gif, .avif, .bmp, i.redd.it) or any public YouTube video link—or switch to Upload Local Image.',
      'Click Load & Inspect Image (or choose one of the 4 official YouTube thumbnail sizes) to verify binary image magic bytes and inspect real pixel dimensions.',
      'Choose Original, PNG, JPEG, or WebP output, adjust export quality or optional max-width downscaling, and click Download to save your verified image file.',
    ],
    faqs: [
      {
        question: 'Which image links work with Social Media Image Saver?',
        answer: 'Direct public raster image URLs (PNG, JPEG, WebP, GIF, AVIF, BMP), direct i.redd.it image links, and public YouTube video URLs (for official i.ytimg.com thumbnails across 4 sizes) work when the host allows browser CORS access. You can also upload any image from your device to convert locally.',
      },
      {
        question: 'Why are remote SVG downloads blocked?',
        answer: 'Untrusted remote SVG files can embed executable scripts or external resource loaders. For your safety, Social Media Image Saver rejects remote SVG URLs and only allows verified raster images from URLs (while local uploaded SVGs are strictly sanitized and rasterized before saving).',
      },
      {
        question: 'Does it scrape private Instagram, Facebook, or X accounts?',
        answer: 'No. TuttoTools never asks for platform passwords, never scrapes private pages, and never proxies third-party URLs.',
      },
    ],
    privacyNote: 'URL validation and image conversion run 100% locally in your browser using Canvas encoding. Remote public image fetches connect directly from your browser with credentials omitted and zero TuttoTools servers involved.',
    limitationsNote: 'Supports verified public raster images up to 25 MB when CORS-accessible, official YouTube public thumbnails, and 100% local device image uploads. Remote SVG downloads, HTML pages, and private/login-gated accounts are blocked.',
  },

  {
    id: 'sip-mutual-fund-calculator',
    number: 141,
    name: 'SIP & Mutual Fund Calculator',
    slug: 'sip-mutual-fund-calculator',
    category: 'calculators',
    shortDescription: 'Calculate SIP, Step-Up SIP, Lumpsum, and SWP mutual fund returns with expense ratio drag and inflation-adjusted value.',
    description: 'Plan mutual fund wealth creation and retirement withdrawals locally in your browser. Model monthly SIPs with annual step-ups, one-time lumpsum compounding, and Systematic Withdrawal Plans (SWP) with real inflation-adjusted purchasing power and CSV schedule export.',
    keywords: ['sip calculator', 'mutual fund calculator', 'step up sip', 'lumpsum calculator', 'swp calculator', 'wealth calculator'],
    iconName: 'TrendingUp',
    status: 'available',
    popular: true,
    phase: 32,
    processingMode: 'browser-local',
    component: SipMutualFundCalculatorTool,
    seo: {
      title: 'SIP, Step-Up SIP, Lumpsum & SWP Mutual Fund Calculator | TuttoTools',
      description: 'Calculate mutual fund SIP, annual step-up SIP, lumpsum returns, and SWP withdrawal sustainability with inflation adjustment and CSV export.',
    },
    instructions: [
      'Choose SIP & Step-Up SIP, Lumpsum, or SWP (Systematic Withdrawal Plan) mode.',
      'Enter your monthly investment or corpus, expected annual return rate, investment horizon, expense ratio, and optional inflation rate.',
      'Inspect the invested vs. compounded wealth breakdown and year-by-year schedule, or export the projection to CSV.',
    ],
    faqs: [
      {
        question: 'What is a Step-Up SIP?',
        answer: 'A Step-Up SIP increases your monthly investment by a fixed percentage every year (for example, 10% annually as your income grows), significantly accelerating long-term compounding.',
      },
      {
        question: 'How does expense ratio affect returns?',
        answer: 'The annual expense ratio is deducted from the gross annual return each year so you can see the net maturity value and exact fee drag over long horizons.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Projections assume constant annual compounding for planning purposes and do not account for market volatility, exit loads, or capital gains taxes.',
  },

  {
    id: 'fd-rd-ppf-calculator',
    number: 142,
    name: 'FD, RD & PPF Interest Calculator',
    slug: 'fd-rd-ppf-calculator',
    category: 'calculators',
    shortDescription: 'Calculate Fixed Deposit (cumulative & payout), Recurring Deposit, and 15-year PPF maturity with senior citizen rates.',
    description: 'Compute Fixed Deposit (FD) maturity with quarterly, monthly, half-yearly, or annual compounding and periodic payout options, quarterly-compounded Recurring Deposit (RD) growth, and Public Provident Fund (PPF) 15–30 year tax-free maturity schedules.',
    keywords: ['fd calculator', 'fixed deposit calculator', 'rd calculator', 'recurring deposit', 'ppf calculator', 'bank interest calculator'],
    iconName: 'Landmark',
    status: 'available',
    phase: 32,
    processingMode: 'browser-local',
    component: FdRdPpfCalculatorTool,
    seo: {
      title: 'FD, RD & PPF Interest Calculator — Bank & Savings Maturity | TuttoTools',
      description: 'Calculate Fixed Deposit (FD), Recurring Deposit (RD), and PPF interest and maturity schedules with senior citizen bonus rates and CSV export.',
    },
    instructions: [
      'Switch between Fixed Deposit (FD), Recurring Deposit (RD), and PPF tabs.',
      'Enter your deposit amount, annual interest rate, tenure, compounding/payout preference, and optional +0.50% senior citizen rate boost.',
      'Review maturity value, total interest earned, effective annual yield, and the year-by-year schedule.',
    ],
    faqs: [
      {
        question: 'How is Recurring Deposit (RD) interest compounded?',
        answer: 'Standard bank RDs compound quarterly on every monthly installment for its remaining duration, matching common retail bank RD formulas.',
      },
      {
        question: 'Can I model PPF extensions beyond 15 years?',
        answer: 'Yes. Select 15, 20, 25, or 30 years to project standard 5-year PPF block extensions.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Provides standard compounding estimates; actual bank payouts may vary slightly due to TDS deductions or exact day-count conventions.',
  },

  {
    id: 'stock-market-calculator',
    number: 143,
    name: 'Stock Market & CAGR Calculator',
    slug: 'stock-market-calculator',
    category: 'calculators',
    shortDescription: 'Calculate stock average buy price, trade profit/loss after brokerage & taxes, CAGR doubling time, and position sizing.',
    description: 'An all-in-one browser-local equity investor toolkit featuring unlimited buy-tranche stock averaging, net trade profit/loss with brokerage and tax deductions, annualized CAGR with Rule-of-72 doubling time, and stop-loss position sizing with risk-to-reward ratio.',
    keywords: ['stock average calculator', 'share market calculator', 'stock profit loss', 'brokerage calculator', 'cagr calculator', 'position size calculator'],
    iconName: 'TrendingUp',
    status: 'available',
    popular: true,
    phase: 32,
    processingMode: 'browser-local',
    component: StockMarketCalculatorTool,
    seo: {
      title: 'Stock Average, Profit/Loss, CAGR & Position Size Calculator | TuttoTools',
      description: 'Calculate weighted stock average price across multiple buys, net equity profit after brokerage and taxes, CAGR, and stop-loss position sizing.',
    },
    instructions: [
      'Select Stock Average Price, Profit / Loss & Brokerage, CAGR & Doubling, or Position Sizing & R:R.',
      'Add buy tranches or enter entry, exit, brokerage, and stop-loss values.',
      'Review weighted average cost, breakeven sell price, net ROI, annualized CAGR, or recommended share quantity instantly.',
    ],
    faqs: [
      {
        question: 'Does this calculator fetch live stock prices?',
        answer: 'No. TuttoTools runs 100% locally in your browser without external market feeds or brokerage logins—enter your exact fill or target prices directly.',
      },
      {
        question: 'How is position size calculated?',
        answer: 'Recommended share quantity equals your maximum risk capital divided by the per-share distance between entry price and stop-loss, capped by total available account capital.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Educational math utility only—not investment advice. Always verify brokerage fees, STT, stamp duty, and exchange charges against your broker schedule.',
  },

  {
    id: 'multi-currency-forex-calculator',
    number: 144,
    name: 'Multi-Currency & Forex Calculator',
    slug: 'multi-currency-forex-calculator',
    category: 'calculators',
    shortDescription: 'Convert across 18 major currencies with editable offline reference rates, bank forex markup fees, and multi-currency comparison.',
    description: 'Compare mid-market currency conversions against real bank and credit-card forex markup fees (0%–5%) and flat wire charges across 18 major world currencies—with custom rate overrides and a simultaneous multi-currency comparison board.',
    keywords: ['currency converter', 'forex calculator', 'exchange rate calculator', 'bank forex markup', 'usd to inr', 'multi currency converter'],
    iconName: 'ArrowLeftRight',
    status: 'available',
    phase: 32,
    processingMode: 'browser-local',
    component: MultiCurrencyForexCalculatorTool,
    seo: {
      title: 'Multi-Currency Converter & Bank Forex Markup Calculator | TuttoTools',
      description: 'Convert 18 world currencies offline with editable reference rates, bank card forex markup fee comparison, and multi-currency conversion table.',
    },
    instructions: [
      'Enter the amount and choose source and target currencies (or click Swap to reverse the pair).',
      'Optionally type your bank or live market rate in Custom Rate, and set your card or wire forex markup percentage.',
      'Compare mid-market value, net received after markup, hidden spread cost, and the multi-currency quick board.',
    ],
    faqs: [
      {
        question: 'Are the built-in exchange rates live?',
        answer: 'No—to stay 100% private and offline-capable without third-party API tracking, built-in rates are approximate reference baselines. Enter any custom exchange rate for exact bank quotes.',
      },
      {
        question: 'Why calculate bank forex markup?',
        answer: 'Most credit cards and banks add 1.5% to 3.5% over the mid-market exchange rate plus transfer fees. This tool shows the exact hidden spread cost before you transact.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Uses built-in offline approximate reference rates unless you enter a custom exchange rate. Always confirm final settlement rates with your bank or card issuer.',
  },

  {
    id: 'screen-recorder',
    number: 145,
    name: 'Screen Recorder',
    slug: 'screen-recorder',
    category: 'media',
    shortDescription:
      'Record your screen, browser tab, microphone and webcam directly in your browser. Preview and download your recordings privately.',
    description:
      'Record your screen, browser tab, microphone and webcam directly in your browser. Preview and download your recordings privately.',
    keywords: [
      'screen recorder',
      'record screen',
      'webcam overlay',
      'tab recorder',
      'mic audio',
      'browser screen capture',
    ],
    iconName: 'Monitor',
    status: 'available',
    popular: true,
    phase: 33,
    processingMode: 'browser-local',
    component: ScreenRecorderTool,
    seo: {
      title: 'Free Online Screen Recorder with Audio & Webcam Overlay | TuttoTools',
      description:
        'Record your screen, browser tab, microphone, system audio, and composited webcam overlay privately in your browser without uploads or watermarks.',
    },
    instructions: [
      'Choose your preferred capture target, audio sources (microphone and/or system audio), optional webcam overlay corner/size, and countdown.',
      'Click Start Recording, grant screen capture permission in your browser dialog, and use Pause, Resume, or Stop anytime.',
      'Preview your recording, optionally trim the start or end, rename the file, and download privately.',
    ],
    faqs: [
      {
        question: 'Are my screen recordings uploaded to any server?',
        answer:
          'No. All screen, webcam, and audio mixing happens locally inside your browser using native MediaDevices, Canvas, Web Audio, and MediaRecorder APIs. Nothing is ever uploaded.',
      },
      {
        question: 'Is the webcam overlay included inside the downloaded video file?',
        answer:
          'Yes. When webcam overlay is enabled, TuttoTools composites your screen and movable webcam bubble onto a local canvas stream so the picture-in-picture overlay is baked into the recorded file.',
      },
    ],
    privacyNote: ACTIVE_MEDIA_PRIVACY_NOTE,
    limitationsNote:
      'Requires a desktop browser supporting getDisplayMedia() and MediaRecorder. System audio sharing availability depends on your browser and operating system.',
  },

  {
    id: 'zip-archive-extractor',
    number: 146,
    name: 'ZIP Archive & Unzip Extractor',
    slug: 'zip-archive-extractor',
    category: 'productivity',
    shortDescription:
      'Create compressed ZIP archives from multiple files or open and extract .zip contents locally with zero uploads.',
    description:
      'Package multiple files into compressed .zip archives or inspect and extract entries from existing .zip files directly in your browser with path-traversal and zip-bomb safety limits.',
    keywords: ['zip', 'unzip', 'extract zip', 'compress files', 'zip archive', 'archive extractor'],
    iconName: 'Archive',
    status: 'available',
    popular: true,
    phase: 33,
    processingMode: 'browser-local',
    component: ZipArchiveTool,
    seo: {
      title: 'ZIP Creator & Unzip Extractor — Free Browser Archive Tool | TuttoTools',
      description:
        'Create compressed ZIP archives and inspect or extract files from .zip packages directly in your browser with complete file privacy.',
    },
    instructions: [
      'Choose Create ZIP Archive to add files, set compression level, and download a .zip bundle.',
      'Switch to Unzip & Inspect ZIP to browse files inside a .zip package and extract individual items or all files locally.',
    ],
    faqs: [
      {
        question: 'How safe is opening ZIP files here?',
        answer:
          'Archives are unpacked strictly in browser memory using JSZip with zip-bomb uncompressed-size safeguards and path-traversal sanitization.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote:
      'Supports standard unencrypted .zip archives up to 150 MB (250 MB uncompressed limit). Password-encrypted ZIP/RAR/7z files are not supported.',
  },

  {
    id: 'resume-builder',
    number: 147,
    name: 'ATS Resume Builder',
    slug: 'resume-builder',
    category: 'business',
    shortDescription:
      'Build resumes with 8 visual templates (ATS Classic, Biodata & modern layouts), profile photo upload, custom skill ratings, and PDF download.',
    description:
      'Create recruiter-ready resumes and biodata privately in your browser. Choose from 8 visual templates, upload your profile photo with circle/rounded/square framing, rate custom skills, edit experience, education, languages, references, and declarations, and export selectable-text PDFs.',
    keywords: [
      'resume builder',
      'cv maker',
      'ats resume',
      'biodata resume',
      'resume with photo',
      'resume pdf',
      'curriculum vitae',
    ],
    iconName: 'FileCheck',
    status: 'available',
    popular: true,
    phase: 33,
    processingMode: 'browser-local',
    component: ResumeBuilderTool,
    seo: {
      title: 'Free Resume Builder with Photo & Templates — PDF Download | TuttoTools',
      description:
        'Design ATS-friendly resumes and classic biodata with 8 visual templates, profile photo upload, custom skill ratings, and selectable-text PDF export free in your browser.',
    },
    instructions: [
      'Pick one of the 8 templates from the visual gallery, or load the Engineering or Biodata sample to start fast.',
      'Upload a profile photo (PNG/JPG/WebP), choose a frame shape, and edit Basics, Experience, Education, Skills, and Languages.',
      'Click Download ATS PDF for a crisp PDF with your photo and selectable text, or Export JSON to back up your draft.',
    ],
    faqs: [
      {
        question: 'Is the exported PDF ATS-friendly?',
        answer:
          'Yes. The PDF is generated with real selectable text rather than flattened images, and optionally embeds your profile photo.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote:
      'Drafts and uploaded photos are stored locally in your browser on this device only. Always export a JSON backup when switching devices.',
  },

  // =========================================================================
  // PHASE 34 — CONVERTERS, MATH, FINANCE, HEALTH & DATE TOOLS (#148–#159)
  // =========================================================================
  {
    id: 'bytes-converter',
    number: 148,
    name: 'Bytes Converter',
    slug: 'bytes-converter',
    category: 'productivity',
    shortDescription:
      'Convert Bits, Bytes, SI units (KB, MB, GB, TB, PB) and binary IEC units (KiB, MiB, GiB, TiB, PiB) with network transfer time estimates.',
    description:
      'Convert digital storage sizes and bandwidth units instantly between Bits, Bytes, decimal SI prefixes (KB, MB, GB, TB, PB — base 1000), and binary IEC prefixes (KiB, MiB, GiB, TiB, PiB — base 1024), plus transfer duration estimates from 10 Mbps to 10 Gbps.',
    keywords: [
      'bytes converter',
      'kb to mb',
      'mb to gb',
      'gb to gib',
      'binary prefix',
      'data size converter',
      'transfer time calculator',
    ],
    iconName: 'Binary',
    status: 'available',
    popular: true,
    phase: 34,
    processingMode: 'browser-local',
    component: BytesConverterTool,
    seo: {
      title: 'Bytes Converter — KB, MB, GB, KiB, MiB, GiB & Transfer Time | TuttoTools',
      description:
        'Convert between Bits, Bytes, decimal KB/MB/GB/TB, and binary KiB/MiB/GiB/TiB with instant download and transfer duration estimates.',
    },
    instructions: [
      'Enter a numeric value and choose its source unit (Bits, Bytes, SI decimal, or IEC binary).',
      'Compare decimal (base-1000) vs binary (base-1024) values across all units simultaneously.',
      'Check the transfer time estimator to see how long the payload takes across common connection speeds.',
    ],
    faqs: [
      {
        question: 'Why does a 1 TB drive show less capacity in Windows or macOS?',
        answer:
          'Drive manufacturers market capacity in decimal SI units (1 TB = 1,000^4 bytes), whereas many operating systems display binary tebibytes/gibibytes (1 TiB = 1,024^4 bytes), making 1 TB equal about 931.32 GiB.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Uses IEEE/IEC standard base-1000 (SI) and base-1024 (IEC) definitions.',
  },

  {
    id: 'aspect-ratio-calculator',
    number: 149,
    name: 'Aspect Ratio Calculator',
    slug: 'aspect-ratio-calculator',
    category: 'calculators',
    shortDescription:
      'Simplify pixel aspect ratios (16:9, 21:9, 4:5), resize dimensions proportionally, and preview social/cinema presets.',
    description:
      'Find the exact simplified ratio, decimal multiplier, total megapixels, and closest standard video/photo ratio from any width and height, or lock an aspect ratio to compute proportional target widths and heights cleanly.',
    keywords: [
      'aspect ratio calculator',
      '16:9 calculator',
      'screen ratio',
      'image resize ratio',
      'video aspect ratio',
      '4k resolution ratio',
    ],
    iconName: 'Maximize2',
    status: 'available',
    phase: 34,
    processingMode: 'browser-local',
    component: AspectRatioCalculatorTool,
    seo: {
      title: 'Aspect Ratio Calculator — Resize Width & Height Proportionally | TuttoTools',
      description:
        'Calculate simplified aspect ratios, match 16:9, 4:3, 21:9, and social presets, and scale target widths and heights proportionally.',
    },
    instructions: [
      'Enter source width and height in pixels or select a preset such as 16:9 1080p, 4K UHD, or 9:16 Vertical.',
      'Enter a desired target width or height to compute the matching proportional dimension automatically.',
      'Inspect the live ratio preview box, total pixel count, and nearest standard format.',
    ],
    faqs: [
      {
        question: 'How is the simplified aspect ratio computed?',
        answer:
          'Both width and height are divided by their greatest common divisor (GCD) to obtain the exact reduced integer ratio.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Dimensions must be positive integers or decimals for proportional scaling.',
  },

  {
    id: 'scientific-calculator-pro',
    number: 150,
    name: 'Scientific Calculator Pro',
    slug: 'scientific-calculator-pro',
    category: 'calculators',
    shortDescription:
      'Full keyboard & keypad scientific calculator with trig, hyperbolic, log, factorials, DEG/RAD/GRAD modes, and memory.',
    description:
      'Evaluate scientific and engineering expressions privately in your browser using a safe recursive-descent parser—supporting trigonometry, inverse/hyperbolic functions, logarithms, factorials, powers, modulo, constants (pi, e, phi), DEG/RAD/GRAD angle modes, M+/M-/MR memory, and calculation history.',
    keywords: [
      'scientific calculator',
      'trig calculator',
      'logarithm calculator',
      'radians degrees calculator',
      'factorial calculator',
      'engineering calculator',
    ],
    iconName: 'Calculator',
    status: 'available',
    popular: true,
    phase: 34,
    processingMode: 'browser-local',
    component: ScientificCalculatorProTool,
    seo: {
      title: 'Scientific Calculator Pro — Trig, Log, DEG/RAD & History | TuttoTools',
      description:
        'Free scientific calculator with trigonometric, hyperbolic, logarithmic, factorial, and memory functions plus keyboard shortcuts and tape history.',
    },
    instructions: [
      'Select DEG, RAD, or GRAD angle mode before evaluating trigonometric functions.',
      'Type expressions directly or tap the keypad buttons for sin, cos, tan, log, ln, sqrt, powers, or factorials.',
      'Click any past result in the history tape to reuse it, or use ANS and memory keys (MC, MR, M+, M-).',
    ],
    faqs: [
      {
        question: 'Does Scientific Calculator Pro support implicit multiplication?',
        answer:
          'Yes. Expressions such as 2pi, 3(4+5), or 2sin(30) are parsed naturally alongside explicit * operators.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Factorials support non-negative integers up to 170! within IEEE-754 double precision.',
  },

  {
    id: 'tip-calculator',
    number: 151,
    name: 'Tip Calculator',
    slug: 'tip-calculator',
    category: 'calculators',
    shortDescription:
      'Calculate restaurant or service tips, pre-tax vs post-tax tipping, custom rounding, and equal per-person shares with PDF summary.',
    description:
      'Quickly compute gratuity amounts, total payable bill, and per-person split with presets (10%, 15%, 18%, 20%, 25%), optional sales tax exclusion, nearest-dollar rounding, and downloadable PDF breakdown.',
    keywords: [
      'tip calculator',
      'gratuity calculator',
      'restaurant tip',
      'service tip split',
      'bill tip calculator',
    ],
    iconName: 'Percent',
    status: 'available',
    phase: 34,
    processingMode: 'browser-local',
    component: TipCalculatorTool,
    seo: {
      title: 'Tip Calculator — Gratuity, Tax Toggle & Per-Person Split | TuttoTools',
      description:
        'Calculate restaurant tips and split totals evenly with pre-tax or post-tax options, custom rounding, and PDF summary export.',
    },
    instructions: [
      'Enter the bill subtotal, optional tax amount, and choose whether to tip before or after tax.',
      'Pick a tip percentage preset or enter a custom tip percentage.',
      'Set the number of guests and optionally enable rounding to the nearest whole currency unit.',
    ],
    faqs: [
      {
        question: 'Should tip be calculated before or after tax?',
        answer:
          'Etiquette guides commonly calculate tip on the pre-tax subtotal, though tipping on the final total is also supported with a single toggle.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'For multi-item unequal splits by person, use the dedicated Split Bill Calculator.',
  },

  {
    id: 'split-bill-calculator',
    number: 152,
    name: 'Split Bill Calculator',
    slug: 'split-bill-calculator',
    category: 'calculators',
    shortDescription:
      'Split group bills evenly or item-by-item with proportional tax, tip, and exact who-owes-whom settlement transfers.',
    description:
      'Divide dinner, travel, or shared household bills fairly—assign specific line items to one or more people, distribute tax and tip proportionally by each person’s share, record who already paid, and calculate minimum settlement transfers.',
    keywords: [
      'split bill calculator',
      'itemized bill split',
      'group expense split',
      'dinner bill splitter',
      'who owes whom',
    ],
    iconName: 'Receipt',
    status: 'available',
    popular: true,
    phase: 34,
    processingMode: 'browser-local',
    component: SplitBillCalculatorTool,
    seo: {
      title: 'Split Bill Calculator — Equal & Itemized Group Settlement | TuttoTools',
      description:
        'Split group bills evenly or itemized by participant with proportional tax & tip allocation and minimum settlement transfers.',
    },
    instructions: [
      'Add group participants and choose Equal Split or Itemized Split mode.',
      'In Itemized mode, enter each receipt item, its cost, and check who shared that item.',
      'Add shared tax and tip, enter who paid at the counter, and review exact settlement transfers.',
    ],
    faqs: [
      {
        question: 'How are tax and tip divided in Itemized Split mode?',
        answer:
          'Tax and tip are allocated proportionally to each participant’s assigned item subtotal so people who ordered less pay proportionally less tax and tip.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'All participants and receipt items stay exclusively in your current browser session.',
  },

  {
    id: 'area-converter',
    number: 153,
    name: 'Area Converter',
    slug: 'area-converter',
    category: 'productivity',
    shortDescription:
      'Convert sq ft, sq meters, acres, hectares, sq yards (gaj), cents, guntha, marla, kanal, and bigha for land and property.',
    description:
      'Convert land, architectural, and real-estate area measurements across metric (mm², cm², m², ares, hectares, km²), imperial (sq in, sq ft, sq yd / gaj, acres, sq mi), and regional South Asian land units (Cent, Guntha, Marla, Kanal, Ground, Aankadam, Katha, Bigha).',
    keywords: [
      'area converter',
      'sq ft to sq m',
      'acre to hectare',
      'land area converter',
      'sq yard to sq ft',
      'cent to sq ft',
      'guntha marla kanal bigha',
    ],
    iconName: 'Square',
    status: 'available',
    phase: 34,
    processingMode: 'browser-local',
    component: AreaConverterTool,
    seo: {
      title: 'Area Converter — Sq Ft, Sq Meter, Acre, Hectare & Land Units | TuttoTools',
      description:
        'Convert land and property areas between sq ft, sq meters, acres, hectares, sq yards, cents, guntha, marla, kanal, and bigha.',
    },
    instructions: [
      'Enter an area value and pick the source unit from Metric, Imperial, or Regional Land categories.',
      'View the converted target unit immediately plus a full cross-reference table across all 20+ units.',
      'Click Swap to reverse the primary from/to units anytime.',
    ],
    faqs: [
      {
        question: 'Do regional land units vary by state or region?',
        answer:
          'Units like Cent (435.6 sq ft) and Guntha (1,089 sq ft) are standardized, while Bigha and Katha vary locally; this converter uses the widely adopted standard values noted inside the table.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'For legal land deeds, confirm local state definitions for Bigha or Katha.',
  },

  {
    id: 'prime-number-checker',
    number: 154,
    name: 'Prime Number Checker',
    slug: 'prime-number-checker',
    category: 'calculators',
    shortDescription:
      'Test any integer up to 18 digits for primality with exact prime factorization, divisor count, adjacent primes, and range sieve.',
    description:
      'Verify whether large integers are prime using deterministic BigInt Miller-Rabin primality testing, inspect full prime factorization in canonical exponential form, view total divisors, previous/next prime numbers, and generate all primes within any custom range.',
    keywords: [
      'prime number checker',
      'is prime calculator',
      'prime factorization',
      'next prime number',
      'prime sieve generator',
    ],
    iconName: 'Hash',
    status: 'available',
    phase: 34,
    processingMode: 'browser-local',
    component: PrimeNumberCheckerTool,
    seo: {
      title: 'Prime Number Checker, Factorization & Range Sieve | TuttoTools',
      description:
        'Check if any integer up to 18 digits is prime, factorize composite numbers, find neighboring primes, and list primes in any range.',
    },
    instructions: [
      'Enter any non-negative integer in the Prime Checker tab to test primality and view its prime factors.',
      'Explore nearby previous and next primes or try built-in famous primes (Mersenne, Sophie Germain, large composites).',
      'Switch to Primes in Range to list all prime numbers between two bounds.',
    ],
    faqs: [
      {
        question: 'How large of a number can the Prime Number Checker handle accurately?',
        answer:
          'Primality testing is deterministic and exact using 64-bit BigInt Miller-Rabin bases for all integers up to 18 digits.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Range generator spans up to 100,000 integers per query to keep browser response instantaneous.',
  },

  {
    id: 'event-countdown',
    number: 155,
    name: 'Event Countdown',
    slug: 'event-countdown',
    category: 'productivity',
    shortDescription:
      'Live days, hours, minutes, and seconds countdown to any calendar date, launch, exam, birthday, or milestone.',
    description:
      'Create a live calendar countdown to any target date and time with custom event titles, quick holiday and milestone presets, progress gauge from creation time, and local persistence in your browser.',
    keywords: [
      'countdown',
      'event countdown',
      'days until calculator',
      'launch countdown',
      'birthday countdown',
    ],
    iconName: 'Calendar',
    status: 'available',
    phase: 34,
    processingMode: 'browser-local',
    component: EventCountdownTool,
    seo: {
      title: 'Event Countdown — Live Days, Hours & Minutes to Any Date | TuttoTools',
      description:
        'Track a live countdown in days, hours, minutes, and seconds to any upcoming launch, exam, trip, holiday, or birthday in your browser.',
    },
    instructions: [
      'Enter an event name and select your target date and time, or click a quick preset such as Next New Year or +30 Days.',
      'Watch the live days, hours, minutes, and seconds counter update every second.',
      'Save multiple local countdown cards in your browser to switch between events quickly.',
    ],
    faqs: [
      {
        question: 'Does the countdown use my local timezone?',
        answer:
          'Yes. Target dates and times are evaluated against your device’s current local clock and timezone.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Saved event countdowns remain locally in browser storage on this device.',
  },

  {
    id: 'add-subtract-days-calculator',
    number: 156,
    name: 'Add / Subtract Days Calculator',
    slug: 'add-subtract-days-calculator',
    category: 'calculators',
    shortDescription:
      'Add or subtract calendar days, weeks, months, years, or business days from any start date with quick offset chips and PDF schedule.',
    description:
      'Calculate past or future calendar dates by adding or subtracting any combination of days, weeks, months, and years—or jump forward/backward by weekday-only business days—with instant quick-offset buttons (+7d, +30d, +90d, -30d), day-of-week display, milestone grid, and PDF export.',
    keywords: [
      'add days to date',
      'subtract days from date',
      'days from today',
      'business days calculator',
      'date offset calculator',
    ],
    iconName: 'CalendarDays',
    status: 'available',
    phase: 34,
    processingMode: 'browser-local',
    component: AddSubtractDaysCalculatorTool,
    seo: {
      title: 'Add / Subtract Days Calculator — Calendar & Business Day Offsets | TuttoTools',
      description:
        'Add or subtract days, weeks, months, years, or business days from any date with quick offset buttons and downloadable PDF schedule.',
    },
    instructions: [
      'Pick a starting date (defaults to today) and choose Add (+) or Subtract (-).',
      'Switch between Calendar Offset (days/weeks/months/years) and Business Days (excludes Saturdays & Sundays).',
      'Use quick offset chips like +30d or +90d, or export the resulting date milestone schedule to PDF.',
    ],
    faqs: [
      {
        question: 'How are month-end dates handled when adding months or years?',
        answer:
          'Overflow dates clamp safely to the last valid day of the target month (for example, January 31 + 1 month lands on February 28 or 29).',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Business day mode skips Saturdays and Sundays without regional public holidays.',
  },

  {
    id: 'bmi-calculator',
    number: 157,
    name: 'BMI Calculator',
    slug: 'bmi-calculator',
    category: 'calculators',
    shortDescription:
      'Calculate Body Mass Index in Metric (kg/cm) or Imperial (lbs/ft-in) with WHO Standard & Asian-Pacific categories and healthy weight range.',
    description:
      'Compute Body Mass Index (BMI) cleanly with instant Metric and Imperial conversions, visual category scale bar, WHO Standard and Asian-Pacific classification toggle, healthy weight target range, Ponderal Index, and downloadable PDF summary.',
    keywords: [
      'bmi calculator',
      'body mass index',
      'healthy weight calculator',
      'metric imperial bmi',
      'asian bmi cutoff',
    ],
    iconName: 'Sliders',
    status: 'available',
    popular: true,
    phase: 34,
    processingMode: 'browser-local',
    component: BmiCalculatorTool,
    seo: {
      title: 'BMI Calculator — Metric & Imperial Body Mass Index + Healthy Range | TuttoTools',
      description:
        'Calculate Body Mass Index (BMI) in Metric or Imperial units with WHO Standard and Asian-Pacific ranges, healthy target weight, and PDF summary.',
    },
    instructions: [
      'Select Metric (cm & kg) or Imperial (ft/in & lbs) and pick WHO Standard or Asian-Pacific cutoffs.',
      'Enter height and weight to view your live BMI score, classification badge, and healthy weight range.',
      'Download a private PDF screening summary if needed for personal tracking.',
    ],
    faqs: [
      {
        question: 'What is the difference between WHO Standard and Asian-Pacific BMI cutoffs?',
        answer:
          'Asian-Pacific guidelines set the overweight threshold at 23.0 and obesity at 25.0 instead of the standard 25.0 and 30.0 cutoffs.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Educational screening metric for adults; does not distinguish muscle mass from body fat.',
  },

  {
    id: 'roi-calculator',
    number: 158,
    name: 'ROI Calculator',
    slug: 'roi-calculator',
    category: 'calculators',
    shortDescription:
      'Calculate Return on Investment (ROI), annualized CAGR, inflation-adjusted real return, payback period, and PDF summary.',
    description:
      'Evaluate business projects, marketing campaigns, or investments by computing net profit, simple ROI percentage, annualized CAGR, real inflation-adjusted return, capital multiple, and estimated payback years with PDF export.',
    keywords: [
      'roi calculator',
      'return on investment',
      'cagr roi calculator',
      'inflation adjusted roi',
      'payback period calculator',
    ],
    iconName: 'TrendingUp',
    status: 'available',
    phase: 34,
    processingMode: 'browser-local',
    component: RoiCalculatorTool,
    seo: {
      title: 'ROI Calculator — Return on Investment, CAGR & Real Return | TuttoTools',
      description:
        'Calculate simple ROI, annualized CAGR, inflation-adjusted real return, and estimated payback period with multi-currency support and PDF export.',
    },
    instructions: [
      'Enter Initial Investment, Final Value (or Net Return), extra recurring/exit costs, and holding period.',
      'Optionally enter expected annual inflation to see real purchasing-power return alongside nominal ROI.',
      'Compare Net Gain, Simple ROI, Annualized CAGR, Capital Multiple, and export a PDF analysis.',
    ],
    faqs: [
      {
        question: 'When should I look at CAGR instead of Simple ROI?',
        answer:
          'Simple ROI measures total percentage gain regardless of time, while CAGR annualizes the return so you can compare investments held for different durations.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Assumes uniform annualized compounding for CAGR and payback approximations.',
  },

  {
    id: 'freelance-rate-calculator',
    number: 159,
    name: 'Freelance Rate Calculator',
    slug: 'freelance-rate-calculator',
    category: 'calculators',
    shortDescription:
      'Compute minimum hourly, day, weekly, and project rates from target take-home income, expenses, taxes, vacation, and billable utilization.',
    description:
      'Price freelance and consulting work sustainably by working backwards from desired net take-home salary, annual business overhead, effective tax reserve, paid time off / holidays, and realistic billable utilization percentage—plus an instant project quote estimator and PDF rate card.',
    keywords: [
      'freelance rate calculator',
      'hourly rate calculator',
      'consulting day rate',
      'project pricing calculator',
      'billable hours calculator',
    ],
    iconName: 'Wallet',
    status: 'available',
    phase: 34,
    processingMode: 'browser-local',
    component: FreelanceRateCalculatorTool,
    seo: {
      title: 'Freelance Rate Calculator — Hourly, Day & Project Pricing | TuttoTools',
      description:
        'Calculate your sustainable freelance hourly rate, day rate, monthly retainer, and project quote based on target income, taxes, expenses, and billable hours.',
    },
    instructions: [
      'Set your target annual net income, annual business expenses, and estimated tax reserve percentage.',
      'Adjust work weeks per year, hours per week, and your realistic billable utilization percentage (e.g., 65%–75%).',
      'Review recommended hourly, day, weekly, and monthly rates, estimate a project quote, and export a PDF rate card.',
    ],
    faqs: [
      {
        question: 'Why does billable utilization matter when setting freelance rates?',
        answer:
          'Solo freelancers spend time on proposals, invoicing, admin, and marketing. Dividing required gross revenue only by billable hours ensures non-billable time is covered.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Planning estimator only; consult an accountant for exact regional self-employment tax rules.',
  },

  // =========================================================================
  // CATEGORY 14: EDUCATION TOOLS (10) — Phase 35 (Batch A + Batch B)
  // =========================================================================
  {
    id: 'study-planner',
    number: 160,
    name: 'Study Planner',
    slug: 'study-planner',
    category: 'education',
    shortDescription:
      'Plan daily and weekly study schedules by subject, chapter, topic, priority, and time slots with overlap warnings.',
    description:
      'Organize subjects with color labels, chapters, and topics; schedule daily or weekly study blocks with start/end times, duration, and priority; detect time-slot overlaps; reorder tasks; and export/import JSON backups locally.',
    keywords: [
      'study planner',
      'study schedule',
      'weekly timetable',
      'student planner',
      'revision schedule',
    ],
    iconName: 'BookOpen',
    status: 'available',
    popular: true,
    phase: 35,
    processingMode: 'browser-local',
    component: StudyPlannerTool,
    seo: {
      title: 'Study Planner — Free Weekly & Daily Student Timetable | TuttoTools',
      description:
        'Organize subjects, chapters, daily study tasks, and weekly timetables privately in your browser with automatic overlap detection and local saving.',
    },
    instructions: [
      'Add your subjects with color labels and chapters.',
      'Create study tasks with date, start/end times, duration, and priority.',
      'Switch between Daily/List and Weekly Calendar views, reorder tasks, or export JSON backups.',
    ],
    faqs: [
      {
        question: 'Where is my study schedule saved?',
        answer:
          'All subjects and study tasks stay strictly in your browser localStorage on this device. Export JSON anytime to move your plan to another browser.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Data stays local to this browser unless exported as JSON.',
  },
  {
    id: 'flashcard-maker',
    number: 161,
    name: 'Flashcard Maker',
    slug: 'flashcard-maker',
    category: 'education',
    shortDescription:
      'Create study decks with spaced repetition, interactive flip cards, keyboard shortcuts, and JSON/CSV import & export.',
    description:
      'Build multiple flashcard decks organized by category and tags, review cards with interactive flipping and keyboard shortcuts (Space, Arrows, 1-4), track mastery with SM-2 spaced repetition ratings, filter Due Today cards, and import/export JSON or CSV decks.',
    keywords: [
      'flashcard maker',
      'spaced repetition',
      'study cards',
      'anki alternative',
      'revision flashcards',
    ],
    iconName: 'Layers',
    status: 'available',
    popular: true,
    phase: 35,
    processingMode: 'browser-local',
    component: FlashcardMakerTool,
    seo: {
      title: 'Flashcard Maker — Free Spaced Repetition Study Decks | TuttoTools',
      description:
        'Create and review custom flashcard decks with spaced repetition ratings, keyboard shortcuts, and JSON/CSV import-export directly in your browser.',
    },
    instructions: [
      'Create a deck or select the built-in sample deck, then add flashcards with optional tags and **bold**/`code` formatting.',
      'Click Study Deck, press Space to flip cards, and rate recall with Again, Hard, Good, or Easy.',
      'Export or import decks as portable JSON or CSV files.',
    ],
    faqs: [
      {
        question: 'How does the spaced repetition filter work?',
        answer:
          'Rating cards as Again, Hard, Good, or Easy adjusts each card’s next review interval and due date automatically so you focus on Due Today cards first.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Stored locally in browser storage; export JSON or CSV backups for long-term archiving.',
  },
  {
    id: 'quiz-mcq-maker',
    number: 162,
    name: 'Quiz & MCQ Maker',
    slug: 'quiz-mcq-maker',
    category: 'education',
    shortDescription:
      'Build custom multiple-choice quizzes, practice with instant feedback or timed exam mode, and review detailed score history.',
    description:
      'Author multiple-choice tests with 2–6 options, explanations, difficulty, and topic tags; launch Practice or timed Exam sessions with question/option shuffling; review answer explanations; track attempt score history; and import/export JSON or CSV.',
    keywords: [
      'quiz maker',
      'mcq maker',
      'practice test generator',
      'mock exam builder',
      'multiple choice quiz',
    ],
    iconName: 'CheckSquare',
    status: 'available',
    phase: 35,
    processingMode: 'browser-local',
    component: QuizMakerTool,
    seo: {
      title: 'Quiz & MCQ Maker — Free Practice Test & Timed Exam Builder | TuttoTools',
      description:
        'Create multiple-choice quizzes, run Practice or timed Exam sessions, review detailed explanations, and save attempt history privately in your browser.',
    },
    instructions: [
      'Add multiple-choice questions (2–6 options) with explanations, difficulty, and topic tags.',
      'Configure Practice or Exam mode, optional countdown timer, and question/option shuffling.',
      'Submit your attempt to review every answer explanation and track saved attempt scores.',
    ],
    faqs: [
      {
        question: 'What happens if the exam countdown timer hits zero?',
        answer:
          'Your quiz auto-submits automatically once using a single submission guard so all answered questions are scored and saved cleanly.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Quizzes and attempt history remain in local browser storage unless exported.',
  },
  {
    id: 'exam-preparation-tracker',
    number: 163,
    name: 'Exam Preparation Tracker',
    slug: 'exam-preparation-tracker',
    category: 'education',
    shortDescription:
      'Track exam countdowns, subject/chapter/topic syllabus completion, overdue revisions, and downloadable PDF progress reports.',
    description:
      'Manage multiple target exams with live days-remaining countdowns, hierarchical subject -> chapter -> topic syllabus trees, completion statuses, scheduled repeat revisions with overdue alerts, daily prep counters, print view, JSON backup, and PDF progress reports.',
    keywords: [
      'exam preparation tracker',
      'syllabus tracker',
      'revision planner',
      'exam countdown',
      'study progress tracker',
    ],
    iconName: 'Target',
    status: 'available',
    phase: 35,
    processingMode: 'browser-local',
    component: ExamPreparationTrackerTool,
    seo: {
      title: 'Exam Preparation Tracker — Syllabus & Revision Planner | TuttoTools',
      description:
        'Track exam countdowns, syllabus completion by subject and chapter, overdue revisions, and PDF progress reports completely offline in your browser.',
    },
    instructions: [
      'Create or pick an exam and set its target exam date.',
      'Organize subjects, chapters, and topics with importance levels, completion status, and optional repeat revision intervals.',
      'Review overdue vs upcoming revisions in the Revision Planner tab or export a PDF report.',
    ],
    faqs: [
      {
        question: 'How do repeating topic revisions work?',
        answer:
          'Set a repeat interval (e.g., 7 days) on any topic. Clicking Revise Done increments your revision count and automatically schedules the next due date.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Saved in local browser storage; use Export JSON or Download PDF for permanent backups.',
  },
  {
    id: 'study-focus-timer',
    number: 164,
    name: 'Study Focus Timer',
    slug: 'study-focus-timer',
    category: 'education',
    shortDescription:
      'Timestamp-accurate Pomodoro & custom study focus timer with subject tracking, weekly charts, chime, and session logs.',
    description:
      'Stay focused with classic 25/5/15 Pomodoro or custom focus/break durations, subject and study goal tracking, auto-advance cycles, timestamp-accurate background tab recovery, optional Web Audio chime and browser notifications, and 7-day study analytics.',
    keywords: [
      'study focus timer',
      'pomodoro study timer',
      'focus session tracker',
      'study stopwatch',
      'deep work timer',
    ],
    iconName: 'Timer',
    status: 'available',
    popular: true,
    phase: 35,
    processingMode: 'browser-local',
    component: StudyFocusTimerTool,
    seo: {
      title: 'Study Focus Timer — Pomodoro & Weekly Study Stats | TuttoTools',
      description:
        'Timestamp-accurate Pomodoro study timer with subject tracking, customizable break intervals, audio chimes, and daily/weekly focus charts.',
    },
    instructions: [
      'Pick a study subject, optional session goal, and focus/break durations (or keep classic 25/5/15 Pomodoro).',
      'Press Start Focus; remaining time is computed from system timestamps so switching browser tabs never causes timer drift.',
      'Track completed sessions and review your daily and 7-day focus minutes automatically.',
    ],
    faqs: [
      {
        question: 'Will my Pomodoro timer pause or drift if I switch tabs?',
        answer:
          'No. Remaining time is stored as a target end timestamp in localStorage and re-synchronized whenever you switch back or reload the page.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Browser desktop notifications appear only if you explicitly toggle them on and grant permission.',
  },
  {
    id: 'cgpa-to-percentage',
    number: 165,
    name: 'CGPA to Percentage Converter',
    slug: 'cgpa-to-percentage',
    category: 'education',
    shortDescription:
      'Convert CGPA on 10, 4, 5, 7, or custom scales to percentage using CBSE 9.5, university offset, linear, or custom formulas.',
    description:
      'Convert CGPA to equivalent percentage accurately across 10.0, 4.0, 5.0, 7.0, and custom scales with transparent formula options (CBSE × 9.5, linear scaling, VTU/MAKAUT offset rules, or custom multiplier & offset), division classification, copy, and PDF report.',
    keywords: [
      'cgpa to percentage',
      'cgpa calculator',
      'cbse cgpa to percentage',
      '10 point cgpa converter',
      'university cgpa percentage',
    ],
    iconName: 'GraduationCap',
    status: 'available',
    popular: true,
    phase: 35,
    processingMode: 'browser-local',
    component: CgpaToPercentageTool,
    seo: {
      title: 'CGPA to Percentage Converter — 10, 4, 5 & Custom Scale | TuttoTools',
      description:
        'Convert CGPA to percentage across CBSE 9.5, university offset, linear, and custom multiplier formulas with downloadable PDF calculation report.',
    },
    instructions: [
      'Select your grading scale (10.0, 4.0, 5.0, 7.0, or Custom) and enter your CGPA.',
      'Choose the conversion formula specified by your board or university (or enter a custom multiplier & offset).',
      'Copy the formatted summary or download a PDF academic calculation report.',
    ],
    faqs: [
      {
        question: 'Does every Indian university multiply CGPA by 9.5?',
        answer:
          'No. The × 9.5 factor is CBSE-specific. Many engineering and state universities use CGPA × 10, (CGPA − 0.5) × 10, (CGPA − 0.75) × 10, or institution-specific conversion tables.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Always verify the official conversion formula printed on your university or board transcript.',
  },
  {
    id: 'sgpa-to-cgpa',
    number: 166,
    name: 'SGPA to CGPA Calculator',
    slug: 'sgpa-to-cgpa',
    category: 'education',
    shortDescription:
      'Calculate cumulative CGPA from semester SGPAs and credits with semester chart, validation, JSON backup, and PDF transcript.',
    description:
      'Compute overall CGPA across unlimited semesters using Credit-Weighted CGPA (Σ(SGPA × Credits) / Σ Credits) or Simple Average, compare semester trends visually, optionally apply an institution-specific percentage formula, import/export JSON, and download a PDF breakdown.',
    keywords: [
      'sgpa to cgpa',
      'sgpa calculator',
      'semester gpa to cgpa',
      'credit weighted cgpa',
      'cumulative gpa calculator',
    ],
    iconName: 'BarChart3',
    status: 'available',
    popular: true,
    phase: 35,
    processingMode: 'browser-local',
    component: SgpaToCgpaTool,
    seo: {
      title: 'SGPA to CGPA Calculator — Credit-Weighted Semester GPA | TuttoTools',
      description:
        'Convert semester SGPAs and credits into cumulative CGPA accurately with semester charts, strict credit validation, JSON export, and PDF report.',
    },
    instructions: [
      'Choose Credit-Weighted (recommended) or Simple Average and verify your maximum scale.',
      'Enter each semester’s SGPA and earned credits (add as many semesters as needed).',
      'Optionally enable an institution-specific percentage formula, review the chart, or export a PDF transcript summary.',
    ],
    faqs: [
      {
        question: 'Why does credit-weighted CGPA require positive credits for every semester?',
        answer:
          'Semesters with higher credit loads affect cumulative GPA more than lighter semesters. Missing credits are flagged clearly rather than silently guessed.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Simple average treats every semester equally and should only be used when credit weights are uniform.',
  },
  {
    id: 'student-grade-calculator',
    number: 167,
    name: 'Student Grade Calculator',
    slug: 'student-grade-calculator',
    category: 'education',
    shortDescription:
      'Compute weighted or total-marks course grades with customizable grade boundaries and target grade shortfall analysis.',
    description:
      'Track assignments, internals, midterms, practicals, and final exams in Weighted Average or Total Marks mode; customize and save your institution’s grade boundaries with overlap/gap validation; calculate target grade score gaps; and export a PDF report.',
    keywords: [
      'student grade calculator',
      'weighted grade calculator',
      'college grade estimator',
      'target grade calculator',
      'marks to grade',
    ],
    iconName: 'Award',
    status: 'available',
    phase: 35,
    processingMode: 'browser-local',
    component: StudentGradeCalculatorTool,
    seo: {
      title: 'Student Grade Calculator — Weighted & Custom Grade Scale | TuttoTools',
      description:
        'Calculate weighted course averages, customize college grading scales cleanly, check target grade requirements, and download PDF grade reports.',
    },
    instructions: [
      'Select Weighted Average (weights sum to 100%) or Total Marks mode.',
      'Enter obtained marks, maximum marks, and component weights for assignments, exams, and practicals.',
      'Customize grade boundaries if your university uses a specific scale, check your target grade gap, and export a PDF report.',
    ],
    faqs: [
      {
        question: 'Are the default grade boundaries official for all universities?',
        answer:
          'No. Default bands are customizable placeholders—you can edit every grade label and cutoff percentage and save them locally in your browser.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Default letter grade boundaries are configurable examples and do not represent a universal institutional standard.',
  },
  {
    id: 'exam-percentage-calculator',
    number: 168,
    name: 'Exam Marks Percentage Calculator',
    slug: 'exam-percentage-calculator',
    category: 'education',
    shortDescription:
      'Calculate aggregate exam percentage across unlimited subjects with Theory + Practical splits, pass cutoffs, CSV, and PDF.',
    description:
      'Enter marks across any number of subjects with single marks or Theory + Practical breakdowns, optional subject weights, configurable overall and per-subject pass thresholds, shortfall calculations, printable marksheet, CSV export, and PDF report.',
    keywords: [
      'exam percentage calculator',
      'marks percentage calculator',
      'board marks percentage',
      'theory practical marks calculator',
      'marksheet calculator',
    ],
    iconName: 'Percent',
    status: 'available',
    popular: true,
    phase: 35,
    processingMode: 'browser-local',
    component: ExamMarksPercentageTool,
    seo: {
      title: 'Exam Marks Percentage Calculator — Subject & Practical Split | TuttoTools',
      description:
        'Calculate total exam marks and percentage across unlimited subjects with Theory + Practical splits, pass status, printable marksheet, CSV, and PDF export.',
    },
    instructions: [
      'Enter each subject’s obtained and maximum marks, or enable Theory + Practical split.',
      'Set overall and per-subject pass thresholds to identify exact shortfall marks if any subject needs improvement.',
      'Print your marksheet cleanly, export CSV, or download a formatted PDF marksheet report.',
    ],
    faqs: [
      {
        question: 'Does it support different maximum marks per subject (like 100, 75, and 50)?',
        answer:
          'Yes. Every subject has its own editable maximum marks (or separate Theory Max and Practical Max) and computes exact aggregate totals accurately.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Check your board’s best-of-5 or grace-mark rules if applicable to official certificates.',
  },
  {
    id: 'attendance-calculator',
    number: 169,
    name: 'Attendance Percentage Calculator',
    slug: 'attendance-calculator',
    category: 'education',
    shortDescription:
      'Find classes needed to reach 75% (or custom) attendance, safe absences allowed, and track subject-wise attendance locally.',
    description:
      'Calculate live attendance percentage with exact changing-denominator math telling you how many consecutive classes to attend to reach 65%–85%+ or how many classes you can safely miss, plus a persistent subject-wise tracker, JSON backup, and PDF summary.',
    keywords: [
      'attendance percentage calculator',
      '75 percent attendance calculator',
      'bunk calculator',
      'college attendance tracker',
      'classes needed for 75 percent',
    ],
    iconName: 'UserCheck',
    status: 'available',
    popular: true,
    phase: 35,
    processingMode: 'browser-local',
    component: AttendanceCalculatorTool,
    seo: {
      title: 'Attendance Percentage Calculator — 75% Target & Bunk Margin | TuttoTools',
      description:
        'Calculate how many consecutive classes are needed to reach 75% attendance or how many classes you can miss, plus save subject-wise attendance locally.',
    },
    instructions: [
      'Enter total classes conducted and classes attended (or classes missed).',
      'Choose your institution’s attendance requirement (65%, 70%, 75%, 80%, 85%, or Custom).',
      'Use +1 Present / +1 Absent buttons in the Subject Tracker below to keep your semester log updated locally.',
    ],
    faqs: [
      {
        question: 'How does the classes-needed calculation account for upcoming total classes?',
        answer:
          'Every future attended class increases both numerator and denominator: (attended + x) / (total + x) ≥ target, giving exact whole-class counts rather than static division.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Threshold presets like 75% are common examples; check your university handbook for lab vs lecture rules.',
  },
  {
    id: 'smart-notes-organizer',
    number: 170,
    name: 'Smart Notes Organizer',
    slug: 'smart-notes-organizer',
    category: 'education',
    shortDescription:
      'Organize study notes with subjects, folders, tags, live Markdown preview, pins, search, and MD/TXT/PDF/JSON export.',
    description:
      'Write and organize study notes locally using IndexedDB with localStorage fallback. Includes subject/chapter/topic categorization, folders, tags, color labels, pin & favorite toggles, archive/restore, safe Markdown toolbar + live split preview, undo/redo history, Markdown/TXT/PDF exports, JSON backup/restore, and cross-tool text chaining.',
    keywords: [
      'smart notes organizer',
      'study notes app',
      'markdown study notes',
      'revision notes',
      'offline notebook',
    ],
    iconName: 'StickyNote',
    status: 'available',
    popular: true,
    phase: 36,
    processingMode: 'browser-local',
    component: SmartNotesOrganizerTool,
    seo: {
      title: 'Smart Notes Organizer — Free Markdown Study Notes App | TuttoTools',
      description:
        'Organize study notes by subject, folder, and tags with live Markdown preview, archive/pin controls, PDF export, and local JSON backup.',
    },
    instructions: [
      'Create a note, assign a subject, folder, chapter, and tags, then write in plain text or Markdown.',
      'Switch between Edit, Split Preview, Reading View, or Distraction-Free writing modes.',
      'Search notes, filter by tag/folder/view, export as Markdown/TXT/PDF, or back up all notes via JSON.',
    ],
    faqs: [
      {
        question: 'Where are my study notes stored?',
        answer:
          'Notes are stored locally on your device using IndexedDB with localStorage fallback—never uploaded to any server. Export JSON backups anytime for portability.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Data persists locally in this browser; export JSON regularly to transfer notes between devices.',
  },
  {
    id: 'assignment-worksheet-maker',
    number: 171,
    name: 'Assignment & Worksheet Maker',
    slug: 'assignment-worksheet-maker',
    category: 'education',
    shortDescription:
      'Build printable assignments, quizzes, and practice sheets with 9 question types and separate Student & Teacher PDFs.',
    description:
      'Author custom worksheets and assignments supporting 9 question types (MCQ, True/False, Fill in the Blanks, Short/Long Answer, Match the Following, Numbered Exercise, Math Problem, Custom) with marks totaling, logo & question diagrams, A4 Portrait/Landscape pagination, print view, and strict separation between Student sheets and Teacher Answer Key PDFs.',
    keywords: [
      'worksheet maker',
      'assignment builder',
      'printable quiz maker',
      'teacher answer key pdf',
      'math worksheet generator',
    ],
    iconName: 'ClipboardList',
    status: 'available',
    popular: true,
    phase: 36,
    processingMode: 'browser-local',
    component: AssignmentWorksheetMakerTool,
    seo: {
      title: 'Assignment & Worksheet Maker — Student & Teacher Key PDFs | TuttoTools',
      description:
        'Create printable classroom worksheets and assignments with 9 question types, diagrams, and cleanly separated Student and Teacher Answer Key PDFs.',
    },
    instructions: [
      'Configure document metadata, logo, orientation (A4 Portrait/Landscape), margins, and instructions.',
      'Add any combination of 9 question types with marks, optional PNG/JPEG diagrams, and teacher answer keys.',
      'Toggle Live Preview between Student Copy and Teacher Key, print directly, or download separate PDFs.',
    ],
    faqs: [
      {
        question: 'Are answer keys hidden in the Student PDF?',
        answer:
          'Yes. Student PDF exports and Student Preview strictly omit correct choices, blank keys, sample solutions, and explanations.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Uploaded logos and question images accept verified PNG or JPEG files up to 2 MB.',
  },
  {
    id: 'citation-generator',
    number: 172,
    name: 'Citation & Reference Generator',
    slug: 'citation-generator',
    category: 'education',
    shortDescription:
      'Format APA 7, MLA 9, Chicago, IEEE, and Harvard citations across 10 source types and export TXT, DOCX, PDF, or JSON.',
    description:
      'Generate full bibliography references, parenthetical citations, narrative citations, and Chicago footnotes across APA 7th, MLA 9th, Chicago Author-Date, Chicago Notes & Bibliography, IEEE, and Harvard (Cite Them Right) without ever inventing missing fields. Manage multi-source lists and export as TXT, DOCX, PDF, or JSON.',
    keywords: [
      'citation generator',
      'apa 7 citation',
      'mla 9 citation',
      'ieee reference generator',
      'chicago bibliography maker',
    ],
    iconName: 'Quote',
    status: 'available',
    popular: true,
    phase: 36,
    processingMode: 'browser-local',
    component: CitationGeneratorTool,
    seo: {
      title: 'Citation & Reference Generator — APA 7, MLA 9, Chicago & IEEE | TuttoTools',
      description:
        'Format APA 7, MLA 9, Chicago, IEEE, and Harvard citations across 10 source types locally and export Works Cited or References as TXT, DOCX, or PDF.',
    },
    instructions: [
      'Pick a citation style (APA 7, MLA 9, Chicago AD, Chicago N&B, IEEE, or Harvard) and source type.',
      'Add individual or organizational authors, title, publication details, and DOI/URL.',
      'Copy in-text & reference citations or build a multi-source bibliography exported as TXT, DOCX, PDF, or JSON.',
    ],
    faqs: [
      {
        question: 'Does the generator invent missing dates or publisher names?',
        answer:
          'Never. Missing recommended metadata triggers clear notices and follows style conventions (such as n.d. where appropriate) instead of fabricating details.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Harvard follows the Cite Them Right style; always confirm department-specific punctuation preferences.',
  },
  {
    id: 'essay-readability-checker',
    number: 173,
    name: 'Essay & Readability Checker',
    slug: 'essay-readability-checker',
    category: 'education',
    shortDescription:
      'Check essay word targets, Flesch-Kincaid & Gunning Fog readability, sentence pacing, repetition, and paragraph structure locally.',
    description:
      'Analyze essays and assignments privately in your browser for word/character/sentence/paragraph statistics, optional word-count targets, English readability scores (Flesch Reading Ease, Flesch-Kincaid Grade, Gunning Fog), conservative writing diagnostics, non-Latin script detection, and heuristic paragraph structure feedback.',
    keywords: [
      'essay checker',
      'readability checker',
      'flesch kincaid calculator',
      'gunning fog index',
      'essay word target checker',
    ],
    iconName: 'BookMarked',
    status: 'available',
    popular: true,
    phase: 36,
    processingMode: 'browser-local',
    component: EssayReadabilityCheckerTool,
    seo: {
      title: 'Essay & Readability Checker — Flesch-Kincaid, Gunning Fog & Pacing | TuttoTools',
      description:
        'Check essay word counts, English readability scores, long sentences, repeated words, and heuristic paragraph structure privately in your browser.',
    },
    instructions: [
      'Paste, type, or upload a .txt/.md essay draft and optionally set a target word count.',
      'Inspect reading/speaking times, readability grades (for English text), and sentence length pacing.',
      'Review conservative style diagnostics, export a text report, or hand off your draft to Word Counter or Document Studio.',
    ],
    faqs: [
      {
        question: 'What happens if I paste Telugu, Hindi, or another non-Latin essay?',
        answer:
          'Non-Latin scripts are detected automatically. English syllable-based formulas (Flesch-Kincaid, Gunning Fog) are disabled with a clear notice while universal word, grapheme, sentence, and paragraph statistics remain active.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
    limitationsNote: 'Readability metrics estimate sentence and syllable complexity only; writing quality diagnostics and structure checks are transparent rule-based heuristics.',
  },

  {
    id: 'equation-solver',
    number: 174,
    name: 'Equation Solver',
    slug: 'equation-solver',
    category: 'education',
    shortDescription: 'Solve single-variable linear equations and 2–3 variable systems locally.',
    description:
      'Solve single-variable equations in x as well as 2×2 and 3×3 linear systems using Gaussian elimination, and identify inconsistent or identity cases immediately.',
    keywords: 'equation solver algebra linear equation system'.split(' '),
    iconName: 'Calculator',
    status: 'available',
    phase: 37,
    processingMode: 'browser-local',
    component: ScienceMathTool,
    seo: {
      title: 'Equation Solver — Linear Equations & Systems | TuttoTools',
      description: 'Solve single-variable linear equations and 2×2 or 3×3 systems locally in your browser.',
    },
    instructions: [
      'Enter one linear equation in x (such as 2x + 3 = 11), or enter one equation per line for a 2–3 variable system in x, y, and z.',
      'Click Solve equation to inspect the exact solution or detect inconsistent / identity equations.',
    ],
    faqs: [
      {
        question: 'Can it solve systems with two or three variables?',
        answer: 'Yes. Put each equation on its own line using variables x, y, and optionally z.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
  },
  {
    id: 'graph-plotter',
    number: 175,
    name: 'Graph Plotter',
    slug: 'graph-plotter',
    category: 'education',
    shortDescription: 'Plot algebraic, trigonometric, logarithmic, and exponential functions in x locally.',
    description:
      'Visualize functions of x over [-10, 10] with arithmetic, exponents, trigonometric functions, square roots, logarithms, and automatic asymptote gap splitting.',
    keywords: 'graph plotter function graph x y coordinate sin cos tan'.split(' '),
    iconName: 'LineChart',
    status: 'available',
    phase: 37,
    processingMode: 'browser-local',
    component: ScienceMathTool,
    seo: {
      title: 'Graph Plotter — Interactive Function Grapher | TuttoTools',
      description: 'Plot algebraic, trig, logarithmic, and exponential functions of x cleanly in your browser.',
    },
    instructions: [
      'Enter any valid expression in x such as x^2 - 4, sin(x) * 3, or 1/x.',
      'Inspect the coordinate grid plot across [-10, 10] with automatic asymptote breaks.',
    ],
    faqs: [
      {
        question: 'Which math functions are supported in expressions?',
        answer: 'Supports +, -, *, /, ^, parentheses, pi, and sin, cos, tan, sqrt, ln, log, abs, and exp.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
  },
  {
    id: 'quadratic-equation-solver',
    number: 176,
    name: 'Quadratic Equation Solver',
    slug: 'quadratic-equation-solver',
    category: 'education',
    shortDescription: 'Solve quadratic equations with discriminant, real or complex conjugate roots, and vertex.',
    description:
      'Compute real or complex conjugate roots, discriminant values, and root classifications for any ax² + bx + c = 0 equation with numerically stable evaluation.',
    keywords: 'quadratic equation solver roots discriminant parabola'.split(' '),
    iconName: 'TrendingUp',
    status: 'available',
    phase: 37,
    processingMode: 'browser-local',
    component: ScienceMathTool,
    seo: {
      title: 'Quadratic Equation Solver — Roots & Discriminant | TuttoTools',
      description: 'Find real or complex roots and discriminant values for ax² + bx + c = 0 locally.',
    },
    instructions: [
      'Enter non-zero coefficient a alongside b and c.',
      'Click Solve quadratic to see the discriminant, root nature, and computed roots.',
    ],
    faqs: [
      {
        question: 'What happens when the discriminant is negative?',
        answer: 'The solver computes and displays the two complex conjugate roots in a + bi form.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
  },
  {
    id: 'matrix-calculator',
    number: 177,
    name: 'Matrix Calculator',
    slug: 'matrix-calculator',
    category: 'education',
    shortDescription: 'Add, subtract, multiply, transpose, scale, and invert matrices or compute determinants.',
    description:
      'Perform matrix addition, subtraction, multiplication, scalar scaling, transposition, trace, determinant, and Gaussian-Jordan matrix inversion locally.',
    keywords: 'matrix calculator determinant inverse multiplication transpose'.split(' '),
    iconName: 'Table',
    status: 'available',
    phase: 37,
    processingMode: 'browser-local',
    component: ScienceMathTool,
    seo: {
      title: 'Matrix Calculator — Determinant, Inverse & Arithmetic | TuttoTools',
      description: 'Calculate matrix products, inverses, determinants, traces, and transposes in your browser.',
    },
    instructions: [
      'Enter rows on separate lines with numbers separated by spaces or commas.',
      'Select an operation (add, subtract, multiply, transpose, determinant, inverse, trace, or scalar) and click Calculate.',
    ],
    faqs: [
      {
        question: 'Does it detect singular matrices when finding an inverse?',
        answer: 'Yes. If the determinant is zero (within floating-point tolerance), it reports that the matrix has no inverse.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
  },
  {
    id: 'chemistry-molar-mass-calculator',
    number: 178,
    name: 'Chemistry Molar Mass Calculator',
    slug: 'chemistry-molar-mass-calculator',
    category: 'education',
    shortDescription: 'Calculate molar mass and per-element mass contributions including nested parentheses.',
    description:
      'Parse chemical formulas such as H2O, Ca(OH)2, or Al2(SO4)3 and view total molar mass alongside a clean element-by-element atomic breakdown.',
    keywords: 'chemistry molar mass molecular weight formula'.split(' '),
    iconName: 'Sliders',
    status: 'available',
    phase: 37,
    processingMode: 'browser-local',
    component: ScienceMathTool,
    seo: {
      title: 'Chemistry Molar Mass Calculator — Molecular Weight Breakdown | TuttoTools',
      description: 'Compute molar mass and per-element atomic weight breakdowns locally for chemical formulas.',
    },
    instructions: [
      'Type a valid chemical formula using standard element symbols and optional parentheses, such as Ca(OH)2.',
      'Click Calculate molar mass to view total g/mol and the element breakdown table.',
    ],
    faqs: [
      {
        question: 'Are element symbols case-sensitive?',
        answer: 'Yes. Standard chemical capitalization applies (for example Co for Cobalt vs CO for Carbon + Oxygen).',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
  },
  {
    id: 'chemical-equation-balancer',
    number: 179,
    name: 'Chemical Equation Balancer',
    slug: 'chemical-equation-balancer',
    category: 'education',
    shortDescription: 'Balance chemical equations locally and verify atom conservation on both sides.',
    description:
      'Balance reactants and products separated by -> or = using a bounded positive-integer search up to coefficients of 8 and 6 total compounds.',
    keywords: 'chemical equation balancer stoichiometry atoms'.split(' '),
    iconName: 'ArrowLeftRight',
    status: 'available',
    phase: 37,
    processingMode: 'browser-local',
    component: ScienceMathTool,
    seo: {
      title: 'Chemical Equation Balancer — Stoichiometry Solver | TuttoTools',
      description: 'Balance chemical equations locally in your browser with guaranteed atom conservation.',
    },
    instructions: [
      'Enter reactants and products separated by -> or = (for example Fe + O2 -> Fe2O3).',
      'Click Balance equation to find the lowest positive integer coefficients.',
    ],
    faqs: [
      {
        question: 'What are the solver limits?',
        answer: 'Supports up to 6 total compounds, 8 distinct elements, and integer coefficients from 1 to 8.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
  },
  {
    id: 'periodic-table-explorer',
    number: 180,
    name: 'Periodic Table Explorer',
    slug: 'periodic-table-explorer',
    category: 'education',
    shortDescription: 'Search and inspect all 118 elements with atomic numbers, masses, and categories.',
    description:
      'Browse all 118 chemical elements offline, filter instantly by name, symbol, or atomic number, and view abridged standard atomic weights and categories.',
    keywords: 'periodic table elements atomic number symbol chemistry'.split(' '),
    iconName: 'Sparkles',
    status: 'available',
    phase: 37,
    processingMode: 'browser-local',
    component: ScienceMathTool,
    seo: {
      title: 'Periodic Table Explorer — All 118 Elements Offline | TuttoTools',
      description: 'Search and explore all 118 periodic table elements with atomic numbers, masses, and classifications.',
    },
    instructions: [
      'Type an element name, chemical symbol, or atomic number into the search bar.',
      'Click any element tile to view its full atomic number, standard atomic mass, and category.',
    ],
    faqs: [
      {
        question: 'Which atomic mass values are shown for radioactive elements?',
        answer: 'Representative isotope mass numbers are shown for unstable synthetic/radioactive elements without standard atomic weights.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
  },
  {
    id: 'physics-formula-calculator',
    number: 181,
    name: 'Physics Formula Calculator',
    slug: 'physics-formula-calculator',
    category: 'education',
    shortDescription: 'Calculate introductory motion, force, energy, wave, and electricity formulas in SI units.',
    description:
      'Select from 13 curated SI-unit physics formulas covering kinematics, Newton’s second law, work, kinetic energy, power, momentum, waves, and Ohm’s law.',
    keywords: 'physics formula calculator motion force energy ohm law'.split(' '),
    iconName: 'Ruler',
    status: 'available',
    phase: 37,
    processingMode: 'browser-local',
    component: ScienceMathTool,
    seo: {
      title: 'Physics Formula Calculator — Motion, Energy & Electricity | TuttoTools',
      description: 'Compute SI-unit physics formulas for speed, acceleration, force, energy, power, waves, and circuits.',
    },
    instructions: [
      'Choose a physics formula from the dropdown menu.',
      'Enter numeric SI-unit values for all required inputs and click Calculate.',
    ],
    faqs: [
      {
        question: 'What happens if I leave a field blank or divide by zero?',
        answer: 'Blank inputs and zero denominators are validated and flagged clearly instead of returning invalid guesses.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
  },
  {
    id: 'question-paper-generator',
    number: 182,
    name: 'Question Paper Generator',
    slug: 'question-paper-generator',
    category: 'education',
    shortDescription: 'Build multi-section exam papers with MCQs, marks totals, and a separate answer key.',
    description:
      'Author structured exam papers with sections, MCQ choices, short/long questions, automatic total marks calculation, and cleanly separated student paper & teacher answer key printing.',
    keywords: 'question paper exam paper teacher answer key questions'.split(' '),
    iconName: 'ClipboardList',
    status: 'available',
    phase: 38,
    processingMode: 'browser-local',
    component: TeacherClassroomTool,
    seo: {
      title: 'Question Paper Generator — Separate Student & Key Print | TuttoTools',
      description: 'Build multi-section question papers with MCQs, mark totals, and separate printable teacher answer keys.',
    },
    instructions: [
      'Set your institution, exam title, duration, and maximum marks.',
      'Add sections and questions (including MCQ choices and private teacher answer keys), then print the student copy or answer key separately.',
    ],
    faqs: [
      {
        question: 'Are teacher answers printed on the student question paper?',
        answer: 'Never. Teacher answers only appear when you explicitly click Print answer key.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
  },
  {
    id: 'report-card-generator',
    number: 183,
    name: 'Report Card Generator',
    slug: 'report-card-generator',
    category: 'education',
    shortDescription: 'Create printable student report cards with CSV import, subject marks, grades, and pass status.',
    description:
      'Manage student records manually or via CSV import, add/edit subject marks and pass cutoffs, compute percentages and grades automatically, and print clean individual report cards.',
    keywords: 'report card marksheet student grades school'.split(' '),
    iconName: 'Award',
    status: 'available',
    phase: 38,
    processingMode: 'browser-local',
    component: TeacherClassroomTool,
    seo: {
      title: 'Report Card Generator — Printable Student Marksheets | TuttoTools',
      description: 'Import student lists, enter subject marks, calculate grades, and print individual student report cards locally.',
    },
    instructions: [
      'Add student details manually or import a CSV file with name, roll, class, and section columns.',
      'Use Edit Subjects on any student card to add or update subject marks, then print individual report cards or export JSON.',
    ],
    faqs: [
      {
        question: 'Can I add multiple subjects to a CSV-imported student?',
        answer: 'Yes. Click Edit Subjects on any student record to add, review, or remove subjects before printing.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
  },
  {
    id: 'classroom-seating-planner',
    number: 184,
    name: 'Classroom Seating Planner',
    slug: 'classroom-seating-planner',
    category: 'education',
    shortDescription: 'Arrange students randomly across customizable classroom rows/columns and print the layout.',
    description:
      'Paste a class roster, configure grid rows and columns up to 500 seats, shuffle fair seat assignments locally, and print a clean classroom seating chart.',
    keywords: 'classroom seating arrangement students classroom layout'.split(' '),
    iconName: 'UserCheck',
    status: 'available',
    phase: 38,
    processingMode: 'browser-local',
    component: TeacherClassroomTool,
    seo: {
      title: 'Classroom Seating Planner — Random Seat Grid Generator | TuttoTools',
      description: 'Randomize classroom seat assignments across rows and columns and print clean seating layouts locally.',
    },
    instructions: [
      'Paste student names (one per line or comma-separated) and set classroom rows and columns.',
      'Click Randomize seating to preview the grid, then click Save & print layout.',
    ],
    faqs: [
      {
        question: 'What happens if there are fewer students than seats?',
        answer: 'Remaining seats are clearly labeled Empty in both the preview grid and the printed layout.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
  },
  {
    id: 'random-student-picker',
    number: 185,
    name: 'Random Student Picker',
    slug: 'random-student-picker',
    category: 'education',
    shortDescription: 'Select students fairly using Web Crypto without repeating prior picks until reset.',
    description:
      'Pick one or more students from a class list using cryptographically unbiased randomness, tracking already-called students automatically until you reset history.',
    keywords: 'random student picker classroom groups names'.split(' '),
    iconName: 'Dices',
    status: 'available',
    phase: 38,
    processingMode: 'browser-local',
    component: TeacherClassroomTool,
    seo: {
      title: 'Random Student Picker — Fair No-Repeat Selector | TuttoTools',
      description: 'Pick students fairly in class using Web Crypto randomness with automatic no-repeat history tracking.',
    },
    instructions: [
      'Enter or paste your student list and choose how many students to select.',
      'Click Pick student(s) to draw names without repeats, or Reset selection history to start a fresh round.',
    ],
    faqs: [
      {
        question: 'Does the picker repeat students who were already called?',
        answer: 'No. Previously selected names are excluded automatically until you click Reset selection history.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
  },
  {
    id: 'lesson-plan-generator',
    number: 186,
    name: 'Lesson Plan Generator',
    slug: 'lesson-plan-generator',
    category: 'education',
    shortDescription: 'Build structured lesson plans with automatic activity time blocks, preview, print, and JSON export.',
    description:
      'Organize topic, subject, class, objectives, materials, activities, assessment, and homework into timed lesson segments with live preview, print formatting, and local JSON saving.',
    keywords: 'lesson plan teacher class objectives education'.split(' '),
    iconName: 'BookOpen',
    status: 'available',
    phase: 38,
    processingMode: 'browser-local',
    component: TeacherClassroomTool,
    seo: {
      title: 'Lesson Plan Generator — Structured Teacher Planner | TuttoTools',
      description: 'Create, preview, print, and export structured lesson plans with automatic pacing blocks locally.',
    },
    instructions: [
      'Enter lesson topic, subject, class, and total duration in minutes.',
      'Fill in objectives, materials, activities, assessment, and homework, then preview, print, or save JSON.',
    ],
    faqs: [
      {
        question: 'How are the lesson pacing time blocks calculated?',
        answer: 'Total duration is automatically divided proportionally across Introduction (15%), Teaching (40%), Guided Practice (25%), and Closure (remainder).',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
  },
  {
    id: 'class-timetable-maker',
    number: 187,
    name: 'Class Timetable Maker',
    slug: 'class-timetable-maker',
    category: 'education',
    shortDescription: 'Build weekly class timetables in a grid view and detect teacher or room conflicts automatically.',
    description:
      'Configure school days and period counts, add subject/teacher/room slots, inspect the live weekly timetable grid, detect overlapping teacher or classroom conflicts, and print or export.',
    keywords: 'class timetable school schedule teacher room periods'.split(' '),
    iconName: 'CalendarDays',
    status: 'available',
    phase: 38,
    processingMode: 'browser-local',
    component: TeacherClassroomTool,
    seo: {
      title: 'Class Timetable Maker — Schedule & Conflict Detector | TuttoTools',
      description: 'Create weekly school timetables locally with automatic teacher and classroom conflict detection.',
    },
    instructions: [
      'Customize school days and periods per day, then add each class slot with subject, teacher, and classroom.',
      'Review the weekly timetable grid and resolve any highlighted teacher or room conflicts before printing.',
    ],
    faqs: [
      {
        question: 'How does conflict detection work?',
        answer: 'Slots are checked automatically across normalized day names and period numbers to flag double-booked teachers or rooms.',
      },
    ],
    privacyNote: ACTIVE_PRODUCTIVITY_PRIVACY_NOTE,
  },
];