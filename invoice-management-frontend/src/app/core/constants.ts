import { InvoiceStatus, PaymentMode } from './models';

export const INVOICE_STATUSES: InvoiceStatus[] = [
  'DRAFT',
  'UNPAID',
  'PARTIALLY_PAID',
  'PAID',
  'OVERDUE',
  'CANCELLED',
];

export const STATUS_LABELS: Record<InvoiceStatus, string> = {
  DRAFT: 'Draft',
  UNPAID: 'Unpaid',
  PARTIALLY_PAID: 'Partially paid',
  PAID: 'Paid',
  OVERDUE: 'Overdue',
  CANCELLED: 'Cancelled',
};

/** Bootstrap badge classes for each status. */
export const STATUS_CLASSES: Record<InvoiceStatus, string> = {
  DRAFT: 'text-bg-secondary',
  UNPAID: 'text-bg-warning',
  PARTIALLY_PAID: 'text-bg-info',
  PAID: 'text-bg-success',
  OVERDUE: 'text-bg-danger',
  CANCELLED: 'text-bg-dark',
};

export const PAYMENT_MODES: { value: PaymentMode; label: string }[] = [
  { value: 'UPI', label: 'UPI' },
  { value: 'CASH', label: 'Cash' },
  { value: 'BANK_TRANSFER', label: 'Bank transfer' },
  { value: 'CARD', label: 'Card' },
  { value: 'CHEQUE', label: 'Cheque' },
  { value: 'OTHER', label: 'Other' },
];

export function paymentModeLabel(mode: PaymentMode): string {
  return PAYMENT_MODES.find((m) => m.value === mode)?.label ?? mode;
}
