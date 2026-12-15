import { Link } from 'react-router-dom';
import { CATEGORIES } from '../categories/categories';
import { TuttoToolsLogo } from '../components/brand/TuttoToolsLogo';

export function Footer() {
  const splitIndex = Math.ceil(CATEGORIES.length / 2);
  const firstHalfCategories = CATEGORIES.slice(0, splitIndex);
  const secondHalfCategories = CATEGORIES.slice(splitIndex);

  return (
    <footer className="border-t border-slate-200/95 bg-[#E6ECF5]/80 dark:border-slate-800/90 dark:bg-[#0A1326]">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-12">
          {/* Brand & Privacy promise */}
          <div className="lg:col-span-4">
            <Link to="/" aria-label="TuttoTools Home" className="inline-flex items-center">
              <TuttoToolsLogo size="sm" />
            </Link>
            <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
              All Tools. One Destination.
            </p>
            <p className="mt-1 text-xs font-medium tracking-wide text-blue-700 dark:text-blue-400">
              Create · Convert · Edit · Simplify
            </p>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Everything you need to create, convert, edit and simplify your digital work — all in
              one place. Browser-based utilities with no mandatory sign-up or paywalls.
            </p>
          </div>

          {/* Categories col 1 */}
          <div className="lg:col-span-3">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Tool Categories
            </h2>
            <ul className="mt-3.5 space-y-2.5 text-sm">
              {firstHalfCategories.map((category) => (
                <li key={category.id}>
                  <Link
                    to={category.route}
                    className="text-slate-600 transition-colors hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-400"
                  >
                    {category.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Categories col 2 */}
          <div className="lg:col-span-3">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              More Categories
            </h2>
            <ul className="mt-3.5 space-y-2.5 text-sm">
              {secondHalfCategories.map((category) => (
                <li key={category.id}>
                  <Link
                    to={category.route}
                    className="text-slate-600 transition-colors hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-400"
                  >
                    {category.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Company & Legal */}
          <div className="lg:col-span-2">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Platform
            </h2>
            <ul className="mt-3.5 space-y-2.5 text-sm">
              <li>
                <Link
                  to="/tools"
                  className="text-slate-600 transition-colors hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-400"
                >
                  All Tools
                </Link>
              </li>
              <li>
                <Link
                  to="/categories"
                  className="text-slate-600 transition-colors hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-400"
                >
                  Categories
                </Link>
              </li>
              <li>
                <Link
                  to="/install"
                  className="text-slate-600 transition-colors hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-400"
                >
                  Install TuttoTools
                </Link>
              </li>
              <li>
                <Link
                  to="/about"
                  className="text-slate-600 transition-colors hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-400"
                >
                  About TuttoTools
                </Link>
              </li>
              <li>
                <Link
                  to="/faq"
                  className="text-slate-600 transition-colors hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-400"
                >
                  FAQ
                </Link>
              </li>
              <li>
                <Link
                  to="/privacy"
                  className="text-slate-600 transition-colors hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-400"
                >
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link
                  to="/terms"
                  className="text-slate-600 transition-colors hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-400"
                >
                  Terms of Use
                </Link>
              </li>
              <li>
                <Link
                  to="/contact"
                  className="text-slate-600 transition-colors hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-400"
                >
                  Contact
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-slate-200 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center dark:border-slate-800/90 dark:text-slate-400">
          <p>© {new Date().getFullYear()} TuttoTools. Free online tools designed for privacy.</p>
          <p>Browser-first processing · No account required · No subscriptions</p>
        </div>
      </div>
    </footer>
  );
}
