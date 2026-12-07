package com.omar.beautycenter.catalog;

import com.omar.beautycenter.catalog.dto.CatalogStockInput;
import com.omar.beautycenter.common.error.BusinessRuleException;
import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import java.math.BigDecimal;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;

@Embeddable
public class CatalogStockFields {
    @Column(name = "track_stock", nullable = false)
    private boolean trackStock;
    @Column(name = "stock_qty", precision = 19, scale = 3)
    private BigDecimal stockQty;
    @Column(name = "low_stock_level", precision = 19, scale = 3)
    private BigDecimal lowStockLevel;

    public record Settings(boolean trackStock, BigDecimal stockQty, BigDecimal lowStockLevel) {}

    private static boolean mayManage() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getAuthorities().stream().anyMatch(a ->
                "ROLE_OWNER".equals(a.getAuthority()) || "ROLE_ADMIN".equals(a.getAuthority()));
    }

    public Settings settings() {
        return mayManage() ? new Settings(trackStock, stockQty, lowStockLevel) : null;
    }

    public boolean isTracked() { return trackStock; }
    public BigDecimal quantity() { return stockQty; }
    public BigDecimal lowLevel() { return lowStockLevel; }
    void adjust(BigDecimal delta) { stockQty = stockQty.add(delta); }

    public String badge() {
        if (!trackStock) return null;
        if (stockQty.signum() <= 0) return "نفد";
        if (lowStockLevel != null && stockQty.compareTo(lowStockLevel) <= 0) return "منخفض";
        return "المخزون: " + stockQty.stripTrailingZeros().toPlainString();
    }

    public void configure(CatalogStockInput input, boolean hair) {
        if (input == null) return;
        if (!mayManage()) throw new AccessDeniedException("Stock settings require an owner or admin.");
        if (hair) throw new BusinessRuleException("مخزون الشعر يُدار بالجرام من إعدادات الشعر.");
        if (input.trackStock()) {
            if (input.addQty() != null && input.stockQty() != null)
                throw new BusinessRuleException("اختر إما إضافة كمية أو تعيين الرصيد.");
            if (input.expectedQty() != null && (stockQty == null || input.expectedQty().compareTo(stockQty) != 0))
                throw new BusinessRuleException("رصيد المخزون اتغيّر. افتح الصنف أو القسم مرة تانية.");
            if (input.stockQty() != null) stockQty = input.stockQty();
            if (input.addQty() != null) stockQty = (stockQty == null ? BigDecimal.ZERO : stockQty).add(input.addQty());
            if (stockQty == null) throw new BusinessRuleException("أدخل كمية المخزون.");
            if (stockQty.abs().compareTo(BigDecimal.TEN.pow(16)) >= 0)
                throw new BusinessRuleException("كمية المخزون أكبر من المسموح.");
            lowStockLevel = input.lowStockLevel();
        }
        trackStock = input.trackStock(); // Retain the original pool even when disabled (late cancellations).
    }
}
