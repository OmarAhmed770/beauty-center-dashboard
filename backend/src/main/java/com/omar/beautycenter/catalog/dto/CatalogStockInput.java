package com.omar.beautycenter.catalog.dto;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;

public record CatalogStockInput(@NotNull Boolean trackStock,
        @Digits(integer = 16, fraction = 3) BigDecimal stockQty,
        @Positive @Digits(integer = 16, fraction = 3) BigDecimal addQty,
        @PositiveOrZero @Digits(integer = 16, fraction = 3) BigDecimal lowStockLevel,
        @Digits(integer = 16, fraction = 3) BigDecimal expectedQty) {}
