import { Pipe, PipeTransform } from '@angular/core';

/** 1180 -> "₹1,180.00" (Indian digit grouping: 1,23,456.00). */
@Pipe({ name: 'inr' })
export class InrPipe implements PipeTransform {
  private static readonly formatter = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  transform(value: number | null | undefined): string {
    return InrPipe.formatter.format(value ?? 0);
  }
}
