package com.invoicemanager.dto;

import java.math.BigDecimal;

public record ProductResponse(
        Long id,
        String name,
        String description,
        BigDecimal unitPrice,
        BigDecimal taxRate,
        boolean active
) {
}
