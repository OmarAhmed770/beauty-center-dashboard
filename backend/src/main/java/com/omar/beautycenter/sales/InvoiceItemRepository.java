package com.omar.beautycenter.sales;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.data.repository.Repository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface InvoiceItemRepository extends Repository<InvoiceItem, Long> {

    Optional<InvoiceItem> findById(Long id);

    List<InvoiceItem> findAllByInvoiceIdOrderById(Long invoiceId);

    long countByInvoiceId(Long invoiceId);

    // Configured hair lines store the weighed grams, not the number of installations.
    @Query("""
            select coalesce(sum(coalesce(i.consumedGrams, i.quantity)), 0) from InvoiceItem i
            where i.hairConfiguration is not null and i.invoice.businessDate between :from and :to
              and i.invoice.status in (COMPLETED, PARTIALLY_REFUNDED, REFUNDED)
            """)
    BigDecimal soldHairGrams(@Param("from") LocalDate from, @Param("to") LocalDate to);
    default BigDecimal soldHairGrams(LocalDate day) { return soldHairGrams(day, day); }

    <S extends InvoiceItem> S saveAndFlush(S item);

    void delete(InvoiceItem item);
}
