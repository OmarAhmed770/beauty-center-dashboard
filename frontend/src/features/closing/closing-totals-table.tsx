import { formatMoney } from "@/lib/format";

export function Totals({title,column,rows,total,footer,percent}:{title:string;column:string;rows:ReadonlyArray<readonly [string,number]>;total:number;footer:string;percent?:string}) {
  return <><h3 className="mb-3 text-lg font-black">{title}</h3><table className="w-full table-fixed break-words text-right text-sm tabular-nums [&_td]:py-2 [&_th]:py-2">
    <thead className="text-muted"><tr><th>{column}</th><th>المبلغ</th>{percent && <th>{percent}</th>}</tr></thead>
    <tbody className="divide-y">{rows.map(([name,value],i)=><tr key={i} className={value?"":"text-muted"}><td>{name}</td><td>{formatMoney(value)}</td>{percent && <td>{total?(100*value/total).toLocaleString("ar-EG-u-nu-latn",{maximumFractionDigits:1})+"٪":"—"}</td>}</tr>)}
    {!rows.length && <tr><td colSpan={percent?3:2} className="text-muted">لا يوجد</td></tr>}</tbody><tfoot className="border-t font-bold"><tr><th>{footer}</th><td>{formatMoney(total)}</td>{percent && <td/>}</tr></tfoot></table></>;
}
