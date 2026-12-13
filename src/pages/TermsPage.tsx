import { SeoHead } from '../components/seo/SeoHead';
import { Breadcrumbs } from '../components/ui/Breadcrumbs';

export function TermsPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <SeoHead
        title="Terms of Use | TuttoTools"
        description="Read TuttoTools's plain-language Terms of Use covering free access, responsible use, and important disclaimers for business and financial utilities."
        canonicalPath="/terms"
      />

      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Terms of Use' }]} />

      <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl dark:text-white">
        Terms of Use
      </h1>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
        Last Updated: 2026
      </p>

      <div className="mt-8 space-y-8 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
        <section>
          <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white">
            1. Free Access to Tools
          </h2>
          <p className="mt-2">
            TuttoTools provides online software utilities free of charge for personal, educational,
            and commercial productivity. No subscription or account registration is required.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white">
            2. Responsible &amp; Lawful Use
          </h2>
          <p className="mt-2">
            You are responsible for ensuring that you have the legal right to process, modify,
            convert, or inspect any file or data you load into TuttoTools. PDF protection and
            unlocking utilities are intended solely for documents you own or are authorized to
            manage.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white">
            3. Business, Tax &amp; Financial Disclaimers
          </h2>
          <p className="mt-2">
            Generated invoices, quotations, receipts, GST drafts, and financial calculator outputs
            (including EMI, loan, margin, and interest calculations) are provided for convenience and
            estimation. TuttoTools does not provide legal, accounting, or tax advice, and generated
            documents are not government-certified tax filings. Always verify critical figures before
            official submission.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white">
            4. As-Is Availability
          </h2>
          <p className="mt-2">
            TuttoTools is provided &ldquo;as is&rdquo; without warranties of uninterrupted operation.
            Keep backup copies of important original files before running document or media
            conversions.
          </p>
        </section>
      </div>
    </div>
  );
}
