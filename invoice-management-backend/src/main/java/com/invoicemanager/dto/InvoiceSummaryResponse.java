package com.invoicemanager.dto;

import com.invoicemanager.entity.InvoiceStatus;

import java.math.BigDecimal;
import java.time.LocalDate;

/** Light version of an invoice for list screens and the dashboard. */
public record InvoiceSummaryResponse(
        Long id,
        String invoiceNumber,
        Long customerId,
        String customerName,
        LocalDate issueDate,
        LocalDate dueDate,
        InvoiceStatus status,
        BigDecimal totalAmount,
        BigDecimal paidAmount,
        BigDecimal balanceAmount
) {
}
