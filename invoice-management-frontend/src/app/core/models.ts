// TypeScript shapes of the JSON the Spring Boot API sends and receives.

export type InvoiceStatus = 'DRAFT' | 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE' | 'CANCELLED';
export type PaymentMode = 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER' | 'CHEQUE' | 'OTHER';

export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface ApiError {
  timestamp: string;
  status: number;
  error: string;
  message: string;
  path: string;
  fieldErrors?: Record<string, string>;
}

// ---------- auth ----------
export interface RegisterRequest {
  fullName: string;
  email: string;
  password: string;
  businessName: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthResponse {
  token: string;
  tokenType: string;
  userId: number;
  fullName: string;
  email: string;
  businessName: string | null;
}

export interface AuthUser {
  userId: number;
  fullName: string;
  email: string;
  businessName: string | null;
}

// ---------- customers & products ----------
export interface Customer {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  gstin: string | null;
}

export interface CustomerRequest {
  name: string;
  email: string;
  phone: string;
  address: string;
  gstin: string;
}

export interface Product {
  id: number;
  name: string;
  description: string | null;
  unitPrice: number;
  taxRate: number;
  active: boolean;
}

export interface ProductRequest {
  name: string;
  description: string;
  unitPrice: number;
  taxRate: number;
}

// ---------- invoices & payments ----------
export interface InvoiceItem {
  id: number;
  productId: number;
  description: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  lineSubtotal: number;
  lineTax: number;
  lineTotal: number;
}

export interface Payment {
  id: number;
  invoiceId: number;
  invoiceNumber: string;
  customerName: string;
  amount: number;
  paymentDate: string;
  mode: PaymentMode;
  reference: string | null;
  notes: string | null;
}

export interface Invoice {
  id: number;
  invoiceNumber: string;
  customer: Customer;
  issueDate: string;
  dueDate: string;
  status: InvoiceStatus;
  subtotal: number;
  taxTotal: number;
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;
  notes: string | null;
  items: InvoiceItem[];
  payments: Payment[];
}

export interface InvoiceSummary {
  id: number;
  invoiceNumber: string;
  customerId: number;
  customerName: string;
  issueDate: string;
  dueDate: string;
  status: InvoiceStatus;
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;
}

export interface InvoiceItemRequest {
  productId: number;
  quantity: number;
}

export interface InvoiceRequest {
  customerId: number;
  issueDate: string;
  dueDate: string;
  notes: string;
  items: InvoiceItemRequest[];
}

export interface PaymentRequest {
  amount: number;
  paymentDate: string;
  mode: PaymentMode;
  reference: string;
  notes: string;
}

// ---------- dashboard ----------
export interface MonthlyStat {
  month: string;
  label: string;
  billed: number;
  received: number;
}

export interface DashboardSummary {
  totalBilled: number;
  totalReceived: number;
  totalPending: number;
  totalOverdue: number;
  invoiceCounts: Record<InvoiceStatus, number>;
  monthly: MonthlyStat[];
  recentInvoices: InvoiceSummary[];
}
