package com.omar.beautycenter.sales.dto;

import com.omar.beautycenter.sales.Invoice;
import java.time.LocalDate;
import java.util.List;

public record InvoiceDepartmentQueueResponse(
        Long categoryId, String categoryName, LocalDate queueDate, long number, List<Long> itemIds) {
    public static List<InvoiceDepartmentQueueResponse> from(Invoice invoice) {
        if (invoice.getDepartmentQueues().isEmpty()) return null;
        return invoice.getDepartmentQueues().stream().map(queue -> new InvoiceDepartmentQueueResponse(
                queue.getCategoryId(), queue.getCategoryName(), queue.getQueueDate(),
                queue.getNumber(), queue.getItemIds())).toList();
    }
}
