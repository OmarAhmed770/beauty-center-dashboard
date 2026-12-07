package com.omar.beautycenter.sales;

import com.omar.beautycenter.sales.dto.CreateQuickOrderRequest.DebtRequest;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import com.omar.beautycenter.common.error.BusinessRuleException;

@Component
public class InvoiceDebts {
    private final JdbcTemplate db;
    public InvoiceDebts(JdbcTemplate db) { this.db = db; }
    public record Balance(BigDecimal initialPaid, BigDecimal paid, BigDecimal remaining, String status) {}
    public Balance get(long invoice) {
        return db.query("select * from debt_balances where invoice_id=?", (rs,n) ->
                new Balance(rs.getBigDecimal("initial_paid"), rs.getBigDecimal("total_amount").subtract(rs.getBigDecimal("remaining")),
                        rs.getBigDecimal("remaining"),rs.getString("status")),invoice).stream().findFirst().orElse(null);
    }
    public void create(Invoice i, DebtRequest d, String actor, LocalDateTime now) {
        if (d.customerName().isBlank() || d.paidNow().signum()<0
                || d.paidNow().compareTo(i.getFinalTotal())>=0) throw new BusinessRuleException("راجع بيانات المديونية والمدفوع الآن");
        String key=d.customerPhone();
        List<Long> ids=customers(key);
        if (ids.isEmpty()) {
            db.queryForObject("select id from app_setup_state where id=1 for update",Long.class);
            ids=customers(key);
            if (ids.isEmpty()) {
                db.update("insert into customers(name,phone,created_at) values(?,?,?)",d.customerName().strip(),key,now);
                ids=customers(key);
            }
        }
        db.update("insert into customer_debts(invoice_id,customer_id,total_amount,initial_paid,status,created_at,created_by) values(?,?,?,?,'OPEN',?,?)",
                i.getId(),ids.get(0),i.getFinalTotal(),d.paidNow(),now,actor);
    }
    private List<Long> customers(String phone) {
        return db.queryForList("select id from customers where right(phone,10)=right(?,10) order by case when phone=? then 0 else 1 end,id",Long.class,phone,phone);
    }
    public void cancel(long invoice) { db.update("update customer_debts set status='CANCELLED' where invoice_id=?",invoice); }
}
