import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { InvoiceService } from '../../core/api/invoice.service';
import { PaymentService } from '../../core/api/payment.service';
import { PAYMENT_MODES, paymentModeLabel } from '../../core/constants';
import { Invoice, Payment } from '../../core/models';
import { NotificationService } from '../../core/notification.service';
import { errorMessage, isInvalid, saveBlob, todayIso } from '../../core/utils';
import { ConfirmService } from '../../shared/confirm.service';
import { InrPipe } from '../../shared/money.pipe';
import { StatusBadgeComponent } from '../../shared/status-badge.component';

@Component({
  selector: 'app-invoice-detail',
  imports: [ReactiveFormsModule, RouterLink, DatePipe, InrPipe, StatusBadgeComponent],
  template: `
    @if (loading()) {
      <div class="text-center py-5"><div class="spinner-border text-primary"></div></div>
    } @else if (loadError()) {
      <div class="alert alert-danger">{{ loadError() }}</div>
      <a routerLink="/invoices" class="btn btn-light">Back to invoices</a>
    } @else if (invoice(); as inv) {
      <div class="page-header">
        <div>
          <h1 class="d-flex align-items-center gap-2 flex-wrap">
            {{ inv.invoiceNumber }} <app-status-badge [status]="inv.status" />
          </h1>
          <p>Issued {{ inv.issueDate | date: 'dd MMM yyyy' }} · Due {{ inv.dueDate | date: 'dd MMM yyyy' }}</p>
        </div>
        <div class="d-flex flex-wrap gap-2">
          <a routerLink="/invoices" class="btn btn-light"><i class="bi bi-arrow-left me-1"></i> Back</a>
          <button class="btn btn-outline-primary" (click)="downloadPdf()" [disabled]="busy()">
            <i class="bi bi-file-earmark-pdf me-1"></i> Download PDF
          </button>
          @if (inv.status === 'DRAFT') {
            <a [routerLink]="['/invoices', inv.id, 'edit']" class="btn btn-outline-primary"><i class="bi bi-pencil me-1"></i> Edit</a>
            <button class="btn btn-primary" (click)="send()" [disabled]="busy()"><i class="bi bi-send me-1"></i> Send invoice</button>
          }
          @if (canPay()) {
            <button class="btn btn-success" (click)="openPayment()"><i class="bi bi-cash-coin me-1"></i> Record payment</button>
          }
        </div>
      </div>

      <div class="row g-3 mb-3">
        <div class="col-12 col-lg-5">
          <div class="card h-100">
            <div class="card-body">
              <div class="text-secondary small fw-semibold text-uppercase mb-2">Bill to</div>
              <div class="fw-bold fs-5">{{ inv.customer.name }}</div>
              @if (inv.customer.address) { <div>{{ inv.customer.address }}</div> }
              @if (inv.customer.gstin) { <div class="small text-secondary mt-1">GSTIN: {{ inv.customer.gstin }}</div> }
              @if (inv.customer.email) { <div class="small text-secondary">{{ inv.customer.email }}</div> }
              @if (inv.customer.phone) { <div class="small text-secondary">{{ inv.customer.phone }}</div> }
            </div>
          </div>
        </div>
        <div class="col-12 col-lg-7">
          <div class="row g-3 h-100">
            <div class="col-4">
              <div class="card h-100"><div class="card-body">
                <div class="stat-label">Total</div>
                <div class="stat-value amount fs-5">{{ inv.totalAmount | inr }}</div>
              </div></div>
            </div>
            <div class="col-4">
              <div class="card h-100"><div class="card-body">
                <div class="stat-label">Paid</div>
                <div class="stat-value amount fs-5 text-success">{{ inv.paidAmount | inr }}</div>
              </div></div>
            </div>
            <div class="col-4">
              <div class="card h-100"><div class="card-body">
                <div class="stat-label">Balance</div>
                <div class="stat-value amount fs-5" [class.text-danger]="inv.status === 'OVERDUE'">{{ inv.balanceAmount | inr }}</div>
              </div></div>
            </div>
          </div>
        </div>
      </div>

      <div class="card mb-3">
        <div class="card-body pb-0"><h2 class="h6 fw-bold mb-3">Items</h2></div>
        <div class="table-responsive">
          <table class="table mb-0">
            <thead>
              <tr>
                <th>#</th>
                <th>Description</th>
                <th class="text-end">Qty</th>
                <th class="text-end">Unit price</th>
                <th class="text-end">GST</th>
                <th class="text-end">Tax</th>
                <th class="text-end">Amount</th>
              </tr>
            </thead>
            <tbody>
              @for (item of inv.items; track item.id; let i = $index) {
                <tr>
                  <td>{{ i + 1 }}</td>
                  <td>{{ item.description }}</td>
                  <td class="text-end">{{ item.quantity }}</td>
                  <td class="text-end amount">{{ item.unitPrice | inr }}</td>
                  <td class="text-end">{{ item.taxRate }}%</td>
                  <td class="text-end amount">{{ item.lineTax | inr }}</td>
                  <td class="text-end amount fw-semibold">{{ item.lineTotal | inr }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <div class="card-body border-top">
          <div class="row g-3">
            <div class="col-12 col-md-7">
              @if (inv.notes) {
                <div class="text-secondary small fw-semibold text-uppercase mb-1">Notes</div>
                <div style="white-space: pre-line">{{ inv.notes }}</div>
              }
            </div>
            <div class="col-12 col-md-5">
              <div class="d-flex justify-content-between mb-1"><span class="text-secondary">Subtotal</span><span class="amount">{{ inv.subtotal | inr }}</span></div>
              <div class="d-flex justify-content-between mb-1"><span class="text-secondary">GST</span><span class="amount">{{ inv.taxTotal | inr }}</span></div>
              <div class="d-flex justify-content-between fw-bold fs-5 border-top pt-2 mt-2"><span>Total</span><span class="amount">{{ inv.totalAmount | inr }}</span></div>
            </div>
          </div>
        </div>
      </div>

      <div class="card mb-3">
        <div class="card-body pb-0"><h2 class="h6 fw-bold mb-3">Payments</h2></div>
        @if (inv.payments.length === 0) {
          <div class="empty-state py-4">
            <p class="mb-0">{{ inv.status === 'DRAFT' ? 'Send the invoice to start receiving payments.' : 'No payments recorded yet.' }}</p>
          </div>
        } @else {
          <div class="table-responsive">
            <table class="table mb-0">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Mode</th>
                  <th>Reference</th>
                  <th class="text-end">Amount</th>
                  <th class="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (p of inv.payments; track p.id) {
                  <tr>
                    <td>{{ p.paymentDate | date: 'dd MMM yyyy' }}</td>
                    <td>{{ modeLabel(p.mode) }}</td>
                    <td class="text-secondary">{{ p.reference || '—' }}</td>
                    <td class="text-end amount fw-semibold">{{ p.amount | inr }}</td>
                    <td class="text-end">
                      <button class="btn btn-sm btn-outline-danger" (click)="removePayment(p)" aria-label="Delete payment">
                        <i class="bi bi-trash"></i>
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </div>

      @if (canCancel() || inv.status === 'DRAFT') {
        <div class="d-flex gap-2 justify-content-end">
          @if (inv.status === 'DRAFT') {
            <button class="btn btn-outline-danger" (click)="deleteDraft()" [disabled]="busy()">
              <i class="bi bi-trash me-1"></i> Delete draft
            </button>
          }
          @if (canCancel()) {
            <button class="btn btn-outline-danger" (click)="cancel()" [disabled]="busy()">
              <i class="bi bi-x-octagon me-1"></i> Cancel invoice
            </button>
          }
        </div>
      }

      @if (paymentOpen()) {
        <div class="modal-backdrop fade show"></div>
        <div class="modal d-block" tabindex="-1" role="dialog" aria-modal="true">
          <div class="modal-dialog modal-dialog-centered">
            <form class="modal-content border-0 shadow" [formGroup]="paymentForm" (ngSubmit)="savePayment()" novalidate>
              <div class="modal-header">
                <h5 class="modal-title">Record payment</h5>
                <button type="button" class="btn-close" aria-label="Close" (click)="paymentOpen.set(false)"></button>
              </div>
              <div class="modal-body">
                @if (paymentError()) {
                  <div class="alert alert-danger py-2">{{ paymentError() }}</div>
                }
                <div class="alert alert-light border py-2">
                  Balance due: <strong class="amount">{{ inv.balanceAmount | inr }}</strong>
                </div>
                <div class="row g-3">
                  <div class="col-6">
                    <label class="form-label" for="pay-amount">Amount (₹) *</label>
                    <input id="pay-amount" type="number" step="0.01" min="0.01" class="form-control" formControlName="amount"
                      [class.is-invalid]="payInvalid('amount')" />
                    <div class="invalid-feedback">Enter an amount between 0.01 and the balance.</div>
                  </div>
                  <div class="col-6">
                    <label class="form-label" for="pay-date">Date *</label>
                    <input id="pay-date" type="date" class="form-control" formControlName="paymentDate" [max]="today"
                      [class.is-invalid]="payInvalid('paymentDate')" />
                    <div class="invalid-feedback">Required.</div>
                  </div>
                  <div class="col-6">
                    <label class="form-label" for="pay-mode">Mode *</label>
                    <select id="pay-mode" class="form-select" formControlName="mode">
                      @for (m of modes; track m.value) {
                        <option [value]="m.value">{{ m.label }}</option>
                      }
                    </select>
                  </div>
                  <div class="col-6">
                    <label class="form-label" for="pay-ref">Reference</label>
                    <input id="pay-ref" class="form-control" formControlName="reference" placeholder="UPI txn id, cheque no." />
                  </div>
                  <div class="col-12">
                    <label class="form-label" for="pay-notes">Notes</label>
                    <input id="pay-notes" class="form-control" formControlName="notes" />
                  </div>
                </div>
                <button type="button" class="btn btn-link btn-sm px-0 mt-2" (click)="payFullBalance()">Fill the full balance</button>
              </div>
              <div class="modal-footer">
                <button type="button" class="btn btn-light" (click)="paymentOpen.set(false)">Cancel</button>
                <button type="submit" class="btn btn-success" [disabled]="paymentSaving()">
                  @if (paymentSaving()) {
                    <span class="spinner-border spinner-border-sm me-2"></span>
                  }
                  Save payment
                </button>
              </div>
            </form>
          </div>
        </div>
      }
    }
  `,
})
export class InvoiceDetailComponent {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(InvoiceService);
  private readonly paymentApi = inject(PaymentService);
  private readonly notify = inject(NotificationService);
  private readonly confirm = inject(ConfirmService);

