package com.invoicemanager.service;

import com.invoicemanager.dto.PageResponse;
import com.invoicemanager.dto.ProductRequest;
import com.invoicemanager.dto.ProductResponse;
import com.invoicemanager.entity.Product;
import com.invoicemanager.exception.ResourceNotFoundException;
import com.invoicemanager.mapper.EntityMapper;
import com.invoicemanager.repository.ProductRepository;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.RoundingMode;
import java.util.List;

@Service
public class ProductService {

    private final ProductRepository productRepository;

    public ProductService(ProductRepository productRepository) {
        this.productRepository = productRepository;
    }

    @Transactional(readOnly = true)
    public PageResponse<ProductResponse> search(String search, Pageable pageable) {
        String text = search == null ? "" : search.trim();
        return PageResponse.from(productRepository
                .findByActiveTrueAndNameContainingIgnoreCase(text, pageable)
                .map(EntityMapper::toResponse));
    }

    /** Active products for dropdowns. */
    @Transactional(readOnly = true)
    public List<ProductResponse> findAllActive() {
        return productRepository.findByActiveTrueOrderByNameAsc().stream().map(EntityMapper::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public ProductResponse get(Long id) {
        return EntityMapper.toResponse(find(id));
    }

    @Transactional
    public ProductResponse create(ProductRequest request) {
        Product product = new Product();
        apply(product, request);
        return EntityMapper.toResponse(productRepository.save(product));
    }

    @Transactional
    public ProductResponse update(Long id, ProductRequest request) {
        Product product = find(id);
        apply(product, request);
        return EntityMapper.toResponse(product);
    }

    /**
     * "Delete" only hides the product from new invoices. Old invoices keep working
     * because they hold their own copy of the price and tax.
     */
    @Transactional
    public void deactivate(Long id) {
        find(id).setActive(false);
    }

    private Product find(Long id) {
        return productRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Product", id));
    }

    private void apply(Product product, ProductRequest request) {
        product.setName(request.name().trim());
        product.setDescription(request.description() == null || request.description().isBlank()
                ? null : request.description().trim());
        product.setUnitPrice(request.unitPrice().setScale(2, RoundingMode.HALF_UP));
        product.setTaxRate(request.taxRate().setScale(2, RoundingMode.HALF_UP));
    }
}
