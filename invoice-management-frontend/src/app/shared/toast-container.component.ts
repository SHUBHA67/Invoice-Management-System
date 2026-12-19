import { Component, inject } from '@angular/core';
import { NotificationService } from '../core/notification.service';

@Component({
  selector: 'app-toast-container',
  template: `
    <div class="toast-stack" aria-live="polite">
      @for (toast of notifications.toasts(); track toast.id) {
        <div class="alert shadow-sm mb-0 d-flex align-items-start gap-2" [class]="'alert-' + toast.type" role="alert">
          <i class="bi" [class.bi-check-circle-fill]="toast.type === 'success'" [class.bi-exclamation-triangle-fill]="toast.type === 'danger'"></i>
          <div class="flex-grow-1">{{ toast.message }}</div>
          <button type="button" class="btn-close btn-sm" aria-label="Close" (click)="notifications.dismiss(toast.id)"></button>
        </div>
      }
    </div>
  `,
})
export class ToastContainerComponent {
  protected readonly notifications = inject(NotificationService);
}
