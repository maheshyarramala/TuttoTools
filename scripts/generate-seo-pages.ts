import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { CATEGORIES, CATEGORY_MAP } from '../src/categories/categories';
import { TOOLS_REGISTRY } from '../src/registry/toolRegistry';
import {
  buildBreadcrumbListSchema,
  buildFaqPageSchema,
  buildJsonLdGraph,
  buildSoftwareApplicationSchema,
  DEFAULT_OG_IMAGE_PATH,
  DEFAULT_SITE_ORIGIN,
} from '../src/services/seo/structuredData';
import { renderStaticRouteHtml } from '../src/services/seo/staticRouteHtml';

const dist = path.join(process.cwd(), 'dist');
const template = await readFile(path.join(dist, 'index.html'), 'utf8');
const imageUrl = `${DEFAULT_SITE_ORIGIN}${DEFAULT_OG_IMAGE_PATH}`;

async function writeRoute(route: string, html: string): Promise<void> {
  const relative = route.replace(/^\/+|\/+$/g, '');
  const directory = relative ? path.join(dist, relative) : dist;
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, 'index.html'), html, 'utf8');
}

let generated = 0;
for (const category of CATEGORIES) {
  const canonicalUrl = `${DEFAULT_SITE_ORIGIN}${category.route}`;
  const structuredData = buildJsonLdGraph([
    { '@type': 'CollectionPage', name: category.name, description: category.description, url: canonicalUrl },
    buildBreadcrumbListSchema(DEFAULT_SITE_ORIGIN, [
      { label: 'Home', to: '/' },
      { label: 'Categories', to: '/categories' },
      { label: category.name, to: category.route },
    ]),
  ]);
  await writeRoute(category.route, renderStaticRouteHtml(template, {
    title: category.seo.title,
    description: category.seo.description,
    canonicalUrl,
    imageUrl,
    structuredData: structuredData ?? {},
  }));
  generated += 1;
}

for (const tool of TOOLS_REGISTRY) {
  const category = CATEGORY_MAP[tool.category];
  const route = `/tools/${tool.slug}`;
  const canonicalUrl = `${DEFAULT_SITE_ORIGIN}${route}`;
  const structuredData = buildJsonLdGraph([
    buildSoftwareApplicationSchema(DEFAULT_SITE_ORIGIN, tool, category),
    buildBreadcrumbListSchema(DEFAULT_SITE_ORIGIN, [
      { label: 'Home', to: '/' },
      { label: 'All Tools', to: '/tools' },
      { label: category.name, to: category.route },
      { label: tool.name, to: route },
    ]),
    buildFaqPageSchema(tool.faqs),
  ]);
  await writeRoute(route, renderStaticRouteHtml(template, {
    title: tool.seo.title,
    description: tool.seo.description,
    canonicalUrl,
    imageUrl,
    structuredData: structuredData ?? {},
  }));
  generated += 1;
}

process.stdout.write(`Generated static SEO HTML for ${generated} TuttoTools category and tool routes.\n`);
