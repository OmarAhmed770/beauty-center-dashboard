package com.omar.beautycenter.catalog;

import com.omar.beautycenter.common.error.BusinessRuleException;
import com.omar.beautycenter.sales.InvoiceItem;
import com.omar.beautycenter.sales.dto.CreateInvoiceRefundRequest.StockReturn;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(propagation = Propagation.MANDATORY)
public class CatalogStockService {
    private final EntityManager em;
    private final JdbcTemplate jdbc;

    public CatalogStockService(EntityManager em, JdbcTemplate jdbc) {
        this.em = em;
        this.jdbc = jdbc;
    }

    // Refresh under lock: catalog records may already be cached from pricing the draft.
    public void deduct(List<InvoiceItem> lines) {
        var items = lines.stream().map(InvoiceItem::getCatalogItem).filter(item -> item != null).distinct().toList();
        var categories = new TreeSet<Long>();
        var itemIds = new TreeSet<Long>();
        items.forEach(item -> itemIds.add(item.getId()));
        lock(CatalogItem.class, itemIds);
        items.forEach(item -> categories.add(item.getCategory().getId()));
        lock(CatalogCategory.class, categories); // same department order as the queue service
        for (InvoiceItem line : lines) {
            CatalogItem item = line.getCatalogItem();
            if (item == null || item.getItemType() == CatalogItemType.HAIR_PRODUCT || line.getHairConfiguration() != null) continue;
            boolean own = item.getStock().isTracked();
            CatalogStockFields stock = own ? item.getStock() : item.getCategory().getStock();
            if (!stock.isTracked()) continue;
            stock.adjust(line.getQuantity().negate()); // a shortage is advisory, including negative balances
            String warning = stock.quantity().signum() <= 0 ? "نفد مخزون " + line.getItemNameArabicSnapshot()
                    : stock.lowLevel() != null && stock.quantity().compareTo(stock.lowLevel()) <= 0
                    ? "مخزون منخفض: " + line.getItemNameArabicSnapshot() : null;
            jdbc.update("""
                    INSERT INTO catalog_stock_sales (invoice_item_id, item_pool_id, category_pool_id, sold_qty, warning)
                    VALUES (?, ?, ?, ?, ?)
                    """, line.getId(), own ? item.getId() : null, own ? null : item.getCategory().getId(),
                    line.getQuantity(), warning);
        }
    }

    public List<String> warnings(Long invoiceId) {
        return jdbc.queryForList("""
                SELECT DISTINCT s.warning FROM catalog_stock_sales s JOIN invoice_items i ON i.id = s.invoice_item_id
                WHERE i.invoice_id = ? AND s.warning IS NOT NULL ORDER BY s.warning
                """, String.class, invoiceId);
    }

    public void cancel(Long invoiceId) { restore(invoiceId, null); }

    public void returnItems(Long invoiceId, List<StockReturn> returns) {
        if (returns == null || returns.isEmpty()) return; // money-only refunds are not physical returns
        var quantities = new HashMap<Long, BigDecimal>();
        for (var entry : returns) {
            if (entry == null || entry.invoiceItemId() == null || entry.quantity() == null || entry.quantity().signum() <= 0
                    || entry.quantity().stripTrailingZeros().scale() > 3
                    || quantities.put(entry.invoiceItemId(), entry.quantity()) != null)
                throw new BusinessRuleException("بيانات كمية المرتجع غير صحيحة أو البند مكرر.");
        }
        restore(invoiceId, quantities);
    }

    private record Allocation(long line, Long item, Long category, BigDecimal remaining) {}

    // Cancellation and refund callers hold the invoice lock. Never infer physical units from a money amount.
    private void restore(Long invoiceId, Map<Long, BigDecimal> requested) {
        var allocations = jdbc.query("""
                SELECT s.* FROM catalog_stock_sales s JOIN invoice_items i ON i.id = s.invoice_item_id
                WHERE i.invoice_id = ? ORDER BY s.invoice_item_id
                """, (r, n) -> new Allocation(r.getLong("invoice_item_id"), r.getObject("item_pool_id", Long.class),
                        r.getObject("category_pool_id", Long.class), r.getBigDecimal("sold_qty").subtract(r.getBigDecimal("restored_qty"))),
                invoiceId);
        var categories = new TreeSet<Long>();
        var items = new TreeSet<Long>();
        allocations.forEach(a -> { if (a.item == null) categories.add(a.category); else items.add(a.item); });
        lock(CatalogItem.class, items);
        lock(CatalogCategory.class, categories);
        for (var a : allocations) {
            BigDecimal quantity = requested == null ? a.remaining : requested.remove(a.line);
            if (quantity == null || quantity.signum() == 0) continue;
            if (quantity.compareTo(a.remaining) > 0) throw new BusinessRuleException("المرتجع أكبر من الكمية المباعة المتبقية.");
            var stock = a.item == null ? em.find(CatalogCategory.class, a.category).getStock()
                    : em.find(CatalogItem.class, a.item).getStock();
            stock.adjust(quantity);
            jdbc.update("UPDATE catalog_stock_sales SET restored_qty = restored_qty + ? WHERE invoice_item_id = ?", quantity, a.line);
        }
        if (requested != null && !requested.isEmpty()) throw new BusinessRuleException("البند غير مرتبط بمخزون هذه الفاتورة.");
    }

    private <T> void lock(Class<T> type, TreeSet<Long> ids) {
        ids.forEach(id -> em.refresh(em.find(type, id), LockModeType.PESSIMISTIC_WRITE));
    }
}
