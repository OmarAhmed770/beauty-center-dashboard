package com.omar.beautycenter.sales;

import com.omar.beautycenter.catalog.CatalogCategory;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import com.omar.beautycenter.common.config.BusinessDay;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.TreeMap;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class InvoiceQueueService {
    private final EntityManager entityManager;
    private final BusinessDay days;

    public InvoiceQueueService(EntityManager entityManager, BusinessDay days) {
        this.entityManager = entityManager;
        this.days = days;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void assign(Invoice invoice, List<InvoiceItem> items) {
        if (!invoice.getDepartmentQueues().isEmpty()) return;
        LocalDate day = invoice.getBusinessDate();
        var departments = items.stream().filter(item -> item.getCatalogItem() != null)
                .collect(Collectors.groupingBy(item -> item.getCatalogItem().getCategory().getId(),
                        TreeMap::new, Collectors.toList()));
        List<InvoiceDepartmentQueue> queues = new ArrayList<>();
        for (var department : departments.entrySet()) {
            // Database locks survive until the enclosing save transaction commits/rolls back.
            // Sorted category IDs avoid deadlocks for multi-department orders.
            CatalogCategory category = entityManager.find(CatalogCategory.class,
                    department.getKey(), LockModeType.PESSIMISTIC_WRITE);
            long savedOrders = entityManager.createQuery("""
                    SELECT COUNT(DISTINCT item.invoice.id) FROM InvoiceItem item
                    WHERE item.catalogItem.category.id = :categoryId
                      AND item.invoice.id <> :invoiceId
                      AND item.invoice.completedAt >= :start AND item.invoice.completedAt < :end
                    """, Long.class)
                    .setParameter("categoryId", category.getId()).setParameter("invoiceId", invoice.getId())
                    .setParameter("start", days.storedStart(day))
                    .setParameter("end", days.storedStart(day.plusDays(1)))
                    .getSingleResult();
            long lastNumber = entityManager.createQuery("""
                    SELECT COALESCE(MAX(queue.number), 0) FROM Invoice invoice
                    JOIN invoice.departmentQueues queue
                    WHERE queue.categoryId = :categoryId AND queue.queueDate = :day
                    """, Long.class)
                    .setParameter("categoryId", category.getId()).setParameter("day", day).getSingleResult();
            // Never reuse an issued number, even if a catalog item is later recategorized.
            queues.add(new InvoiceDepartmentQueue(category.getId(), category.getNameArabic(), day,
                    Math.max(savedOrders, lastNumber) + 1,
                    department.getValue().stream().map(InvoiceItem::getId).toList()));
        }
        invoice.assignDepartmentQueues(queues);
    }
}
