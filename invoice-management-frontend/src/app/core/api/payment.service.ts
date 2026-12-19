import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from '../config';
import { PageResponse, Payment } from '../models';
import { toParams } from '../utils';

@Injectable({ providedIn: 'root' })
export class PaymentService {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_URL}/payments`;

  list(page: number, size = 10): Observable<PageResponse<Payment>> {
    return this.http.get<PageResponse<Payment>>(this.url, {
      params: toParams({ page, size, sort: 'paymentDate,desc' }),
    });
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }
}
