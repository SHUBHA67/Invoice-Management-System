# Invoice Management System - Backend

Spring Boot REST API for creating GST invoices, recording payments and tracking revenue.

**Stack:** Java 17+, Spring Boot 3.3, Spring Data JPA (Hibernate), Spring Security + JWT, MySQL, OpenPDF, Maven, JUnit 5.

## 1. Run it

1. Install **JDK 17+**, **Maven** and **MySQL 8**.
2. Make sure MySQL is running. The `invoice_db` database is created automatically.
3. Set your MySQL credentials (defaults are `root` / `root`):

   ```bash
   # Windows PowerShell
   $env:DB_USERNAME="root"; $env:DB_PASSWORD="your-password"
   # macOS / Linux
   export DB_USERNAME=root DB_PASSWORD=your-password
   ```
4. Start the API:

   ```bash
   mvn spring-boot:run
   ```
   It listens on **http://localhost:8080**. Tables are created automatically on first start.

Run the tests (no MySQL needed, they use an in-memory H2 database):

```bash
mvn clean test
```

Settings live in `src/main/resources/application.properties` (database, JWT secret, allowed Angular origin, and the business name/address/GSTIN printed on PDFs).
Set a real `JWT_SECRET` (32+ characters) before deploying.

## 2. Project structure

```
com.invoicemanager
 ├─ config/        SecurityConfig (JWT, CORS, password encoder)
 ├─ security/      JwtService, JwtAuthenticationFilter, CustomUserDetailsService
 ├─ controller/    REST endpoints (thin: validate -> call service)
 ├─ service/       business rules, transactions
 ├─ repository/    Spring Data JPA interfaces + invoice search filters
 ├─ entity/        User, Customer, Product, Invoice, InvoiceItem, Payment
 ├─ dto/           request / response records with validation
 ├─ mapper/        entity -> DTO
 ├─ util/          InvoiceCalculator (all money maths + status rules)
 ├─ pdf/           InvoicePdfGenerator
 └─ exception/     custom exceptions + GlobalExceptionHandler
```

Request flow: `Controller -> Service -> Repository -> MySQL`

## 3. Data model

```
Customer 1 ──< Invoice 1 ──< InvoiceItem >── 1 Product
                    1
                    └──< Payment
User (login)
```

## 4. Invoice status rules

```
DRAFT --send--> UNPAID --payment--> PARTIALLY_PAID --payment--> PAID
                  |                      |
                  └── past due date ─────┴──> OVERDUE (still accepts payments)
DRAFT / UNPAID --cancel--> CANCELLED (only when nothing has been paid)
```

- Only **DRAFT** invoices can be edited or deleted.
- OVERDUE is set automatically (nightly at 00:05, and before list/dashboard reads).
- Deleting a payment recalculates the status.

## 5. API reference

All endpoints except register/login need the header `Authorization: Bearer <token>`.
Errors always look like `{"timestamp","status","error","message","path","fieldErrors"}`.

| Method | URL | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Create account, returns token |
| POST | `/api/auth/login` | Log in, returns token |
| GET | `/api/auth/me` | Current user |
| GET | `/api/customers?search=&page=&size=&sort=` | Paged list |
| GET | `/api/customers/all` | Full list for dropdowns |
| GET/POST/PUT/DELETE | `/api/customers[/{id}]` | CRUD (delete blocked if customer has invoices) |
| GET | `/api/products?search=&page=&size=` | Paged list (active only) |
| GET | `/api/products/all` | Active products for dropdowns |
| GET/POST/PUT/DELETE | `/api/products[/{id}]` | CRUD (delete = deactivate) |
| GET | `/api/invoices?status=&customerId=&search=&page=&size=&sort=` | Paged, filterable list |
| GET | `/api/invoices/{id}` | Invoice with items and payments |
| POST | `/api/invoices` | Create DRAFT |
| PUT | `/api/invoices/{id}` | Edit DRAFT |
| DELETE | `/api/invoices/{id}` | Delete DRAFT |
| POST | `/api/invoices/{id}/send` | DRAFT -> UNPAID |
| POST | `/api/invoices/{id}/cancel` | Cancel (no payments) |
| POST | `/api/invoices/{id}/payments` | Record full/partial payment, returns invoice |
| GET | `/api/invoices/{id}/pdf` | Download PDF |
| GET | `/api/payments?page=&size=` | All payments |
| DELETE | `/api/payments/{id}` | Remove a wrong payment |
| GET | `/api/dashboard/summary` | Totals, status counts, 6-month chart data, recent invoices |

Paged responses: `{"content":[...],"page":0,"size":10,"totalElements":42,"totalPages":5}`

### Quick try with curl

```bash
# 1. register (returns a token)
curl -X POST localhost:8080/api/auth/register -H "Content-Type: application/json" \
  -d '{"fullName":"Ravi Kumar","email":"ravi@example.com","password":"secret123","businessName":"Ravi Electronics"}'

TOKEN=<paste token here>

# 2. customer and product
curl -X POST localhost:8080/api/customers -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"name":"Sharma Traders","email":"sharma@example.com","gstin":"27ABCDE1234F1Z5"}'
curl -X POST localhost:8080/api/products -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"name":"Keyboard","unitPrice":500.00,"taxRate":18.00}'

# 3. invoice: only product + quantity are sent, the server does the maths (total = 1180.00)
curl -X POST localhost:8080/api/invoices -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"customerId":1,"dueDate":"2027-01-15","items":[{"productId":1,"quantity":2}]}'

# 4. send it, record a partial payment, download the PDF
curl -X POST localhost:8080/api/invoices/1/send -H "Authorization: Bearer $TOKEN"
curl -X POST localhost:8080/api/invoices/1/payments -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"amount":500.00,"mode":"UPI","reference":"TXN123"}'
curl -o INV-1.pdf localhost:8080/api/invoices/1/pdf -H "Authorization: Bearer $TOKEN"
```

Payment modes: `CASH, UPI, CARD, BANK_TRANSFER, CHEQUE, OTHER`.

## 6. Design decisions worth explaining in an interview

- **Money is `BigDecimal`**, rounded `HALF_UP` to 2 decimals, calculated only on the server (`InvoiceCalculator`). The client sends product ids and quantities, never prices.
- **Price snapshot:** each `InvoiceItem` copies the description, unit price and tax rate, so editing a product never changes old invoices. Products are deactivated, not deleted.
- **Transactions:** every service method that writes is `@Transactional`.
- **Concurrency:** payments lock the invoice row (`PESSIMISTIC_WRITE`) so two simultaneous payments cannot overpay it. Invoice numbers have a UNIQUE constraint as a safety net.
- **Security:** BCrypt password hashes, stateless JWT, CORS limited to the Angular origin, a JSON 401/403 instead of an HTML page.
- **No N+1 queries:** list queries use `@EntityGraph` to fetch the customer together with the invoice. `open-in-view` is off.
- **Validation + errors:** Bean Validation on DTOs, one `GlobalExceptionHandler` producing a single error format.
- **Tests:** unit tests for tax/status logic and an integration test that walks the whole invoice life cycle.

## 7. Ideas for later

Roles (Admin/Staff), email the PDF to the customer, invoice number prefix per business, CGST/SGST/IGST split, Flyway migrations, Docker Compose for MySQL, Swagger UI (`springdoc-openapi`).
