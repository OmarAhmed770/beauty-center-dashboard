-- A newly provisioned demo takes its dates from the application's Cairo business day.
do $fixtures$
declare
    today date := current_setting('demo.today')::date;
    month_start date;
    sale_day date;
    sale_time timestamp;
    category bigint;
    service catalog_items%rowtype;
    worker employees%rowtype;
    method payment_methods%rowtype;
    sale bigint;
    refund bigint;
    customer bigint;
    debt bigint;
    salary bigint;
    hair bigint;
    configuration bigint;
    price numeric;
    state text;
    labels text[] := array['رموش','أظافر جل','تصفيف الشعر','عناية بالبشرة','مكياج','إزالة الشعر','باديكير','عناية باليدين'];
    variants text[] := array['أساسي','سريع','كامل','مسائي','خفيف','موسمي','مناسبات','متقدم'];
begin
    update business_profile set business_name='Beauty Center Demo', phone='01000000001',
        address='١ شارع العرض التجريبي', receipt_information='إيصال عرض تجريبي' where id=1;
    for i in 1..8 loop
        insert into catalog_categories(name_arabic,name_english) values(labels[i],'Demo studio '||i) returning id into category;
        for k in 1..8 loop
            insert into catalog_items(code,name_arabic,name_english,item_type,category_id,current_selling_price,current_cost,
                                      track_stock,stock_qty,low_stock_level)
            values('DEMO-'||i||'-'||k, labels[i]||' '||variants[k], 'Studio '||i||' treatment '||k,'SERVICE',
                   category,60+10*i+5*k,10+2*k,k=8,case when k=8 then 45 end,case when k=8 then 8 end);
        end loop;
    end loop;
    insert into catalog_categories(name_arabic,name_english) values('شعر','Hair stock') returning id into category;
    for k in 1..3 loop
        insert into catalog_items(code,name_arabic,name_english,item_type,category_id,current_selling_price,current_cost)
            values('HAIR-'||k,'خصل تجريبية '||k,'Demo hair '||k,'HAIR_PRODUCT',category,150,35) returning id into hair;
        insert into hair_configurations(hair_item_id,brand,hair_length,unit_type,unit_selling_price,unit_cost,installation_fee,
            effective_date,stock_type,length_cm,alert_grams) values(hair,'Demo',(30+10*k)::text,'g',3,1,0,today-95,'مموج',30+10*k,100);
        insert into hair_product_stocks(hair_item_id,available_grams) values(hair,750);
    end loop;
    for i in 1..6 loop
        insert into employees(name,position,phone,pay_type,pay_rate) values(
            (array['نور','ورد','سما','ندى','قمر','سحر'])[i]||' التجريبية', labels[i], '0100000000'||i,'MONTHLY',4000+i*200)
            returning * into worker;
        insert into employee_attendances(employee_id,business_date,attendance_status,daily_wage_amount)
            select worker.id,today-n,case when n%9=0 then 'ABSENT' else 'PRESENT' end,0 from generate_series(0,65) n;
        insert into employee_transactions(employee_id,transaction_type,amount,business_date)
            values(worker.id,'BONUS',120,today-11),(worker.id,'DEDUCTION',30,today-10),(worker.id,'ADVANCE',300,today-9);
        month_start := (date_trunc('month',today)-interval '1 month')::date;
        insert into employee_transactions(employee_id,transaction_type,amount,business_date)
            values(worker.id,'PAYMENT',worker.pay_rate,month_start+27) returning id into salary;
        insert into salary_payments(employee_id,employee_name,amount,pay_type,pay_rate,period_from,period_to,present_days,
            absent_days,unmarked_days,gross,absence_deduction,calculated_amount,overlap_confirmed,paid_date,paid_at,paid_by,payment_transaction_id,client_request_id)
            values(worker.id,worker.name,worker.pay_rate,'MONTHLY',worker.pay_rate,month_start,month_start+27,28,0,0,
                   worker.pay_rate,0,worker.pay_rate,false,month_start+27,month_start+27,'demo',salary,'DEMO-SALARY-'||i);
    end loop;
    for m in 0..2 loop
        month_start := (date_trunc('month',today)- make_interval(months=>m))::date;
        for n in 1..30 loop
            sale_day := month_start + ((n-1)*(least(today,(month_start+interval '1 month - 1 day')::date)-month_start)/29);
            sale_time := sale_day + time '15:00' + make_interval(mins=>n);
            select * into service from catalog_items where code=case when n%7=0 then 'HAIR-'||(m+1)
                else 'DEMO-'||(1+(n+m)%8)||'-'||(1+n%8) end;
            select * into worker from employees order by id offset (n%6) limit 1;
            select * into method from payment_methods where code=case when n%3=0 then 'VISA' else 'CASH' end;
            price := service.current_selling_price;
            state := case n when 4 then 'CANCELLED' when 11 then 'REFUNDED' else 'COMPLETED' end;
            insert into invoices(invoice_number,business_date,customer_name,status,subtotal,final_total,refunded_total,
                completed_by,completed_at,cancelled_by,cancelled_at,cancellation_reason,created_at,updated_at,daily_no,numbering_date)
                values('DEMO-'||to_char(month_start,'YYYYMM')||'-'||n,sale_day,'زائرة تجريبية '||n,state,price,price,
                    case when state='REFUNDED' then price else 0 end,'demo',sale_time,case when n=4 then 'demo' end,
                    case when n=4 then sale_time end,case when n=4 then 'إلغاء تجريبي' end,sale_time,sale_time,n,sale_day) returning id into sale;
            select id into configuration from hair_configurations where hair_item_id=service.id;
            insert into invoice_items(invoice_id,catalog_item_id,hair_configuration_id,consumed_grams,item_code_snapshot,
                item_name_arabic_snapshot,item_name_english_snapshot,item_type_snapshot,quantity,unit_original_selling_price,
                unit_cost_snapshot,line_subtotal,final_line_total,employee_id,employee_name_snapshot)
                values(sale,service.id,configuration,case when configuration is not null then 50 end,service.code,service.name_arabic,
                       service.name_english,service.item_type,1,price,service.current_cost,price,price,worker.id,worker.name);
            if n<>4 then
                insert into invoice_payments(invoice_id,payment_method_id,payment_method_code_snapshot,payment_method_name_arabic_snapshot,
                    payment_method_name_english_snapshot,payment_method_type_snapshot,amount,created_at)
                    values(sale,method.id,method.code,method.display_name_arabic,method.display_name_english,method.payment_type,
                           case when n=8 then 10 else price end,sale_time);
            end if;
            if n=11 then
                insert into invoice_refunds(invoice_id,business_date,amount,reason,created_at) values(sale,sale_day,price,'استرداد تجريبي',sale_time) returning id into refund;
                insert into invoice_refund_payments(refund_id,payment_method_id,payment_method_code_snapshot,payment_method_name_arabic_snapshot,
                    payment_method_name_english_snapshot,payment_method_type_snapshot,amount,created_at)
                    values(refund,method.id,method.code,method.display_name_arabic,method.display_name_english,method.payment_type,price,sale_time);
            elsif n=8 then
                insert into customers(name,phone) values('زائرة تجريبية '||m,'0100000001'||m) returning id into customer;
                insert into customer_debts(invoice_id,customer_id,total_amount,initial_paid,status,created_at,created_by)
                    values(sale,customer,price,10,case when m=2 then 'SETTLED' else 'OPEN' end,sale_time,'demo') returning id into debt;
                insert into debt_payments(debt_id,amount,payment_method_id,paid_at,paid_by)
                    values(debt,case when m=2 then price-10 else 15 end,method.id,sale_time,'demo');
            end if;
        end loop;
        insert into expenses(category_id,category_name_arabic,category_name_english,amount,business_date,payment_method_id,
            payment_method_code,payment_method_name_arabic,payment_method_name_english,payment_method_type,description)
            select c.id,c.name_arabic,c.name_english,180,month_start,method.id,method.code,method.display_name_arabic,
                   method.display_name_english,method.payment_type,'مستهلكات العرض' from expense_categories c order by c.id limit 1;
    end loop;
end
$fixtures$;
