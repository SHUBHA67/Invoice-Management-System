package com.invoicemanager.service;

import com.invoicemanager.dto.DashboardSummary;
import com.invoicemanager.dto.InvoiceSummaryResponse;
import com.invoicemanager.dto.MonthlyStat;
import com.invoicemanager.entity.Invoice;
import com.invoicemanager.entity.InvoiceStatus;
import com.invoicemanager.entity.Payment;
import com.invoicemanager.mapper.EntityMapper;
import com.invoicemanager.repository.InvoiceRepository;
import com.invoicemanager.repository.PaymentRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.YearMonth;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
public class DashboardService {

    /** Invoices that count as "billed": sent to the customer and not cancelled. */
    private static final List<InvoiceStatus> BILLED = List.of(
            InvoiceStatus.UNPAID, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.PAID, InvoiceStatus.OVERDUE);

    /** Invoices that still have money to collect. */
    private static final List<InvoiceStatus> OUTSTANDING = List.of(
            InvoiceStatus.UNPAID, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.OVERDUE);

    private static final int MONTHS_IN_CHART = 6;

    private final InvoiceRepository invoiceRepository;
    private final PaymentRepository paymentRepository;
    private final InvoiceService invoiceService;

    public DashboardService(InvoiceRepository invoiceRepository,
                            PaymentRepository paymentRepository,
                            InvoiceService invoiceService) {
        this.invoiceRepository = invoiceRepository;
        this.paymentRepository = paymentRepository;
        this.invoiceService = invoiceService;
    }

    @Transactional
    public DashboardSummary summary() {
        invoiceService.markOverdueInvoices();

        BigDecimal totalBilled = orZero(invoiceRepository.sumTotalByStatusIn(BILLED));
        BigDecimal totalReceived = orZero(paymentRepository.sumAmount());
        BigDecimal totalPending = orZero(invoiceRepository.sumBalanceByStatusIn(OUTSTANDING));
        BigDecimal totalOverdue = orZero(invoiceRepository.sumBalanceByStatusIn(List.of(InvoiceStatus.OVERDUE)));

        Map<InvoiceStatus, Long> counts = new EnumMap<>(InvoiceStatus.class);
        for (InvoiceStatus status : InvoiceStatus.values()) {
            counts.put(status, invoiceRepository.countByStatus(status));
        }

        List<InvoiceSummaryResponse> recent = invoiceRepository.findTop5ByOrderByIdDesc().stream()
                .map(EntityMapper::toSummary)
                .toList();

        return new DashboardSummary(totalBilled, totalReceived, totalPending, totalOverdue,
                counts, monthlyStats(), recent);
    }

    /** Billed vs received for each of the last 6 months (grouped in Java so it works on any database). */
    private List<MonthlyStat> monthlyStats() {
        YearMonth thisMonth = YearMonth.now();
        YearMonth firstMonth = thisMonth.minusMonths(MONTHS_IN_CHART - 1L);

        Map<YearMonth, BigDecimal> billed = new LinkedHashMap<>();
        Map<YearMonth, BigDecimal> received = new LinkedHashMap<>();
        for (int i = 0; i < MONTHS_IN_CHART; i++) {
            YearMonth month = firstMonth.plusMonths(i);
            billed.put(month, BigDecimal.ZERO.setScale(2));
            received.put(month, BigDecimal.ZERO.setScale(2));
        }

        for (Invoice invoice : invoiceRepository
                .findByIssueDateGreaterThanEqualAndStatusIn(firstMonth.atDay(1), BILLED)) {
            billed.computeIfPresent(YearMonth.from(invoice.getIssueDate()),
                    (month, sum) -> sum.add(invoice.getTotalAmount()));
        }
        for (Payment payment : paymentRepository.findByPaymentDateGreaterThanEqual(firstMonth.atDay(1))) {
            received.computeIfPresent(YearMonth.from(payment.getPaymentDate()),
                    (month, sum) -> sum.add(payment.getAmount()));
        }

        List<MonthlyStat> result = new ArrayList<>();
        for (YearMonth month : billed.keySet()) {
            String label = month.getMonth().getDisplayName(TextStyle.SHORT, Locale.ENGLISH) + " " + month.getYear();
            result.add(new MonthlyStat(month.toString(), label, billed.get(month), received.get(month)));
        }
        return result;
    }

    private BigDecimal orZero(BigDecimal value) {
        return value == null ? BigDecimal.ZERO.setScale(2) : value;
    }
}
