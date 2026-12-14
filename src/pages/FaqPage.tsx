import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { SeoHead } from '../components/seo/SeoHead';
import { Breadcrumbs } from '../components/ui/Breadcrumbs';
import { TOTAL_CATEGORIES_COUNT, TOTAL_TOOLS_COUNT } from '../registry/toolRegistry';
import {
  buildBreadcrumbListSchema,
  buildFaqPageSchema,
  resolveSiteOrigin,
} from '../services/seo/structuredData';

const ALL_FAQS = [
  {
    question: 'Is TuttoTools completely free?',
    answer:
      'Yes. All tools on TuttoTools are 100% free with no subscription tiers, no premium locks, and no mandatory sign-up.',
  },
  {
    question: `Are all ${TOTAL_TOOLS_COUNT} tools across all ${TOTAL_CATEGORIES_COUNT} categories available now?`,
    answer: `Most tools across PDF, Image, Developer, Data & Spreadsheets, Business, Calculators, Text, Design, QR & Barcode, Media, Social Media, Security, and Productivity are live right now in your browser. Any upcoming utility—such as future authorized link downloaders—is clearly marked Coming Soon until fully built and tested. Media codec compatibility varies by browser and device.`,
  },
  {
    question: 'Do I need to create an account to use TuttoTools?',
    answer:
      'No. You can use every tool without logging in or sharing your email address.',
  },
  {
    question: 'Are my files uploaded to a server?',
    answer:
      'TuttoTools is architected for browser-based local processing whenever technically possible. Your PDFs, images, spreadsheets, and text remain on your device. If a tool has browser limitations (such as media codec support), they are disclosed clearly on the tool page.',
  },
  {
    question: 'Does TuttoTools use paid AI APIs?',
    answer:
      'No. TuttoTools has no paid AI API dependencies so tools stay fast, private, and free without recurring per-request API charges.',
  },
  {
    question: 'Are Indian GST invoices generated on TuttoTools government-certified?',
    answer:
      'No. Our GST Invoice Generator creates clean, itemized business drafts supporting CGST, SGST, and IGST math, but it does not register invoices on the official Indian GST e-Invoice (IRN) portal.',
  },
  {
    question: 'How does the Currency Calculator handle exchange rates?',
    answer:
      'TuttoTools never displays fabricated or guessed live exchange rates. Our Currency Calculator is explicitly labeled as a manual-rate calculator where you enter your actual bank, card, or invoice exchange rate.',
  },
  {
    question: 'Can I install TuttoTools on my device?',
    answer:
      'Yes, installation is optional. On Android, open TuttoTools in Chrome and choose Install app or Add to Home screen from the browser menu. On iPhone or iPad, open it in Safari, tap Share, then Add to Home Screen. On desktop, use the Install option in a supported browser menu or address bar. See the Install TuttoTools guide for detailed steps and benefits.',
  },
  {
    question: 'How can I switch between light mode and dark mode?',
    answer:
      'Click the theme toggle button in the top navigation bar to cycle between Light, Dark, and System theme preferences. Your selection is saved locally in your browser.',
  },
];

export function FaqPage() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <SeoHead
        title="Frequently Asked Questions | TuttoTools"
        description="Answers to common questions about TuttoTools's free pricing, browser-first privacy, local file processing, and tool capabilities."
        canonicalPath="/faq"
        structuredData={[
          buildFaqPageSchema(ALL_FAQS),
          buildBreadcrumbListSchema(resolveSiteOrigin(), [
            { label: 'Home', to: '/' },
            { label: 'FAQ', to: '/faq' },
          ]),
        ]}
      />

      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'FAQ' }]} />

      <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl dark:text-white">
        Frequently Asked Questions
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-400">
        Straightforward answers about how TuttoTools works, how your files are protected, and
        supported browser capabilities.
      </p>

      <div className="mt-8 divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
        {ALL_FAQS.map((faq, index) => {
          const isOpen = openIndex === index;
          const panelId = `faq-page-panel-${index}`;
          return (
            <div key={faq.question} className="py-4">
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpenIndex(isOpen ? null : index)}
                className="flex min-h-11 w-full items-center justify-between gap-4 py-1 text-left"
              >
                <span className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  {faq.question}
                </span>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-slate-400 transition-transform duration-150 ${
                    isOpen ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
              {isOpen && (
                <p
                  id={panelId}
                  className="mt-2.5 pr-4 text-sm leading-relaxed text-slate-600 sm:pr-8 dark:text-slate-400"
                >
                  {faq.answer}
                </p>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-10 rounded-xl border border-slate-200 bg-slate-50 p-6 dark:border-slate-800 dark:bg-[#0D172E]/60">
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Still have a question?
        </p>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Reach out via our{' '}
          <Link to="/contact" className="font-semibold text-blue-700 hover:underline dark:text-blue-400">
            Contact page
          </Link>{' '}
          or browse the{' '}
          <Link to="/tools" className="font-semibold text-blue-700 hover:underline dark:text-blue-400">
            All Tools directory
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
