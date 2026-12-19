import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PaymentService } from '../../core/api/payment.service';
import { paymentModeLabel } from '../../core/constants';
import { Payment } from '../../core/models';
import { NotificationService } from '../../core/notification.service';
import { errorMessage } from '../../core/utils';
import { ConfirmService } from '../../shared/confirm.service';
import { InrPipe } from '../../shared/money.pipe';
import { PaginationComponent } from '../../shared/pagination.component';

const PAGE_SIZE = 10;

@Component({
  selector: 'app-payments',
  imports: [DatePipe, RouterLink, InrPipe, PaginationComponent],
  template: `
    <div class="page-header">
      <div>
        <h1>Payments</h1>
        <p>Every payment you have recorded. To add one, open an invoice.</p>
      </div>
    </div>

    <div class="card">
      @if (loading()) {
        <div class="text-center py-5"><div class="spinner-border text-primary"></div></div>
      } @else if (payments().length === 0) {
        <div class="empty-state">
          <i class="bi bi-cash-coin"></i>
          <p class="mt-2 mb-0">No payments recorded yet.</p>
        </div>
      } @else {
        <div class="table-responsive">
          <table class="table table-hover mb-0">
            <thead>
              <tr>
                <th>Date</th>
                <th>Invoice</th>
                <th>Customer</th>
                <th>Mode</th>
                <th>Reference</th>
                <th class="text-end">Amount</th>
                <th class="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              @for (p of payments(); track p.id) {
                <tr>
                  <td>{{ p.paymentDate | date: 'dd MMM yyyy' }}</td>
                  <td>
                    <a class="link-plain" [routerLink]="['/invoices', p.invoiceId]">{{ p.invoiceNumber }}</a>
                  </td>
                  <td>{{ p.customerName }}</td>
                  <td>{{ modeLabel(p.mode) }}</td>
                  <td class="text-secondary">{{ p.reference || '—' }}</td>
                  <td class="text-end amount fw-semibold">{{ p.amount | inr }}</td>
                  <td class="text-end">
                    <button class="btn btn-sm btn-outline-danger" (click)="remove(p)" aria-label="Delete payment">
                      <i class="bi bi-trash"></i>
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pagination [page]="page()" [size]="pageSize" [totalElements]="totalElements()" [totalPages]="totalPages()"
          (pageChange)="goToPage($event)" />
      }
    </div>
  `,
})
export class PaymentsComponent {
  private readonly api = inject(PaymentService);
  private readonly notify = inject(NotificationService);
  private readonly confirm = inject(ConfirmService);

  protected readonly pageSize = PAGE_SIZE;
  protected readonly modeLabel = paymentModeLabel;

  protected readonly payments = signal<Payment[]>([]);
  protected readonly loading = signal(true);
  protected readonly page = signal(0);
  protected readonly totalElements = signal(0);
  protected readonly totalPages = signal(0);

  constructor() {
    this.load();
  }

  protected goToPage(page: number): void {
    this.page.set(page);
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.api.list(this.page(), PAGE_SIZE).subscribe({
      next: (result) => {
        this.payments.set(result.content);
        this.totalElements.set(result.totalElements);
        this.totalPages.set(result.totalPages);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.notify.error(errorMessage(err, 'Could not load payments.'));
      },
    });
  }

  protected async remove(payment: Payment): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Delete this payment?',
      message: `The ${payment.mode.toLowerCase().replace('_', ' ')} payment on ${payment.invoiceNumber} will be removed and the invoice status recalculated.`,
      confirmText: 'Delete',
    });
    if (!ok) {
      return;
    }
    this.api.delete(payment.id).subscribe({
      next: () => {
        this.notify.success('Payment deleted');
        if (this.payments().length === 1 && this.page() > 0) {
          this.page.update((p) => p - 1);
        }
        this.load();
      },
      error: (err: unknown) => this.notify.error(errorMessage(err)),
    });
  }
}
