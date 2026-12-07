package com.omar.beautycenter.sales.dto;

import com.omar.beautycenter.sales.Invoice;
import com.omar.beautycenter.sales.InvoiceItem;
import java.math.BigDecimal;
import java.util.List;

/** Minimal cashier response without cost or profit fields. */
public record QuickOrderResponse(
        Long invoiceId,
        String invoiceNumber,
        @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL) Integer dailyNo,
        BigDecimal total,
        List<QuickOrderLineResponse> lines,
        List<InvoiceDepartmentQueueResponse> departmentQueues,
        List<String> stockWarnings) {

    public static QuickOrderResponse from(Invoice invoice, List<InvoiceItem> items) {
        return from(invoice, items, List.of());
    }

    public static QuickOrderResponse from(Invoice invoice, List<InvoiceItem> items, List<String> warnings) {
        return new QuickOrderResponse(
                invoice.getId(),
                invoice.getInvoiceNumber(), invoice.getDailyNo(),
                invoice.getFinalTotal(),
                items.stream().map(QuickOrderLineResponse::from).toList(),
                InvoiceDepartmentQueueResponse.from(invoice), List.copyOf(warnings));
    }
}
