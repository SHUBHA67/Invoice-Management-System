import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from '../config';
import { PageResponse, Product, ProductRequest } from '../models';
import { toParams } from '../utils';

@Injectable({ providedIn: 'root' })
export class ProductService {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_URL}/products`;

  list(search: string, page: number, size = 10): Observable<PageResponse<Product>> {
    return this.http.get<PageResponse<Product>>(this.url, {
      params: toParams({ search, page, size, sort: 'name,asc' }),
    });
  }

  /** Every active product, for dropdowns. */
  all(): Observable<Product[]> {
    return this.http.get<Product[]>(`${this.url}/all`);
  }

  create(request: ProductRequest): Observable<Product> {
    return this.http.post<Product>(this.url, request);
  }

  update(id: number, request: ProductRequest): Observable<Product> {
    return this.http.put<Product>(`${this.url}/${id}`, request);
  }

  /** The backend only deactivates the product, so old invoices keep working. */
  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }
}