  private readonly id = Number(this.route.snapshot.paramMap.get('id'));

  protected readonly modes = PAYMENT_MODES;
  protected readonly modeLabel = paymentModeLabel;
  protected readonly today = todayIso();

  protected readonly invoice = signal<Invoice | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly busy = signal(false);

  protected readonly canPay = computed(() => {
    const status = this.invoice()?.status;
    return status === 'UNPAID' || status === 'PARTIALLY_PAID' || status === 'OVERDUE';
  });
  protected readonly canCancel = computed(() => {
    const inv = this.invoice();
    return !!inv && (inv.status === 'DRAFT' || inv.status === 'UNPAID' || inv.status === 'OVERDUE') && inv.paidAmount === 0;
  });

  protected readonly paymentOpen = signal(false);
  protected readonly paymentSaving = signal(false);
  protected readonly paymentError = signal('');
  protected readonly paymentForm = this.fb.nonNullable.group({
    amount: [0, [Validators.required, Validators.min(0.01)]],
    paymentDate: [todayIso(), Validators.required],
    mode: ['UPI' as Payment['mode'], Validators.required],
    reference: [''],
    notes: [''],
  });

  constructor() {
    this.load();
  }

  private load(): void {
    this.api.get(this.id).subscribe({
      next: (invoice) => {
        this.invoice.set(invoice);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loadError.set(errorMessage(err, 'Could not load the invoice.'));
        this.loading.set(false);
      },
    });
  }

