package com.invoicemanager.dto;

import com.invoicemanager.entity.InvoiceStatus;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

public record DashboardSummary(
        BigDecimal totalBilled,
        BigDecimal totalReceived,
        BigDecimal totalPending,
        BigDecimal totalOverdue,
        Map<InvoiceStatus, Long> invoiceCounts,
        List<MonthlyStat> monthly,
        List<InvoiceSummaryResponse> recentInvoices
) {
}
