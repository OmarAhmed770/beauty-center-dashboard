package com.omar.beautycenter.sales;

import com.omar.beautycenter.common.config.BusinessDay;

import com.omar.beautycenter.closing.BusinessDateWriteGuard;
import com.omar.beautycenter.common.error.BusinessRuleException;
import com.omar.beautycenter.common.error.NotFoundException;
import com.omar.beautycenter.payment.PaymentMethodService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.security.Principal;
import java.time.*;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/debts")
@PreAuthorize("@permissionAccess.has('MANAGE_DEBTS')")
public class DebtController {
    private final JdbcTemplate db;
    private final Clock clock;
    private final BusinessDay days;
    private final BusinessDateWriteGuard guard;
    private final PaymentMethodService methods;
    public DebtController(JdbcTemplate db, Clock clock, BusinessDay days, BusinessDateWriteGuard guard, PaymentMethodService methods) {
        this.db=db; this.clock = clock; this.days = days; this.guard=guard; this.methods=methods;
    }
    public record Payment(@NotNull @Positive @Digits(integer=17,fraction=2) BigDecimal amount,
                          @NotNull Long paymentMethodId,@Size(max=500) String note) {}
    public record Cancellation(@NotBlank @Size(max=500) String reason) {}
    @GetMapping
    public List<Map<String,Object>> list() {
        return db.queryForList("""
            select b.id,c.id as customer_id,c.name,c.phone,i.daily_no,i.invoice_number,i.business_date,
            b.total_amount,b.initial_paid,b.remaining,b.status,b.created_at,b.created_by
            from debt_balances b join customers c on c.id=b.customer_id join invoices i on i.id=b.invoice_id
            order by c.name,c.id,i.business_date desc,b.id desc
            """);
    }
    @GetMapping("/{id}/history")
    public List<Map<String,Object>> history(@PathVariable long id) {
        return db.queryForList("""
            select p.id,p.amount,p.paid_at,p.paid_by,p.cancelled,p.note,p.cancel_reason,p.cancelled_by,p.cancelled_at,
            m.display_name_arabic as method,b.total_amount-b.initial_paid-(select sum(x.amount) from debt_payments x
            where x.debt_id=b.id and x.id<=p.id and (not x.cancelled or x.cancelled_at>p.paid_at)) as remaining_after
            from debt_payments p join customer_debts b on b.id=p.debt_id join payment_methods m on m.id=p.payment_method_id
            where p.debt_id=? union all
            select cast(null as bigint),coalesce(ip.amount,0),d.created_at,d.created_by,false,null,null,null,null,
            ip.payment_method_name_arabic_snapshot,d.total_amount-d.initial_paid
            from customer_debts d left join invoice_payments ip on ip.invoice_id=d.invoice_id where d.id=?
            order by paid_at,id
            """,id,id);
    }
    @PostMapping("/{id}/payments")
    @Transactional
    public void pay(@PathVariable long id,@Valid @RequestBody Payment p,Principal actor) {
        var now=LocalDateTime.now(clock);
        guard.assertWritable(days.ofStored(now));
        if (!"OPEN".equals(lock(id))) throw new BusinessRuleException("المديونية غير مفتوحة");
        var remaining=db.queryForObject("select remaining from debt_balances where id=?",BigDecimal.class,id);
        if (p.amount().compareTo(remaining)>0) throw new BusinessRuleException("المبلغ أكبر من المتبقي");
        methods.getActiveEntityById(p.paymentMethodId());
        db.update("insert into debt_payments(debt_id,amount,payment_method_id,paid_at,paid_by,note) values(?,?,?,?,?,?)",
                id,p.amount(),p.paymentMethodId(),now,actor.getName(),p.note());
        if (p.amount().compareTo(remaining)==0) db.update("update customer_debts set status='SETTLED' where id=?",id);
    }
    @PostMapping("/{id}/payments/{payment}/cancel")
    @Transactional
    public void cancel(@PathVariable long id,@PathVariable long payment,@Valid @RequestBody Cancellation c,Principal actor) {
        var dates=db.queryForList("select paid_at from debt_payments where id=? and debt_id=?",LocalDateTime.class,payment,id);
        if(dates.isEmpty()) throw new NotFoundException("الدفعة غير موجودة");
        guard.assertWritable(days.ofStored(dates.get(0)));
        if("CANCELLED".equals(lock(id))) throw new BusinessRuleException("الفاتورة ملغاة");
        if(db.update("update debt_payments set cancelled=true,cancel_reason=?,cancelled_at=?,cancelled_by=? where debt_id=? and id=? and not cancelled",
                c.reason().strip(),LocalDateTime.now(clock),actor.getName(),id,payment)!=1) throw new BusinessRuleException("الدفعة ملغاة بالفعل");
        db.update("update customer_debts set status='OPEN' where id=?",id);
    }
    private String lock(long id) {
        return db.queryForList("select status from customer_debts where id=? for update",String.class,id)
                .stream().findFirst().orElseThrow(()->new NotFoundException("المديونية غير موجودة"));
    }
}
