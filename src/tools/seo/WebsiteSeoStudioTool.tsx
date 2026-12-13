import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { downloadBlob } from '../../services/fileService';
import type { ToolDefinition } from '../../types/tool';
import {
  analyzeKeywords,
  auditHtmlSource,
  createSchemaJsonLd,
  exportSeoAuditCsv,
  exportSeoAuditPdf,
  generateFaviconSvg,
  generateMetaTags,
  generateRobotsTxt,
  generateSitemapXml,
  validateJsonLd,
  validateRobotsTxt,
  validateSitemapXml,
  type SchemaType,
} from '../../services/seo/seoStudioService';

type TabId = 'meta' | 'robots' | 'sitemap' | 'schema' | 'favicon' | 'audit' | 'keywords';
const TABS: { id: TabId; label: string }[] = [
  { id: 'meta', label: 'Meta & Social' },
  { id: 'robots', label: 'Robots.txt' },
  { id: 'sitemap', label: 'Sitemap' },
  { id: 'schema', label: 'Schema JSON-LD' },
  { id: 'favicon', label: 'Favicon' },
  { id: 'audit', label: 'HTML Audit' },
  { id: 'keywords', label: 'Keywords' },
];
const inputClass =
  'mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';
const areaClass = inputClass + ' min-h-32 font-mono text-xs leading-relaxed';

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
}) {
  return (
    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
      {label}
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className={inputClass}
      />
    </label>
  );
}

function Area({
  label,
  value,
  onChange,
  placeholder,
  rows = 6,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
}) {
  return (
    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
      {label}
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        rows={rows}
        className={areaClass}
      />
    </label>
  );
}

function downloadText(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  downloadBlob(new Blob([content], { type: mime }), filename);
}

function ActionBar({
  output,
  filename,
  mime = 'text/plain;charset=utf-8',
}: {
  output: string;
  filename: string;
  mime?: string;
}) {
  const [copied, setCopied] = useState(false);
  if (!output) return null;
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(output);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1600);
          } catch {
            setCopied(false);
          }
        }}
        className="min-h-9 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white hover:bg-indigo-800"
      >
        {copied ? 'Copied' : 'Copy output'}
      </button>
      <button
        type="button"
        onClick={() => downloadText(filename, output, mime)}
        className="min-h-9 rounded-lg border border-slate-300 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        Download {filename}
      </button>
    </div>
  );
}

function Panel({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/70">
      {children}
    </div>
  );
}

function Result({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/70">
      {children}
    </div>
  );
}

