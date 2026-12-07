package com.omar.beautycenter.report;

import com.omar.beautycenter.common.config.BusinessDay;
import java.time.*;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.assertThat;

class BusinessDayBoundaryTest {
    private final ZoneId cairo = ZoneId.of("Africa/Cairo");
    private BusinessDay at(String local, String cutoff) {
        return new BusinessDay(Clock.fixed(LocalDateTime.parse(local).atZone(cairo).toInstant(), cairo), cutoff);
    }
    @Test void monthAndDayChangeAtTheConfiguredWallTime() {
        for (String time : new String[]{"2040-01-31T23:50","2040-02-01T01:30","2040-02-01T06:59:59"}) {
            var days = at(time, "07:00");
            assertThat(days.today()).isEqualTo("2040-01-31");
            assertThat(new DateRangeResolver(days).resolve(DashboardFilter.CURRENT_MONTH,null,null))
                .isEqualTo(new DateRange(LocalDate.parse("2040-01-01"),days.today()));
        }
        assertThat(at("2040-02-01T07:00","07:00").today()).isEqualTo("2040-02-01");
        assertThat(at("2040-02-01T07:00","08:30").today()).isEqualTo("2040-01-31");
    }
    @Test void boundsPartitionBothCairoDstTransitions() {
        var days = at("2026-01-01T12:00","07:00");
        var transition = cairo.getRules().nextTransition(Instant.parse("2026-01-01T00:00:00Z"));
        for(int i=0;i<2;i++) {
            var instant = transition.getInstant();
            var day = days.of(instant);
            assertThat(days.of(instant.minusSeconds(1))).isEqualTo(day);
            assertThat(days.of(days.start(day))).isEqualTo(day);
            assertThat(days.of(days.start(day.plusDays(1)).minusNanos(1))).isEqualTo(day);
            assertThat(days.of(days.start(day.plusDays(1)))).isEqualTo(day.plusDays(1));
            transition = cairo.getRules().nextTransition(instant.plusSeconds(1));
        }
    }
}