  // ---------------------------------------------------------------- actions

  protected downloadPdf(): void {
    const inv = this.invoice();
    if (!inv) {
      return;
    }
    this.busy.set(true);
    this.api.downloadPdf(inv.id).subscribe({
      next: (blob) => {
        saveBlob(blob, `${inv.invoiceNumber}.pdf`);
        this.busy.set(false);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.notify.error(errorMessage(err, 'Could not download the PDF.'));
      },
    });
  }

  protected async send(): Promise<void> {
    const inv = this.invoice();
    if (!inv) {
      return;
    }
    const ok = await this.confirm.ask({
      title: 'Send this invoice?',
      message: 'Once sent, the invoice can no longer be edited. You can then record payments against it.',
      confirmText: 'Send invoice',
      danger: false,
    });
    if (!ok) {
      return;
    }
    this.runAction(this.api.send(inv.id), 'Invoice sent');
  }

  protected async cancel(): Promise<void> {
    const inv = this.invoice();
    if (!inv) {
      return;
    }
    const ok = await this.confirm.ask({
      title: 'Cancel this invoice?',
      message: 'A cancelled invoice stays in your records but is no longer counted as billed.',
      confirmText: 'Cancel invoice',
    });
    if (ok) {
      this.runAction(this.api.cancel(inv.id), 'Invoice cancelled');
    }
  }

