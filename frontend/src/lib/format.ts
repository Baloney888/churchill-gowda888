import { formatUnits } from "viem";

/** 25500000000000000000n -> "25.5" (max `decimals` fraction digits, thousands separators). */
export function formatToken(value: bigint | undefined, decimals = 2): string {
  if (value === undefined) return "–";
  const n = Number(formatUnits(value, 18));
  return n.toLocaleString("en-US", { maximumFractionDigits: n !== 0 && Math.abs(n) < 0.01 ? 6 : decimals });
}

export function formatInt(value: bigint | number | undefined): string {
  if (value === undefined) return "–";
  return Number(value).toLocaleString("en-US");
}

export const shortAddress = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export function timeAgo(date: Date, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - date.getTime()) / 1000));
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.ceil((seconds % 3600) / 60);
  if (h === 0) return `${m} min`;
  return m === 60 ? `${h + 1} h` : `${h} h ${m} min`;
}
