package com.invoicemanager.service;

import com.invoicemanager.dto.InvoiceResponse;
import com.invoicemanager.dto.PageResponse;
import com.invoicemanager.dto.PaymentRequest;
import com.invoicemanager.dto.PaymentResponse;
import com.invoicemanager.entity.Invoice;
import com.invoicemanager.entity.InvoiceStatus;
import com.invoicemanager.entity.Payment;
import com.invoicemanager.exception.BadRequestException;
import com.invoicemanager.exception.ResourceNotFoundException;
import com.invoicemanager.mapper.EntityMapper;
import com.invoicemanager.repository.InvoiceRepository;
import com.invoicemanager.repository.PaymentRepository;
import com.invoicemanager.util.InvoiceCalculator;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.EnumSet;
import java.util.Set;

@Service
public class PaymentService {

    /** Statuses in which money can still be collected. */
    private static final Set<InvoiceStatus> PAYABLE =
            EnumSet.of(InvoiceStatus.UNPAID, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.OVERDUE);

    private final PaymentRepository paymentRepository;
    private final InvoiceRepository invoiceRepository;

    public PaymentService(PaymentRepository paymentRepository, InvoiceRepository invoiceRepository) {
        this.paymentRepository = paymentRepository;
        this.invoiceRepository = invoiceRepository;
    }

    @Transactional(readOnly = true)
    public PageResponse<PaymentResponse> list(Pageable pageable) {
        return PageResponse.from(paymentRepository.findAll(pageable).map(EntityMapper::toResponse));
    }

    /**
     * Records a full or partial payment and updates the invoice status.
     * The invoice row is locked while we work, so two simultaneous requests cannot overpay it.
     */
    @Transactional
    public InvoiceResponse recordPayment(Long invoiceId, PaymentRequest request) {
        Invoice invoice = invoiceRepository.findByIdForUpdate(invoiceId)
                .orElseThrow(() -> new ResourceNotFoundException("Invoice", invoiceId));

        if (!PAYABLE.contains(invoice.getStatus())) {
            throw new BadRequestException("Payments can only be recorded on sent invoices that are not fully paid"
                    + " (this invoice is " + invoice.getStatus() + ")");
        }

        BigDecimal amount = request.amount().setScale(2, RoundingMode.HALF_UP);
        BigDecimal balance = invoice.getBalanceAmount();
        if (amount.compareTo(balance) > 0) {
            throw new BadRequestException("Payment of " + amount + " is more than the balance due of " + balance);
        }

        Payment payment = new Payment();
        payment.setAmount(amount);
        payment.setPaymentDate(request.paymentDate() != null ? request.paymentDate() : LocalDate.now());
        payment.setMode(request.mode());
        payment.setReference(blankToNull(request.reference()));
        payment.setNotes(blankToNull(request.notes()));
        invoice.addPayment(payment);
        paymentRepository.save(payment);

        refreshPaidAmountAndStatus(invoice);
        return EntityMapper.toResponse(invoice);
    }

    /** Removes a wrongly entered payment and recalculates the invoice. */
    @Transactional
    public void delete(Long paymentId) {
        Payment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new ResourceNotFoundException("Payment", paymentId));

        Invoice invoice = invoiceRepository.findByIdForUpdate(payment.getInvoice().getId())
                .orElseThrow(() -> new ResourceNotFoundException("Invoice", payment.getInvoice().getId()));

        invoice.removePayment(payment); // orphanRemoval deletes the row
        refreshPaidAmountAndStatus(invoice);
    }

    private void refreshPaidAmountAndStatus(Invoice invoice) {
        BigDecimal paid = invoice.getPayments().stream()
                .map(Payment::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);
        invoice.setPaidAmount(paid);
        invoice.setStatus(InvoiceCalculator.resolveStatus(
                invoice.getStatus(), invoice.getTotalAmount(), paid, invoice.getDueDate(), LocalDate.now()));
    }

    private String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
