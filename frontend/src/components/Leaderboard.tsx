"use client";

import { useEffect, useRef, useState } from "react";
import { useLeaderboard } from "@/hooks/useSwapPoints";
import { useWallet } from "@/hooks/useWallet";
import { explorer } from "@/lib/explorer";
import { formatInt, formatToken, shortAddress } from "@/lib/format";
import { cx, ExtLink, Panel, Skeleton } from "./ui";

const PAGE = 10;

/** Built from getAllUsers() + getUserStats() on the hook. Refreshes when SwapRecorded fires. */
export function Leaderboard() {
  const { data, isLoading, isError, dataUpdatedAt } = useLeaderboard();
  const { address } = useWallet();
  const [showAll, setShowAll] = useState(false);
  const changed = useChangedRows(data?.map((r) => `${r.user}:${r.points}`) ?? []);

  const rows = data ? (showAll ? data : data.slice(0, PAGE)) : [];

  return (
    <Panel id="leaderboard" className="scroll-mt-20 overflow-hidden">
      <div className="flex flex-wrap items-baseline justify-between gap-2 p-5 sm:p-6">
        <h2 className="text-2xl font-bold">Leaderboard</h2>
        <p className="text-sm text-muted">
          Live from the hook contract{dataUpdatedAt ? <>, updated {new Date(dataUpdatedAt).toLocaleTimeString()}</> : null}
        </p>
      </div>

      {isError ? (
        <p className="px-6 pb-6 text-danger">Could not read the leaderboard from Sepolia. Retrying automatically.</p>
      ) : isLoading ? (
        <TableSkeleton />
      ) : rows.length === 0 ? (
        <div className="border-t border-line px-6 py-12 text-center">
          <p className="font-display text-xl font-semibold">No swaps yet. Be the first.</p>
          <p className="mt-2 text-sm text-muted">The first swap in the pool puts you at the top of this table.</p>
          <a href="#swap" className="mt-4 inline-block rounded-xl bg-gold px-4 py-2.5 text-sm font-semibold text-ink">
            Make the first swap
          </a>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="num w-full text-sm">
            <thead className="border-y border-line text-left text-muted">
              <tr>
                <th scope="col" className="w-14 py-3 pl-5 font-medium sm:w-16 sm:pl-6">Rank</th>
                <th scope="col" className="py-3 font-medium">Wallet</th>
                <th scope="col" className="hidden py-3 text-right font-medium sm:table-cell">Swaps</th>
                <th scope="col" className="hidden py-3 text-right font-medium sm:table-cell">Volume</th>
                <th scope="col" className="py-3 pr-5 text-right font-medium sm:pr-6">Points</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const you = r.user === address;
                return (
                  <tr
                    key={r.user}
                    className={cx(
                      "border-b border-line/60 last:border-0",
                      you && "bg-gold-soft",
                      changed.has(`${r.user}:${r.points}`) && "arrive",
                    )}
                  >
                    <td className="py-3.5 pl-5 sm:pl-6">
                      <span className={cx("font-semibold", r.rank <= 3 ? "text-gold" : "text-muted")}>{r.rank}</span>
                    </td>
                    <td className="py-3.5 font-mono">
                      <ExtLink href={explorer.address(r.user)}>{shortAddress(r.user)}</ExtLink>
                      {you && <span className="ml-2 rounded-md bg-gold px-1.5 py-0.5 font-sans text-xs font-semibold text-ink">You</span>}
                    </td>
                    <td className="hidden py-3.5 text-right sm:table-cell">{formatInt(r.swaps)}</td>
                    <td className="hidden py-3.5 text-right sm:table-cell">{formatToken(r.volume, 1)}</td>
                    <td className="py-3.5 pr-5 text-right font-semibold sm:pr-6">{formatInt(r.points)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {data && data.length > PAGE && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="w-full border-t border-line py-3 text-sm text-muted hover:text-text"
            >
              {showAll ? "Show top 10" : `Show all ${data.length} wallets`}
            </button>
          )}
        </div>
      )}
    </Panel>
  );
}

function TableSkeleton() {
  return (
    <div className="space-y-4 border-t border-line p-6" aria-label="Loading leaderboard">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="flex items-center gap-6">
          <Skeleton className="w-6" />
          <Skeleton className="w-32" />
          <Skeleton className="ml-auto w-10" />
          <Skeleton className="w-14" />
          <Skeleton className="w-12" />
        </div>
      ))}
    </div>
  );
}

/** Keys that appeared since the previous render (but not on first load), so new rows can glow once. */
function useChangedRows(keys: string[]) {
  const prev = useRef<Set<string> | null>(null);
  const [changed, setChanged] = useState<Set<string>>(new Set());
  const joined = keys.join(",");
  useEffect(() => {
    const now = new Set(joined ? joined.split(",") : []);
    if (prev.current) setChanged(new Set([...now].filter((k) => !prev.current!.has(k))));
    prev.current = now;
  }, [joined]);
  return changed;
}
