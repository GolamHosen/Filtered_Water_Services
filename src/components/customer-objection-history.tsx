import { Badge } from "@/components/ui";
import type { objections } from "@/db/schema";
import { fmtDateTime, labelOf, OBJECTION_CATEGORIES, OBJECTION_STATUS, toneOf } from "@/lib/constants";

type ObjectionRecord = typeof objections.$inferSelect;

/** Customer-facing list of previously submitted objection letters and admin responses. */
export function CustomerObjectionHistory({ items }: { items: ObjectionRecord[] }) {
  if (items.length === 0) {
    return <p className="text-sm text-slate-500">আপনি এখনও কোনো অভিযোগপত্র পাঠাননি।</p>;
  }

  return (
    <ul className="divide-y divide-slate-100">
      {items.map((o) => (
        <li key={o.id} className="space-y-2 py-3.5 first:pt-0 last:pb-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={toneOf(OBJECTION_STATUS, o.status)}>{labelOf(OBJECTION_STATUS, o.status)}</Badge>
              <Badge tone="sky">{labelOf(OBJECTION_CATEGORIES, o.category)}</Badge>
              <span className="font-semibold text-slate-900">{o.subject}</span>
            </div>
            <span className="text-xs text-slate-500">{fmtDateTime(o.createdAt)}</span>
          </div>

          <p className="whitespace-pre-line rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700">
            {o.message}
          </p>

          {o.adminNote && (
            <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm text-emerald-900">
              <b>কর্তৃপক্ষের জবাব:</b> {o.adminNote}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

