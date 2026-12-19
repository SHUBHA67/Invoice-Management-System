package com.invoicemanager.dto;

import java.math.BigDecimal;

/** One bar group of the dashboard chart. month looks like "2026-12", label like "Dec 2026". */
public record MonthlyStat(
        String month,
        String label,
        BigDecimal billed,
        BigDecimal received
) {
}
