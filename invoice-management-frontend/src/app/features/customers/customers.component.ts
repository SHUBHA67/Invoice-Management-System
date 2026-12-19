import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CustomerService } from '../../core/api/customer.service';
import { Customer } from '../../core/models';
import { NotificationService } from '../../core/notification.service';
import { errorMessage, isInvalid } from '../../core/utils';
import { ConfirmService } from '../../shared/confirm.service';
import { PaginationComponent } from '../../shared/pagination.component';

const GSTIN_PATTERN = /^$|^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const PAGE_SIZE = 10;

@Component({
  selector: 'app-customers',
  imports: [ReactiveFormsModule, PaginationComponent],
  template: `
    <div class="page-header">
      <div>
        <h1>Customers</h1>
        <p>People and businesses you bill</p>
      </div>
      <button class="btn btn-primary" (click)="openForm()"><i class="bi bi-plus-lg me-1"></i> Add customer</button>
    </div>

    <div class="card">
      <div class="card-body">
        <div class="input-group" style="max-width: 380px">
          <span class="input-group-text bg-white"><i class="bi bi-search"></i></span>
          <input class="form-control" placeholder="Search by name or email" [formControl]="searchControl" />
        </div>
      </div>

      @if (loading()) {
        <div class="text-center py-5"><div class="spinner-border text-primary"></div></div>
      } @else if (customers().length === 0) {
        <div class="empty-state">
          <i class="bi bi-people"></i>
          <p class="mt-2 mb-0">{{ searchControl.value ? 'No customers match your search.' : 'No customers yet. Add your first one!' }}</p>
        </div>
      } @else {
        <div class="table-responsive">
          <table class="table table-hover mb-0">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Phone</th>
                <th>GSTIN</th>
                <th class="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              @for (c of customers(); track c.id) {
                <tr>
                  <td class="fw-semibold">{{ c.name }}</td>
                  <td>{{ c.email || '—' }}</td>
                  <td>{{ c.phone || '—' }}</td>
                  <td>{{ c.gstin || '—' }}</td>
                  <td class="text-end text-nowrap">
                    <button class="btn btn-sm btn-outline-primary me-1" (click)="openForm(c)" aria-label="Edit">
                      <i class="bi bi-pencil"></i>
                    </button>
                    <button class="btn btn-sm btn-outline-danger" (click)="remove(c)" aria-label="Delete">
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

    @if (formOpen()) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal d-block" tabindex="-1" role="dialog" aria-modal="true">
        <div class="modal-dialog modal-dialog-centered modal-dialog-scrollable">
          <form class="modal-content border-0 shadow" [formGroup]="form" (ngSubmit)="save()" novalidate>
            <div class="modal-header">
              <h5 class="modal-title">{{ editing() ? 'Edit customer' : 'Add customer' }}</h5>
              <button type="button" class="btn-close" aria-label="Close" (click)="closeForm()"></button>
            </div>
            <div class="modal-body">
              @if (formError()) {
                <div class="alert alert-danger py-2">{{ formError() }}</div>
              }
              <div class="mb-3">
                <label class="form-label" for="c-name">Name *</label>
                <input id="c-name" class="form-control" formControlName="name" [class.is-invalid]="invalid('name')" />
                <div class="invalid-feedback">Customer name is required.</div>
              </div>
              <div class="row g-3 mb-3">
                <div class="col-sm-7">
                  <label class="form-label" for="c-email">Email</label>
                  <input id="c-email" type="email" class="form-control" formControlName="email" [class.is-invalid]="invalid('email')" />
                  <div class="invalid-feedback">Enter a valid email address.</div>
                </div>
                <div class="col-sm-5">
                  <label class="form-label" for="c-phone">Phone</label>
                  <input id="c-phone" class="form-control" formControlName="phone" />
                </div>
              </div>
              <div class="mb-3">
                <label class="form-label" for="c-address">Address</label>
                <textarea id="c-address" rows="2" class="form-control" formControlName="address"></textarea>
              </div>
              <div>
                <label class="form-label" for="c-gstin">GSTIN <span class="text-secondary">(optional)</span></label>
                <input id="c-gstin" class="form-control text-uppercase" maxlength="15" placeholder="27ABCDE1234F1Z5"
                  formControlName="gstin" [class.is-invalid]="invalid('gstin')" />
                <div class="invalid-feedback">Enter a valid 15-character GSTIN.</div>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-light" (click)="closeForm()">Cancel</button>
              <button type="submit" class="btn btn-primary" [disabled]="saving()">
                @if (saving()) {
                  <span class="spinner-border spinner-border-sm me-2"></span>
                }
                Save
              </button>
            </div>
          </form>
        </div>
      </div>
    }
  `,
})
export class CustomersComponent {
  private readonly api = inject(CustomerService);
  private readonly fb = inject(FormBuilder);
  private readonly notify = inject(NotificationService);
  private readonly confirm = inject(ConfirmService);

