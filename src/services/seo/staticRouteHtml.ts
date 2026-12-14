export interface StaticRouteSeo {
  title: string;
  description: string;
  canonicalUrl: string;
  imageUrl: string;
  structuredData: Record<string, unknown>;
}

function escapeHtmlAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Inject route-specific metadata into the built SPA shell before it is served to crawlers. */
export function renderStaticRouteHtml(template: string, seo: StaticRouteSeo): string {
  const meta = (key: string, value: string, attribute: 'name' | 'property' = 'name') =>
    `<meta ${attribute}="${key}" content="${escapeHtmlAttribute(value)}" />`;

  let html = template.replace(/<title>[^<]*<\/title>/i, `<title>${escapeHtmlAttribute(seo.title)}</title>`);
  const replacements: Array<[RegExp, string]> = [
    [/<meta\s+name=["']description["'][^>]*>/i, meta('description', seo.description)],
    [/<meta\s+property=["']og:title["'][^>]*>/i, meta('og:title', seo.title, 'property')],
    [/<meta\s+property=["']og:description["'][^>]*>/i, meta('og:description', seo.description, 'property')],
    [/<meta\s+property=["']og:url["'][^>]*>/i, meta('og:url', seo.canonicalUrl, 'property')],
    [/<meta\s+property=["']og:image["'][^>]*>/i, meta('og:image', seo.imageUrl, 'property')],
    [/<meta\s+name=["']twitter:title["'][^>]*>/i, meta('twitter:title', seo.title)],
    [/<meta\s+name=["']twitter:description["'][^>]*>/i, meta('twitter:description', seo.description)],
    [/<meta\s+name=["']twitter:image["'][^>]*>/i, meta('twitter:image', seo.imageUrl)],
    [/<link\s+rel=["']canonical["'][^>]*>/i, `<link rel="canonical" href="${escapeHtmlAttribute(seo.canonicalUrl)}" />`],
  ];
  for (const [pattern, replacement] of replacements) {
    if (!pattern.test(html)) throw new Error(`Cannot generate static SEO page: template is missing ${pattern}`);
    html = html.replace(pattern, replacement);
  }

  const jsonLd = JSON.stringify(seo.structuredData).replace(/</g, '\\u003c');
  const script = `<script type="application/ld+json" data-tuttotools-jsonld="true">${jsonLd}</script>`;
  const jsonLdPattern = /<script\s+type=["']application\/ld\+json["']\s+data-tuttotools-jsonld=["']true["']>[\s\S]*?<\/script>/i;
  if (!jsonLdPattern.test(html)) throw new Error('Cannot generate static SEO page: template is missing the JSON-LD script.');
  return html.replace(jsonLdPattern, script);
}
