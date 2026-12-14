import { Navigate, Route, Routes } from 'react-router-dom';
import { CATEGORIES } from '../categories/categories';
import { MainLayout } from '../layouts/MainLayout';
import { AboutPage } from '../pages/AboutPage';
import { AllToolsPage } from '../pages/AllToolsPage';
import { CategoriesPage } from '../pages/CategoriesPage';
import { CategoryPage } from '../pages/CategoryPage';
import { ContactPage } from '../pages/ContactPage';
import { FaqPage } from '../pages/FaqPage';
import { HomePage } from '../pages/HomePage';
import { InstallPage } from '../pages/InstallPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { PrivacyPage } from '../pages/PrivacyPage';
import { SearchResultsPage } from '../pages/SearchResultsPage';
import { SocialMediaCategoryPage } from '../pages/SocialMediaCategoryPage';
import { TermsPage } from '../pages/TermsPage';
import { ToolDetailPage } from '../pages/ToolDetailPage';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/tools" element={<AllToolsPage />} />
        <Route path="/categories" element={<CategoriesPage />} />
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
        <Route path="/about" element={<AboutPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/faq" element={<FaqPage />} />
        <Route path="/install" element={<InstallPage />} />

        {/* 404 fallback */}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
