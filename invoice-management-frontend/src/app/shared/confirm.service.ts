import { Injectable, signal } from '@angular/core';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  danger?: boolean;
}

/** Usage: `if (await this.confirm.ask({ title, message })) { ... }` */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly current = signal<ConfirmOptions | null>(null);
  private resolver: ((value: boolean) => void) | null = null;

  ask(options: ConfirmOptions): Promise<boolean> {
    this.resolver?.(false); // a second dialog cancels the first one
    this.current.set(options);
    return new Promise<boolean>((resolve) => {
      this.resolver = resolve;
    });
  }

  answer(value: boolean): void {
    this.current.set(null);
    this.resolver?.(value);
    this.resolver = null;
  }
}
