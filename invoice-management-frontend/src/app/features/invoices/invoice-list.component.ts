import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { InvoiceService } from '../../core/api/invoice.service';
import { INVOICE_STATUSES, STATUS_LABELS } from '../../core/constants';
import { InvoiceStatus, InvoiceSummary } from '../../core/models';
import { NotificationService } from '../../core/notification.service';
import { errorMessage } from '../../core/utils';
import { InrPipe } from '../../shared/money.pipe';
import { PaginationComponent } from '../../shared/pagination.component';
import { StatusBadgeComponent } from '../../shared/status-badge.component';

const PAGE_SIZE = 10;

@Component({
  selector: 'app-invoice-list',
  imports: [ReactiveFormsModule, RouterLink, DatePipe, InrPipe, PaginationComponent, StatusBadgeComponent],
  template: `
    <div class="page-header">
      <div>
        <h1>Invoices</h1>
        <p>Create, send and track your invoices</p>
      </div>
      <a routerLink="/invoices/new" class="btn btn-primary"><i class="bi bi-plus-lg me-1"></i> New invoice</a>
    </div>

    <div class="card">
      <div class="card-body">
        <div class="row g-2">
          <div class="col-12 col-md-5 col-lg-4">
            <div class="input-group">
              <span class="input-group-text bg-white"><i class="bi bi-search"></i></span>
              <input class="form-control" placeholder="Search invoice no. or customer" [formControl]="searchControl" />
            </div>
          </div>
          <div class="col-12 col-md-4 col-lg-3">
            <select class="form-select" [formControl]="statusControl" aria-label="Filter by status">
              <option value="">All statuses</option>
              @for (s of statuses; track s) {
                <option [value]="s">{{ labels[s] }}</option>
              }
            </select>
          </div>
        </div>
      </div>

      @if (loading()) {
        <div class="text-center py-5"><div class="spinner-border text-primary"></div></div>
      } @else if (invoices().length === 0) {
        <div class="empty-state">
          <i class="bi bi-file-earmark-text"></i>
          <p class="mt-2 mb-0">
            {{ searchControl.value || statusControl.value ? 'No invoices match your filters.' : 'No invoices yet. Create your first one!' }}
          </p>
        </div>
      } @else {
        <div class="table-responsive">
          <table class="table table-hover mb-0">
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Customer</th>
                <th>Issued</th>
                <th>Due</th>
                <th class="text-end">Total</th>
                <th class="text-end">Balance</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              @for (inv of invoices(); track inv.id) {
                <tr class="clickable" [routerLink]="['/invoices', inv.id]">
                  <td class="fw-semibold">{{ inv.invoiceNumber }}</td>
                  <td>{{ inv.customerName }}</td>
                  <td>{{ inv.issueDate | date: 'dd MMM yyyy' }}</td>
                  <td>{{ inv.dueDate | date: 'dd MMM yyyy' }}</td>
                  <td class="text-end amount">{{ inv.totalAmount | inr }}</td>
                  <td class="text-end amount">{{ inv.balanceAmount | inr }}</td>
                  <td><app-status-badge [status]="inv.status" /></td>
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
export class InvoiceListComponent {
  private readonly api = inject(InvoiceService);
  private readonly fb = inject(FormBuilder);
  private readonly notify = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);

  protected readonly pageSize = PAGE_SIZE;
  protected readonly statuses = INVOICE_STATUSES;
  protected readonly labels = STATUS_LABELS;

  protected readonly invoices = signal<InvoiceSummary[]>([]);
  protected readonly loading = signal(true);
  protected readonly page = signal(0);
  protected readonly totalElements = signal(0);
  protected readonly totalPages = signal(0);

  protected readonly searchControl = this.fb.nonNullable.control('');
  protected readonly statusControl = this.fb.nonNullable.control<InvoiceStatus | ''>('');

  constructor() {
    // the dashboard links here with ?status=OVERDUE etc.
    const initial = this.route.snapshot.queryParamMap.get('status');
    if (initial && (INVOICE_STATUSES as string[]).includes(initial)) {
      this.statusControl.setValue(initial as InvoiceStatus);
    }

    this.load();

    this.searchControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe(() => this.resetAndLoad());
    this.statusControl.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.resetAndLoad());
  }

  protected goToPage(page: number): void {
    this.page.set(page);
    this.load();
  }

  private resetAndLoad(): void {
    this.page.set(0);
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.api.list(this.statusControl.value, this.searchControl.value.trim(), this.page(), PAGE_SIZE).subscribe({
      next: (result) => {
        this.invoices.set(result.content);
        this.totalElements.set(result.totalElements);
        this.totalPages.set(result.totalPages);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.notify.error(errorMessage(err, 'Could not load invoices.'));
      },
    });
  }
}