  protected readonly pageSize = PAGE_SIZE;
  protected readonly customers = signal<Customer[]>([]);
  protected readonly loading = signal(true);
  protected readonly page = signal(0);
  protected readonly totalElements = signal(0);
  protected readonly totalPages = signal(0);

  protected readonly formOpen = signal(false);
  protected readonly editing = signal<Customer | null>(null);
  protected readonly saving = signal(false);
  protected readonly formError = signal('');

  protected readonly searchControl = this.fb.nonNullable.control('');
  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    email: ['', Validators.email],
    phone: [''],
    address: [''],
    gstin: ['', Validators.pattern(GSTIN_PATTERN)],
  });

  constructor() {
    this.load();
    this.searchControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe(() => {
        this.page.set(0);
        this.load();
      });
  }

  protected invalid(name: 'name' | 'email' | 'gstin'): boolean {
    return isInvalid(this.form.controls[name]);
  }

  protected goToPage(page: number): void {
    this.page.set(page);
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.api.list(this.searchControl.value.trim(), this.page(), PAGE_SIZE).subscribe({
      next: (result) => {
        this.customers.set(result.content);
        this.totalElements.set(result.totalElements);
        this.totalPages.set(result.totalPages);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.notify.error(errorMessage(err, 'Could not load customers.'));
      },
    });
  }

  protected openForm(customer?: Customer): void {
    this.editing.set(customer ?? null);
    this.formError.set('');
    this.form.reset({
      name: customer?.name ?? '',
      email: customer?.email ?? '',
      phone: customer?.phone ?? '',
      address: customer?.address ?? '',
      gstin: customer?.gstin ?? '',
    });
    this.formOpen.set(true);
  }

  protected closeForm(): void {
    this.formOpen.set(false);
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const request = { ...value, gstin: value.gstin.trim().toUpperCase() };
    const current = this.editing();

    this.saving.set(true);
    this.formError.set('');
    const call = current ? this.api.update(current.id, request) : this.api.create(request);
    call.subscribe({
      next: () => {
        this.saving.set(false);
        this.formOpen.set(false);
        this.notify.success(current ? 'Customer updated' : 'Customer added');
        this.load();
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.formError.set(errorMessage(err));
      },
    });
  }

  protected async remove(customer: Customer): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Delete customer?',
      message: `"${customer.name}" will be removed. Customers that already have invoices cannot be deleted.`,
      confirmText: 'Delete',
    });
    if (!ok) {
      return;
    }
    this.api.delete(customer.id).subscribe({
      next: () => {
        this.notify.success('Customer deleted');
        // if that was the last row on the page, go back one page
        if (this.customers().length === 1 && this.page() > 0) {
          this.page.update((p) => p - 1);
        }
        this.load();
      },
      error: (err: unknown) => this.notify.error(errorMessage(err)),
    });
  }
}
