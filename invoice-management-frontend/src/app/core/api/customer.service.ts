import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from '../config';
import { Customer, CustomerRequest, PageResponse } from '../models';
import { toParams } from '../utils';

@Injectable({ providedIn: 'root' })
export class CustomerService {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_URL}/customers`;

  list(search: string, page: number, size = 10): Observable<PageResponse<Customer>> {
    return this.http.get<PageResponse<Customer>>(this.url, {
      params: toParams({ search, page, size, sort: 'name,asc' }),
    });
  }

  /** Every customer, for dropdowns. */
  all(): Observable<Customer[]> {
    return this.http.get<Customer[]>(`${this.url}/all`);
  }

  create(request: CustomerRequest): Observable<Customer> {
    return this.http.post<Customer>(this.url, request);
  }

  update(id: number, request: CustomerRequest): Observable<Customer> {
    return this.http.put<Customer>(`${this.url}/${id}`, request);
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }
}
