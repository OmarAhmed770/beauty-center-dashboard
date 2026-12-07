package com.omar.beautycenter.catalog;

import com.omar.beautycenter.common.error.BusinessRuleException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import com.omar.beautycenter.common.config.BusinessDay;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/hair-stock/lines")
@PreAuthorize("@permissionAccess.has('SERVICES_AND_PRICES')")
@Transactional
public class HairStockLineController {
    private final CatalogCategoryRepository categories;
    private final CatalogItemRepository items;
    private final HairConfigurationRepository configs;
    private final HairStockService stocks;
    private final BusinessDay days;

    public HairStockLineController(CatalogCategoryRepository categories, CatalogItemRepository items,
                                   HairConfigurationRepository configs, HairStockService stocks, BusinessDay days) {
        this.categories = categories;
        this.items = items;
        this.configs = configs;
        this.stocks = stocks;
        this.days = days;
    }

    public record Create(@NotBlank @Size(max=65) String type, @Size(max=40) String length,
                         @NotNull @PositiveOrZero @Digits(integer=16,fraction=3) BigDecimal grams,
                         @PositiveOrZero @Digits(integer=16,fraction=3) BigDecimal alertGrams) {}
    public record Update(@PositiveOrZero @Digits(integer=16,fraction=3) BigDecimal grams, boolean add,
                         @PositiveOrZero @Digits(integer=16,fraction=3) BigDecimal alertGrams, Boolean active) {}

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Long create(@Valid @RequestBody Create input) {
        String type = input.type().strip();
        String length = input.length() == null ? "" : input.length().strip();
        if (length.equals("—")) throw new BusinessRuleException("اترك الطول فارغًا إذا لم يكن محددًا.");
        String storedLength = length.isEmpty() ? "—" : length;
        if (configs.existsByStockTypeAndLength(type, storedLength))
            throw new BusinessRuleException("هذا النوع والطول موجودان بالفعل؛ عدّل الرصيد الموجود.");
        CatalogCategory category = categories.findByNameArabicIgnoreCase("شعر").orElseGet(() ->
                categories.saveAndFlush(new CatalogCategory("شعر", "Hair stock lines", true, null)));
        if (!category.isActive()) throw new BusinessRuleException("فعّل قسم شعر أولاً.");
        String label = length.isEmpty() ? type : type + " " + length;
        var zero = BigDecimal.ZERO;
        var item = items.saveAndFlush(new CatalogItem("HSL-" + UUID.randomUUID().toString().toUpperCase(java.util.Locale.ROOT), label, label,
                CatalogItemType.HAIR_PRODUCT, category, zero, zero, true, null));
        var config = new HairConfiguration(item, type, storedLength, null, "g", zero, zero, zero,
                null, true, days.today());
        Integer cm = length.equals("متر") ? Integer.valueOf(100) : length.matches("[0-9]{1,5}") ? Integer.valueOf(length) : null;
        config.markStockLine(type, cm, input.alertGrams());
        configs.saveAndFlush(config);
        stocks.openStock(item, input.grams(), "رصيد افتتاحي");
        return config.getId();
    }

    @PatchMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void update(@PathVariable long id, @Valid @RequestBody Update input) {
        var config = configs.findById(id).filter(c -> c.getStockType() != null)
                .orElseThrow(() -> new BusinessRuleException("إعداد المخزون غير موجود."));
        var item = config.getHairItem();
        if (input.grams() != null) {
            stocks.updateLineBalance(item, input.grams(), input.add());
            config.setAlertGrams(input.alertGrams());
        }
        if (input.active() != null) {
            config.setActive(input.active());
            item.setActive(input.active());
        }
    }
}
