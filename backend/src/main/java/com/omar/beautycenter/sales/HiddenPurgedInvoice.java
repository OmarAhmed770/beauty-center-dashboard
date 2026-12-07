package com.omar.beautycenter.sales;

@jakarta.persistence.Entity
@jakarta.persistence.Table(name="hidden_purged_invoices")
@org.hibernate.annotations.Immutable
class HiddenPurgedInvoice {
    @jakarta.persistence.Id private Long id;
}
