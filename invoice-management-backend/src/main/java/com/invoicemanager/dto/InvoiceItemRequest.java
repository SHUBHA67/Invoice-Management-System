package com.invoicemanager.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * Only the product and quantity come from the client. Prices and tax rates are always
 * read from the database, so a client can never send its own amounts.
 */
public record InvoiceItemRequest(
        @NotNull(message = "Product is required")
        Long productId,

        @Min(value = 1, message = "Quantity must be at least 1")
        @Max(value = 100000, message = "Quantity is too large")
        int quantity
) {
}
