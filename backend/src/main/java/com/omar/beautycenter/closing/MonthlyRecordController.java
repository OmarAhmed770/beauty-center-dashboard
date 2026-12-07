package com.omar.beautycenter.closing;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.omar.beautycenter.common.config.BusinessDay;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.io.*;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.*;
import java.util.*;
import java.util.zip.GZIPOutputStream;

@RestController
@RequestMapping("/api/v1/closings/monthly/record")
@PreAuthorize("hasRole('OWNER')")
public class MonthlyRecordController {
    private final MonthlySnapshotStore store;
    private final MonthlyClosingController calculator;
    private final BusinessDay days;
    private final Path folder;
    public MonthlyRecordController(MonthlySnapshotStore store, MonthlyClosingController calculator, BusinessDay days,
        @Value("${app.monthly-export-folder:${MONTHLY_EXPORT_FOLDER:./exports}}") String folder){
        this.store=store;this.calculator=calculator;this.days=days;this.folder=Path.of(folder).toAbsolutePath().normalize();
    }
    private void past(YearMonth m){store.require(m.isBefore(YearMonth.from(days.today())),"اختر شهراً منتهياً");}
    private Path target(YearMonth m){
        Path path=folder.resolve("month-"+m+".json.gz");
        for(int i=1;Files.exists(path);i++)path=folder.resolve("month-"+m+"-"+i+".json.gz");
        return path;
    }
    private long count(String table,String condition){
        return store.db.queryForObject("select count(*) from "+table+" where "+condition,Long.class);
    }
    private Map<String,Long> counts(MonthPurgePlan p){
        var out=new LinkedHashMap<String,Long>();p.deletes.forEach((t,w)->out.put(t,count(t,w)));return out;
    }
    private long retained(MonthPurgePlan p){return count("invoices","business_date"+p.dates+" and id not in ("+p.invoices+")");}
    @RequestMapping(value="/purged-months",method=RequestMethod.GET)
    @PreAuthorize("isAuthenticated()")
    public List<String> purgedMonths(){return store.db.queryForList("select month_key from monthly_closing_snapshots where purged_at is not null",String.class);}
    @GetMapping
    @PreAuthorize("hasAnyRole('OWNER','ADMIN')")
    public Map<String,Object> status(@RequestParam YearMonth month,org.springframework.security.core.Authentication actor) throws Exception {
        var out=new LinkedHashMap<String,Object>();
        store.db.query("select created_at,created_by,purged_at,purge_summary,printed_confirmed_at,purged_by,source_hash from monthly_closing_snapshots where month_key=?",
            (RowCallbackHandler)r->{out.put("createdAt",r.getTimestamp(1).toLocalDateTime());out.put("createdBy",r.getString(2));
              out.put("purged",r.getTimestamp(3)!=null);out.put("summary",r.getString(4));
              out.put("purgedAt",r.getObject(3,LocalDateTime.class));out.put("printedAt",r.getObject(5,LocalDateTime.class));out.put("purgedBy",r.getString(6));out.put("hash",r.getString(7));},month.toString());
        if(out.containsKey("createdAt")&&!Boolean.TRUE.equals(out.get("purged"))&&actor.getAuthorities().stream().anyMatch(a->a.getAuthority().equals("ROLE_OWNER"))){
            var p=new MonthPurgePlan(month);out.put("counts",counts(p));out.put("retained",retained(p));out.put("path",target(month).toString());
            var kept=new LinkedHashMap<String,Long>();
            for(var table:List.of("employees","employee_attendances","employee_transactions","salary_payments","customers","customer_debts","debt_payments","catalog_items","catalog_categories","hair_product_stocks"))
                kept.put(table,count(table,"true"));
            out.put("kept",kept);
            if(out.get("printedAt")!=null && !out.get("hash").equals(fingerprint(p,calculator.calculate(month,actor))))out.put("printedAt",null);
        }
        out.remove("hash");return out;
    }
    private String fingerprint(MonthPurgePlan p,MonthlyClosingController.Monthly live) throws Exception {
        var hash=MessageDigest.getInstance("SHA-256");
        ObjectNode values=store.json.valueToTree(live);values.remove(List.of("generatedAt","generatedBy"));
        hash.update(store.json.writeValueAsBytes(values));
        var sources=new LinkedHashMap<>(p.deletes);
        sources.put("invoices","business_date"+p.dates);
        for(var t:List.of("employee_transactions","employee_attendances","cash_adjustments","audit_logs"))sources.put(t,"business_date"+p.dates);
        sources.put("salary_payments","paid_date"+p.dates);sources.put("hair_stock_movements",p.movements);
        sources.put("debt_payments","debt_id in (select id from customer_debts where invoice_id in (select id from invoices where business_date"+p.dates+"))");
        for(var e:sources.entrySet()){
            hash.update(e.getKey().getBytes(StandardCharsets.UTF_8));
            store.db.query("select to_jsonb("+e.getKey()+")::text from "+e.getKey()+" where "+e.getValue()+" order by 1",
                (RowCallbackHandler)r->{hash.update(r.getString(1).getBytes(StandardCharsets.UTF_8));hash.update((byte)0);});
        }
        return HexFormat.of().formatHex(hash.digest());
    }
    @PostMapping @Transactional(rollbackFor=Exception.class)
    public void save(@RequestParam YearMonth month,Principal actor) throws Exception {
        past(month);var p=new MonthPurgePlan(month);store.lock(p);
        var live=calculator.calculate(month,actor);
        int changed=store.db.update("""
          insert into monthly_closing_snapshots(month_key,payload,source_hash,created_at,created_by) values(?,cast(? as json),?,?,?)
          on conflict(month_key) do update set payload=excluded.payload,source_hash=excluded.source_hash,
          printed_confirmed_at=null,printed_confirmed_by=null,created_at=excluded.created_at,created_by=excluded.created_by where monthly_closing_snapshots.purged_at is null
          """,month.toString(),store.json.writeValueAsString(live),fingerprint(p,live),live.generatedAt(),actor.getName());
        store.require(changed==1,"لا يمكن تغيير لقطة شهر مُنظَّف");
    }
    public record Confirmation(String word){}
    @PostMapping("/printed") @Transactional(rollbackFor=Exception.class)
    public void printed(@RequestParam YearMonth month,@RequestParam LocalDateTime generatedAt,Principal actor) throws Exception {
        past(month);var plan=new MonthPurgePlan(month);store.lock(plan);
        store.require(store.read(month,false).filter(s->s.generatedAt().equals(generatedAt)).isPresent(),"تغيرت اللقطة؛ اطبعها من جديد");
        store.require(store.db.update("update monthly_closing_snapshots set printed_confirmed_at=current_timestamp,printed_confirmed_by=? where month_key=? and purged_at is null and source_hash=?",actor.getName(),month.toString(),fingerprint(plan,calculator.calculate(month,actor)))==1,"تغيرت البيانات؛ احفظ اللقطة واطبعها من جديد");
    }
    @PostMapping("/purge") @Transactional(rollbackFor=Exception.class)
    public Map<String,Object> purge(@RequestParam YearMonth month,@RequestBody Confirmation confirmation,Principal actor) throws Exception {
        past(month);store.require("حذف".equals(confirmation.word()),"اكتب حذف للتأكيد");
        var p=new MonthPurgePlan(month);store.lock(p);
        var keys=store.db.queryForList("select source_hash from monthly_closing_snapshots where month_key=? and purged_at is null",String.class,month.toString());
        store.require(keys.size()==1,"احفظ لقطة للشهر أولاً؛ لا يمكن تنظيف شهر مرتين");
        store.require(store.db.queryForObject("select printed_confirmed_at is not null from monthly_closing_snapshots where month_key=?",Boolean.class,month.toString()),"اطبع إيصال الإقفال الشهري وأكد سلامة الطباعة أولاً");
        store.require(count("invoice_department_queues","invoice_id in ("+p.invoices+") and not (queue_date"+p.dates+")")==0,
            "يوجد دور مرتبط بشهر آخر؛ لا يمكن التنظيف");
        store.require(keys.get(0).equals(fingerprint(p,calculator.calculate(month,actor))),"تغيرت البيانات؛ أعد حفظ لقطة الشهر أولاً");
        var manifest=counts(p);var summary=new LinkedHashMap<String,Object>();summary.put("counts",manifest);summary.put("retained",retained(p));
        Files.createDirectories(folder);Path dest=target(month);
        // A completed export can survive DB rollback. Never overwrite it on retry.
        Path temp=Files.createTempFile(folder,".month-export-",".part");
        try{
            var digest=MessageDigest.getInstance("SHA-256");
            try(var gz=new GZIPOutputStream(new DigestOutputStream(Files.newOutputStream(temp),digest));var gen=store.json.getFactory().createGenerator(gz)){
                gen.writeStartObject();gen.writeStringField("month",month.toString());gen.writeObjectField("manifest",manifest);
                var exports=new LinkedHashMap<>(p.deletes);exports.put("hair_stock_movements",p.movements);
                for(var e:exports.entrySet()){
                    gen.writeArrayFieldStart(e.getKey());store.db.query("select to_jsonb("+e.getKey()+")::text from "+e.getKey()+" where "+e.getValue(),
                        (RowCallbackHandler)r->{try{gen.writeRawValue(r.getString(1));}catch(IOException ex){throw new UncheckedIOException(ex);}});
                    gen.writeEndArray();
                }
                gen.writeEndObject();
            }
            try(var channel=java.nio.channels.FileChannel.open(temp,StandardOpenOption.WRITE)){channel.force(true);}
            Files.move(temp,dest);
            summary.put("sha256",HexFormat.of().formatHex(digest.digest()));
        }finally{Files.deleteIfExists(temp);}
        summary.put("path",dest.toString());summary.put("bytes",Files.size(dest));
        store.db.update("update hair_stock_movements set invoice_item_id=null where invoice_item_id in ("+p.items+")");
        store.db.update("update hair_stock_movements set refund_id=null where refund_id in ("+p.refunds+")");
        for(var e:p.deletes.entrySet())store.require(store.db.update("delete from "+e.getKey()+" where "+e.getValue())==manifest.get(e.getKey()),
            "اختلف عدد الصفوف عن ملف التصدير؛ أُلغي الحذف");
        store.db.update("update monthly_closing_snapshots set purged_at=current_timestamp,purged_by=?,purge_summary=cast(? as json) where month_key=?",actor.getName(),store.json.writeValueAsString(summary),month.toString());
        return summary;
    }
}
