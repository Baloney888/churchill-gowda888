"use client";

import { useEffect, useState } from "react";
import { useActivity } from "@/hooks/useSwapPoints";
import { explorer } from "@/lib/explorer";
import { formatInt, formatToken, shortAddress, timeAgo } from "@/lib/format";
import { ExtLink, Panel, Skeleton } from "./ui";

/** Recent SwapRecorded events emitted by the hook. */
export function ActivityFeed() {
  const { data, isLoading, isError } = useActivity();

  // Rows present on first load stay calm; rows that arrive later glow once.
  const [initial, setInitial] = useState<Set<string> | null>(null);
  useEffect(() => {
    if (data && !initial) setInitial(new Set(data.map((a) => a.id))); // eslint-disable-line react-hooks/set-state-in-effect
  }, [data, initial]);

  return (
    <Panel id="activity" className="scroll-mt-20">
      <div className="p-5 sm:p-6">
        <h2 className="text-2xl font-bold">Activity</h2>
        <p className="mt-1 text-sm text-muted">Each line is a SwapRecorded event from the hook.</p>
      </div>

      {isError ? (
        <p className="px-6 pb-6 text-danger">Could not load recent events. Retrying automatically.</p>
      ) : isLoading ? (
        <ul className="space-y-5 border-t border-line p-6" aria-label="Loading activity">
          {Array.from({ length: 4 }, (_, i) => (
            <li key={i} className="space-y-2">
              <Skeleton className="w-48" />
              <Skeleton className="block h-3 w-28" />
            </li>
          ))}
        </ul>
      ) : !data || data.length === 0 ? (
        <p className="border-t border-line px-6 py-10 text-center text-muted">
          No swaps yet. When someone swaps, it shows up here within seconds.
        </p>
      ) : (
        <ul className="max-h-[32rem] divide-y divide-line/60 overflow-y-auto border-t border-line">
          {data.map((a) => (
            <li key={a.id} className={`px-6 py-3.5 text-sm ${initial && !initial.has(a.id) ? "arrive" : ""}`}>
              <div className="flex items-baseline justify-between gap-3">
                <p>
                  <ExtLink href={explorer.address(a.user)} className="font-mono">
                    {shortAddress(a.user)}
                  </ExtLink>{" "}
                  <span className="text-muted">sold</span>{" "}
                  <span className="num">
                    {formatToken(a.amount)} {a.tokenIn ?? "tokens"}
                  </span>
                </p>
                <span className="num shrink-0 font-semibold text-gold">+{formatInt(a.pointsEarned)}</span>
              </div>
              <p className="mt-1 text-xs text-muted">
                {a.timestamp ? timeAgo(a.timestamp) : `block ${a.blockNumber}`}
                <span aria-hidden> / </span>
                <ExtLink href={explorer.tx(a.txHash)}>transaction</ExtLink>
              </p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
