package com.invoicemanager.util;

import com.invoicemanager.entity.InvoiceItem;
import com.invoicemanager.entity.InvoiceStatus;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class InvoiceCalculatorTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 18);

    @Test
    @DisplayName("2 keyboards at Rs.500 with 18% GST = Rs.1,180")
    void calculatesSimpleLine() {
        InvoiceCalculator.LineAmounts line =
                InvoiceCalculator.calculateLine(new BigDecimal("500.00"), 2, new BigDecimal("18.00"));

        assertThat(line.subtotal()).isEqualByComparingTo("1000.00");
        assertThat(line.tax()).isEqualByComparingTo("180.00");
        assertThat(line.total()).isEqualByComparingTo("1180.00");
    }

    @Test
    @DisplayName("tax is rounded HALF_UP to 2 decimals")
    void roundsTaxHalfUp() {
        // 99.99 x 1 = 99.99 ; 5% of 99.99 = 4.9995 -> 5.00
        InvoiceCalculator.LineAmounts line =
                InvoiceCalculator.calculateLine(new BigDecimal("99.99"), 1, new BigDecimal("5.00"));

        assertThat(line.tax()).isEqualByComparingTo("5.00");
        assertThat(line.total()).isEqualByComparingTo("104.99");
    }

    @Test
    @DisplayName("zero tax rate adds no tax")
    void zeroTaxRate() {
        InvoiceCalculator.LineAmounts line =
                InvoiceCalculator.calculateLine(new BigDecimal("10.50"), 3, BigDecimal.ZERO);

        assertThat(line.subtotal()).isEqualByComparingTo("31.50");
        assertThat(line.tax()).isEqualByComparingTo("0.00");
        assertThat(line.total()).isEqualByComparingTo("31.50");
    }

    @Test
    @DisplayName("invoice totals add up the lines")
    void sumsLines() {
        InvoiceItem a = item("1000.00", "180.00");
        InvoiceItem b = item("250.50", "12.53");

        InvoiceCalculator.Totals totals = InvoiceCalculator.totals(List.of(a, b));

        assertThat(totals.subtotal()).isEqualByComparingTo("1250.50");
        assertThat(totals.taxTotal()).isEqualByComparingTo("192.53");
        assertThat(totals.grandTotal()).isEqualByComparingTo("1443.03");
    }

    @Test
    void fullyPaidInvoiceIsPaid() {
        assertThat(resolve(InvoiceStatus.UNPAID, "1180.00", "1180.00", TODAY.plusDays(5)))
                .isEqualTo(InvoiceStatus.PAID);
    }

    @Test
    void fullyPaidInvoiceStaysPaidEvenWhenPastDue() {
        assertThat(resolve(InvoiceStatus.OVERDUE, "1180.00", "1180.00", TODAY.minusDays(5)))
                .isEqualTo(InvoiceStatus.PAID);
    }

    @Test
    void somePaymentMeansPartiallyPaid() {
        assertThat(resolve(InvoiceStatus.UNPAID, "1180.00", "500.00", TODAY.plusDays(5)))
                .isEqualTo(InvoiceStatus.PARTIALLY_PAID);
    }

    @Test
    void noPaymentMeansUnpaid() {
        assertThat(resolve(InvoiceStatus.PARTIALLY_PAID, "1180.00", "0.00", TODAY.plusDays(5)))
                .isEqualTo(InvoiceStatus.UNPAID);
    }

    @Test
    void pastDueAndNotFullyPaidIsOverdue() {
        assertThat(resolve(InvoiceStatus.UNPAID, "1180.00", "0.00", TODAY.minusDays(1)))
                .isEqualTo(InvoiceStatus.OVERDUE);
        assertThat(resolve(InvoiceStatus.PARTIALLY_PAID, "1180.00", "500.00", TODAY.minusDays(1)))
                .isEqualTo(InvoiceStatus.OVERDUE);
    }

    @Test
    void dueTodayIsNotOverdueYet() {
        assertThat(resolve(InvoiceStatus.UNPAID, "1180.00", "0.00", TODAY))
                .isEqualTo(InvoiceStatus.UNPAID);
    }

    @Test
    void draftAndCancelledNeverChangeAutomatically() {
        assertThat(resolve(InvoiceStatus.DRAFT, "1180.00", "0.00", TODAY.minusDays(30)))
                .isEqualTo(InvoiceStatus.DRAFT);
        assertThat(resolve(InvoiceStatus.CANCELLED, "1180.00", "0.00", TODAY.minusDays(30)))
                .isEqualTo(InvoiceStatus.CANCELLED);
    }

    // ---------------------------------------------------------------- helpers

    private InvoiceStatus resolve(InvoiceStatus current, String total, String paid, LocalDate due) {
        return InvoiceCalculator.resolveStatus(current, new BigDecimal(total), new BigDecimal(paid), due, TODAY);
    }

    private InvoiceItem item(String subtotal, String tax) {
        InvoiceItem item = new InvoiceItem();
        item.setLineSubtotal(new BigDecimal(subtotal));
        item.setLineTax(new BigDecimal(tax));
        return item;
    }
}
