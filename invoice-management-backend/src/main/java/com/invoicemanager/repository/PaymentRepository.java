package com.invoicemanager.repository;

import com.invoicemanager.entity.Payment;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public interface PaymentRepository extends JpaRepository<Payment, Long> {

    @Override
    @EntityGraph(attributePaths = {"invoice", "invoice.customer"})
    Page<Payment> findAll(Pageable pageable);

    @Query("select sum(p.amount) from Payment p")
    BigDecimal sumAmount();

    List<Payment> findByPaymentDateGreaterThanEqual(LocalDate from);
}
