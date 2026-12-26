import { verdictOf } from "../lib/verdict.js";

export default function VerdictBadge({ verdict }) {
  const v = verdictOf(verdict);
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${v.color} ${v.bg} ${v.ring}`}>{v.label}</span>;
}
