package com.invoicemanager.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Every night at 00:05 marks unpaid invoices that passed their due date as OVERDUE. */
@Component
public class OverdueScheduler {

    private static final Logger log = LoggerFactory.getLogger(OverdueScheduler.class);

    private final InvoiceService invoiceService;

    public OverdueScheduler(InvoiceService invoiceService) {
        this.invoiceService = invoiceService;
    }

    @Scheduled(cron = "0 5 0 * * *")
    public void markOverdue() {
        int updated = invoiceService.markOverdueInvoices();
        log.info("Overdue check finished: {} invoice(s) marked OVERDUE", updated);
    }
}
