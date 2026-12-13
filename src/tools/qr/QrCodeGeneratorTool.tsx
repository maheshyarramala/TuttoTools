import React, { useEffect, useMemo, useState } from 'react';
import { Archive, Globe, IndianRupee, Layers, Mail, MessageCircle, MessageSquare, Phone } from 'lucide-react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { QrPreviewPanel } from '../../components/qr/QrPreviewPanel';
import {
  createBlobOutput,
  createZipFromOutputs,
  downloadBlob,
  sanitizeFilename,
} from '../../services/fileService';
import {
  buildEmailQrPayload,
  buildPhoneQrPayload,
  buildSmsQrPayload,
  buildUpiQrPayload,
  buildWhatsAppQrPayload,
  DEFAULT_QR_OPTIONS,
  generateQrDataUrl,
  generateQrSvgString,
  parseBulkQrEntries,
  type QrRenderOptions,
} from '../../services/qr/qrBarcodeService';
import type { ToolWorkspaceProps } from '../../types/tool';

type QrMode = 'text' | 'upi' | 'whatsapp' | 'email' | 'phone' | 'sms' | 'bulk';

const MODE_TABS: Array<{ id: QrMode; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'text', label: 'URL / Text', icon: Globe },
  { id: 'upi', label: 'UPI Pay', icon: IndianRupee },
  { id: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
  { id: 'email', label: 'Email', icon: Mail },
  { id: 'phone', label: 'Phone', icon: Phone },
  { id: 'sms', label: 'SMS', icon: MessageSquare },
  { id: 'bulk', label: 'Bulk QR (ZIP)', icon: Layers },
];

