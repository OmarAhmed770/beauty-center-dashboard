package com.omar.beautycenter.sales.dto;

import com.omar.beautycenter.sales.Invoice;
import com.omar.beautycenter.sales.InvoiceStatus;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

public record InvoiceSummaryResponse(
        Long id,
        String invoiceNumber,
        @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL) Integer dailyNo,
        LocalDate businessDate,
        String customerName,
        String customerPhone,
        InvoiceStatus status,
        BigDecimal subtotal,
        BigDecimal discountTotal,
        BigDecimal finalTotal,
        BigDecimal refundedTotal,
        String createdBy,
        LocalDateTime createdAt,
        String completedBy,
        LocalDateTime completedAt, @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL) com.omar.beautycenter.sales.InvoiceDebts.Balance debt) {

    public static InvoiceSummaryResponse from(Invoice invoice, com.omar.beautycenter.sales.InvoiceDebts.Balance debt) {
        return new InvoiceSummaryResponse(
                invoice.getId(),
                invoice.getInvoiceNumber(), invoice.getDailyNo(),
                invoice.getBusinessDate(),
                invoice.getCustomerName(),
                invoice.getCustomerPhone(),
                invoice.getStatus(),
                invoice.getSubtotal(),
                invoice.getDiscountTotal(),
                invoice.getFinalTotal(),
                invoice.getRefundedTotal(),
                invoice.getCreatedBy(),
                invoice.getCreatedAt(),
                invoice.getCompletedBy(),
                invoice.getCompletedAt(), debt);
    }
}
