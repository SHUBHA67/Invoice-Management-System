package com.invoicemanager.mapper;

import com.invoicemanager.dto.CustomerResponse;
import com.invoicemanager.dto.InvoiceItemResponse;
import com.invoicemanager.dto.InvoiceResponse;
import com.invoicemanager.dto.InvoiceSummaryResponse;
import com.invoicemanager.dto.PaymentResponse;
import com.invoicemanager.dto.ProductResponse;
import com.invoicemanager.entity.Customer;
import com.invoicemanager.entity.Invoice;
import com.invoicemanager.entity.InvoiceItem;
import com.invoicemanager.entity.Payment;
import com.invoicemanager.entity.Product;

/**
 * Plain static mapping methods (entity -> response DTO).
 * Call them inside a transaction because some fields are lazily loaded.
 */
public final class EntityMapper {

    private EntityMapper() {
    }

    public static CustomerResponse toResponse(Customer c) {
        return new CustomerResponse(c.getId(), c.getName(), c.getEmail(), c.getPhone(), c.getAddress(), c.getGstin());
    }

    public static ProductResponse toResponse(Product p) {
        return new ProductResponse(p.getId(), p.getName(), p.getDescription(), p.getUnitPrice(), p.getTaxRate(), p.isActive());
    }

    public static InvoiceItemResponse toResponse(InvoiceItem i) {
        return new InvoiceItemResponse(
                i.getId(),
                i.getProduct().getId(),
                i.getDescription(),
                i.getQuantity(),
                i.getUnitPrice(),
                i.getTaxRate(),
                i.getLineSubtotal(),
                i.getLineTax(),
                i.getLineTotal());
    }

    public static PaymentResponse toResponse(Payment p) {
        Invoice invoice = p.getInvoice();
        return new PaymentResponse(
                p.getId(),
                invoice.getId(),
                invoice.getInvoiceNumber(),
                invoice.getCustomer().getName(),
                p.getAmount(),
                p.getPaymentDate(),
                p.getMode(),
                p.getReference(),
                p.getNotes());
    }

    public static InvoiceSummaryResponse toSummary(Invoice i) {
        return new InvoiceSummaryResponse(
                i.getId(),
                i.getInvoiceNumber(),
                i.getCustomer().getId(),
                i.getCustomer().getName(),
                i.getIssueDate(),
                i.getDueDate(),
                i.getStatus(),
                i.getTotalAmount(),
                i.getPaidAmount(),
                i.getBalanceAmount());
    }

    public static InvoiceResponse toResponse(Invoice i) {
        return new InvoiceResponse(
                i.getId(),
                i.getInvoiceNumber(),
                toResponse(i.getCustomer()),
                i.getIssueDate(),
                i.getDueDate(),
                i.getStatus(),
                i.getSubtotal(),
                i.getTaxTotal(),
                i.getTotalAmount(),
                i.getPaidAmount(),
                i.getBalanceAmount(),
                i.getNotes(),
                i.getItems().stream().map(EntityMapper::toResponse).toList(),
                i.getPayments().stream().map(EntityMapper::toResponse).toList());
    }
}