export const QrCodeGeneratorTool: React.FC<ToolWorkspaceProps> = ({ tool }) => {
  const [mode, setMode] = useState<QrMode>('text');
  const [textValue, setTextValue] = useState('https://tuttotools.app');
  const [upiId, setUpiId] = useState('merchant@okaxis');
  const [upiName, setUpiName] = useState('Northstar Studio');
  const [upiAmount, setUpiAmount] = useState('');
  const [upiNote, setUpiNote] = useState('Invoice Payment');
  const [waPhone, setWaPhone] = useState('+919876543210');
  const [waMessage, setWaMessage] = useState('Hi! I would like to connect.');
  const [emailTo, setEmailTo] = useState('hello@example.com');
  const [emailSubject, setEmailSubject] = useState('Quick Question');
  const [emailBody, setEmailBody] = useState('');
  const [phoneValue, setPhoneValue] = useState('+14155550199');
  const [smsPhone, setSmsPhone] = useState('+14155550199');
  const [smsBody, setSmsBody] = useState('Hello from TuttoTools!');
  const [bulkInput, setBulkInput] = useState(
    'Table-01, https://tuttotools.app/menu?table=1\nTable-02, https://tuttotools.app/menu?table=2\nTable-03, https://tuttotools.app/menu?table=3',
  );
  const [bulkFormat, setBulkFormat] = useState<'png' | 'svg'>('png');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkPreviews, setBulkPreviews] = useState<Array<{ label: string; payload: string; url: string }>>([]);
  const [bulkStatus, setBulkStatus] = useState<string | null>(null);
  const [qrOptions, setQrOptions] = useState<QrRenderOptions>(DEFAULT_QR_OPTIONS);

  const parsedBulk = useMemo(() => parseBulkQrEntries(bulkInput, 100), [bulkInput]);

  useEffect(() => {
    if (mode !== 'bulk') return;
    let cancelled = false;
    const sample = parsedBulk.entries.slice(0, 8);
    Promise.all(
      sample.map(async (entry) => ({
        label: entry.label,
        payload: entry.payload,
        url: await generateQrDataUrl(entry.payload, { ...qrOptions, width: 180 }),
      })),
    )
      .then((results) => {
        if (!cancelled) setBulkPreviews(results);
      })
      .catch(() => {
        if (!cancelled) setBulkPreviews([]);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, parsedBulk.entries, qrOptions]);

  const handleBulkExportZip = async () => {
    if (parsedBulk.entries.length === 0) return;
    setBulkBusy(true);
    setBulkStatus(null);
    try {
      const outputs = [];
      for (const entry of parsedBulk.entries) {
        const safeBase = sanitizeFilename(`${entry.index}-${entry.label}`, `qr-${entry.index}`);
        if (bulkFormat === 'svg') {
          const svg = await generateQrSvgString(entry.payload, qrOptions);
          outputs.push(
            createBlobOutput(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), {
              label: entry.label,
              fileName: `${safeBase}.svg`,
              mimeType: 'image/svg+xml',
              kind: 'image',
            }),
          );
        } else {
          const dataUrl = await generateQrDataUrl(entry.payload, qrOptions);
          const response = await fetch(dataUrl);
          const blob = await response.blob();
          outputs.push(
            createBlobOutput(blob, {
              label: entry.label,
              fileName: `${safeBase}.png`,
              mimeType: 'image/png',
              kind: 'image',
            }),
          );
        }
      }
      const zip = await createZipFromOutputs(outputs, `tuttotools-bulk-qr-${bulkFormat}.zip`);
      downloadBlob(zip.blob, zip.fileName);
      setBulkStatus(
        `Exported ${outputs.length} ${bulkFormat.toUpperCase()} QR code${outputs.length === 1 ? '' : 's'} into ${zip.fileName}.`,
      );
    } catch (err) {
      setBulkStatus(err instanceof Error ? err.message : 'Unable to generate bulk QR ZIP.');
    } finally {
      setBulkBusy(false);
    }
  };

  const computed = useMemo(() => {
    switch (mode) {
      case 'text': {
        const trimmed = textValue.trim();
        if (!trimmed) {
          return { payload: '', error: 'Enter a URL or text message to encode.' };
        }
        if (trimmed.length > 2000) {
          return {
            payload: '',
            error: 'Content exceeds 2,000 characters. Shorten the text for reliable QR scanning.',
          };
        }
        return { payload: trimmed, error: undefined };
      }
      case 'upi': {
        const res = buildUpiQrPayload({
          upiId,
          payeeName: upiName,
          amount: upiAmount,
          note: upiNote,
        });
        return { payload: res.valid ? res.payload : '', error: res.error };
      }
      case 'whatsapp': {
        const res = buildWhatsAppQrPayload({ phone: waPhone, message: waMessage });
        return { payload: res.valid ? res.payload : '', error: res.error };
      }
      case 'email': {
        const res = buildEmailQrPayload({
          to: emailTo,
          subject: emailSubject,
          body: emailBody,
        });
        return { payload: res.valid ? res.payload : '', error: res.error };
      }
      case 'phone': {
        const res = buildPhoneQrPayload(phoneValue);
        return { payload: res.valid ? res.payload : '', error: res.error };
      }
      case 'sms': {
        const res = buildSmsQrPayload({ phone: smsPhone, message: smsBody });
        return { payload: res.valid ? res.payload : '', error: res.error };
      }
      case 'bulk': {
        const first = parsedBulk.entries[0];
        return {
          payload: first?.payload ?? '',
          error: first ? undefined : 'Enter at least one line to generate bulk QR codes.',
        };
      }
    }
  }, [
    mode,
    textValue,
    upiId,
    upiName,
    upiAmount,
    upiNote,
    waPhone,
    waMessage,
    emailTo,
    emailSubject,
    emailBody,
    phoneValue,
    smsPhone,
    smsBody,
    parsedBulk.entries,
  ]);

  const handleModeSwitch = (nextMode: QrMode) => {
    setMode(nextMode);
    if (nextMode === 'upi' && (qrOptions.frameText === 'SCAN ME' || !qrOptions.frameText)) {
      setQrOptions((prev) => ({ ...prev, frameText: 'SCAN TO PAY' }));
    } else if (nextMode === 'whatsapp' && qrOptions.frameText === 'SCAN TO PAY') {
      setQrOptions((prev) => ({ ...prev, frameText: 'CHAT ON WHATSAPP' }));
    }
  };

  const handleReset = () => {
    setMode('text');
    setTextValue('https://tuttotools.app');
    setUpiId('merchant@okaxis');
    setUpiName('Northstar Studio');
    setUpiAmount('');
    setUpiNote('Invoice Payment');
    setWaPhone('+919876543210');
    setWaMessage('Hi! I would like to connect.');
    setEmailTo('hello@example.com');
    setEmailSubject('Quick Question');
    setEmailBody('');
    setPhoneValue('+14155550199');
    setSmsPhone('+14155550199');
    setSmsBody('Hello from TuttoTools!');
    setQrOptions(DEFAULT_QR_OPTIONS);
  };

  return (
    <ToolWorkspace tool={tool} onReset={handleReset}>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="QR payload type">
              {MODE_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = mode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleModeSwitch(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {mode === 'text' && (
              <div className="space-y-2">
                <label
                  htmlFor="qr-text-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  URL or Text Content
                </label>
                <textarea
                  id="qr-text-input"
                  rows={5}
                  value={textValue}
                  onChange={(e) => setTextValue(e.target.value)}
                  placeholder="https://example.com or any plain text..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tip: Shorter URLs produce simpler QR grids that scan faster from a distance.
                </p>
              </div>
            )}

            {mode === 'upi' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="qr-upi-id"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      UPI ID (VPA)
                    </label>
                    <input
                      id="qr-upi-id"
                      type="text"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="merchant@okaxis"
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="qr-upi-name"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Payee / Business Name
                    </label>
                    <input
                      id="qr-upi-name"
                      type="text"
                      value={upiName}
                      onChange={(e) => setUpiName(e.target.value)}
                      placeholder="Your Shop or Name"
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="qr-upi-amount"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Amount in INR (Optional)
                    </label>
                    <input
                      id="qr-upi-amount"
                      type="number"
                      min="0"
                      step="0.01"
                      value={upiAmount}
                      onChange={(e) => setUpiAmount(e.target.value)}
                      placeholder="Leave empty for any amount"
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="qr-upi-note"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Transaction Note (Optional)
                    </label>
                    <input
                      id="qr-upi-note"
                      type="text"
                      value={upiNote}
                      onChange={(e) => setUpiNote(e.target.value)}
                      placeholder="Order #1024"
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Compatible with GPay, PhonePe, Paytm, BHIM, and all NPCI UPI payment apps.
                </p>
              </div>
            )}

            {mode === 'whatsapp' && (
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="qr-wa-phone"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    WhatsApp Number (with Country Code)
                  </label>
                  <input
                    id="qr-wa-phone"
                    type="tel"
                    value={waPhone}
                    onChange={(e) => setWaPhone(e.target.value)}
                    placeholder="+919876543210"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="qr-wa-message"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Pre-filled WhatsApp Message (Optional)
                  </label>
                  <textarea
                    id="qr-wa-message"
                    rows={3}
                    value={waMessage}
                    onChange={(e) => setWaMessage(e.target.value)}
                    placeholder="Hi! I saw your menu and would like to order..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            )}

            {mode === 'email' && (
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="qr-email-to"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Recipient Email
                  </label>
                  <input
                    id="qr-email-to"
                    type="email"
                    value={emailTo}
                    onChange={(e) => setEmailTo(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="qr-email-subject"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Subject (Optional)
                  </label>
                  <input
                    id="qr-email-subject"
                    type="text"
                    value={emailSubject}
                    onChange={(e) => setEmailSubject(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="qr-email-body"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Message Body (Optional)
                  </label>
                  <textarea
                    id="qr-email-body"
                    rows={3}
                    value={emailBody}
                    onChange={(e) => setEmailBody(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
            )}

            {mode === 'phone' && (
              <div className="space-y-2">
                <label
                  htmlFor="qr-phone-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Phone Number
                </label>
                <input
                  id="qr-phone-input"
                  type="tel"
                  value={phoneValue}
                  onChange={(e) => setPhoneValue(e.target.value)}
                  placeholder="+14155550199"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Include a leading country code (e.g., +1, +44, +91) for international dialing.
                </p>
              </div>
            )}

            {mode === 'sms' && (
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="qr-sms-phone"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Recipient Phone Number
                  </label>
                  <input
                    id="qr-sms-phone"
                    type="tel"
                    value={smsPhone}
                    onChange={(e) => setSmsPhone(e.target.value)}
                    placeholder="+14155550199"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="qr-sms-body"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Pre-filled SMS Text (Optional)
                  </label>
                  <textarea
                    id="qr-sms-body"
                    rows={3}
                    value={smsBody}
                    onChange={(e) => setSmsBody(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
            )}

            {mode === 'bulk' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="qr-bulk-input"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Bulk Entries (one per line, or <code className="font-mono">Label, Payload</code>)
                  </label>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {parsedBulk.entries.length} / 100 codes ready
                  </span>
                </div>
                <textarea
                  id="qr-bulk-input"
                  rows={6}
                  value={bulkInput}
                  onChange={(e) => setBulkInput(e.target.value)}
                  placeholder={'Badge-01, https://example.com/1\nBadge-02, https://example.com/2'}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                {parsedBulk.truncatedCount > 0 && (
                  <p className="text-xs text-amber-700 dark:text-amber-300">
                    Limited to the first 100 entries ({parsedBulk.truncatedCount} extra line
                    {parsedBulk.truncatedCount === 1 ? '' : 's'} skipped to protect browser memory).
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Bulk QR export format"
                    value={bulkFormat}
                    onChange={(e) => setBulkFormat(e.target.value as 'png' | 'svg')}
                    className="min-h-10 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                  >
                    <option value="png">PNG Images (ZIP)</option>
                    <option value="svg">Vector SVG (ZIP)</option>
                  </select>
                  <button
                    type="button"
                    disabled={bulkBusy || parsedBulk.entries.length === 0}
                    onClick={() => void handleBulkExportZip()}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                    {bulkBusy
                      ? 'Generating ZIP...'
                      : `Download ${parsedBulk.entries.length} QR Codes (ZIP)`}
                  </button>
                </div>

                {bulkStatus && (
                  <p
                    role="status"
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200"
                  >
                    {bulkStatus}
                  </p>
                )}

                {bulkPreviews.length > 0 && (
                  <div className="grid grid-cols-2 gap-2.5 pt-2 sm:grid-cols-4">
                    {bulkPreviews.map((item, idx) => (
                      <div
                        key={`${item.label}-${idx}`}
                        className="flex flex-col items-center rounded-lg border border-slate-200 bg-slate-50/70 p-2 text-center dark:border-slate-800 dark:bg-slate-950"
                      >
                        <img
                          src={item.url}
                          alt={`QR preview for ${item.label}`}
                          className="h-24 w-24 rounded bg-white object-contain p-1"
                        />
                        <span className="mt-1.5 w-full truncate text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                          {item.label}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5">
          <QrPreviewPanel
            payload={computed.payload}
            validationError={computed.error}
            fileStem={`tuttotools-qr-${mode}`}
            options={qrOptions}
            onOptionsChange={setQrOptions}
          />
        </div>
      </div>
    </ToolWorkspace>
  );
};

export default QrCodeGeneratorTool;
