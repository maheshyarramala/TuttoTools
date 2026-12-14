import { Apple, CheckCircle2, Download, Monitor, Smartphone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SeoHead } from '../components/seo/SeoHead';
import { Breadcrumbs } from '../components/ui/Breadcrumbs';

const installMethods = [
  {
    title: 'Android',
    detail: 'Install using Chrome',
    icon: Smartphone,
    steps: [
      'Open tuttotools.pages.dev in Google Chrome.',
      'Tap the three-dot menu in the browser.',
      'Choose Install app or Add to Home screen.',
      'Confirm Install or Add. TuttoTools will appear on your home screen.',
    ],
  },
  {
    title: 'iPhone and iPad',
    detail: 'Add using Safari',
    icon: Apple,
    steps: [
      'Open tuttotools.pages.dev in Safari. Other iPhone browsers may not show this option.',
      'Tap the Share button.',
      'Scroll down and select Add to Home Screen.',
      'Keep the suggested name and tap Add.',
    ],
  },
  {
    title: 'Windows and desktop',
    detail: 'Install from a supported browser',
    icon: Monitor,
    steps: [
      'Open tuttotools.pages.dev in Chrome or Edge.',
      'Look for the Install icon in the address bar, or open the browser menu.',
      'Choose Install TuttoTools or Apps → Install this site as an app.',
      'Confirm. Open TuttoTools later from your Start menu, app launcher or desktop shortcut.',
    ],
  },
];

export function InstallPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <SeoHead
        title="Install TuttoTools | Add to Your Device"
        description="Learn how to add TuttoTools to your Android, iPhone, iPad or desktop home screen for convenient app-like access."
        canonicalPath="/install"
      />
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Install TuttoTools' }]} />

      <div className="mt-5 rounded-2xl border border-blue-200 bg-blue-50 p-6 dark:border-blue-900/70 dark:bg-blue-950/30 sm:p-8">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-600 text-white">
            <Download className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300">Optional · Free · No app store required</p>
            <h1 className="font-display text-2xl font-extrabold text-slate-950 dark:text-white sm:text-3xl">Install TuttoTools</h1>
          </div>
        </div>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-700 dark:text-slate-300 sm:text-base">
          Add TuttoTools to your home screen or desktop so it is easy to open whenever you need a tool.
          It launches in an app-like window, without needing to find the website in your browser history.
        </p>
      </div>

      <section className="mt-8" aria-labelledby="install-benefits-title">
        <h2 id="install-benefits-title" className="font-display text-xl font-bold text-slate-950 dark:text-white">Why install TuttoTools?</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {[
            ['Quick access', 'Open TuttoTools from your home screen, Start menu or app launcher.'],
            ['App-like experience', 'Use a focused window with less browser interface around the website.'],
            ['Some offline access', 'Previously cached app files may open offline. Tools that need internet or uncached resources still require a connection.'],
          ].map(([title, description]) => (
            <div key={title} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <CheckCircle2 className="h-5 w-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <h3 className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{description}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-10" aria-labelledby="install-steps-title">
        <h2 id="install-steps-title" className="font-display text-xl font-bold text-slate-950 dark:text-white">How to add it to your device</h2>
        <div className="mt-4 space-y-4">
          {installMethods.map(({ title, detail, icon: Icon, steps }) => (
            <article key={title} className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D172E]/50 sm:p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-display font-bold text-slate-950 dark:text-white">{title}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{detail}</p>
                </div>
              </div>
              <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {steps.map((step) => <li key={step} className="pl-1">{step}</li>)}
              </ol>
            </article>
          ))}
        </div>
      </section>

      <p className="mt-6 rounded-xl bg-slate-50 p-4 text-sm leading-relaxed text-slate-600 dark:bg-slate-900/60 dark:text-slate-400">
        Installation is completely optional. You can continue using TuttoTools in your browser without installing anything.
        Offline availability is limited to resources already cached by your browser; not every tool is guaranteed to work offline.
      </p>
      <div className="mt-8">
        <Link to="/" className="text-sm font-semibold text-blue-700 hover:underline dark:text-blue-400">← Back to TuttoTools</Link>
      </div>
    </div>
  );
}
