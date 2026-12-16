import { Check, Copy, Plus, Receipt, Trash2, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CurrencySelect } from '../../components/business/BusinessDocShared';
import { CalculatorPdfExportButton } from '../../components/engine/CalculatorPdfExportButton';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { formatMoneyFromMinor, toMinorUnits, type CurrencyCode } from '../../services/business/moneyMath';
import {
  calculateItemizedSplit,
  calculateTipBreakdown,
  type SplitLineItem,
  type SplitPerson,
} from '../../services/calculators/everydayCalculators';
import type { ToolDefinition } from '../../types/tool';

type SplitMode = 'equal' | 'itemized';

const DEFAULT_PEOPLE: SplitPerson[] = [
  { id: 'p1', name: 'Alex' },
  { id: 'p2', name: 'Priya' },
  { id: 'p3', name: 'Sam' },
];

const DEFAULT_ITEMS: SplitLineItem[] = [
  { id: 'i1', label: 'Shared Appetizers', amount: 24, assignedToIds: ['p1', 'p2', 'p3'] },
  { id: 'i2', label: 'Pasta & Salad', amount: 32, assignedToIds: ['p1', 'p2'] },
  { id: 'i3', label: 'Grilled Salmon', amount: 28, assignedToIds: ['p3'] },
];

