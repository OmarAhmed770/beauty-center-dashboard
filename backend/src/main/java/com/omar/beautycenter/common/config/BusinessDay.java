package com.omar.beautycenter.common.config;

import java.time.*;
import java.time.format.DateTimeFormatter;
import java.time.format.ResolverStyle;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class BusinessDay {
    private static final ZoneId CAIRO = ZoneId.of("Africa/Cairo");
    private final Clock clock;
    private final LocalTime cutoff;
    public BusinessDay(Clock clock, @Value("${app.business-day-start}") String cutoff) {
        this.clock = clock;
        this.cutoff = LocalTime.parse(cutoff, DateTimeFormatter.ofPattern("HH:mm").withResolverStyle(ResolverStyle.STRICT));
    }
    public LocalDate of(Instant instant) {
        LocalDate date = instant.atZone(CAIRO).toLocalDate();
        return instant.isBefore(start(date)) ? date.minusDays(1) : date;
    }
    public LocalDate ofStored(LocalDateTime timestamp) { return of(timestamp.atZone(clock.getZone()).toInstant()); }
    public LocalDate today() { return of(clock.instant()); }
    public Instant start(LocalDate date) { return date.atTime(cutoff).atZone(CAIRO).toInstant(); }
    public LocalDateTime storedStart(LocalDate date) { return LocalDateTime.ofInstant(start(date), clock.getZone()); }
    public record Current(LocalDate date, long refreshInMillis) {}
    public Current current() {
        Instant now = clock.instant();
        LocalDate date = of(now);
        return new Current(date, Duration.between(now, start(date.plusDays(1))).toMillis() + 1);
    }
}