  protected async deleteDraft(): Promise<void> {
    const inv = this.invoice();
    if (!inv) {
      return;
    }
    const ok = await this.confirm.ask({
      title: 'Delete this draft?',
      message: `${inv.invoiceNumber} will be permanently deleted.`,
      confirmText: 'Delete',
    });
    if (!ok) {
      return;
    }
    this.busy.set(true);
    this.api.delete(inv.id).subscribe({
      next: () => {
        this.notify.success('Draft deleted');
        void this.router.navigate(['/invoices']);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.notify.error(errorMessage(err));
      },
    });
  }

  private runAction(call: ReturnType<InvoiceService['send']>, successMessage: string): void {
    this.busy.set(true);
    call.subscribe({
      next: (invoice) => {
        this.invoice.set(invoice);
        this.busy.set(false);
        this.notify.success(successMessage);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.notify.error(errorMessage(err));
      },
    });
  }

  // --------------------------------------------------------------- payments

  protected payInvalid(name: 'amount' | 'paymentDate'): boolean {
    return isInvalid(this.paymentForm.controls[name]);
  }

  protected openPayment(): void {
    const inv = this.invoice();
    if (!inv) {
      return;
    }
    this.paymentError.set('');
    this.paymentForm.reset({
      amount: inv.balanceAmount,
      paymentDate: todayIso(),
      mode: 'UPI',
      reference: '',
      notes: '',
    });
    this.paymentOpen.set(true);
  }

  protected payFullBalance(): void {
    const inv = this.invoice();
    if (inv) {
      this.paymentForm.controls.amount.setValue(inv.balanceAmount);
    }
  }

  protected savePayment(): void {
    const inv = this.invoice();
    if (!inv) {
      return;
    }
    if (this.paymentForm.invalid) {
      this.paymentForm.markAllAsTouched();
      return;
    }
    const value = this.paymentForm.getRawValue();
    if (value.amount > inv.balanceAmount) {
      this.paymentError.set('The amount is more than the balance due.');
      return;
    }
    this.paymentSaving.set(true);
    this.paymentError.set('');
    this.api.addPayment(inv.id, { ...value, amount: Number(value.amount) }).subscribe({
      next: (updated) => {
        this.invoice.set(updated);
        this.paymentSaving.set(false);
        this.paymentOpen.set(false);
        this.notify.success(updated.status === 'PAID' ? 'Payment recorded. Invoice fully paid!' : 'Payment recorded');
      },
      error: (err: unknown) => {
        this.paymentSaving.set(false);
        this.paymentError.set(errorMessage(err));
      },
    });
  }

  protected async removePayment(payment: Payment): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Delete this payment?',
      message: 'The invoice status will be recalculated.',
      confirmText: 'Delete',
    });
    if (!ok) {
      return;
    }
    this.paymentApi.delete(payment.id).subscribe({
      next: () => {
        this.notify.success('Payment deleted');
        this.load();
      },
      error: (err: unknown) => this.notify.error(errorMessage(err)),
    });
  }
}
