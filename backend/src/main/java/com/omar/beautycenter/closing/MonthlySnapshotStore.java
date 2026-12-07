package com.omar.beautycenter.closing;

import com.fasterxml.jackson.databind.*;
import com.omar.beautycenter.common.error.BusinessRuleException;
import java.time.YearMonth;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class MonthlySnapshotStore {
    final JdbcTemplate db;
    final ObjectMapper json;
    MonthlySnapshotStore(JdbcTemplate db,ObjectMapper json){this.db=db;this.json=json;}
    public Optional<MonthlyClosingController.Monthly> read(YearMonth month,boolean onlyPurged) {
        return db.query("select payload from monthly_closing_snapshots where month_key=?"+(onlyPurged?" and purged_at is not null":""),
            (r,n)->{try{return json.readValue(r.getString(1),MonthlyClosingController.Monthly.class);}
            catch(java.io.IOException e){throw new IllegalStateException("Invalid saved monthly snapshot",e);}},month.toString()).stream().findFirst();
    }
    void lock(MonthPurgePlan plan) {
        // All writers (including imports and debt receipts) must finish before comparing/exporting/deleting.
        var tables=new TreeSet<>(plan.deletes.keySet());
        tables.addAll(List.of("monthly_closing_snapshots","hair_stock_movements","employee_transactions","salary_payments",
            "employee_attendances","cash_adjustments","customer_debts","debt_payments","employees","audit_logs"));
        db.execute("SET LOCAL lock_timeout='5s'");
        db.execute("LOCK TABLE "+String.join(",",tables)+" IN SHARE ROW EXCLUSIVE MODE");
    }
    void require(boolean ok,String message){if(!ok)throw new BusinessRuleException(message);}
}
