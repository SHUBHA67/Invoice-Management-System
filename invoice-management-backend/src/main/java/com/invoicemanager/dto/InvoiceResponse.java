package com.invoicemanager.dto;

import com.invoicemanager.entity.InvoiceStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/** Full invoice with items and payments (used on the Invoice Details screen). */
public record InvoiceResponse(
        Long id,
        String invoiceNumber,
        CustomerResponse customer,
        LocalDate issueDate,
        LocalDate dueDate,
        InvoiceStatus status,
        BigDecimal subtotal,
        BigDecimal taxTotal,
        BigDecimal totalAmount,
        BigDecimal paidAmount,
        BigDecimal balanceAmount,
        String notes,
        List<InvoiceItemResponse> items,
        List<PaymentResponse> payments
) {
}
