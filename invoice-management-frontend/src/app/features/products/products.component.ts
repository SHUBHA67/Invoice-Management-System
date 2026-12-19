import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { ProductService } from '../../core/api/product.service';
import { Product } from '../../core/models';
import { NotificationService } from '../../core/notification.service';
import { errorMessage, isInvalid } from '../../core/utils';
import { ConfirmService } from '../../shared/confirm.service';
import { InrPipe } from '../../shared/money.pipe';
import { PaginationComponent } from '../../shared/pagination.component';

const PAGE_SIZE = 10;

@Component({
  selector: 'app-products',
  imports: [ReactiveFormsModule, PaginationComponent, InrPipe],
  template: `
    <div class="page-header">
      <div>
        <h1>Products</h1>
        <p>Items and services you sell, with their GST rate</p>
      </div>
      <button class="btn btn-primary" (click)="openForm()"><i class="bi bi-plus-lg me-1"></i> Add product</button>
    </div>

    <div class="card">
      <div class="card-body">
        <div class="input-group" style="max-width: 380px">
          <span class="input-group-text bg-white"><i class="bi bi-search"></i></span>
          <input class="form-control" placeholder="Search by name" [formControl]="searchControl" />
        </div>
      </div>

      @if (loading()) {
        <div class="text-center py-5"><div class="spinner-border text-primary"></div></div>
      } @else if (products().length === 0) {
        <div class="empty-state">
          <i class="bi bi-box-seam"></i>
          <p class="mt-2 mb-0">{{ searchControl.value ? 'No products match your search.' : 'No products yet. Add your first one!' }}</p>
        </div>
      } @else {
        <div class="table-responsive">
          <table class="table table-hover mb-0">
            <thead>
              <tr>
                <th>Name</th>
                <th>Description</th>
                <th class="text-end">Unit price</th>
                <th class="text-end">GST</th>
                <th class="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              @for (p of products(); track p.id) {
                <tr>
                  <td class="fw-semibold">{{ p.name }}</td>
                  <td class="text-secondary">{{ p.description || '—' }}</td>
                  <td class="text-end amount">{{ p.unitPrice | inr }}</td>
                  <td class="text-end">{{ p.taxRate }}%</td>
                  <td class="text-end text-nowrap">
                    <button class="btn btn-sm btn-outline-primary me-1" (click)="openForm(p)" aria-label="Edit">
                      <i class="bi bi-pencil"></i>
                    </button>
                    <button class="btn btn-sm btn-outline-danger" (click)="remove(p)" aria-label="Delete">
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
        <div class="modal-dialog modal-dialog-centered">
          <form class="modal-content border-0 shadow" [formGroup]="form" (ngSubmit)="save()" novalidate>
            <div class="modal-header">
              <h5 class="modal-title">{{ editing() ? 'Edit product' : 'Add product' }}</h5>
              <button type="button" class="btn-close" aria-label="Close" (click)="closeForm()"></button>
            </div>
            <div class="modal-body">
              @if (formError()) {
                <div class="alert alert-danger py-2">{{ formError() }}</div>
              }
              @if (editing()) {
                <div class="alert alert-info py-2 small">
                  Changing the price or GST only affects <strong>new</strong> invoices. Existing invoices keep their original values.
                </div>
              }
              <div class="mb-3">
                <label class="form-label" for="p-name">Name *</label>
                <input id="p-name" class="form-control" formControlName="name" [class.is-invalid]="invalid('name')" />
                <div class="invalid-feedback">Product name is required.</div>
              </div>
              <div class="mb-3">
                <label class="form-label" for="p-desc">Description</label>
                <input id="p-desc" class="form-control" formControlName="description" />
              </div>
              <div class="row g-3">
                <div class="col-7">
                  <label class="form-label" for="p-price">Unit price (₹) *</label>
                  <input id="p-price" type="number" step="0.01" min="0.01" class="form-control" formControlName="unitPrice"
                    [class.is-invalid]="invalid('unitPrice')" />
                  <div class="invalid-feedback">Enter a price greater than 0.</div>
                </div>
                <div class="col-5">
                  <label class="form-label" for="p-tax">GST % *</label>
                  <select id="p-tax" class="form-select" formControlName="taxRate">
                    @for (rate of taxRates; track rate) {
                      <option [ngValue]="rate">{{ rate }}%</option>
                    }
                  </select>
                </div>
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
export class ProductsComponent {
  private readonly api = inject(ProductService);
  private readonly fb = inject(FormBuilder);
  private readonly notify = inject(NotificationService);
  private readonly confirm = inject(ConfirmService);

  protected readonly pageSize = PAGE_SIZE;
  /** Standard Indian GST slabs. */
  protected readonly taxRates = [0, 0.25, 3, 5, 12, 18, 28];

  protected readonly products = signal<Product[]>([]);
  protected readonly loading = signal(true);
  protected readonly page = signal(0);
  protected readonly totalElements = signal(0);
  protected readonly totalPages = signal(0);

  protected readonly formOpen = signal(false);
  protected readonly editing = signal<Product | null>(null);
  protected readonly saving = signal(false);
  protected readonly formError = signal('');

  protected readonly searchControl = this.fb.nonNullable.control('');
  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(120)]],
    description: [''],
    unitPrice: [0, [Validators.required, Validators.min(0.01)]],
    taxRate: [18, Validators.required],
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

  protected invalid(name: 'name' | 'unitPrice'): boolean {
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
        this.products.set(result.content);
        this.totalElements.set(result.totalElements);
        this.totalPages.set(result.totalPages);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.notify.error(errorMessage(err, 'Could not load products.'));
      },
    });
  }

  protected openForm(product?: Product): void {
    this.editing.set(product ?? null);
    this.formError.set('');
    this.form.reset({
      name: product?.name ?? '',
      description: product?.description ?? '',
      unitPrice: product?.unitPrice ?? 0,
      taxRate: product?.taxRate ?? 18,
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
    const request = this.form.getRawValue();
    const current = this.editing();

    this.saving.set(true);
    this.formError.set('');
    const call = current ? this.api.update(current.id, request) : this.api.create(request);
    call.subscribe({
      next: () => {
        this.saving.set(false);
        this.formOpen.set(false);
        this.notify.success(current ? 'Product updated' : 'Product added');
        this.load();
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.formError.set(errorMessage(err));
      },
    });
  }

  protected async remove(product: Product): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Remove product?',
      message: `"${product.name}" will no longer be available for new invoices. Existing invoices are not affected.`,
      confirmText: 'Remove',
    });
    if (!ok) {
      return;
    }
    this.api.delete(product.id).subscribe({
      next: () => {
        this.notify.success('Product removed');
        if (this.products().length === 1 && this.page() > 0) {
          this.page.update((p) => p - 1);
        }
        this.load();
      },
      error: (err: unknown) => this.notify.error(errorMessage(err)),
    });
  }
}
