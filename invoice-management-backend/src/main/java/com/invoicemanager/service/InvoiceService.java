package com.invoicemanager.service;

import com.invoicemanager.dto.InvoiceItemRequest;
import com.invoicemanager.dto.InvoiceRequest;
import com.invoicemanager.dto.InvoiceResponse;
import com.invoicemanager.dto.InvoiceSummaryResponse;
import com.invoicemanager.dto.PageResponse;
import com.invoicemanager.entity.Customer;
import com.invoicemanager.entity.Invoice;
import com.invoicemanager.entity.InvoiceItem;
import com.invoicemanager.entity.InvoiceStatus;
import com.invoicemanager.entity.Product;
import com.invoicemanager.exception.BadRequestException;
import com.invoicemanager.exception.ResourceNotFoundException;
import com.invoicemanager.mapper.EntityMapper;
import com.invoicemanager.pdf.InvoicePdfGenerator;
import com.invoicemanager.repository.CustomerRepository;
import com.invoicemanager.repository.InvoiceRepository;
import com.invoicemanager.repository.InvoiceSpecifications;
import com.invoicemanager.repository.ProductRepository;
import com.invoicemanager.util.InvoiceCalculator;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * Invoice life cycle:
 * DRAFT --send--> UNPAID --payments--> PARTIALLY_PAID --> PAID
 *                    \--(past due date)--> OVERDUE
 * DRAFT / UNPAID --cancel--> CANCELLED
 */
@Service
public class InvoiceService {

    private final InvoiceRepository invoiceRepository;
    private final CustomerRepository customerRepository;
    private final ProductRepository productRepository;
    private final InvoicePdfGenerator pdfGenerator;

    public InvoiceService(InvoiceRepository invoiceRepository,
                          CustomerRepository customerRepository,
                          ProductRepository productRepository,
                          InvoicePdfGenerator pdfGenerator) {
        this.invoiceRepository = invoiceRepository;
        this.customerRepository = customerRepository;
        this.productRepository = productRepository;
        this.pdfGenerator = pdfGenerator;
    }

    /** A generated PDF together with its download file name. */
    public record PdfFile(String fileName, byte[] content) {
    }

    // ------------------------------------------------------------------ queries

    @Transactional
    public PageResponse<InvoiceSummaryResponse> list(InvoiceStatus status, Long customerId, String search,
                                                     Pageable pageable) {
        markOverdueInvoices(); // keep statuses fresh before listing
        Page<Invoice> page = invoiceRepository.findAll(
                InvoiceSpecifications.filter(status, customerId, search), pageable);
        return PageResponse.from(page.map(EntityMapper::toSummary));
    }

    @Transactional
    public InvoiceResponse get(Long id) {
        markOverdueInvoices();
        return EntityMapper.toResponse(findInvoice(id));
    }

    @Transactional
    public PdfFile generatePdf(Long id) {
        markOverdueInvoices(); // so the status printed on the PDF is up to date
        Invoice invoice = findInvoice(id);
        return new PdfFile(invoice.getInvoiceNumber() + ".pdf", pdfGenerator.generate(invoice));
    }

    // ----------------------------------------------------------------- commands

    @Transactional
    public InvoiceResponse create(InvoiceRequest request) {
        Customer customer = findCustomer(request.customerId());
        LocalDate issueDate = request.issueDate() != null ? request.issueDate() : LocalDate.now();
        validateDates(issueDate, request.dueDate());

        Invoice invoice = new Invoice();
        invoice.setInvoiceNumber(nextInvoiceNumber(issueDate.getYear()));
        invoice.setCustomer(customer);
        invoice.setIssueDate(issueDate);
        invoice.setDueDate(request.dueDate());
        invoice.setNotes(cleanNotes(request.notes()));
        invoice.setStatus(InvoiceStatus.DRAFT);

        addItems(invoice, request.items());
        applyTotals(invoice);

        return EntityMapper.toResponse(invoiceRepository.save(invoice));
    }

    /** Only drafts can be edited; once an invoice is sent it is a financial record. */
    @Transactional
    public InvoiceResponse update(Long id, InvoiceRequest request) {
        Invoice invoice = findInvoice(id);
        requireDraft(invoice, "edited");

        Customer customer = findCustomer(request.customerId());
        LocalDate issueDate = request.issueDate() != null ? request.issueDate() : invoice.getIssueDate();
        validateDates(issueDate, request.dueDate());

        invoice.setCustomer(customer);
        invoice.setIssueDate(issueDate);
        invoice.setDueDate(request.dueDate());
        invoice.setNotes(cleanNotes(request.notes()));

        invoice.getItems().clear(); // orphanRemoval deletes the old lines
        addItems(invoice, request.items());
        applyTotals(invoice);

        return EntityMapper.toResponse(invoice);
    }

