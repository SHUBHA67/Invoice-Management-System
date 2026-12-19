import { Component, computed, input, output } from '@angular/core';

/** Previous / next buttons plus "Showing 1-10 of 42". Page numbers are 0-based, like the API. */
@Component({
  selector: 'app-pagination',
  template: `
    @if (totalElements() > 0) {
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 px-3 py-3 border-top">
        <small class="text-secondary">Showing {{ from() }}–{{ to() }} of {{ totalElements() }}</small>
        <div class="btn-group btn-group-sm" role="group" aria-label="Pagination">
          <button type="button" class="btn btn-outline-secondary" [disabled]="page() === 0" (click)="pageChange.emit(page() - 1)">
            <i class="bi bi-chevron-left"></i> Prev
          </button>
          <button type="button" class="btn btn-outline-secondary disabled">
            Page {{ page() + 1 }} / {{ totalPages() }}
          </button>
          <button
            type="button"
            class="btn btn-outline-secondary"
            [disabled]="page() + 1 >= totalPages()"
            (click)="pageChange.emit(page() + 1)"
          >
            Next <i class="bi bi-chevron-right"></i>
          </button>
        </div>
      </div>
    }
  `,
})
export class PaginationComponent {
  readonly page = input.required<number>();
  readonly size = input.required<number>();
  readonly totalElements = input.required<number>();
  readonly totalPages = input.required<number>();
  readonly pageChange = output<number>();

  protected readonly from = computed(() => this.page() * this.size() + 1);
  protected readonly to = computed(() => Math.min((this.page() + 1) * this.size(), this.totalElements()));
}
