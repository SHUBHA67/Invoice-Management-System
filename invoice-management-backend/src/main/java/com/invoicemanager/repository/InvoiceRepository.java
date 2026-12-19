package com.invoicemanager.repository;

import com.invoicemanager.entity.Invoice;
import com.invoicemanager.entity.InvoiceStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface InvoiceRepository extends JpaRepository<Invoice, Long>, JpaSpecificationExecutor<Invoice> {

    /** Filtered, paged list. The customer is fetched in the same query to avoid N+1 selects. */
    @Override
    @EntityGraph(attributePaths = "customer")
    Page<Invoice> findAll(Specification<Invoice> spec, Pageable pageable);

    /** Locks the row so two simultaneous payments cannot both pass the "balance" check. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select i from Invoice i where i.id = :id")
    Optional<Invoice> findByIdForUpdate(@Param("id") Long id);

    boolean existsByCustomerId(Long customerId);

    Optional<Invoice> findTopByInvoiceNumberStartingWithOrderByInvoiceNumberDesc(String prefix);

    @EntityGraph(attributePaths = "customer")
    List<Invoice> findTop5ByOrderByIdDesc();

    long countByStatus(InvoiceStatus status);

    /** Moves unpaid / partially paid invoices that are past their due date to OVERDUE. */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update Invoice i set i.status = :overdue where i.status in :statuses and i.dueDate < :today")
    int markOverdue(@Param("overdue") InvoiceStatus overdue,
                    @Param("statuses") Collection<InvoiceStatus> statuses,
                    @Param("today") LocalDate today);

    // ----- dashboard aggregates (return null when there are no rows) -----

    @Query("select sum(i.totalAmount) from Invoice i where i.status in :statuses")
    BigDecimal sumTotalByStatusIn(@Param("statuses") Collection<InvoiceStatus> statuses);

    @Query("select sum(i.totalAmount - i.paidAmount) from Invoice i where i.status in :statuses")
    BigDecimal sumBalanceByStatusIn(@Param("statuses") Collection<InvoiceStatus> statuses);

    List<Invoice> findByIssueDateGreaterThanEqualAndStatusIn(LocalDate from, Collection<InvoiceStatus> statuses);
}