    @Transactional
    public InvoiceResponse send(Long id) {
        Invoice invoice = findInvoice(id);
        requireDraft(invoice, "sent");
        invoice.setStatus(InvoiceCalculator.resolveStatus(
                InvoiceStatus.UNPAID, invoice.getTotalAmount(), invoice.getPaidAmount(),
                invoice.getDueDate(), LocalDate.now()));
        return EntityMapper.toResponse(invoice);
    }

    @Transactional
    public InvoiceResponse cancel(Long id) {
        Invoice invoice = findInvoice(id);
        if (invoice.getStatus() == InvoiceStatus.CANCELLED) {
            throw new BadRequestException("Invoice is already cancelled");
        }
        if (invoice.getPaidAmount().signum() > 0) {
            throw new BadRequestException("An invoice with payments cannot be cancelled. Remove the payments first.");
        }
        invoice.setStatus(InvoiceStatus.CANCELLED);
        return EntityMapper.toResponse(invoice);
    }

    @Transactional
    public void delete(Long id) {
        Invoice invoice = findInvoice(id);
        requireDraft(invoice, "deleted");
        invoiceRepository.delete(invoice);
    }

    /** Called by the nightly scheduler and before list/dashboard reads. */
    @Transactional
    public int markOverdueInvoices() {
        return invoiceRepository.markOverdue(
                InvoiceStatus.OVERDUE,
                List.of(InvoiceStatus.UNPAID, InvoiceStatus.PARTIALLY_PAID),
                LocalDate.now());
    }

    // ------------------------------------------------------------------ helpers

    private Invoice findInvoice(Long id) {
        return invoiceRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Invoice", id));
    }

    private Customer findCustomer(Long id) {
        return customerRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Customer", id));
    }

    private void requireDraft(Invoice invoice, String action) {
        if (invoice.getStatus() != InvoiceStatus.DRAFT) {
            throw new BadRequestException("Only draft invoices can be " + action
                    + " (this invoice is " + invoice.getStatus() + ")");
        }
    }

    private void validateDates(LocalDate issueDate, LocalDate dueDate) {
        if (dueDate.isBefore(issueDate)) {
            throw new BadRequestException("Due date cannot be before the issue date");
        }
    }

    /**
     * Prices and tax rates are taken from the product in the database and copied onto the line,
     * never from the request.
     */
    private void addItems(Invoice invoice, List<InvoiceItemRequest> requests) {
        for (InvoiceItemRequest request : requests) {
            Product product = productRepository.findById(request.productId())
                    .orElseThrow(() -> new ResourceNotFoundException("Product", request.productId()));
            if (!product.isActive()) {
                throw new BadRequestException("Product '" + product.getName() + "' is no longer available");
            }

            InvoiceCalculator.LineAmounts amounts = InvoiceCalculator.calculateLine(
                    product.getUnitPrice(), request.quantity(), product.getTaxRate());

            InvoiceItem item = new InvoiceItem();
            item.setProduct(product);
            item.setDescription(product.getName());
            item.setQuantity(request.quantity());
            item.setUnitPrice(product.getUnitPrice());
            item.setTaxRate(product.getTaxRate());
            item.setLineSubtotal(amounts.subtotal());
            item.setLineTax(amounts.tax());
            item.setLineTotal(amounts.total());
            invoice.addItem(item);
        }
    }

    private void applyTotals(Invoice invoice) {
        InvoiceCalculator.Totals totals = InvoiceCalculator.totals(invoice.getItems());
        invoice.setSubtotal(totals.subtotal());
        invoice.setTaxTotal(totals.taxTotal());
        invoice.setTotalAmount(totals.grandTotal());
        invoice.setPaidAmount(BigDecimal.ZERO.setScale(2));
    }

    /**
     * INV-2026-0001, INV-2026-0002 ... restarting every year.
     * The database UNIQUE constraint on invoice_number is the safety net: if two people create an
     * invoice in the same instant, one request fails with 409 and can simply be retried.
     */
    private String nextInvoiceNumber(int year) {
        String prefix = "INV-" + year + "-";
        int next = invoiceRepository.findTopByInvoiceNumberStartingWithOrderByInvoiceNumberDesc(prefix)
                .map(last -> Integer.parseInt(last.getInvoiceNumber().substring(prefix.length())) + 1)
                .orElse(1);
        return prefix + String.format("%04d", next);
    }

    private String cleanNotes(String notes) {
        return notes == null || notes.isBlank() ? null : notes.trim();
    }
}
