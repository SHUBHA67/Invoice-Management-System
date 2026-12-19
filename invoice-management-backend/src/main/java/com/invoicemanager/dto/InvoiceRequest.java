package com.invoicemanager.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.List;

public record InvoiceRequest(
        @NotNull(message = "Customer is required")
        Long customerId,

        /** Optional - defaults to today. */
        LocalDate issueDate,

        @NotNull(message = "Due date is required")
        LocalDate dueDate,

        @Size(max = 500, message = "Notes must be at most 500 characters")
        String notes,

        @NotEmpty(message = "Add at least one item")
        @Valid
        List<InvoiceItemRequest> items
) {
}
