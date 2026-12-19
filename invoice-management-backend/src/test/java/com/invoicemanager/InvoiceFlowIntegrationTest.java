package com.invoicemanager;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.LocalDate;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Walks through the whole life of an invoice against a real (in-memory) database:
 * register -> customer -> product -> invoice -> send -> payments -> PDF -> dashboard.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class InvoiceFlowIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    private String token;

    @BeforeEach
    void registerUser() throws Exception {
        String email = "owner-" + UUID.randomUUID() + "@example.com";
        MvcResult result = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"fullName":"Ravi Kumar","email":"%s","password":"secret123","businessName":"Ravi Electronics"}
                                """.formatted(email)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andReturn();
        token = JsonPath.read(result.getResponse().getContentAsString(), "$.token");
    }

    @Test
    @DisplayName("requests without a token are rejected with 401")
    void protectedEndpointsNeedToken() throws Exception {
        mockMvc.perform(get("/api/customers"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));
    }

    @Test
    @DisplayName("wrong password gives 401, correct password gives a token")
    void login() throws Exception {
        String email = "login-" + UUID.randomUUID() + "@example.com";
        mockMvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"A\",\"email\":\"" + email + "\",\"password\":\"secret123\"}"))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"password\":\"wrong-pass\"}"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"password\":\"secret123\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty());
    }

    @Test
    @DisplayName("validation errors list the offending fields")
    void validationErrors() throws Exception {
        mockMvc.perform(authed(post("/api/customers"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"\",\"email\":\"not-an-email\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.name").exists())
                .andExpect(jsonPath("$.fieldErrors.email").exists());
    }

    @Test
    @DisplayName("full invoice life cycle with partial payments")
    void fullInvoiceLifecycle() throws Exception {
        long customerId = createCustomer("Sharma Traders");
        long productId = createProduct("Keyboard", "500.00", "18.00");

        // ---- create: totals are calculated on the server (2 x 500 + 18% = 1180)
        String dueDate = LocalDate.now().plusDays(15).toString();
        MvcResult created = mockMvc.perform(authed(post("/api/invoices"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"customerId":%d,"dueDate":"%s","notes":"Thanks!",
                                 "items":[{"productId":%d,"quantity":2}]}
                                """.formatted(customerId, dueDate, productId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.invoiceNumber").value(containsString("INV-" + LocalDate.now().getYear() + "-")))
                .andExpect(jsonPath("$.subtotal").value(1000.00))
                .andExpect(jsonPath("$.taxTotal").value(180.00))
                .andExpect(jsonPath("$.totalAmount").value(1180.00))
                .andExpect(jsonPath("$.balanceAmount").value(1180.00))
                .andExpect(jsonPath("$.items.length()").value(1))
                .andReturn();
        long invoiceId = idOf(created);

        // ---- payments are not allowed on a draft
        mockMvc.perform(authed(post("/api/invoices/" + invoiceId + "/payments"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(paymentJson("500.00")))
                .andExpect(status().isBadRequest());

        // ---- changing the product price later must NOT change the invoice
        mockMvc.perform(authed(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .put("/api/products/" + productId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Keyboard\",\"unitPrice\":900.00,\"taxRate\":18.00}"))
                .andExpect(status().isOk());
        mockMvc.perform(authed(get("/api/invoices/" + invoiceId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalAmount").value(1180.00))
                .andExpect(jsonPath("$.items[0].unitPrice").value(500.00));

        // ---- send -> UNPAID
        mockMvc.perform(authed(post("/api/invoices/" + invoiceId + "/send")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UNPAID"));

        // sent invoices can no longer be deleted
        mockMvc.perform(authed(delete("/api/invoices/" + invoiceId)))
                .andExpect(status().isBadRequest());

        // ---- partial payment of 500 -> PARTIALLY_PAID, 680 left
        mockMvc.perform(authed(post("/api/invoices/" + invoiceId + "/payments"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(paymentJson("500.00")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PARTIALLY_PAID"))
                .andExpect(jsonPath("$.paidAmount").value(500.00))
                .andExpect(jsonPath("$.balanceAmount").value(680.00))
                .andExpect(jsonPath("$.payments.length()").value(1));

        // ---- overpaying is rejected
        mockMvc.perform(authed(post("/api/invoices/" + invoiceId + "/payments"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(paymentJson("700.00")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(containsString("more than the balance")));

        // ---- the remaining 680 -> PAID
        MvcResult paid = mockMvc.perform(authed(post("/api/invoices/" + invoiceId + "/payments"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(paymentJson("680.00")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PAID"))
                .andExpect(jsonPath("$.balanceAmount").value(0.00))
                .andReturn();
        long lastPaymentId = ((Number) JsonPath.read(paid.getResponse().getContentAsString(),
                "$.payments[1].id")).longValue();

        // ---- list + filter
        mockMvc.perform(authed(get("/api/invoices")).param("status", "PAID"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].customerName").value("Sharma Traders"))
                .andExpect(jsonPath("$.totalElements").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)));
        mockMvc.perform(authed(get("/api/invoices")).param("search", "sharma"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)));

        // ---- payments screen
        mockMvc.perform(authed(get("/api/payments")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].invoiceNumber").exists());

        // ---- PDF download
        MvcResult pdf = mockMvc.perform(authed(get("/api/invoices/" + invoiceId + "/pdf")))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_PDF))
                .andReturn();
        byte[] bytes = pdf.getResponse().getContentAsByteArray();
        assertThat(new String(bytes, 0, 5)).isEqualTo("%PDF-");
        assertThat(pdf.getResponse().getHeader("Content-Disposition")).contains("INV-");

        // ---- dashboard reflects the payments
        mockMvc.perform(authed(get("/api/dashboard/summary")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalBilled").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1180.0)))
                .andExpect(jsonPath("$.totalReceived").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1180.0)))
                .andExpect(jsonPath("$.monthly.length()").value(6))
                .andExpect(jsonPath("$.invoiceCounts.PAID").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)))
                .andExpect(jsonPath("$.recentInvoices").isArray());

        // ---- deleting the last payment reopens the invoice
        mockMvc.perform(authed(delete("/api/payments/" + lastPaymentId)))
                .andExpect(status().isNoContent());
        mockMvc.perform(authed(get("/api/invoices/" + invoiceId)))
                .andExpect(jsonPath("$.status").value("PARTIALLY_PAID"))
                .andExpect(jsonPath("$.balanceAmount").value(680.00));

        // ---- a customer with invoices cannot be deleted
        mockMvc.perform(authed(delete("/api/customers/" + customerId)))
                .andExpect(status().isConflict());
    }

    @Test
    @DisplayName("draft invoices can be edited, sent invoices cannot; unknown ids give 404")
    void draftRules() throws Exception {
        long customerId = createCustomer("Edit Me Ltd");
        long keyboard = createProduct("Keyboard", "500.00", "18.00");
        long mouse = createProduct("Mouse", "300.00", "12.00");
        String dueDate = LocalDate.now().plusDays(10).toString();

        long invoiceId = idOf(mockMvc.perform(authed(post("/api/invoices"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"customerId\":%d,\"dueDate\":\"%s\",\"items\":[{\"productId\":%d,\"quantity\":1}]}"
                                .formatted(customerId, dueDate, keyboard)))
                .andExpect(status().isCreated())
                .andReturn());

        // edit: 1 keyboard (590) + 2 mice (600 + 72 = 672) = 1262
        String update = "{\"customerId\":%d,\"dueDate\":\"%s\",\"items\":[{\"productId\":%d,\"quantity\":1},{\"productId\":%d,\"quantity\":2}]}"
                .formatted(customerId, dueDate, keyboard, mouse);
        mockMvc.perform(authed(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .put("/api/invoices/" + invoiceId))
                        .contentType(MediaType.APPLICATION_JSON).content(update))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.totalAmount").value(1262.00));

        mockMvc.perform(authed(post("/api/invoices/" + invoiceId + "/send"))).andExpect(status().isOk());

        mockMvc.perform(authed(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .put("/api/invoices/" + invoiceId))
                        .contentType(MediaType.APPLICATION_JSON).content(update))
                .andExpect(status().isBadRequest());

        mockMvc.perform(authed(get("/api/invoices/999999"))).andExpect(status().isNotFound());

        // due date before issue date is rejected
        mockMvc.perform(authed(post("/api/invoices"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"customerId\":%d,\"issueDate\":\"2026-12-10\",\"dueDate\":\"2026-12-01\",\"items\":[{\"productId\":%d,\"quantity\":1}]}"
                                .formatted(customerId, keyboard)))
                .andExpect(status().isBadRequest());
    }

    // ---------------------------------------------------------------- helpers

    private MockHttpServletRequestBuilder authed(MockHttpServletRequestBuilder builder) {
        return builder.header("Authorization", "Bearer " + token);
    }

    private long createCustomer(String name) throws Exception {
        MvcResult result = mockMvc.perform(authed(post("/api/customers"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"" + name + "\",\"email\":\"a@b.com\",\"gstin\":\"27ABCDE1234F1Z5\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        return idOf(result);
    }

    private long createProduct(String name, String price, String tax) throws Exception {
        MvcResult result = mockMvc.perform(authed(post("/api/products"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"%s\",\"unitPrice\":%s,\"taxRate\":%s}".formatted(name, price, tax)))
                .andExpect(status().isCreated())
                .andReturn();
        return idOf(result);
    }

    private long idOf(MvcResult result) throws Exception {
        return ((Number) JsonPath.read(result.getResponse().getContentAsString(), "$.id")).longValue();
    }

    private String paymentJson(String amount) {
        return "{\"amount\":%s,\"mode\":\"UPI\",\"reference\":\"TXN123\"}".formatted(amount);
    }
}
