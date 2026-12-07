package com.omar.beautycenter.sales.dto;

import com.omar.beautycenter.common.EgyptianMobile;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public record CreateDraftInvoiceRequest(
        @NotNull(message = "Business date is required.")
        LocalDate businessDate,

        @Size(max = 150, message = "Customer name must not exceed 150 characters.")
        String customerName,

        @jakarta.validation.constraints.Pattern(regexp=EgyptianMobile.FORMAT, message=EgyptianMobile.MESSAGE)
        String customerPhone,

        @Size(max = 2000, message = "Notes must not exceed 2000 characters.")
        String notes) {
    public CreateDraftInvoiceRequest { customerPhone = EgyptianMobile.clean(customerPhone); }

}
