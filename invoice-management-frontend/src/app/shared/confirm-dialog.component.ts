import { Component, inject } from '@angular/core';
import { ConfirmService } from './confirm.service';

@Component({
  selector: 'app-confirm-dialog',
  template: `
    @if (confirm.current(); as dialog) {
      <div class="modal-backdrop fade show" style="z-index: 2050"></div>
      <div class="modal d-block" style="z-index: 2060" tabindex="-1" role="dialog" aria-modal="true">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content border-0 shadow">
            <div class="modal-header border-0 pb-0">
              <h5 class="modal-title">{{ dialog.title }}</h5>
              <button type="button" class="btn-close" aria-label="Close" (click)="confirm.answer(false)"></button>
            </div>
            <div class="modal-body text-secondary">{{ dialog.message }}</div>
            <div class="modal-footer border-0 pt-0">
              <button type="button" class="btn btn-light" (click)="confirm.answer(false)">Cancel</button>
              <button
                type="button"
                class="btn"
                [class.btn-danger]="dialog.danger !== false"
                [class.btn-primary]="dialog.danger === false"
                (click)="confirm.answer(true)"
              >
                {{ dialog.confirmText ?? 'Confirm' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class ConfirmDialogComponent {
  protected readonly confirm = inject(ConfirmService);
}
