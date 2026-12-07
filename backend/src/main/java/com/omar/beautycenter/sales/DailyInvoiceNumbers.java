package com.omar.beautycenter.sales;

import java.time.LocalDate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DailyInvoiceNumbers {
    private final JdbcTemplate db;
    public DailyInvoiceNumbers(JdbcTemplate db) { this.db = db; }

    @Transactional(propagation = Propagation.MANDATORY)
    public void assign(Invoice invoice) {
        LocalDate day = invoice.getBusinessDate();
        String advance = "UPDATE invoice_daily_counters SET last_no=last_no+1 WHERE business_date=?";
        if (db.update(advance, day) == 0) {
            // Serialize first-row creation only. The installation singleton always exists.
            db.queryForObject("SELECT id FROM app_setup_state WHERE id=1 FOR UPDATE", Long.class);
            if (db.update(advance, day) == 0)
                db.update("INSERT INTO invoice_daily_counters (business_date,last_no) VALUES (?,1)", day);
        }
        invoice.assignDailyNumber(day, db.queryForObject(
                "SELECT last_no FROM invoice_daily_counters WHERE business_date=?", Integer.class, day));
    }
}
