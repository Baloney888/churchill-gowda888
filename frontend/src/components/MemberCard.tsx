"use client";

import { useUserStats } from "@/hooks/useSwapPoints";
import { useWallet } from "@/hooks/useWallet";
import { explorer } from "@/lib/explorer";
import { formatInt, formatToken, shortAddress } from "@/lib/format";
import { Logo } from "./Header";
import { Button, ExtLink, Skeleton } from "./ui";

/** "My stats", shaped like a loyalty card. Every number is read from the hook contract. */
export function MemberCard() {
  const w = useWallet();
  const stats = useUserStats(w.ready ? w.address : undefined);
  const s = stats.data;

  return (
    <section aria-labelledby="my-stats" className="flex flex-col">
      <h2 id="my-stats" className="sr-only">
        My stats
      </h2>
      <div className="relative overflow-hidden rounded-2xl border border-gold/35 bg-gradient-to-br from-[#1d2542] to-panel p-6 sm:p-7">
        {/* the logo's rings, large and faint, as the card's watermark */}
        <svg viewBox="0 0 200 200" className="pointer-events-none absolute -top-16 -right-16 size-64 text-gold/10" aria-hidden>
          <circle cx="100" cy="100" r="70" fill="none" stroke="currentColor" strokeWidth="14" />
          <circle cx="100" cy="100" r="26" fill="currentColor" />
        </svg>

        <div className="relative flex items-center gap-2.5 font-display font-semibold">
          <Logo className="size-6" /> SwapPoints member card
        </div>

        {!w.isConnected ? (
          <div className="relative mt-10">
            <p className="text-muted">Connect MetaMask to see your points, swaps and rank.</p>
            <Button className="mt-4" onClick={w.connect} busy={w.isConnecting}>
              Connect MetaMask
            </Button>
          </div>
        ) : w.wrongNetwork ? (
          <p className="relative mt-10 text-muted">Switch MetaMask to Sepolia to see your stats.</p>
        ) : (
          <>
            <div className="relative mt-8">
              <div className="text-sm text-muted">Your points</div>
              <div className="num mt-1 font-display text-6xl font-bold text-gold">
                {stats.isLoading ? <Skeleton className="h-14 w-40" /> : formatInt(s?.points ?? 0n)}
              </div>
              {s && s.swaps === 0n && (
                <p className="mt-2 text-sm text-muted">No swaps yet. Your first swap earns at least 10 points.</p>
              )}
            </div>

            <dl className="relative mt-8 grid grid-cols-3 gap-4 border-t border-line pt-5">
              <Stat label="Rank" value={stats.rank ? `#${stats.rank}` : "–"} sub={stats.rank && stats.totalRanked ? `of ${stats.totalRanked}` : undefined} loading={stats.isLoading} />
              <Stat label="Swaps" value={formatInt(s?.swaps)} loading={stats.isLoading} />
              <Stat label="Volume" value={formatToken(s?.volume, 1)} sub="tokens sold" loading={stats.isLoading} />
            </dl>

            <p className="relative mt-5 font-mono text-xs text-muted">
              <ExtLink href={explorer.address(w.address!)}>{shortAddress(w.address!)}</ExtLink>
            </p>
          </>
        )}
      </div>
    </section>
  );
}

function Stat({ label, value, sub, loading }: { label: string; value: string; sub?: string; loading: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="num mt-1 text-xl font-semibold">
        {loading ? <Skeleton className="h-6 w-12" /> : value}
        {sub && !loading && <span className="block text-xs font-normal text-muted">{sub}</span>}
      </dd>
    </div>
  );
}
