package com.invoicemanager.dto;

import com.invoicemanager.entity.PaymentMode;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;

public record PaymentRequest(
        @NotNull(message = "Amount is required")
        @DecimalMin(value = "0.01", message = "Amount must be greater than 0")
        @Digits(integer = 10, fraction = 2, message = "Amount can have at most 2 decimal places")
        BigDecimal amount,

        /** Optional - defaults to today. */
        @PastOrPresent(message = "Payment date cannot be in the future")
        LocalDate paymentDate,

        @NotNull(message = "Payment mode is required")
        PaymentMode mode,

        @Size(max = 100, message = "Reference must be at most 100 characters")
        String reference,

        @Size(max = 255, message = "Notes must be at most 255 characters")
        String notes
) {
}
