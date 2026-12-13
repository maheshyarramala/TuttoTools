import type { CategoryDefinition, ToolDefinition, ToolFaq } from '../../types/tool';

export const DEFAULT_SITE_ORIGIN = 'https://toolora-online-tools.pages.dev';
export const DEFAULT_OG_IMAGE_PATH = '/og-card.png';
export const DEFAULT_OG_IMAGE_ALT = 'TuttoTools — All Tools. One Destination.';

export interface BreadcrumbSchemaInput {
  label: string;
  to?: string;
}

export function normalizeCanonicalPath(inputPath?: string): string {
  if (!inputPath) return '/';
  const withoutQueryOrHash = inputPath.split(/[?#]/)[0] ?? '/';
  const collapsed = withoutQueryOrHash.replace(/\/{2,}/g, '/');
  const ensuredLeading = collapsed.startsWith('/') ? collapsed : `/${collapsed}`;
  if (ensuredLeading.length > 1 && ensuredLeading.endsWith('/')) {
    return ensuredLeading.slice(0, -1);
  }
  return ensuredLeading;
}

export function resolveSiteOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.origin && window.location.origin !== 'null') {
    return window.location.origin;
  }
  return DEFAULT_SITE_ORIGIN;
}

export function buildOrganizationSchema(origin: string): Record<string, unknown> {
  return {
    '@type': 'Organization',
    '@id': `${origin}/#organization`,
    name: 'TuttoTools',
    url: `${origin}/`,
    logo: {
      '@type': 'ImageObject',
      url: `${origin}/icons/icon-512.png`,
      width: 512,
      height: 512,
    },
  };
}

export function buildWebSiteSchema(origin: string): Record<string, unknown> {
  return {
    '@type': 'WebSite',
    '@id': `${origin}/#website`,
    name: 'TuttoTools',
    description: 'All Tools. One Destination. Everything you need to create, convert, edit and simplify your digital work — all in one place.',
    url: `${origin}/`,
    publisher: { '@id': `${origin}/#organization` },
    potentialAction: {
      '@type': 'SearchAction',
      target: `${origin}/search?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };
}

export function buildWebApplicationSchema(
  origin: string,
  toolCount: number,
  categoryCount: number,
): Record<string, unknown> {
  return {
    '@type': 'WebApplication',
    '@id': `${origin}/#webapp`,
    name: 'TuttoTools',
    url: `${origin}/`,
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'All',
    browserRequirements: 'Requires a modern browser with JavaScript enabled',
    isAccessibleForFree: true,
    description: `All Tools. One Destination. Free, privacy-first browser-based online tools platform with ${toolCount} utilities across ${categoryCount} categories.`,
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
    },
  };
}

export function buildBreadcrumbListSchema(
  origin: string,
  items: BreadcrumbSchemaInput[],
): Record<string, unknown> {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => {
      const entry: Record<string, unknown> = {
        '@type': 'ListItem',
        position: index + 1,
        name: item.label,
      };
      if (item.to) {
        entry.item = `${origin}${normalizeCanonicalPath(item.to)}`;
      }
      return entry;
    }),
  };
}

export function buildSoftwareApplicationSchema(
  origin: string,
  tool: ToolDefinition,
  category: CategoryDefinition,
): Record<string, unknown> {
  return {
    '@type': 'SoftwareApplication',
    name: `${tool.name} — TuttoTools`,
    url: `${origin}/tools/${tool.slug}`,
    applicationCategory: category.name,
    operatingSystem: 'All',
    browserRequirements: 'Requires a modern browser with JavaScript enabled',
    isAccessibleForFree: true,
    description: tool.description,
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
    },
  };
}

export function buildFaqPageSchema(faqs: ToolFaq[]): Record<string, unknown> | null {
  const validFaqs = faqs.filter((faq) => faq.question.trim() && faq.answer.trim());
  if (validFaqs.length === 0) return null;
  return {
    '@type': 'FAQPage',
    mainEntity: validFaqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer,
      },
    })),
  };
}

export function buildJsonLdGraph(
  nodes: Array<Record<string, unknown> | null | undefined>,
): Record<string, unknown> | undefined {
  const filtered = nodes.filter((node): node is Record<string, unknown> => Boolean(node));
  if (filtered.length === 0) return undefined;
  if (filtered.length === 1) {
    return {
      '@context': 'https://schema.org',
      ...filtered[0],
    };
  }
  return {
    '@context': 'https://schema.org',
    '@graph': filtered.map((node) => {
      const copy = { ...node };
      delete copy['@context'];
      return copy;
    }),
  };
}

export function serializeJsonLdSafely(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
