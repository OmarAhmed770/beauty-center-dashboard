import { formatEgp, type MoneyValue } from "@/lib/format";
import type { BonusRows } from "./types";

export function ClosingBonusSummary({ rows, total }: { rows?: BonusRows; total?: MoneyValue | null }) {
  if (!rows?.length || !Number(total)) return null;
  return <section className="space-y-1"><h3 className="font-black">البونص</h3>
    {rows.map(row => <p key={row.employeeId}>{row.employeeName} · {formatEgp(row.amount)}</p>)}
    <strong>إجمالي البونص: {formatEgp(total!)}</strong>
  </section>;
}
