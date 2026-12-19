package com.invoicemanager.dto;

import com.invoicemanager.entity.PaymentMode;

import java.math.BigDecimal;
import java.time.LocalDate;

public record PaymentResponse(
        Long id,
        Long invoiceId,
        String invoiceNumber,
        String customerName,
        BigDecimal amount,
        LocalDate paymentDate,
        PaymentMode mode,
        String reference,
        String notes
) {
}
