package com.invoicemanager.dto;

import java.math.BigDecimal;

public record InvoiceItemResponse(
        Long id,
        Long productId,
        String description,
        int quantity,
        BigDecimal unitPrice,
        BigDecimal taxRate,
        BigDecimal lineSubtotal,
        BigDecimal lineTax,
        BigDecimal lineTotal
) {
}
