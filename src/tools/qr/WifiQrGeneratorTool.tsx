import React, { useMemo, useState } from 'react';
import { Eye, EyeOff, Printer, ShieldCheck, Wifi } from 'lucide-react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { QrPreviewPanel } from '../../components/qr/QrPreviewPanel';
import {
  buildWifiQrPayload,
  DEFAULT_QR_OPTIONS,
  type QrRenderOptions,
  type WifiSecurityType,
} from '../../services/qr/qrBarcodeService';
import type { ToolWorkspaceProps } from '../../types/tool';
import { triggerSafePrint } from '../../utils/print';

export const WifiQrGeneratorTool: React.FC<ToolWorkspaceProps> = ({ tool }) => {
  const [ssid, setSsid] = useState('Guest-Office-WiFi');
  const [security, setSecurity] = useState<WifiSecurityType>('WPA');
  const [password, setPassword] = useState('Welcome2026!');
  const [hidden, setHidden] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [qrOptions, setQrOptions] = useState<QrRenderOptions>(DEFAULT_QR_OPTIONS);
  const [printNotice, setPrintNotice] = useState<string | null>(null);

  const result = useMemo(
    () => buildWifiQrPayload({ ssid, security, password, hidden }),
    [ssid, security, password, hidden],
  );

  const handleReset = () => {
    setSsid('Guest-Office-WiFi');
    setSecurity('WPA');
    setPassword('');
    setHidden(false);
    setShowPassword(false);
    setQrOptions(DEFAULT_QR_OPTIONS);
  };

  return (
    <ToolWorkspace tool={tool} onReset={handleReset}>
      <div className="space-y-5">
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/20 p-3.5 flex items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-200">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
          <p>
            <strong>Private by Design:</strong> Your Wi-Fi network name and password stay strictly
            in your current browser tab memory. TuttoTools never transmits or stores Wi-Fi credentials
            in localStorage or on any server.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Wifi className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                Wi-Fi Network Details
              </div>

              <div>
                <label
                  htmlFor="wifi-ssid"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Network Name (SSID)
                </label>
                <input
                  id="wifi-ssid"
                  type="text"
                  autoComplete="off"
                  value={ssid}
                  onChange={(e) => setSsid(e.target.value)}
                  placeholder="My-Home-WiFi"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="wifi-security"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Encryption / Security Type
                </label>
                <select
                  id="wifi-security"
                  value={security}
                  onChange={(e) => setSecurity(e.target.value as WifiSecurityType)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="WPA">WPA / WPA2 / WPA3 (Recommended)</option>
                  <option value="WEP">WEP (Legacy)</option>
                  <option value="nopass">None (Open Network)</option>
                </select>
              </div>

              {security !== 'nopass' && (
                <div>
                  <label
                    htmlFor="wifi-password"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Wi-Fi Password
                  </label>
                  <div className="relative">
                    <input
                      id="wifi-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter network password"
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-3 pr-10 py-2 text-sm text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hidden}
                  onChange={(e) => setHidden(e.target.checked)}
                  className="rounded border-slate-300 accent-blue-600"
                />
                Hidden SSID (network does not broadcast its name)
              </label>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Special characters (<code>;</code>, <code>:</code>, <code>\</code>, <code>,</code>)
                  are automatically escaped.
                </span>
                <button
                  type="button"
                  disabled={!result.valid}
                  onClick={() => {
                    const res = triggerSafePrint('Download PNG/SVG');
                    setPrintNotice(res.notice ?? null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 text-slate-700 dark:text-slate-200 text-xs font-semibold px-3 py-1.5 transition-colors shrink-0"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Wi-Fi Card
                </button>
              </div>
              {printNotice && (
                <p
                  role="status"
                  className="print:hidden rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
                >
                  {printNotice}
                </p>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 toolora-print-sheet">
            <QrPreviewPanel
              payload={result.valid ? result.payload : ''}
              validationError={result.error}
              fileStem={`wifi-qr-${ssid || 'network'}`}
              options={qrOptions}
              onOptionsChange={setQrOptions}
              caption={
                result.valid
                  ? `Scan to join "${ssid.trim()}" (${security === 'nopass' ? 'Open' : security})`
                  : undefined
              }
            />
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
};

export default WifiQrGeneratorTool;
