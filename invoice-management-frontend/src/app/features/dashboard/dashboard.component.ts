import { DatePipe } from '@angular/common';
import { Component, ElementRef, OnDestroy, effect, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Chart, registerables } from 'chart.js';
import { DashboardService } from '../../core/api/dashboard.service';
import { INVOICE_STATUSES, STATUS_LABELS } from '../../core/constants';
import { DashboardSummary } from '../../core/models';
import { errorMessage } from '../../core/utils';
import { InrPipe } from '../../shared/money.pipe';
import { StatusBadgeComponent } from '../../shared/status-badge.component';

Chart.register(...registerables);

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, DatePipe, InrPipe, StatusBadgeComponent],
  template: `
    <div class="page-header">
      <div>
        <h1>Dashboard</h1>
        <p>How your business is doing</p>
      </div>
      <a routerLink="/invoices/new" class="btn btn-primary"><i class="bi bi-plus-lg me-1"></i> New invoice</a>
    </div>

    @if (error()) {
      <div class="alert alert-danger d-flex justify-content-between align-items-center">
        <span>{{ error() }}</span>
        <button class="btn btn-sm btn-outline-danger" (click)="load()">Retry</button>
      </div>
    } @else if (loading()) {
      <div class="text-center py-5"><div class="spinner-border text-primary"></div></div>
    } @else if (data(); as d) {
      <div class="row g-3 mb-4">
        <div class="col-12 col-sm-6 col-xl-3">
          <div class="card stat-card">
            <div class="stat-icon" style="background:#efecff;color:#4635b1"><i class="bi bi-receipt"></i></div>
            <div>
              <div class="stat-label">Total billed</div>
              <div class="stat-value amount">{{ d.totalBilled | inr }}</div>
            </div>
          </div>
        </div>
        <div class="col-12 col-sm-6 col-xl-3">
          <div class="card stat-card">
            <div class="stat-icon" style="background:#e3f6ea;color:#1c8a4a"><i class="bi bi-cash-stack"></i></div>
            <div>
              <div class="stat-label">Received</div>
              <div class="stat-value amount">{{ d.totalReceived | inr }}</div>
            </div>
          </div>
        </div>
        <div class="col-12 col-sm-6 col-xl-3">
          <div class="card stat-card">
            <div class="stat-icon" style="background:#fff3d6;color:#b77900"><i class="bi bi-hourglass-split"></i></div>
            <div>
              <div class="stat-label">Pending</div>
              <div class="stat-value amount">{{ d.totalPending | inr }}</div>
            </div>
          </div>
        </div>
        <div class="col-12 col-sm-6 col-xl-3">
          <div class="card stat-card">
            <div class="stat-icon" style="background:#fde4e4;color:#c62828"><i class="bi bi-exclamation-octagon"></i></div>
            <div>
              <div class="stat-label">Overdue</div>
              <div class="stat-value amount">{{ d.totalOverdue | inr }}</div>
            </div>
          </div>
        </div>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-12 col-xl-8">
          <div class="card h-100">
            <div class="card-body">
              <h2 class="h6 fw-bold mb-3">Billed vs received (last 6 months)</h2>
              <div class="chart-box"><canvas #chartCanvas></canvas></div>
            </div>
          </div>
        </div>
        <div class="col-12 col-xl-4">
          <div class="card h-100">
            <div class="card-body">
              <h2 class="h6 fw-bold mb-3">Invoices by status</h2>
              <ul class="list-unstyled mb-0">
                @for (status of statuses; track status) {
                  <li class="d-flex justify-content-between align-items-center py-2 border-bottom">
                    <app-status-badge [status]="status" />
                    <a class="link-plain" [routerLink]="['/invoices']" [queryParams]="{ status: status }">
                      {{ d.invoiceCounts[status] ?? 0 }}
                    </a>
                  </li>
                }
              </ul>
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-body pb-0">
          <div class="d-flex justify-content-between align-items-center">
            <h2 class="h6 fw-bold mb-0">Recent invoices</h2>
            <a routerLink="/invoices" class="link-plain small">View all</a>
          </div>
        </div>
        @if (d.recentInvoices.length === 0) {
          <div class="empty-state">
            <i class="bi bi-file-earmark-plus"></i>
            <p class="mt-2 mb-0">No invoices yet. Create your first one!</p>
          </div>
        } @else {
          <div class="table-responsive">
            <table class="table table-hover mb-0">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Customer</th>
                  <th>Due</th>
                  <th class="text-end">Total</th>
                  <th class="text-end">Balance</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                @for (inv of d.recentInvoices; track inv.id) {
                  <tr class="clickable" [routerLink]="['/invoices', inv.id]">
                    <td class="fw-semibold">{{ inv.invoiceNumber }}</td>
                    <td>{{ inv.customerName }}</td>
                    <td>{{ inv.dueDate | date: 'dd MMM yyyy' }}</td>
                    <td class="text-end amount">{{ inv.totalAmount | inr }}</td>
                    <td class="text-end amount">{{ inv.balanceAmount | inr }}</td>
                    <td><app-status-badge [status]="inv.status" /></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </div>
    }
  `,
})
export class DashboardComponent implements OnDestroy {
  private readonly api = inject(DashboardService);

  protected readonly statuses = INVOICE_STATUSES;
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly data = signal<DashboardSummary | null>(null);

  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('chartCanvas');
  private chart?: Chart;

  constructor() {
    this.load();
    // (re)draw the chart whenever the data or the <canvas> becomes available
    effect(() => {
      const canvas = this.canvas();
      const summary = this.data();
      if (canvas && summary) {
        this.drawChart(canvas.nativeElement, summary);
      }
    });
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set('');
    this.api.summary().subscribe({
      next: (summary) => {
        this.data.set(summary);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(errorMessage(err, 'Could not load the dashboard.'));
        this.loading.set(false);
      },
    });
  }

  ngOnDestroy(): void {
    this.chart?.destroy();
  }

  private drawChart(canvas: HTMLCanvasElement, summary: DashboardSummary): void {
    this.chart?.destroy();
    this.chart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: summary.monthly.map((m) => m.label),
        datasets: [
          { label: 'Billed', data: summary.monthly.map((m) => m.billed), backgroundColor: '#4635b1', borderRadius: 6 },
          { label: 'Received', data: summary.monthly.map((m) => m.received), backgroundColor: '#a8e890', borderRadius: 6 },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom' },
          tooltip: {
            callbacks: {
              label: (ctx) =>
                `${ctx.dataset.label}: ₹${Number(ctx.parsed.y).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
            },
          },
        },
        scales: {
          y: {
            beginAtZero: true,
            ticks: { callback: (value) => '₹' + Number(value).toLocaleString('en-IN') },
          },
          x: { grid: { display: false } },
        },
      },
    });
  }

  /** Exposed so the template can show readable names if needed. */
  protected readonly labels = STATUS_LABELS;
}
