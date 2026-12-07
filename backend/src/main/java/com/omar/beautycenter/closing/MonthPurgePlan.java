package com.omar.beautycenter.closing;

import java.time.YearMonth;
import java.util.LinkedHashMap;
import java.util.Map;

/** Only internally generated ISO dates and fixed identifiers enter these predicates. */
final class MonthPurgePlan {
    final String dates, invoices, items, refunds, closings, movements;
    final Map<String,String> deletes = new LinkedHashMap<>();
    MonthPurgePlan(YearMonth month) {
        dates=" between DATE '"+month.atDay(1)+"' and DATE '"+month.atEndOfMonth()+"'";
        invoices="select id from invoices where business_date"+dates+" and not exists (select 1 from customer_debts d where d.invoice_id=invoices.id)"
            +" and not exists (select 1 from invoice_refunds r where r.invoice_id=invoices.id and not (r.business_date"+dates+"))";
        items="select id from invoice_items where invoice_id in ("+invoices+")";
        refunds="select id from invoice_refunds where invoice_id in ("+invoices+")";
        closings="select id from daily_closings where business_date"+dates;
        movements="invoice_item_id in ("+items+") or refund_id in ("+refunds+")";
        for(String table:new String[]{"closing_employee_bonuses","closing_debt_customers","daily_closing_expense_totals","daily_closing_payment_totals"})
            deletes.put(table,"closing_id in ("+closings+")");
        deletes.put("daily_closings","business_date"+dates);
        deletes.put("catalog_stock_sales","invoice_item_id in ("+items+")");
        deletes.put("invoice_refund_payments","refund_id in ("+refunds+")");
        for(String table:new String[]{"invoice_refunds","invoice_department_queues","invoice_payments","invoice_items"})
            deletes.put(table,"invoice_id in ("+invoices+")");
        deletes.put("invoices","id in ("+invoices+")");
        deletes.put("expenses","business_date"+dates);
    }
}
