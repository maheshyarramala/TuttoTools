import { useState } from 'react';
import { CommercialDocumentEditor } from '../../components/business/CommercialDocumentEditor';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import type { CommercialDocumentData } from '../../services/business/businessDocTypes';
import { addDaysToIsoDate, getTodayIsoDate } from '../../services/business/moneyMath';
import type { ToolDefinition } from '../../types/tool';

function createEmptyQuotation(): CommercialDocumentData {
  const today = getTodayIsoDate();
  return {
    kind: 'quotation',
    documentNumber: 'QTN-2026-001',
    issueDate: today,
    secondaryDateLabel: 'Valid Until',
    secondaryDate: addDaysToIsoDate(today, 30),
    currency: 'USD',
    sender: { name: '', address: '', email: '', phone: '', taxId: '' },
    recipient: { name: '', address: '', email: '', phone: '', taxId: '' },
    items: [{ id: 'q-1', description: '', quantity: 1, unitPrice: 0 }],
    discount: { type: 'percent', value: 0 },
    tax: { mode: 'flat', label: 'Tax', ratePercent: 0 },
    paymentDetails: '',
    notes: '',
    terms: 'This quotation is valid for 30 days from the issue date.',
  };
}

function createSampleQuotation(): CommercialDocumentData {
  const today = getTodayIsoDate();
  return {
    kind: 'quotation',
    documentNumber: 'QTN-2026-208',
    issueDate: today,
    secondaryDateLabel: 'Valid Until',
    secondaryDate: addDaysToIsoDate(today, 30),
    currency: 'USD',
    sender: {
      name: 'Harborline Creative LLC',
      address: '210 Market St, Suite 400, Austin, TX 78701',
      email: 'quotes@harborline.example',
      phone: '+1 512 555 0194',
      taxId: 'EIN: 82-0491820',
    },
    recipient: {
      name: 'Kestrel Mobility Inc.',
      address: '890 Pine Ave, Seattle, WA 98101',
      email: 'procurement@kestrel.example',
      phone: '+1 206 555 0148',
    },
    items: [
      { id: 'q-1', description: 'Brand Identity Refresh & Guidelines', quantity: 1, unitPrice: 3200 },
      { id: 'q-2', description: 'Marketing Website Templates (5 pages)', quantity: 5, unitPrice: 480 },
      { id: 'q-3', description: 'Launch QA & Accessibility Review', quantity: 1, unitPrice: 650 },
    ],
    discount: { type: 'percent', value: 10 },
    tax: { mode: 'flat', label: 'Sales Tax', ratePercent: 8.25 },
    paymentDetails: '50% deposit upon approval, 50% on final delivery.',
    notes: 'Timeline: 4 weeks from written approval.',
    terms: 'Prices valid for 30 days. Scope changes will be quoted separately.',
  };
}

export default function QuotationGeneratorTool({ tool }: { tool: ToolDefinition }) {
  const [doc, setDoc] = useState<CommercialDocumentData>(() => createSampleQuotation());

  return (
    <ToolWorkspace tool={tool} hideResetButton>
      <CommercialDocumentEditor
        doc={doc}
        onChange={setDoc}
        onLoadExample={() => setDoc(createSampleQuotation())}
        onReset={() => setDoc(createEmptyQuotation())}
        allowConvertToInvoice
        allowLocalTemplateSave
        disclaimerText="Quotation data stays in browser memory unless you explicitly save a local template or company profile. User-generated commercial draft—not government-certified or legally verified."
      />
    </ToolWorkspace>
  );
}
