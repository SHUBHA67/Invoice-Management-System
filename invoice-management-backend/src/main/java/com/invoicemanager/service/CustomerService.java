package com.invoicemanager.service;

import com.invoicemanager.dto.CustomerRequest;
import com.invoicemanager.dto.CustomerResponse;
import com.invoicemanager.dto.PageResponse;
import com.invoicemanager.entity.Customer;
import com.invoicemanager.exception.ConflictException;
import com.invoicemanager.exception.ResourceNotFoundException;
import com.invoicemanager.mapper.EntityMapper;
import com.invoicemanager.repository.CustomerRepository;
import com.invoicemanager.repository.InvoiceRepository;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class CustomerService {

    private final CustomerRepository customerRepository;
    private final InvoiceRepository invoiceRepository;

    public CustomerService(CustomerRepository customerRepository, InvoiceRepository invoiceRepository) {
        this.customerRepository = customerRepository;
        this.invoiceRepository = invoiceRepository;
    }

    @Transactional(readOnly = true)
    public PageResponse<CustomerResponse> search(String search, Pageable pageable) {
        String text = search == null ? "" : search.trim();
        return PageResponse.from(customerRepository
                .findByNameContainingIgnoreCaseOrEmailContainingIgnoreCase(text, text, pageable)
                .map(EntityMapper::toResponse));
    }

    /** Full list for dropdowns (e.g. the "customer" select on the Create Invoice screen). */
    @Transactional(readOnly = true)
    public List<CustomerResponse> findAll() {
        return customerRepository.findAllByOrderByNameAsc().stream().map(EntityMapper::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public CustomerResponse get(Long id) {
        return EntityMapper.toResponse(find(id));
    }

    @Transactional
    public CustomerResponse create(CustomerRequest request) {
        Customer customer = new Customer();
        apply(customer, request);
        return EntityMapper.toResponse(customerRepository.save(customer));
    }

    @Transactional
    public CustomerResponse update(Long id, CustomerRequest request) {
        Customer customer = find(id);
        apply(customer, request);
        return EntityMapper.toResponse(customer);
    }

    @Transactional
    public void delete(Long id) {
        Customer customer = find(id);
        if (invoiceRepository.existsByCustomerId(id)) {
            throw new ConflictException("This customer has invoices and cannot be deleted");
        }
        customerRepository.delete(customer);
    }

    /** Used by other services. */
    Customer find(Long id) {
        return customerRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Customer", id));
    }

    private void apply(Customer customer, CustomerRequest request) {
        customer.setName(request.name().trim());
        customer.setEmail(blankToNull(request.email()));
        customer.setPhone(blankToNull(request.phone()));
        customer.setAddress(blankToNull(request.address()));
        customer.setGstin(blankToNull(request.gstin()));
    }

    private String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
