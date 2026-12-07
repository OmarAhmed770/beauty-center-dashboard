package com.omar.beautycenter.common.config;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class BusinessDayController {
    private final BusinessDay days;
    public BusinessDayController(BusinessDay days) { this.days = days; }
    @GetMapping("/api/v1/business-day")
    public BusinessDay.Current current() { return days.current(); }
}
