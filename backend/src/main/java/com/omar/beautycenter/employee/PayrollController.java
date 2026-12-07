package com.omar.beautycenter.employee;

import com.omar.beautycenter.common.dto.PageResponse;
import com.omar.beautycenter.employee.dto.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.LocalDate;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/payroll")
@Validated
public class PayrollController {
    private final PayrollService service;
    public PayrollController(PayrollService service) { this.service = service; }
    @GetMapping("/employees") public List<PayrollPreviewResponse> employees() { return service.employees(); }
    @GetMapping("/employees/{id}/preview") public PayrollPreviewResponse preview(@PathVariable @Positive Long id,
            @RequestParam(required = false) LocalDate fromDate, @RequestParam(required = false) LocalDate toDate) {
        return service.preview(id, fromDate, toDate);
    }
    @PostMapping("/payments") @ResponseStatus(HttpStatus.CREATED)
    public SalaryPaymentResponse pay(@Valid @RequestBody PaySalaryRequest request) { return service.pay(request); }
    @GetMapping("/payments") public PageResponse<SalaryPaymentResponse> history(
            @RequestParam(required = false) Long employeeId, @RequestParam(required = false) LocalDate fromDate,
            @RequestParam(required = false) LocalDate toDate, @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return service.history(employeeId, fromDate, toDate, page, size);
    }
}
