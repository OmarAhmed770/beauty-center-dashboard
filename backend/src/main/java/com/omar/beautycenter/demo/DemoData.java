package com.omar.beautycenter.demo;

import com.omar.beautycenter.closing.DailyClosingService;
import com.omar.beautycenter.closing.MonthlyRecordController;
import com.omar.beautycenter.closing.dto.CloseDailyRequest;
import com.omar.beautycenter.common.config.BusinessDay;
import java.nio.charset.StandardCharsets;
import java.time.YearMonth;
import java.util.List;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Profile("demo")
class DemoData implements ApplicationRunner {
    private final JdbcTemplate db;
    private final BusinessDay days;
    private final DailyClosingService closing;
    private final MonthlyRecordController monthly;
    DemoData(JdbcTemplate db, BusinessDay days, DailyClosingService closing, MonthlyRecordController monthly) {
        this.db = db;
        this.days = days;
        this.closing = closing;
        this.monthly = monthly;
    }
    @Override
    @Transactional(rollbackFor = Exception.class)
    public void run(ApplicationArguments args) throws Exception {
        db.execute("select pg_advisory_xact_lock(80311931)");
        if (!Boolean.TRUE.equals(db.queryForObject("select current_database() like '%demo%'", Boolean.class)))
            throw new IllegalStateException("Expected a demo database");
        // Flyway initializes these configuration tables even on an empty installation.
        var tables = db.queryForList("""
                select tablename from pg_tables where schemaname=current_schema()
                and tablename not in ('flyway_schema_history','business_profile','app_setup_state',
                                      'expense_categories','payment_methods')
                """, String.class);
        for (String table : tables) {
            String quoted = "\"" + table.replace("\"", "\"\"") + "\"";
            if (db.queryForObject("select exists(select 1 from " + quoted + ")", Boolean.class)) return;
        }
        if (db.queryForObject("select version <> 0 from business_profile where id=1", Boolean.class)) return;
        var today = days.today();
        db.queryForObject("select set_config('demo.today', ?, true)", String.class, today.toString());
        db.execute(new ClassPathResource("demo/fictional.sql").getContentAsString(StandardCharsets.UTF_8));
        var actor = UsernamePasswordAuthenticationToken.authenticated("demo-seeder", null,
                List.of(new SimpleGrantedAuthority("ROLE_OWNER")));
        var previous = SecurityContextHolder.getContext();
        var context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(actor);
        SecurityContextHolder.setContext(context);
        try {
            for (int offset = 1; offset <= 3; offset++) {
                var day = today.minusDays(offset);
                var expected = closing.preview(day).liveFinancials().expectedCashBalance();
                closing.close(day, new CloseDailyRequest(expected.max(java.math.BigDecimal.ZERO), "عرض تجريبي"));
            }
            for (int offset = 1; offset <= 2; offset++) monthly.save(YearMonth.from(today).minusMonths(offset), actor);
        } finally {
            SecurityContextHolder.setContext(previous);
        }
    }
}
