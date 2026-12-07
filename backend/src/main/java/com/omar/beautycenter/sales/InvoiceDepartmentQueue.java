package com.omar.beautycenter.sales;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;

/** Immutable receipt metadata, independent of later catalog edits. */
@Embeddable
public class InvoiceDepartmentQueue {
    @Column(name = "category_id", nullable = false, updatable = false)
    private Long categoryId;
    @Column(name = "category_name", nullable = false, updatable = false, length = 150)
    private String categoryName;
    @Column(name = "queue_date", nullable = false, updatable = false)
    private LocalDate queueDate;
    @Column(name = "queue_number", nullable = false, updatable = false)
    private long number;
    @Column(name = "item_ids", nullable = false, updatable = false, columnDefinition = "text")
    private String itemIds;

    protected InvoiceDepartmentQueue() { }

    InvoiceDepartmentQueue(Long categoryId, String categoryName, LocalDate queueDate,
            long number, List<Long> itemIds) {
        this.categoryId = categoryId;
        this.categoryName = categoryName;
        this.queueDate = queueDate;
        this.number = number;
        this.itemIds = itemIds.stream().map(String::valueOf).collect(Collectors.joining(","));
    }

    public Long getCategoryId() { return categoryId; }
    public String getCategoryName() { return categoryName; }
    public LocalDate getQueueDate() { return queueDate; }
    public long getNumber() { return number; }
    public List<Long> getItemIds() { return Arrays.stream(itemIds.split(",")).map(Long::valueOf).toList(); }
}
