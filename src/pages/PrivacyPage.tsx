import { SeoHead } from '../components/seo/SeoHead';
import { Breadcrumbs } from '../components/ui/Breadcrumbs';

export function PrivacyPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <SeoHead
        title="Privacy Policy | TuttoTools"
        description="Read TuttoTools's privacy-first commitments: local browser processing, zero mandatory accounts, and transparent localStorage usage."
        canonicalPath="/privacy"
      />

      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Privacy Policy' }]} />

      <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl dark:text-white">
        Privacy Policy
      </h1>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
        Last Updated: 2026
      </p>

      <div className="mt-8 space-y-8 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
        <section>
          <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white">
            1. Browser-First Local Processing
          </h2>
          <p className="mt-2">
            TuttoTools is designed from the ground up to run file processing, formatting,
            conversions, calculations, and cryptographic hashing locally inside your web browser. By
            default, documents, images, spreadsheets, passwords, and text inputs stay on your device
            and are never uploaded to TuttoTools servers.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white">
            2. No Mandatory Accounts or Personal Profiling
          </h2>
          <p className="mt-2">
            You can browse and use TuttoTools without creating an account, providing an email
            address, or submitting payment details. We do not sell personal data.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white">
            3. Local Browser Storage (localStorage)
          </h2>
          <p className="mt-2">
            TuttoTools uses your browser&apos;s built-in <code className="font-mono text-xs">localStorage</code>{' '}
            strictly for three optional convenience features (older Toolora preferences are migrated automatically):
          </p>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>
              <strong className="font-semibold text-slate-900 dark:text-slate-100">
                Theme preference (<code className="font-mono text-xs">tuttotools_theme</code>):
              </strong>{' '}
              Remembers whether you selected Light, Dark, or System appearance.
            </li>
            <li>
              <strong className="font-semibold text-slate-900 dark:text-slate-100">
                Recently viewed tools (<code className="font-mono text-xs">tuttotools_recent_tools</code>):
              </strong>{' '}
              Stores up to 8 tool identifiers locally so you can return to frequent utilities
              quickly. You can clear this list anytime from the homepage or your browser settings.
            </li>
            <li>
              <strong className="font-semibold text-slate-900 dark:text-slate-100">
                Saved favorite tools (<code className="font-mono text-xs">tuttotools_favorite_tools</code>):
              </strong>{' '}
              Stores up to 24 pinned tool identifiers locally for quick access across the homepage,
              mobile menu, search modal, and tool directory. You can remove individual favorites or
              clear them all anytime.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white">
            4. Opt-In Social Link Previews &amp; External API Disclosures
          </h2>
          <p className="mt-2">
            URL validation, platform detection, and tracking-parameter cleanup in TuttoTools Social
            Media Tools run 100% locally in your browser with zero automatic network requests.
            External requests occur only when you explicitly click a clearly labeled opt-in action:
          </p>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>
              <strong className="font-semibold text-slate-900 dark:text-slate-100">
                Official YouTube previews:
              </strong>{' '}
              Loading an optional embedded player or thumbnail connects your browser directly to
              YouTube&apos;s privacy-enhanced embed host (<code className="font-mono text-xs">youtube-nocookie.com</code>)
              or public thumbnail CDN (<code className="font-mono text-xs">i.ytimg.com</code>).
            </li>
            <li>
              <strong className="font-semibold text-slate-900 dark:text-slate-100">
                Direct public media previews:
              </strong>{' '}
              Loading an optional preview of a direct <code className="font-mono text-xs">.mp4</code>,{' '}
              <code className="font-mono text-xs">.mp3</code>, or image URL requests that file
              directly from its hosting domain with <code className="font-mono text-xs">no-referrer</code>.
            </li>
            <li>
              <strong className="font-semibold text-slate-900 dark:text-slate-100">
                Optional platform API lookups (disabled by default):
              </strong>{' '}
              TuttoTools never requires API keys, paid subscriptions, or social media logins.
              Optional server-side platform API metadata lookups are disabled by default. Even if an
              operator explicitly enables an optional server integration in the future, TuttoTools
              never asks for social media passwords, never stores OAuth access tokens in{' '}
              <code className="font-mono text-xs">localStorage</code>, and never accesses private
              accounts or DRM-protected media.
            </li>
          </ul>
          <p className="mt-2">
            Optional privacy-respecting advertising may be introduced in the future to support free
            hosting costs, and this policy will be updated transparently before any such change occurs.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white">
            5. Security Practices
          </h2>
          <p className="mt-2">
            Security tools rely on the standard browser Web Crypto API rather than weak pseudo-random
            generators. Generated object URLs are revoked after downloads complete, and untrusted
            inputs are sanitized before display.
          </p>
        </section>
      </div>
    </div>
  );
}
