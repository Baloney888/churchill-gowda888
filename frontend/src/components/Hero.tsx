"use client";

import { Fragment } from "react";
import { useActivity, useProtocolTotals, type Activity } from "@/hooks/useSwapPoints";
import { IS_DEPLOYED } from "@/lib/contracts";
import { formatInt, formatToken, shortAddress, timeAgo } from "@/lib/format";
import { cx, Skeleton } from "./ui";

const STEPS = [
  { title: "You", body: "Sign a swap in MetaMask. The site puts your address in the swap's hookData." },
  { title: "Router", body: "Uniswap's PoolSwapTest contract passes the swap and the hookData on to the PoolManager." },
  { title: "PoolManager", body: "The one Uniswap v4 contract that holds every pool. It does the swap math." },
  { title: "SwapPoints hook", body: "Called right after the swap. Reads your address and adds your points." },
];

export function Hero({ latest }: { latest: Activity | null }) {
  const activity = useActivity();
  const last = latest ?? activity.data?.[0];

  return (
    <section id="top" className="mx-auto max-w-6xl px-5 pt-16 pb-14 md:pt-24">
      <div className="max-w-3xl">
        <h1 className="text-[2.6rem] font-bold sm:text-6xl">Every swap in this pool earns you points.</h1>
        <p className="mt-6 max-w-2xl text-lg text-muted">
          Uniswap v4 lets a pool call a small contract of its own, called a <em className="text-text not-italic">hook</em>, at
          key moments of a trade. Our hook runs right after every swap in the TUSD/TGLD pool on the Sepolia test network
          and writes your swap count, volume and loyalty points to the blockchain. You swap with MetaMask, and everything
          below is read straight from the contracts.
        </p>
        <Totals />
      </div>

      <figure className="mt-14" aria-label="How a swap reaches the hook">
        <ol className="flex flex-col md:flex-row md:items-stretch">
          {STEPS.map((step, i) => (
            <Fragment key={step.title}>
              <li
                className={cx(
                  "relative rounded-2xl border border-line bg-panel p-5 md:w-0 md:flex-1",
                  i === 3 && "flow-node-active",
                )}
              >
                <span className="num text-sm text-muted">{i + 1}</span>
                <h2 className="mt-1 text-lg font-semibold">{step.title}</h2>
                <p className="mt-1.5 text-sm text-muted">{step.body}</p>
                {/* Shows the points from the latest real swap; just "+points" before the first swap. */}
                {i === 3 && (
                  <span className="flow-points num absolute -top-3 right-4 rounded-full bg-gold px-3 py-1 text-sm font-bold text-ink">
                    +{last ? `${formatInt(last.pointsEarned)} ` : ""}points
                  </span>
                )}
              </li>
              {i < 3 && (
                <li aria-hidden className="flow-connector h-8 md:h-auto md:w-10 md:shrink-0">
                  <span className={`flow-dot flow-dot-${i + 1}`} />
                </li>
              )}
            </Fragment>
          ))}
        </ol>
        <figcaption className="mt-4 text-sm text-muted">
          {last ? (
            <>
              Latest real swap: {shortAddress(last.user)} sold {formatToken(last.amount)} {last.tokenIn ?? "tokens"} and earned{" "}
              <span className="text-gold">{formatInt(last.pointsEarned)} points</span>
              {last.timestamp && <>, {timeAgo(last.timestamp)}</>}.
            </>
          ) : (
            <>Each swap earns 10 points, plus 1 point for every whole token sold.</>
          )}
        </figcaption>
      </figure>
    </section>
  );
}

function Totals() {
  const { data, isLoading, isError } = useProtocolTotals();
  if (!IS_DEPLOYED) return null;
  if (isError) return <p className="mt-6 text-sm text-danger">Could not reach Sepolia right now. Retrying.</p>;
  if (isLoading || !data)
    return (
      <p className="mt-6 text-muted">
        <Skeleton className="w-80" />
      </p>
    );
  if (data.swaps === 0n) return <p className="mt-6 text-muted">No swaps recorded yet. Yours can be the first.</p>;
  return (
    <p className="num mt-6 text-muted">
      So far the hook has recorded <strong className="text-text">{plural(data.swaps, "swap")}</strong> from{" "}
      <strong className="text-text">{plural(data.users, "wallet")}</strong>, with{" "}
      <strong className="text-text">{formatToken(data.volume, 2)} tokens</strong> sold into the pool.
    </p>
  );
}

/** 1 -> "1 swap", 3 -> "3 swaps" */
const plural = (n: bigint, word: string) => `${formatInt(n)} ${word}${n === 1n ? "" : "s"}`;
