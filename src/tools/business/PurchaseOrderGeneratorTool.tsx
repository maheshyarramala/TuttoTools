import { useState } from 'react';
import { CommercialDocumentEditor } from '../../components/business/CommercialDocumentEditor';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import type { CommercialDocumentData } from '../../services/business/businessDocTypes';
import { addDaysToIsoDate, getTodayIsoDate } from '../../services/business/moneyMath';
import type { ToolDefinition } from '../../types/tool';

function createEmptyPurchaseOrder(): CommercialDocumentData {
  const today = getTodayIsoDate();
  return {
    kind: 'purchase-order',
    documentNumber: 'PO-2026-001',
    issueDate: today,
    secondaryDateLabel: 'Expected Delivery',
    secondaryDate: addDaysToIsoDate(today, 10),
    currency: 'USD',
    sender: { name: '', address: '', email: '', phone: '', taxId: '' },
    recipient: { name: '', address: '', email: '', phone: '', taxId: '' },
    deliveryAddress: '',
    items: [{ id: 'po-1', description: '', quantity: 1, unitPrice: 0 }],
    discount: { type: 'fixed', value: 0 },
    tax: { mode: 'flat', label: 'Tax', ratePercent: 0 },
    paymentDetails: 'Net 30 upon goods receipt and invoice verification.',
    notes: '',
    terms: 'Please quote the PO number on all delivery notes and invoices.',
  };
}

function createSamplePurchaseOrder(): CommercialDocumentData {
  const today = getTodayIsoDate();
  return {
    kind: 'purchase-order',
    documentNumber: 'PO-2026-074',
    issueDate: today,
    secondaryDateLabel: 'Expected Delivery',
    secondaryDate: addDaysToIsoDate(today, 10),
    currency: 'USD',
    sender: {
      name: 'Meridian Manufacturing Co.',
      address: '1400 Industrial Pkwy, Columbus, OH 43228',
      email: 'purchasing@meridian.example',
      phone: '+1 614 555 0171',
      taxId: 'TAX ID: 31-9981204',
    },
    recipient: {
      name: 'Apex Components Supply',
      address: '520 Commerce Blvd, Pittsburgh, PA 15219',
      email: 'orders@apexsupply.example',
      phone: '+1 412 555 0123',
    },
    deliveryAddress: 'Receiving Dock B, 1400 Industrial Pkwy, Columbus, OH 43228',
    items: [
      { id: 'po-1', description: 'Anodized Aluminum Enclosures (Model A-12)', quantity: 50, unitPrice: 28.5 },
      { id: 'po-2', description: 'Stainless Steel Mounting Hardware Kits', quantity: 50, unitPrice: 6.2 },
      { id: 'po-3', description: 'Protective Foam Packaging Inserts', quantity: 100, unitPrice: 1.75 },
    ],
    discount: { type: 'fixed', value: 75 },
    tax: { mode: 'flat', label: 'Tax', ratePercent: 7.5 },
    paymentDetails: 'Net 30 via ACH transfer following inspection.',
    notes: 'Deliveries accepted Mon–Fri 08:00–16:00 local time.',
    terms: 'Include PO #PO-2026-074 on packing slips and invoices.',
  };
}

export default function PurchaseOrderGeneratorTool({ tool }: { tool: ToolDefinition }) {
  const [doc, setDoc] = useState<CommercialDocumentData>(() => createSamplePurchaseOrder());

  return (
    <ToolWorkspace tool={tool} hideResetButton>
      <CommercialDocumentEditor
        doc={doc}
        onChange={setDoc}
        onLoadExample={() => setDoc(createSamplePurchaseOrder())}
        onReset={() => setDoc(createEmptyPurchaseOrder())}
        showDeliveryAddress
        exportPosition="bottom"
        disclaimerText="Purchase orders are generated locally in your browser and never stored on external servers."
      />
    </ToolWorkspace>
  );
}
