import React, { useMemo, useState } from 'react';
import { Contact, ShieldCheck } from 'lucide-react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { QrPreviewPanel } from '../../components/qr/QrPreviewPanel';
import {
  buildVCardQrPayload,
  DEFAULT_QR_OPTIONS,
  type QrRenderOptions,
  type VCardInput,
} from '../../services/qr/qrBarcodeService';
import type { ToolWorkspaceProps } from '../../types/tool';

const INITIAL_VCARD: VCardInput = {
  firstName: 'Maya',
  lastName: 'Lin',
  organization: 'TuttoTools Studio',
  title: 'Product Designer',
  phone: '+1 415 555 0142',
  email: 'maya@example.com',
  website: 'https://tuttotools.app',
  address: 'San Francisco, CA',
  note: '',
};

export const VCardQrGeneratorTool: React.FC<ToolWorkspaceProps> = ({ tool }) => {
  const [form, setForm] = useState<VCardInput>(INITIAL_VCARD);
  const [qrOptions, setQrOptions] = useState<QrRenderOptions>(DEFAULT_QR_OPTIONS);

  const updateField = <K extends keyof VCardInput>(key: K, value: VCardInput[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const result = useMemo(() => buildVCardQrPayload(form), [form]);

  const handleReset = () => {
    setForm({
      firstName: '',
      lastName: '',
      organization: '',
      title: '',
      phone: '',
      email: '',
      website: '',
      address: '',
      note: '',
    });
    setQrOptions(DEFAULT_QR_OPTIONS);
  };

  const displayName =
    [form.firstName.trim(), form.lastName.trim()].filter(Boolean).join(' ') ||
    form.organization.trim() ||
    'contact';

  return (
    <ToolWorkspace tool={tool} onReset={handleReset}>
      <div className="space-y-5">
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/20 p-3.5 flex items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-200">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
          <p>
            <strong>Local vCard 3.0 Encoding:</strong> Contact fields remain strictly in your
            current session and are never uploaded or saved to browser storage.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Contact className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                Contact Information
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="vcard-first"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    First Name
                  </label>
                  <input
                    id="vcard-first"
                    type="text"
                    value={form.firstName}
                    onChange={(e) => updateField('firstName', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="vcard-last"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Last Name
                  </label>
                  <input
                    id="vcard-last"
                    type="text"
                    value={form.lastName}
                    onChange={(e) => updateField('lastName', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="vcard-org"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Company / Organization
                  </label>
                  <input
                    id="vcard-org"
                    type="text"
                    value={form.organization}
                    onChange={(e) => updateField('organization', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="vcard-title"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Job Title
                  </label>
                  <input
                    id="vcard-title"
                    type="text"
                    value={form.title}
                    onChange={(e) => updateField('title', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="vcard-phone"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Phone Number
                  </label>
                  <input
                    id="vcard-phone"
                    type="tel"
                    value={form.phone}
                    onChange={(e) => updateField('phone', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="vcard-email"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Email Address
                  </label>
                  <input
                    id="vcard-email"
                    type="email"
                    value={form.email}
                    onChange={(e) => updateField('email', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="vcard-website"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Website URL
                  </label>
                  <input
                    id="vcard-website"
                    type="url"
                    value={form.website}
                    onChange={(e) => updateField('website', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="vcard-address"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Address / Location
                  </label>
                  <input
                    id="vcard-address"
                    type="text"
                    value={form.address}
                    onChange={(e) => updateField('address', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="vcard-note"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Note (Optional)
                </label>
                <input
                  id="vcard-note"
                  type="text"
                  value={form.note}
                  onChange={(e) => updateField('note', e.target.value)}
                  placeholder="Optional short note..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <QrPreviewPanel
              payload={result.valid ? result.payload : ''}
              validationError={result.error}
              fileStem={`vcard-${displayName}`}
              options={qrOptions}
              onOptionsChange={setQrOptions}
              caption={result.valid ? `vCard 3.0 — ${displayName}` : undefined}
            />
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
};

export default VCardQrGeneratorTool;
