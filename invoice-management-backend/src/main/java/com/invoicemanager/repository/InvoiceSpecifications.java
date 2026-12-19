package com.invoicemanager.repository;

import com.invoicemanager.entity.Customer;
import com.invoicemanager.entity.Invoice;
import com.invoicemanager.entity.InvoiceStatus;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.jpa.domain.Specification;

import java.util.ArrayList;
import java.util.List;

/** Builds the optional filters (status, customer, search text) of the invoice list screen. */
public final class InvoiceSpecifications {

    private InvoiceSpecifications() {
    }

    public static Specification<Invoice> filter(InvoiceStatus status, Long customerId, String search) {
        return (root, query, cb) -> {
            Join<Invoice, Customer> customer = root.join("customer", JoinType.INNER);
            List<Predicate> predicates = new ArrayList<>();

            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (customerId != null) {
                predicates.add(cb.equal(customer.get("id"), customerId));
            }
            if (search != null && !search.isBlank()) {
                String like = "%" + search.trim().toLowerCase() + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("invoiceNumber")), like),
                        cb.like(cb.lower(customer.get("name")), like)));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }
}