export default function SplitBillCalculatorTool({ tool }: { tool: ToolDefinition }) {
  const [mode, setMode] = useState<SplitMode>('itemized');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');

  // Equal split state
  const [equalBill, setEqualBill] = useState('120');
  const [equalPeople, setEqualPeople] = useState('4');
  const [equalTaxPct, setEqualTaxPct] = useState('8');
  const [equalTipPct, setEqualTipPct] = useState('15');
  const [equalDiscount, setEqualDiscount] = useState('0');

  // Itemized split state
  const [people, setPeople] = useState<SplitPerson[]>(DEFAULT_PEOPLE);
  const [newPersonName, setNewPersonName] = useState('');
  const [items, setItems] = useState<SplitLineItem[]>(DEFAULT_ITEMS);
  const [taxPercent, setTaxPercent] = useState('8');
  const [tipPercent, setTipPercent] = useState('15');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [copied, setCopied] = useState(false);

  const fmt = (amt: number) => formatMoneyFromMinor(toMinorUnits(amt), currency);

  const equalResult = useMemo(() => {
    const netBill = Math.max(0, (Number(equalBill) || 0) - (Number(equalDiscount) || 0));
    return calculateTipBreakdown({
      billAmount: netBill,
      taxPercent: Number(equalTaxPct) || 0,
      tipPercent: Number(equalTipPct) || 0,
      tipOnPreTax: true,
      peopleCount: Number(equalPeople) || 1,
      rounding: 'none',
    });
  }, [equalBill, equalDiscount, equalTaxPct, equalTipPct, equalPeople]);

  const itemizedResult = useMemo(
    () =>
      calculateItemizedSplit({
        people,
        items,
        taxPercent: Number(taxPercent) || 0,
        tipPercent: Number(tipPercent) || 0,
        discountAmount: Number(discountAmount) || 0,
      }),
    [people, items, taxPercent, tipPercent, discountAmount],
  );

  const handleAddPerson = () => {
    const clean = newPersonName.trim() || `Person ${people.length + 1}`;
    const id = `p-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    setPeople((prev) => [...prev, { id, name: clean }]);
    setNewPersonName('');
  };

  const handleToggleItemPerson = (itemId: string, personId: string) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        const exists = item.assignedToIds.includes(personId);
        return {
          ...item,
          assignedToIds: exists
            ? item.assignedToIds.filter((x) => x !== personId)
            : [...item.assignedToIds, personId],
        };
      }),
    );
  };

  const copySummary = async () => {
    const lines =
      mode === 'equal'
        ? [
            `Split Bill Summary (${Math.max(1, Math.floor(Number(equalPeople) || 1))} people):`,
            `Grand Total: ${fmt(equalResult.totalWithTip)}`,
            `Per Person: ${fmt(equalResult.perPersonTotal)}`,
          ]
        : [
            `Split Bill Summary (Total ${fmt(itemizedResult.grandTotal)}):`,
            ...itemizedResult.peopleBreakdown.map(
              (p) => `- ${p.name}: ${fmt(p.finalTotal)} (items ${fmt(p.itemsSubtotal)} + tax/tip)`,
            ),
          ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setMode('itemized');
        setCurrency('USD');
        setEqualBill('120');
        setEqualPeople('4');
        setEqualTaxPct('8');
        setEqualTipPct('15');
        setEqualDiscount('0');
        setPeople(DEFAULT_PEOPLE);
        setItems(DEFAULT_ITEMS);
        setTaxPercent('8');
        setTipPercent('15');
        setDiscountAmount('0');
      }}
    >
      <div className="space-y-4">
        {/* Mode Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Split bill mode"
            className="inline-flex w-full max-w-md rounded-xl border border-zinc-200 bg-[#EFECE6] p-1 dark:border-slate-800 dark:bg-slate-900"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'itemized'}
              onClick={() => setMode('itemized')}
              className={`min-h-10 flex-1 rounded-lg px-3 text-xs font-semibold transition-colors ${
                mode === 'itemized'
                  ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-800 dark:text-blue-300'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Itemized Split (Who Ate What)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'equal'}
              onClick={() => setMode('equal')}
              className={`min-h-10 flex-1 rounded-lg px-3 text-xs font-semibold transition-colors ${
                mode === 'equal'
                  ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-800 dark:text-blue-300'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Equal Split
            </button>
          </div>
          <div className="w-40">
            <CurrencySelect id="split-currency" value={currency} onChange={setCurrency} />
          </div>
        </div>

        {mode === 'equal' ? (
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
            <div className="grid grid-cols-1 gap-3.5 rounded-xl border border-zinc-200 bg-white p-4 sm:grid-cols-2 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900/70">
              <div>
                <label htmlFor="eq-bill" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Total Bill
                </label>
                <input
                  id="eq-bill"
                  type="number"
                  min="0"
                  step="any"
                  value={equalBill}
                  onChange={(e) => setEqualBill(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="eq-people" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Number of People
                </label>
                <input
                  id="eq-people"
                  type="number"
                  min="1"
                  max="100"
                  value={equalPeople}
                  onChange={(e) => setEqualPeople(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="eq-tax" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Tax (%)
                </label>
                <input
                  id="eq-tax"
                  type="number"
                  min="0"
                  step="0.5"
                  value={equalTaxPct}
                  onChange={(e) => setEqualTaxPct(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="eq-tip" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Tip (%)
                </label>
                <input
                  id="eq-tip"
                  type="number"
                  min="0"
                  step="1"
                  value={equalTipPct}
                  onChange={(e) => setEqualTipPct(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="eq-discount" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Coupon / Discount
                </label>
                <input
                  id="eq-discount"
                  type="number"
                  min="0"
                  step="any"
                  value={equalDiscount}
                  onChange={(e) => setEqualDiscount(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>

            <div className="space-y-4 lg:col-span-7">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900/60 dark:bg-blue-950/30">
                  <p className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                    Each Person Pays
                  </p>
                  <p data-testid="split-equal-per-person" className="mt-1 font-mono text-2xl font-extrabold text-blue-950 tabular-nums dark:text-white">
                    {fmt(equalResult.perPersonTotal)}
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    Grand Total
                  </p>
                  <p className="mt-1 font-mono text-2xl font-extrabold text-emerald-900 tabular-nums dark:text-emerald-100">
                    {fmt(equalResult.totalWithTip)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
            {/* Left: People + Line Items + Tax/Tip */}
            <div className="space-y-4 lg:col-span-7">
              {/* Diners */}
              <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-400">
                  <Users className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  People ({people.length})
                </h2>
                <div className="flex flex-wrap gap-2">
                  {people.map((person) => (
                    <span
                      key={person.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-[#FAFAF8] px-2.5 py-1 text-xs font-semibold text-zinc-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      {person.name}
                      {people.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Remove ${person.name}`}
                          onClick={() => setPeople((prev) => prev.filter((x) => x.id !== person.id))}
                          className="text-zinc-400 hover:text-rose-600"
                        >
                          ×
                        </button>
                      )}
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newPersonName}
                    onChange={(e) => setNewPersonName(e.target.value)}
                    placeholder="Add person name..."
                    aria-label="Add person name"
                    className="min-h-[38px] flex-1 rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddPerson}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>
              </div>

              {/* Line Items */}
              <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-400">
                    <Receipt className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    Bill Items ({items.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() =>
                      setItems((prev) => [
                        ...prev,
                        {
                          id: `i-${Date.now()}`,
                          label: `Item ${prev.length + 1}`,
                          amount: 15,
                          assignedToIds: people.map((p) => p.id),
                        },
                      ])
                    }
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-zinc-200 bg-[#FAFAF8] px-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Item
                  </button>
                </div>

                <div className="space-y-2.5">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className="space-y-2 rounded-lg border border-zinc-200 bg-[#FAFAF8] p-3 dark:border-slate-800 dark:bg-slate-950/40"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          aria-label="Item description"
                          value={item.label}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((x) => (x.id === item.id ? { ...x, label: e.target.value } : x)),
                            )
                          }
                          className="min-h-[36px] min-w-[140px] flex-1 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                        <input
                          type="number"
                          min="0"
                          step="any"
                          aria-label="Item amount"
                          value={item.amount}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((x) =>
                                x.id === item.id ? { ...x, amount: Number(e.target.value) || 0 } : x,
                              ),
                            )
                          }
                          className="min-h-[36px] w-24 rounded-lg border border-zinc-300 bg-white px-2.5 font-mono text-xs font-bold tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          aria-label={`Delete ${item.label}`}
                          onClick={() => setItems((prev) => prev.filter((x) => x.id !== item.id))}
                          className="rounded p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-medium text-zinc-500 dark:text-slate-400">
                          Split between:
                        </span>
                        {people.map((person) => {
                          const checked = item.assignedToIds.includes(person.id);
                          return (
                            <button
                              key={person.id}
                              type="button"
                              onClick={() => handleToggleItemPerson(item.id, person.id)}
                              className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                                checked
                                  ? 'border-blue-600 bg-blue-600 text-white'
                                  : 'border-zinc-200 bg-white text-zinc-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                              }`}
                            >
                              {person.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-2.5 border-t border-zinc-200 pt-3 dark:border-slate-800">
                  <div>
                    <label htmlFor="sb-tax" className="block text-[11px] font-semibold text-zinc-700 dark:text-slate-300">
                      Tax (%)
                    </label>
                    <input
                      id="sb-tax"
                      type="number"
                      min="0"
                      step="0.5"
                      value={taxPercent}
                      onChange={(e) => setTaxPercent(e.target.value)}
                      className="mt-1 min-h-[36px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-2.5 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="sb-tip" className="block text-[11px] font-semibold text-zinc-700 dark:text-slate-300">
                      Tip (%)
                    </label>
                    <input
                      id="sb-tip"
                      type="number"
                      min="0"
                      step="1"
                      value={tipPercent}
                      onChange={(e) => setTipPercent(e.target.value)}
                      className="mt-1 min-h-[36px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-2.5 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="sb-disc" className="block text-[11px] font-semibold text-zinc-700 dark:text-slate-300">
                      Discount
                    </label>
                    <input
                      id="sb-disc"
                      type="number"
                      min="0"
                      step="any"
                      value={discountAmount}
                      onChange={(e) => setDiscountAmount(e.target.value)}
                      className="mt-1 min-h-[36px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-2.5 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Settlement Breakdown */}
            <div className="space-y-4 lg:col-span-5">
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900/60 dark:bg-blue-950/30">
                <p className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                  Total Receipt (Items + Tax + Tip − Discount)
                </p>
                <p data-testid="split-grand-total" className="mt-1 font-mono text-2xl font-extrabold text-blue-950 tabular-nums dark:text-white">
                  {fmt(itemizedResult.grandTotal)}
                </p>
                <p className="mt-0.5 text-[11px] text-blue-800/80 dark:text-blue-200/80">
                  Items {fmt(itemizedResult.itemsSubtotal)} · Tax {fmt(itemizedResult.taxAmount)} · Tip{' '}
                  {fmt(itemizedResult.tipAmount)}
                </p>
              </div>

              {itemizedResult.unassignedItemsCount > 0 && (
                <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300">
                  {itemizedResult.unassignedItemsCount} item(s) have no person selected. Tap names under each item to assign.
                </div>
              )}

              <div className="space-y-2.5 rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-400">
                  Per-Person Settlement
                </h3>
                <ul className="space-y-2">
                  {itemizedResult.peopleBreakdown.map((person) => (
                    <li
                      key={person.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-zinc-900 dark:text-white">
                          {person.name}
                        </p>
                        <p className="font-mono text-[11px] text-zinc-500 tabular-nums dark:text-slate-400">
                          Items {fmt(person.itemsSubtotal)} + Tax {fmt(person.taxShare)} + Tip{' '}
                          {fmt(person.tipShare)}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-base font-extrabold text-blue-700 tabular-nums dark:text-blue-300">
                        {fmt(person.finalTotal)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
                <button
                  type="button"
                  onClick={() => void copySummary()}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy Split Summary'}
                </button>
                <CalculatorPdfExportButton
                  title="Split Bill Settlement Summary"
                  fileName="split-bill-summary.pdf"
                  disabled={!itemizedResult.valid}
                  lines={itemizedResult.peopleBreakdown.map(
                    (p) => `${p.name}: ${fmt(p.finalTotal)} (Items ${fmt(p.itemsSubtotal)}, Tax ${fmt(p.taxShare)}, Tip ${fmt(p.tipShare)})`,
                  )}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </ToolWorkspace>
  );
}
