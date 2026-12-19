import { Component, computed, input } from '@angular/core';
import { STATUS_CLASSES, STATUS_LABELS } from '../core/constants';
import { InvoiceStatus } from '../core/models';

@Component({
  selector: 'app-status-badge',
  template: `<span class="badge rounded-pill" [class]="cssClass()">{{ label() }}</span>`,
})
export class StatusBadgeComponent {
  readonly status = input.required<InvoiceStatus>();
  protected readonly label = computed(() => STATUS_LABELS[this.status()]);
  protected readonly cssClass = computed(() => STATUS_CLASSES[this.status()]);
}
