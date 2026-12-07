package com.omar.beautycenter.closing;

import com.omar.beautycenter.common.config.BusinessDay;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class ClosingDebts {
    public record Customer(long invoiceId,String name,String code,BigDecimal remaining) {}
    public record Summary(BigDecimal creditMethodTotal, BigDecimal deferredSales, BigDecimal collections,
                          BigDecimal actualCollected, List<Customer> customers, BigDecimal outstanding) {}
    private final JdbcTemplate db;
    private final BusinessDay days;
    public ClosingDebts(JdbcTemplate db, BusinessDay days) { this.db=db; this.days=days; }
    public Summary live(LocalDate day, BigDecimal sales) {
        // One statement: the list, outstanding portfolio and collections see the same committed payments.
        return db.query("""
            SELECT t.id,t.customer_name,t.invoice_number,t.daily_no,t.remaining,t.deferred,
                   balances.outstanding, receipts.collected
            FROM (SELECT COALESCE(SUM(remaining),0) AS outstanding FROM debt_balances WHERE status='OPEN') balances
            CROSS JOIN (SELECT COALESCE(SUM(p.amount),0) AS collected FROM debt_payments p
                JOIN customer_debts d ON d.id=p.debt_id WHERE NOT p.cancelled AND d.status<>'CANCELLED'
                AND p.paid_at>=? AND p.paid_at<?) receipts
            LEFT JOIN (SELECT i.id,i.customer_name,i.invoice_number,i.daily_no,b.remaining,b.total_amount-b.initial_paid AS deferred
                FROM debt_balances b JOIN invoices i ON i.id=b.invoice_id
                WHERE i.business_date=? AND b.status<>'CANCELLED') t ON 1=1 ORDER BY t.id
            """, rs -> {
                rs.next();
                BigDecimal outstanding = rs.getBigDecimal("outstanding"), collected = rs.getBigDecimal("collected");
                BigDecimal deferred = BigDecimal.ZERO;
                var customers = new java.util.ArrayList<Customer>();
                do {
                    if (rs.getObject("id") == null) continue;
                    customers.add(new Customer(rs.getLong("id"), rs.getString("customer_name"),
                            rs.getObject("daily_no")==null ? rs.getString("invoice_number") : rs.getString("daily_no"),
                            rs.getBigDecimal("remaining")));
                    deferred = deferred.add(rs.getBigDecimal("deferred"));
                } while (rs.next());
                if (customers.isEmpty() && collected.signum()==0 && outstanding.signum()==0) return null;
                return new Summary(deferred,deferred,collected,sales.subtract(deferred).add(collected),customers,outstanding);
            }, days.storedStart(day),days.storedStart(day.plusDays(1)),day);
    }
    public void save(long id,Summary s) {
        if(s==null) return;
        db.update("update daily_closings set credit_method_total=?, deferred_sales=?, debt_collections=?, actual_collected=?, outstanding_debts=? where id=?",
                s.creditMethodTotal(),s.deferredSales(),s.collections(),s.actualCollected(),s.outstanding(),id);
        for(var c:s.customers()) db.update("insert into closing_debt_customers(closing_id,invoice_id,customer_name,invoice_code,remaining) values(?,?,?,?,?)",
                id,c.invoiceId(),c.name(),c.code(),c.remaining());
    }
    public Summary saved(long id) {
        var sums=db.query("select credit_method_total,deferred_sales,debt_collections,actual_collected,outstanding_debts from daily_closings where id=? and deferred_sales is not null",
                (rs,n)->new BigDecimal[]{rs.getBigDecimal(1),rs.getBigDecimal(2),rs.getBigDecimal(3),rs.getBigDecimal(4),rs.getBigDecimal(5)},id);
        if(sums.isEmpty()) return null;
        var s=sums.get(0);
        return new Summary(s[0],s[1],s[2],s[3],db.query("select invoice_id,customer_name,invoice_code,remaining from closing_debt_customers where closing_id=? order by invoice_id",
                (rs,n)->new Customer(rs.getLong(1),rs.getString(2),rs.getString(3),rs.getBigDecimal(4)),id),s[4]);
    }
}
