# Invoice Management System - Frontend

Angular app for the Spring Boot backend (`invoice-management-backend`).

**Stack:** Angular 22 (standalone components, signals, lazy-loaded routes), Reactive Forms, RxJS, Bootstrap 5 + Bootstrap Icons, Chart.js.

## Run it

1. Install **Node.js 20+** (22 recommended).
2. Start the backend first (it listens on `http://localhost:8080`; CORS already allows `http://localhost:4200`).
3. In this folder:

   ```bash
   npm install
   npm start
   ```
4. Open **http://localhost:4200**, click *Create an account*, and you are in.

If the backend runs somewhere else, change `API_URL` in `src/app/core/config.ts`.

Other commands: `npm run build` (production build in `dist/`).

## Screens

| Route | Screen |
|---|---|
| `/login`, `/register` | Authentication |
| `/dashboard` | Billed / received / pending / overdue cards, 6-month Chart.js bar chart, status counts, recent invoices |
| `/customers` | Search, pagination, add/edit in a modal, delete |
| `/products` | Same, with GST slab dropdown (0, 0.25, 3, 5, 12, 18, 28 %) |
| `/invoices` | Filter by status, search by number or customer, pagination |
| `/invoices/new`, `/invoices/:id/edit` | Create / edit a draft: dynamic item rows (`FormArray`) with live totals preview |
| `/invoices/:id` | Details, Send, Cancel, Delete draft, Download PDF, Record payment, delete payment |
| `/payments` | All payments received |

Typical flow: add a customer -> add a product -> New invoice (saved as Draft) -> Send -> Record payment (full or partial) -> Download PDF.

## Project structure

```
src/app
 ├─ core/        config, models (API types), services per API area (api/), auth service,
 │               JWT interceptor, route guards, notifications, helpers
 ├─ layout/      ShellComponent (sidebar + page area)
 ├─ shared/      status badge, pagination, confirm dialog, toasts, ₹ pipe
 └─ features/    auth, dashboard, customers, products, invoices, payments
```

## Things worth explaining in an interview

- **JWT handling:** `AuthService` stores the token; a functional `HttpInterceptor` adds `Authorization: Bearer ...` to every API call and logs the user out on a 401. `authGuard` protects the app pages and `guestGuard` keeps logged-in users out of login/register.
- **Lazy loading:** every screen is loaded with `loadComponent`, so the Chart.js code is only downloaded when the dashboard opens.
- **Signals + RxJS:** component state lives in signals; typing in search boxes uses `debounceTime` + `distinctUntilChanged` so the API is not called on every keystroke.
- **Dynamic forms:** the invoice form uses a `FormArray` for line items. The totals shown while typing are only a preview. The client sends just `productId` and `quantity`, and the server calculates the real amounts.
- **Error handling:** one helper turns the backend's JSON error (including per-field validation messages) into a readable toast or alert.
- **Typed API:** `core/models.ts` mirrors the backend DTOs one to one.
