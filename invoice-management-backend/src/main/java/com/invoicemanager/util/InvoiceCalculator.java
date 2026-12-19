package com.invoicemanager.util;

import com.invoicemanager.entity.InvoiceItem;
import com.invoicemanager.entity.InvoiceStatus;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.List;

/**
 * All money maths lives here so it can be unit-tested without a database.
 * Always BigDecimal (never double) and always rounded to 2 decimals with HALF_UP.
 */
public final class InvoiceCalculator {

    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    private InvoiceCalculator() {
    }

    public record LineAmounts(BigDecimal subtotal, BigDecimal tax, BigDecimal total) {
    }

    public record Totals(BigDecimal subtotal, BigDecimal taxTotal, BigDecimal grandTotal) {
    }

    /** subtotal = price x qty, tax = subtotal x rate%, total = subtotal + tax. */
    public static LineAmounts calculateLine(BigDecimal unitPrice, int quantity, BigDecimal taxRate) {
        BigDecimal subtotal = unitPrice
                .multiply(BigDecimal.valueOf(quantity))
                .setScale(2, RoundingMode.HALF_UP);
        BigDecimal tax = subtotal
                .multiply(taxRate)
                .divide(HUNDRED, 2, RoundingMode.HALF_UP);
        return new LineAmounts(subtotal, tax, subtotal.add(tax));
    }

    /** Adds up the already-calculated lines of an invoice. */
    public static Totals totals(List<InvoiceItem> items) {
        BigDecimal subtotal = BigDecimal.ZERO;
        BigDecimal tax = BigDecimal.ZERO;
        for (InvoiceItem item : items) {
            subtotal = subtotal.add(item.getLineSubtotal());
            tax = tax.add(item.getLineTax());
        }
        return new Totals(subtotal, tax, subtotal.add(tax));
    }

    /**
     * Works out the status of a sent invoice from the money received and the due date.
     * DRAFT and CANCELLED are manual states and never change automatically.
     */
    public static InvoiceStatus resolveStatus(InvoiceStatus current, BigDecimal total, BigDecimal paid,
                                              LocalDate dueDate, LocalDate today) {
        if (current == InvoiceStatus.DRAFT || current == InvoiceStatus.CANCELLED) {
            return current;
        }
        if (paid.compareTo(total) >= 0) {
            return InvoiceStatus.PAID;
        }
        if (dueDate.isBefore(today)) {
            return InvoiceStatus.OVERDUE;
        }
        if (paid.signum() > 0) {
            return InvoiceStatus.PARTIALLY_PAID;
        }
        return InvoiceStatus.UNPAID;
    }
}
