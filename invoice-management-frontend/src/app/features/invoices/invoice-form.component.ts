import { Component, inject, signal } from '@angular/core';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { CustomerService } from '../../core/api/customer.service';
import { InvoiceService } from '../../core/api/invoice.service';
import { ProductService } from '../../core/api/product.service';
import { Customer, Invoice, InvoiceRequest, Product } from '../../core/models';
import { NotificationService } from '../../core/notification.service';
import { addDaysIso, errorMessage, isInvalid, round2, todayIso } from '../../core/utils';
import { InrPipe } from '../../shared/money.pipe';

interface LineView {
  product: Product | undefined;
  subtotal: number;
  tax: number;
  total: number;
}

/** Create a new invoice, or edit an existing DRAFT (route /invoices/:id/edit). */
@Component({
  selector: 'app-invoice-form',
  imports: [ReactiveFormsModule, RouterLink, InrPipe],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ editId ? 'Edit invoice' : 'New invoice' }}</h1>
        <p>Prices and GST come from your products. The server calculates the final totals.</p>
      </div>
      <a routerLink="/invoices" class="btn btn-light"><i class="bi bi-arrow-left me-1"></i> Back</a>
    </div>

    @if (loading()) {
      <div class="text-center py-5"><div class="spinner-border text-primary"></div></div>
    } @else if (loadError()) {
      <div class="alert alert-danger">{{ loadError() }}</div>
    } @else {
      <form [formGroup]="form" (ngSubmit)="save()" novalidate>
        @if (formError()) {
          <div class="alert alert-danger">{{ formError() }}</div>
        }

        <div class="card mb-3">
          <div class="card-body">
            <h2 class="h6 fw-bold mb-3">Invoice details</h2>
            <div class="row g-3">
              <div class="col-12 col-md-6">
                <label class="form-label" for="customer">Customer *</label>
                <select id="customer" class="form-select" formControlName="customerId" [class.is-invalid]="invalid('customerId')">
                  <option [ngValue]="null" disabled>Select a customer…</option>
                  @for (c of customers(); track c.id) {
                    <option [ngValue]="c.id">{{ c.name }}</option>
                  }
                </select>
                <div class="invalid-feedback">Please choose a customer.</div>
                @if (customers().length === 0) {
                  <div class="form-text">No customers yet. <a routerLink="/customers">Add one first</a>.</div>
                }
              </div>
              <div class="col-6 col-md-3">
                <label class="form-label" for="issueDate">Issue date *</label>
                <input id="issueDate" type="date" class="form-control" formControlName="issueDate" [class.is-invalid]="invalid('issueDate')" />
                <div class="invalid-feedback">Required.</div>
              </div>
              <div class="col-6 col-md-3">
                <label class="form-label" for="dueDate">Due date *</label>
                <input id="dueDate" type="date" class="form-control" formControlName="dueDate"
                  [class.is-invalid]="invalid('dueDate') || dateOrderInvalid()" />
                <div class="invalid-feedback">{{ dateOrderInvalid() ? 'Due date is before the issue date.' : 'Required.' }}</div>
              </div>
            </div>
          </div>
        </div>

        <div class="card mb-3">
          <div class="card-body pb-2">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <h2 class="h6 fw-bold mb-0">Items</h2>
              <button type="button" class="btn btn-sm btn-outline-primary" (click)="addItem()">
                <i class="bi bi-plus-lg me-1"></i> Add item
              </button>
            </div>
            @if (products().length === 0) {
              <div class="alert alert-warning py-2">No products yet. <a routerLink="/products">Add a product first</a>.</div>
            }
          </div>

          <div class="table-responsive">
            <table class="table items-table mb-0">
              <thead>
                <tr>
                  <th style="min-width: 220px">Product</th>
                  <th style="width: 110px">Qty</th>
                  <th class="text-end">Unit price</th>
                  <th class="text-end">GST</th>
                  <th class="text-end">Amount</th>
                  <th style="width: 48px"></th>
                </tr>
              </thead>
              <tbody formArrayName="items">
                @for (row of items.controls; track row; let i = $index) {
                  <tr [formGroupName]="i">
                    <td>
                      <select class="form-select" formControlName="productId" [class.is-invalid]="rowInvalid(i, 'productId')"
                        [attr.aria-label]="'Product for item ' + (i + 1)">
                        <option [ngValue]="null" disabled>Select a product…</option>
                        @for (p of products(); track p.id) {
                          <option [ngValue]="p.id">{{ p.name }}</option>
                        }
                      </select>
                    </td>
                    <td>
                      <input type="number" min="1" step="1" class="form-control" formControlName="quantity"
                        [class.is-invalid]="rowInvalid(i, 'quantity')" [attr.aria-label]="'Quantity for item ' + (i + 1)" />
                    </td>
                    <td class="text-end amount">{{ line(i).product ? (line(i).product!.unitPrice | inr) : '—' }}</td>
                    <td class="text-end">{{ line(i).product ? line(i).product!.taxRate + '%' : '—' }}</td>
                    <td class="text-end amount fw-semibold">{{ line(i).total | inr }}</td>
                    <td class="text-end">
                      <button type="button" class="btn btn-sm btn-outline-danger" [disabled]="items.length === 1"
                        (click)="removeItem(i)" aria-label="Remove item">
                        <i class="bi bi-x-lg"></i>
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>

        <div class="row g-3 mb-4">
          <div class="col-12 col-lg-7">
            <label class="form-label" for="notes">Notes <span class="text-secondary">(printed on the invoice)</span></label>
            <textarea id="notes" rows="4" class="form-control" formControlName="notes" maxlength="500"
              placeholder="Payment terms, bank details, thank-you note…"></textarea>
          </div>
          <div class="col-12 col-lg-5">
            <div class="card">
              <div class="card-body">
                <div class="d-flex justify-content-between mb-2"><span class="text-secondary">Subtotal</span><span class="amount">{{ totals().subtotal | inr }}</span></div>
                <div class="d-flex justify-content-between mb-2"><span class="text-secondary">GST</span><span class="amount">{{ totals().tax | inr }}</span></div>
                <hr class="my-2" />
                <div class="d-flex justify-content-between fs-5 fw-bold"><span>Total</span><span class="amount">{{ totals().total | inr }}</span></div>
              </div>
            </div>
          </div>
        </div>

        <div class="d-flex gap-2 justify-content-end">
          <a routerLink="/invoices" class="btn btn-light">Cancel</a>
          <button type="submit" class="btn btn-primary" [disabled]="saving()">
            @if (saving()) {
              <span class="spinner-border spinner-border-sm me-2"></span>
            }
            {{ editId ? 'Save changes' : 'Save as draft' }}
          </button>
        </div>
      </form>
    }
  `,
})
export class InvoiceFormComponent {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly notify = inject(NotificationService);
  private readonly invoiceApi = inject(InvoiceService);
  private readonly customerApi = inject(CustomerService);
  private readonly productApi = inject(ProductService);

  /** Set when the route is /invoices/:id/edit. */
  protected readonly editId: number | null = Number(this.route.snapshot.paramMap.get('id')) || null;

  protected readonly customers = signal<Customer[]>([]);
  protected readonly products = signal<Product[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly saving = signal(false);
  protected readonly formError = signal('');

  protected readonly form = this.fb.group({
    customerId: this.fb.control<number | null>(null, Validators.required),
    issueDate: this.fb.nonNullable.control(todayIso(), Validators.required),
    dueDate: this.fb.nonNullable.control(addDaysIso(15), Validators.required),
    notes: this.fb.nonNullable.control(''),
    items: this.fb.array([this.newItem()]),
  });

  constructor() {
    const calls = {
      customers: this.customerApi.all(),
      products: this.productApi.all(),
    };
    forkJoin(calls).subscribe({
      next: ({ customers, products }) => {
        this.customers.set(customers);
        this.products.set(products);
        if (this.editId) {
          this.loadInvoice(this.editId);
        } else {
          this.loading.set(false);
        }
      },
      error: (err: unknown) => {
        this.loadError.set(errorMessage(err, 'Could not load customers and products.'));
        this.loading.set(false);
      },
    });
  }

  get items(): FormArray {
    return this.form.controls.items;
  }

  private newItem(productId: number | null = null, quantity = 1) {
    return this.fb.group({
      productId: this.fb.control<number | null>(productId, Validators.required),
      quantity: this.fb.nonNullable.control(quantity, [Validators.required, Validators.min(1), Validators.max(100000)]),
    });
  }

  private loadInvoice(id: number): void {
    this.invoiceApi.get(id).subscribe({
      next: (invoice: Invoice) => {
        if (invoice.status !== 'DRAFT') {
          this.notify.error('Only draft invoices can be edited.');
          void this.router.navigate(['/invoices', id]);
          return;
        }
        this.items.clear();
        for (const item of invoice.items) {
          // a product may have been deactivated since: keep it selectable in this form
          if (!this.products().some((p) => p.id === item.productId)) {
            this.products.update((list) => [
              ...list,
              {
                id: item.productId,
                name: item.description,
                description: null,
                unitPrice: item.unitPrice,
                taxRate: item.taxRate,
                active: false,
              },
            ]);
          }
          this.items.push(this.newItem(item.productId, item.quantity));
        }
        this.form.patchValue({
          customerId: invoice.customer.id,
          issueDate: invoice.issueDate,
          dueDate: invoice.dueDate,
          notes: invoice.notes ?? '',
        });
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loadError.set(errorMessage(err, 'Could not load the invoice.'));
        this.loading.set(false);
      },
    });
  }

  protected invalid(name: 'customerId' | 'issueDate' | 'dueDate'): boolean {
    return isInvalid(this.form.controls[name]);
  }

  protected rowInvalid(index: number, name: 'productId' | 'quantity'): boolean {
    return isInvalid(this.items.at(index).get(name));
  }

  protected dateOrderInvalid(): boolean {
    const { issueDate, dueDate } = this.form.getRawValue();
    return !!issueDate && !!dueDate && dueDate < issueDate;
  }

  protected addItem(): void {
    this.items.push(this.newItem());
  }

  protected removeItem(index: number): void {
    if (this.items.length > 1) {
      this.items.removeAt(index);
    }
  }

  /** Preview of one line (the backend recalculates everything when saving). */
  protected line(index: number): LineView {
    const row = this.items.at(index).value as { productId: number | null; quantity: number | null };
    const product = this.products().find((p) => p.id === row.productId);
    const quantity = Number(row.quantity) > 0 ? Number(row.quantity) : 0;
    if (!product) {
      return { product: undefined, subtotal: 0, tax: 0, total: 0 };
    }
    const subtotal = round2(product.unitPrice * quantity);
    const tax = round2((subtotal * product.taxRate) / 100);
    return { product, subtotal, tax, total: round2(subtotal + tax) };
  }

  protected totals(): { subtotal: number; tax: number; total: number } {
    let subtotal = 0;
    let tax = 0;
    for (let i = 0; i < this.items.length; i++) {
      const line = this.line(i);
      subtotal += line.subtotal;
      tax += line.tax;
    }
    return { subtotal: round2(subtotal), tax: round2(tax), total: round2(subtotal + tax) };
  }

  protected save(): void {
    if (this.form.invalid || this.dateOrderInvalid()) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const request: InvoiceRequest = {
      customerId: value.customerId as number,
      issueDate: value.issueDate,
      dueDate: value.dueDate,
      notes: value.notes,
      items: (value.items as { productId: number; quantity: number }[]).map((i) => ({
        productId: i.productId,
        quantity: Number(i.quantity),
      })),
    };

    this.saving.set(true);
    this.formError.set('');
    const call = this.editId ? this.invoiceApi.update(this.editId, request) : this.invoiceApi.create(request);
    call.subscribe({
      next: (invoice) => {
        this.notify.success(this.editId ? 'Invoice updated' : `Draft ${invoice.invoiceNumber} created`);
        void this.router.navigate(['/invoices', invoice.id]);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.formError.set(errorMessage(err));
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
    });
  }
}