export default function WebsiteSeoStudioTool({ tool }: { tool: ToolDefinition }) {
  const [tab, setTab] = useState<TabId>('meta');
  const [output, setOutput] = useState('');
  const [error, setError] = useState('');
  const [title, setTitle] = useState('A clear, useful page title');
  const [description, setDescription] = useState('Write a concise summary that explains what visitors will find on this page.');
  const [canonical, setCanonical] = useState('https://example.com/page');
  const [siteName, setSiteName] = useState('Example Website');
  const [ogImage, setOgImage] = useState('https://example.com/social-preview.jpg');
  const [twitter, setTwitter] = useState('');
  const [agent, setAgent] = useState('*');
  const [allow, setAllow] = useState('/');
  const [disallow, setDisallow] = useState('/private/\n/admin/');
  const [sitemapUrl, setSitemapUrl] = useState('https://example.com/sitemap.xml');
  const [robotsToValidate, setRobotsToValidate] = useState('');
  const [urls, setUrls] = useState('https://example.com/\nhttps://example.com/about\nhttps://example.com/contact');
  const [sitemapToValidate, setSitemapToValidate] = useState('');
  const [schemaType, setSchemaType] = useState<SchemaType>('Organization');
  const [schemaName, setSchemaName] = useState('Example Organization');
  const [schemaUrl, setSchemaUrl] = useState('https://example.com');
  const [schemaDescription, setSchemaDescription] = useState('A short description of the organization.');
  const [schemaImage, setSchemaImage] = useState('');
  const [schemaAuthor, setSchemaAuthor] = useState('');
  const [schemaDate, setSchemaDate] = useState('');
  const [schemaPrice, setSchemaPrice] = useState('');
  const [schemaCurrency, setSchemaCurrency] = useState('INR');
  const [schemaPhone, setSchemaPhone] = useState('');
  const [schemaAddress, setSchemaAddress] = useState('');
  const [schemaInput, setSchemaInput] = useState('');
  const [faviconText, setFaviconText] = useState('T');
  const [faviconBg, setFaviconBg] = useState('#4338CA');
  const [faviconFg, setFaviconFg] = useState('#FFFFFF');
  const [faviconShape, setFaviconShape] = useState<'rounded' | 'circle'>('rounded');
  const [htmlSource, setHtmlSource] = useState('');
  const [audit, setAudit] = useState<ReturnType<typeof auditHtmlSource>>([]);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [keywordSource, setKeywordSource] = useState('');
  const [keyword, setKeyword] = useState('');

  const keywordReport = useMemo(() => analyzeKeywords(keywordSource, keyword), [keywordSource, keyword]);
  const faviconSvg = useMemo(() => {
    try {
      return generateFaviconSvg(faviconText, faviconBg, faviconFg, faviconShape);
    } catch {
      return '';
    }
  }, [faviconText, faviconBg, faviconFg, faviconShape]);
  const faviconPreviewUri = useMemo(
    () => (faviconSvg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(faviconSvg)}` : ''),
    [faviconSvg],
  );
  const robotsValidation = useMemo(
    () => (robotsToValidate.trim() ? validateRobotsTxt(robotsToValidate) : null),
    [robotsToValidate],
  );
  const sitemapValidation = useMemo(
    () => (sitemapToValidate.trim() ? validateSitemapXml(sitemapToValidate) : null),
    [sitemapToValidate],
  );

  const run = (action: () => string) => {
    setError('');
    setOutput('');
    try {
      setOutput(action());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to generate this output.');
    }
  };

  const makeSchema = () =>
    createSchemaJsonLd(schemaType, {
      name: schemaName,
      url: schemaUrl,
      description: schemaDescription,
      image: schemaImage,
      author: schemaAuthor,
      datePublished: schemaDate,
      price: schemaPrice,
      currency: schemaCurrency,
      telephone: schemaPhone,
      address: schemaAddress,
    });

  const schemaValidation = schemaInput.trim() ? validateJsonLd(schemaInput) : null;

  const handleDownloadAuditPdf = async () => {
    if (audit.length === 0) return;
    setExportingPdf(true);
    try {
      const pdfBytes = await exportSeoAuditPdf(audit);
      downloadBlob(
        new Blob([pdfBytes.slice().buffer], { type: 'application/pdf' }),
        'tuttotools-seo-audit-report.pdf',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not export PDF report.');
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5">
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 text-sm text-indigo-950 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-indigo-100">
            <strong>Browser-local SEO workspace.</strong> Generate, validate, and audit SEO files and HTML source you provide. This tool does not crawl websites, access Google Search Console, or predict search rankings.
          </div>

          <div role="tablist" aria-label="SEO studio tools" className="flex gap-2 overflow-x-auto pb-2">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => {
                  setTab(item.id);
                  setError('');
                  setOutput('');
                }}
                className={
                  'min-h-10 shrink-0 rounded-lg px-3 text-xs font-semibold ' +
                  (tab === item.id
                    ? 'bg-indigo-700 text-white dark:bg-indigo-600'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300')
                }
              >
                {item.label}
              </button>
            ))}
          </div>

          {tab === 'meta' && (
            <Panel>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Meta tags &amp; social preview</h2>
                <p className="mt-1 text-xs text-slate-500">Create title, description, canonical, Open Graph and X/Twitter tags.</p>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Page title" value={title} onChange={setTitle} />
                <Field label="Website / brand name" value={siteName} onChange={setSiteName} />
                <div className="md:col-span-2">
                  <Field label="Canonical page URL" value={canonical} onChange={setCanonical} placeholder="https://example.com/page" />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Meta description
                    <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className={areaClass} />
                  </label>
                  <p className="mt-1 text-right text-xs text-slate-500">{description.length} characters</p>
                </div>
                <Field label="Social preview image URL" value={ogImage} onChange={setOgImage} placeholder="https://example.com/og.jpg" />
                <Field label="X/Twitter handle (optional)" value={twitter} onChange={setTwitter} placeholder="@yourbrand" />
              </div>
              <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-500">SEARCH RESULT PREVIEW (APPROXIMATE)</p>
                <p className="mt-2 text-lg font-medium text-blue-800 dark:text-blue-300">{title || 'Your page title'}</p>
                <p className="text-xs text-emerald-700 dark:text-emerald-400">{canonical || 'https://example.com/page'}</p>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{description || 'Your meta description will appear here.'}</p>
                <p className="mt-3 text-xs font-semibold text-slate-500">SOCIAL SHARE PREVIEW</p>
                <div className="mt-2 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
                  <div className="flex h-24 items-center justify-center bg-slate-100 text-xs text-slate-400 dark:bg-slate-800">
                    Social image preview is URL-only; it is not fetched.
                  </div>
                  <div className="p-3">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{title}</p>
                    <p className="text-xs text-slate-500">{description}</p>
                    <p className="mt-1 text-[11px] text-slate-400">{siteName}</p>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  run(() =>
                    generateMetaTags({
                      title,
                      description,
                      canonicalUrl: canonical,
                      siteName,
                      imageUrl: ogImage,
                      twitterHandle: twitter,
                    }),
                  )
                }
                className="min-h-10 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white hover:bg-indigo-800"
              >
                Generate meta tags
              </button>
            </Panel>
          )}

          {tab === 'robots' && (
            <Panel>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">robots.txt generator &amp; validator</h2>
                <p className="mt-1 text-xs text-slate-500">Create crawler directives or validate an existing robots.txt file line-by-line.</p>
              </div>
              <Field label="User-agent" value={agent} onChange={setAgent} placeholder="*" />
              <div className="grid gap-4 md:grid-cols-2">
                <Area label="Allow paths (one per line)" value={allow} onChange={setAllow} />
                <Area label="Disallow paths (one per line)" value={disallow} onChange={setDisallow} />
              </div>
              <Field label="Sitemap URL (optional)" value={sitemapUrl} onChange={setSitemapUrl} />
              <button
                type="button"
                onClick={() =>
                  run(() =>
                    generateRobotsTxt({
                      userAgent: agent,
                      allow: allow.split(/\r?\n/),
                      disallow: disallow.split(/\r?\n/),
                      sitemapUrl,
                    }),
                  )
                }
                className="min-h-10 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white"
              >
                Generate robots.txt
              </button>

              <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
                <Area
                  label="Validate existing robots.txt"
                  value={robotsToValidate}
                  onChange={setRobotsToValidate}
                  rows={5}
                  placeholder={'User-agent: *\nDisallow: /admin/\nSitemap: https://example.com/sitemap.xml'}
                />
                {robotsValidation && (
                  <div
                    className={`mt-3 rounded-lg border p-3 text-xs ${
                      robotsValidation.valid
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200'
                        : 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200'
                    }`}
                  >
                    <p className="font-semibold">
                      {robotsValidation.valid ? 'robots.txt syntax valid' : 'robots.txt syntax errors found'} · {robotsValidation.rulesCount} rule(s) · {robotsValidation.sitemaps.length} sitemap(s)
                    </p>
                    {robotsValidation.errors.map((e) => <p key={e} className="mt-1">Error: {e}</p>)}
                    {robotsValidation.warnings.map((w) => <p key={w} className="mt-1 text-amber-800 dark:text-amber-200">Warning: {w}</p>)}
                  </div>
                )}
              </div>
            </Panel>
          )}

          {tab === 'sitemap' && (
            <Panel>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">XML sitemap builder &amp; validator</h2>
                <p className="mt-1 text-xs text-slate-500">Generate deduplicated sitemap.xml files or validate existing sitemap XML syntax and URLs.</p>
              </div>
              <Area label="Page URLs" value={urls} onChange={setUrls} rows={8} placeholder="https://example.com/" />
              <p className="text-xs text-slate-500">
                {urls.split(/\r?\n/).filter((line) => line.trim()).length} non-empty lines · maximum 5,000 URLs
              </p>
              <button
                type="button"
                onClick={() => run(() => generateSitemapXml(urls))}
                className="min-h-10 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white"
              >
                Generate sitemap.xml
              </button>

              <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
                <Area
                  label="Validate existing sitemap.xml"
                  value={sitemapToValidate}
                  onChange={setSitemapToValidate}
                  rows={6}
                  placeholder={'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>https://example.com/</loc></url>\n</urlset>'}
                />
                {sitemapValidation && (
                  <div
                    className={`mt-3 rounded-lg border p-3 text-xs ${
                      sitemapValidation.valid
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200'
                        : 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200'
                    }`}
                  >
                    <p className="font-semibold">
                      {sitemapValidation.valid ? 'Sitemap XML is valid' : 'Sitemap XML validation failed'} · {sitemapValidation.urlCount} URL(s)
                    </p>
                    {sitemapValidation.errors.map((e) => <p key={e} className="mt-1">Error: {e}</p>)}
                    {sitemapValidation.warnings.map((w) => <p key={w} className="mt-1 text-amber-800 dark:text-amber-200">Warning: {w}</p>)}
                  </div>
                )}
              </div>
            </Panel>
          )}

          {tab === 'schema' && (
            <Panel>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Schema.org JSON-LD builder &amp; validator</h2>
                <p className="mt-1 text-xs text-slate-500">Create common structured-data shapes, inspect a rich snippet preview, or validate JSON-LD syntax.</p>
              </div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Structured data type
                <select value={schemaType} onChange={(e) => setSchemaType(e.target.value as SchemaType)} className={inputClass}>
                  {(['Organization', 'LocalBusiness', 'Article', 'Product', 'WebSite', 'Person'] as SchemaType[]).map((type) => (
                    <option key={type}>{type}</option>
                  ))}
                </select>
              </label>
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Name / headline" value={schemaName} onChange={setSchemaName} />
                <Field label="Website URL" value={schemaUrl} onChange={setSchemaUrl} />
                <Field label="Description" value={schemaDescription} onChange={setSchemaDescription} />
                <Field label="Image URL (optional)" value={schemaImage} onChange={setSchemaImage} />
                {schemaType === 'Article' && (
                  <>
                    <Field label="Author name" value={schemaAuthor} onChange={setSchemaAuthor} />
                    <Field label="Published date" type="date" value={schemaDate} onChange={setSchemaDate} />
                  </>
                )}
                {schemaType === 'Product' && (
                  <>
                    <Field label="Price" value={schemaPrice} onChange={setSchemaPrice} />
                    <Field label="Currency code" value={schemaCurrency} onChange={setSchemaCurrency} />
                  </>
                )}
                {schemaType === 'LocalBusiness' && (
                  <>
                    <Field label="Telephone" value={schemaPhone} onChange={setSchemaPhone} />
                    <Field label="Street address" value={schemaAddress} onChange={setSchemaAddress} />
                  </>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/60">
                <p className="font-semibold uppercase tracking-wide text-slate-500">Approximate Rich Snippet Card ({schemaType})</p>
                <p className="mt-1.5 text-base font-semibold text-blue-800 dark:text-blue-300">{schemaName || 'Untitled Entity'}</p>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400">{schemaUrl || 'https://example.com'}</p>
                <p className="mt-1 text-slate-600 dark:text-slate-300">{schemaDescription}</p>
                {schemaType === 'Product' && schemaPrice && (
                  <p className="mt-1 font-semibold text-slate-900 dark:text-white">
                    Offer: {schemaCurrency || 'INR'} {Number(schemaPrice || 0).toFixed(2)}
                  </p>
                )}
                {schemaType === 'Article' && (schemaAuthor || schemaDate) && (
                  <p className="mt-1 text-slate-500">
                    {schemaAuthor ? `By ${schemaAuthor}` : ''} {schemaDate ? `· ${schemaDate}` : ''}
                  </p>
                )}
              </div>

              <button type="button" onClick={() => run(makeSchema)} className="min-h-10 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white">
                Generate JSON-LD
              </button>
              <Area
                label="Paste JSON-LD to validate"
                value={schemaInput}
                onChange={setSchemaInput}
                rows={5}
                placeholder={'{"@context":"https://schema.org","@type":"Organization","name":"Example"}'}
              />
              {schemaValidation && (
                <div
                  className={
                    'rounded-lg border p-3 text-xs ' +
                    (schemaValidation.valid
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
                      : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200')
                  }
                >
                  <strong>{schemaValidation.valid ? 'Basic JSON-LD checks passed' : 'Validation issues'}</strong>
                  {schemaValidation.errors.map((message) => (
                    <p key={message} className="mt-1">{message}</p>
                  ))}
                  <p className="mt-1 opacity-80">This is a basic structure check, not Google&apos;s Rich Results Test.</p>
                </div>
              )}
            </Panel>
          )}

          {tab === 'favicon' && (
            <Panel>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Favicon generator</h2>
                <p className="mt-1 text-xs text-slate-500">Create a lightweight SVG favicon and download it for your website.</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Letters (up to 3)" value={faviconText} onChange={setFaviconText} />
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Shape
                  <select value={faviconShape} onChange={(e) => setFaviconShape(e.target.value as 'rounded' | 'circle')} className={inputClass}>
                    <option value="rounded">Rounded square</option>
                    <option value="circle">Circle</option>
                  </select>
                </label>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Background color
                  <input type="color" value={faviconBg} onChange={(e) => setFaviconBg(e.target.value)} className={inputClass + ' h-12 p-1'} />
                </label>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Text color
                  <input type="color" value={faviconFg} onChange={(e) => setFaviconFg(e.target.value)} className={inputClass + ' h-12 p-1'} />
                </label>
              </div>
              <div className="flex items-center gap-4 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                {faviconPreviewUri ? (
                  <img src={faviconPreviewUri} alt="Generated SVG favicon preview" className="h-20 w-20 rounded-lg border border-slate-200 dark:border-slate-700" />
                ) : (
                  <div className="flex h-20 w-20 items-center justify-center rounded-lg border border-dashed border-slate-300 text-xs text-slate-400">
                    Invalid
                  </div>
                )}
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">Live SVG preview</p>
                  <p className="text-xs text-slate-500">Scalable vector output rendered safely as an image data URI; no raw DOM HTML injection.</p>
                </div>
              </div>
              <ActionBar output={faviconSvg} filename="favicon.svg" mime="image/svg+xml;charset=utf-8" />
            </Panel>
          )}

          {tab === 'audit' && (
            <Panel>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">HTML on-page SEO &amp; accessibility audit</h2>
                <p className="mt-1 text-xs text-slate-500">Paste HTML source up to 2 MB. Inspects metadata, heading hierarchy, link security, landmarks, and form labels locally.</p>
              </div>
              <Area label="HTML source" value={htmlSource} onChange={setHtmlSource} rows={12} placeholder="Paste your page HTML here..." />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setOutput('');
                    try {
                      setAudit(auditHtmlSource(htmlSource));
                    } catch (cause) {
                      setAudit([]);
                      setError(cause instanceof Error ? cause.message : 'Unable to audit HTML.');
                    }
                  }}
                  className="min-h-10 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white"
                >
                  Audit HTML
                </button>
                {audit.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => downloadText('tuttotools-seo-audit.json', JSON.stringify(audit, null, 2), 'application/json;charset=utf-8')}
                      className="min-h-10 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                    >
                      Export JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadText('tuttotools-seo-audit.csv', exportSeoAuditCsv(audit), 'text/csv;charset=utf-8')}
                      className="min-h-10 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                    >
                      Export CSV
                    </button>
                    <button
                      type="button"
                      disabled={exportingPdf}
                      onClick={() => void handleDownloadAuditPdf()}
                      className="min-h-10 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200"
                    >
                      {exportingPdf ? 'Building PDF...' : 'Export PDF Report'}
                    </button>
                  </>
                )}
              </div>
              {audit.length > 0 && (
                <Result>
                  <div className="flex flex-wrap gap-3 text-xs font-semibold">
                    <span className="text-emerald-700 dark:text-emerald-400">{audit.filter((item) => item.status === 'pass').length} passed</span>
                    <span className="text-amber-700 dark:text-amber-400">{audit.filter((item) => item.status === 'warning').length} warnings</span>
                    <span className="text-rose-700 dark:text-rose-400">{audit.filter((item) => item.status === 'error').length} errors</span>
                  </div>
                  {audit.map((item) => (
                    <div key={item.id} className="flex items-start justify-between gap-3 border-t border-slate-200 pt-3 text-xs dark:border-slate-800">
                      <div>
                        <p className="font-semibold text-slate-800 dark:text-slate-100">{item.label}</p>
                        <p className="mt-1 text-slate-500">{item.detail}</p>
                      </div>
                      <span
                        className={
                          'shrink-0 rounded px-2 py-1 font-bold uppercase ' +
                          (item.status === 'pass'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : item.status === 'warning'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300')
                        }
                      >
                        {item.status}
                      </span>
                    </div>
                  ))}
                </Result>
              )}
            </Panel>
          )}

          {tab === 'keywords' && (
            <Panel>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Keyword density &amp; readability</h2>
                <p className="mt-1 text-xs text-slate-500">Paste plain text or HTML. Script and style blocks are excluded. Flesch score is an English-only heuristic.</p>
              </div>
              <Field label="Target keyword or phrase" value={keyword} onChange={setKeyword} placeholder="e.g. free online tools" />
              <Area label="Content to analyze" value={keywordSource} onChange={setKeywordSource} rows={10} placeholder="Paste your article or page content..." />
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: 'Words', value: keywordReport.words.toLocaleString() },
                  { label: 'Sentences', value: keywordReport.sentences.toLocaleString() },
                  { label: 'Keyword matches', value: keywordReport.occurrences.toLocaleString() },
                  { label: 'Keyword density', value: keywordReport.density.toFixed(2) + '%' },
                ].map((item) => (
                  <div key={item.label} className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                    <p className="text-[11px] text-slate-500">{item.label}</p>
                    <p className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-white">{item.value}</p>
                  </div>
                ))}
              </div>
              <p className="text-xs text-slate-500">
                Characters: {keywordReport.characters.toLocaleString()} · Flesch Reading Ease:{' '}
                {keywordReport.fleschReadingEase === null ? 'N/A' : `${keywordReport.fleschReadingEase} (${keywordReport.readingLabel})`}
              </p>
            </Panel>
          )}

          {error && (
            <div role="alert" className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
              {error}
            </div>
          )}
          {output && (
            <Result>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">GENERATED OUTPUT</p>
              <textarea
                readOnly
                value={output}
                rows={Math.min(18, Math.max(5, output.split('\n').length))}
                className={areaClass + ' bg-white dark:bg-slate-900'}
              />
              <ActionBar
                output={output}
                filename={tab === 'robots' ? 'robots.txt' : tab === 'sitemap' ? 'sitemap.xml' : tab === 'schema' ? 'schema.jsonld' : 'meta-tags.html'}
                mime={tab === 'sitemap' ? 'application/xml;charset=utf-8' : 'text/plain;charset=utf-8'}
              />
            </Result>
          )}
        </div>
      }
    />
  );
}
