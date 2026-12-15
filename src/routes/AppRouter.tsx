import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { CATEGORIES } from '../categories/categories';
import { ToolCardSkeleton } from '../components/ui/ToolCardSkeleton';
import { MainLayout } from '../layouts/MainLayout';
import { AllToolsPage } from '../pages/AllToolsPage';
import { CategoryPage } from '../pages/CategoryPage';
import { HomePage } from '../pages/HomePage';
import { InstallPage } from '../pages/InstallPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { PrivacyPage } from '../pages/PrivacyPage';
import { SearchResultsPage } from '../pages/SearchResultsPage';
import { SocialMediaCategoryPage } from '../pages/SocialMediaCategoryPage';
import { ToolDetailPage } from '../pages/ToolDetailPage';

// Lazy-load secondary informational and browse routes to trim initial bundle
const AboutPage = lazy(() =>
  import('../pages/AboutPage').then((m) => ({ default: m.AboutPage })),
);
const CategoriesPage = lazy(() =>
  import('../pages/CategoriesPage').then((m) => ({ default: m.CategoriesPage })),
);
const ContactPage = lazy(() =>
  import('../pages/ContactPage').then((m) => ({ default: m.ContactPage })),
);
const FaqPage = lazy(() =>
  import('../pages/FaqPage').then((m) => ({ default: m.FaqPage })),
);
const TermsPage = lazy(() =>
  import('../pages/TermsPage').then((m) => ({ default: m.TermsPage })),
);

function LazyRoute({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div
          role="status"
          aria-live="polite"
          className="mx-auto max-w-6xl space-y-4 px-4 py-10 sm:px-6 lg:px-8"
        >
          <ToolCardSkeleton />
        </div>
      }
    >
      {children}
    </Suspense>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/tools" element={<AllToolsPage />} />
        <Route
          path="/categories"
          element={
            <LazyRoute>
              <CategoriesPage />
            </LazyRoute>
          }
        />
        <Route path="/search" element={<SearchResultsPage />} />

        {/* Dedicated routes for all categories */}
        {CATEGORIES.map((category) => (
          <Route
            key={category.id}
            path={category.route}
            element={
              category.id === 'social' ? (
                <SocialMediaCategoryPage />
              ) : (
                <CategoryPage categoryId={category.id} />
              )
            }
          />
        ))}

        {/* Canonical redirect from retired duplicate SHA Hash slot to Phase 5 Hash Generator */}
        <Route
          path="/tools/sha-hash-generator"
          element={<Navigate to="/tools/hash-generator" replace />}
        />

        {/* Individual tool detail pages */}
        <Route path="/tools/:toolSlug" element={<ToolDetailPage />} />

        {/* Information & legal routes */}
        <Route
          path="/about"
          element={
            <LazyRoute>
              <AboutPage />
            </LazyRoute>
          }
        />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route
          path="/terms"
          element={
            <LazyRoute>
              <TermsPage />
            </LazyRoute>
          }
        />
        <Route
          path="/contact"
          element={
            <LazyRoute>
              <ContactPage />
            </LazyRoute>
          }
        />
        <Route
          path="/faq"
          element={
            <LazyRoute>
              <FaqPage />
            </LazyRoute>
          }
        />
        <Route path="/install" element={<InstallPage />} />

        {/* 404 fallback */}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
