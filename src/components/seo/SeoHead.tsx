import { useEffect } from 'react';
import {
  buildJsonLdGraph,
  DEFAULT_OG_IMAGE_ALT,
  DEFAULT_OG_IMAGE_PATH,
  normalizeCanonicalPath,
  resolveSiteOrigin,
  serializeJsonLdSafely,
} from '../../services/seo/structuredData';

interface SeoHeadProps {
  title: string;
  description: string;
  canonicalPath?: string;
  robots?: string;
  ogType?: 'website' | 'article';
  ogImage?: string;
  ogImageAlt?: string;
  structuredData?: Record<string, unknown> | Array<Record<string, unknown> | null | undefined>;
}

function upsertMeta(selector: string, attribute: 'name' | 'property', key: string, value: string) {
  let element = document.head.querySelector(selector) as HTMLMetaElement | null;
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.setAttribute('content', value);
}

export function SeoHead({
  title,
  description,
  canonicalPath,
  robots = 'index, follow',
  ogType = 'website',
  ogImage = DEFAULT_OG_IMAGE_PATH,
  ogImageAlt = DEFAULT_OG_IMAGE_ALT,
  structuredData,
}: SeoHeadProps) {
  useEffect(() => {
    document.title = title;

    const origin = resolveSiteOrigin();
    const resolvedPath = normalizeCanonicalPath(canonicalPath ?? window.location.pathname);
    const canonicalUrl = `${origin}${resolvedPath}`;
    const resolvedImageUrl = /^https?:\/\//i.test(ogImage)
      ? ogImage
      : `${origin}${normalizeCanonicalPath(ogImage)}`;

    upsertMeta('meta[name="description"]', 'name', 'description', description);
    upsertMeta('meta[name="robots"]', 'name', 'robots', robots);
    upsertMeta('meta[property="og:type"]', 'property', 'og:type', ogType);
    upsertMeta('meta[property="og:site_name"]', 'property', 'og:site_name', 'TuttoTools');
    upsertMeta('meta[property="og:title"]', 'property', 'og:title', title);
    upsertMeta('meta[property="og:description"]', 'property', 'og:description', description);
    upsertMeta('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
    upsertMeta('meta[property="og:image"]', 'property', 'og:image', resolvedImageUrl);
    upsertMeta('meta[property="og:image:alt"]', 'property', 'og:image:alt', ogImageAlt);
    upsertMeta('meta[name="twitter:card"]', 'name', 'twitter:card', 'summary_large_image');
    upsertMeta('meta[name="twitter:title"]', 'name', 'twitter:title', title);
    upsertMeta('meta[name="twitter:description"]', 'name', 'twitter:description', description);
    upsertMeta('meta[name="twitter:image"]', 'name', 'twitter:image', resolvedImageUrl);
    upsertMeta('meta[name="twitter:image:alt"]', 'name', 'twitter:image:alt', ogImageAlt);

    let canonicalLink = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute('href', canonicalUrl);

    const existingJsonLd = document.head.querySelector('script[data-tuttotools-jsonld="true"]');
    if (existingJsonLd) {
      existingJsonLd.remove();
    }

    const payload = Array.isArray(structuredData)
      ? buildJsonLdGraph(structuredData)
      : structuredData;

    if (payload) {
      const script = document.createElement('script');
      script.type = 'application/ld+json';
      script.setAttribute('data-tuttotools-jsonld', 'true');
      script.textContent = serializeJsonLdSafely(payload);
      document.head.appendChild(script);
    }

    return () => {
      const dynamicScript = document.head.querySelector('script[data-toolora-jsonld="true"]');
      if (dynamicScript) {
        dynamicScript.remove();
      }
    };
  }, [title, description, canonicalPath, robots, ogType, ogImage, ogImageAlt, structuredData]);

  return null;
}
