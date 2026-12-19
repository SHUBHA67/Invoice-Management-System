import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from '../config';
import {
  Invoice,
  InvoiceRequest,
  InvoiceStatus,
  InvoiceSummary,
  PageResponse,
  PaymentRequest,
} from '../models';
import { toParams } from '../utils';

@Injectable({ providedIn: 'root' })
export class InvoiceService {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_URL}/invoices`;

  list(
    status: InvoiceStatus | '',
    search: string,
    page: number,
    size = 10,
  ): Observable<PageResponse<InvoiceSummary>> {
    return this.http.get<PageResponse<InvoiceSummary>>(this.url, {
      params: toParams({ status, search, page, size, sort: 'id,desc' }),
    });
  }

  get(id: number): Observable<Invoice> {
    return this.http.get<Invoice>(`${this.url}/${id}`);
  }

  create(request: InvoiceRequest): Observable<Invoice> {
    return this.http.post<Invoice>(this.url, request);
  }

  update(id: number, request: InvoiceRequest): Observable<Invoice> {
    return this.http.put<Invoice>(`${this.url}/${id}`, request);
  }

  send(id: number): Observable<Invoice> {
    return this.http.post<Invoice>(`${this.url}/${id}/send`, {});
  }

  cancel(id: number): Observable<Invoice> {
    return this.http.post<Invoice>(`${this.url}/${id}/cancel`, {});
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }

  /** Records a payment and returns the updated invoice. */
  addPayment(id: number, request: PaymentRequest): Observable<Invoice> {
    return this.http.post<Invoice>(`${this.url}/${id}/payments`, request);
  }

  downloadPdf(id: number): Observable<Blob> {
    return this.http.get(`${this.url}/${id}/pdf`, { responseType: 'blob' });
  }
}
