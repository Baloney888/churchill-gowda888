"use client";

import { useQuery } from "@tanstack/react-query";
import { ADDRESSES } from "@/lib/contracts";
import { BLOCKSCOUT_API, explorer } from "@/lib/explorer";
import { shortAddress } from "@/lib/format";
import { Logo } from "./Header";
import { ExtLink } from "./ui";

const CONTRACTS = [
  { name: "SwapPoints hook", address: ADDRESSES.hook, ours: true },
  { name: "Test USD (TUSD)", address: ADDRESSES.testUSD, ours: true },
  { name: "Test Gold (TGLD)", address: ADDRESSES.testGold, ours: true },
  { name: "Uniswap v4 PoolManager", address: ADDRESSES.poolManager, ours: false },
  { name: "Uniswap PoolSwapTest router", address: ADDRESSES.poolSwapTest, ours: false },
];

export function Footer() {
  return (
    <footer className="mt-10 border-t border-line">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 md:grid-cols-[1fr_2fr]">
        <div>
          <div className="flex items-center gap-2.5 font-display text-lg font-bold">
            <Logo /> SwapPoints
          </div>
          <p className="mt-3 max-w-xs text-sm text-muted">
            A student project showing how a Uniswap v4 hook works. Runs on the Sepolia test network. The tokens have no
            value.
          </p>
        </div>

        <div>
          <h2 className="text-base font-semibold">Contracts on Sepolia</h2>
          <ul className="mt-4 divide-y divide-line/60 text-sm">
            {CONTRACTS.map((c) => (
              <li key={c.name} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5">
                <span>{c.name}</span>
                <span className="flex items-center gap-3">
                  <ExtLink href={explorer.address(c.address)} className="font-mono text-muted">
                    {shortAddress(c.address)}
                  </ExtLink>
                  <VerifiedBadge address={c.address} />
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-muted">
            Verification status is checked live with {explorer.name === "Blockscout" ? "Blockscout" : "Blockscout's API"}.
            Uniswap contracts are the official deployments listed in Uniswap&apos;s documentation.
          </p>
        </div>
      </div>
    </footer>
  );
}

/** Asks Blockscout whether the contract's source code is verified. No hardcoded checkmarks. */
function VerifiedBadge({ address }: { address: string }) {
  const { data } = useQuery({
    queryKey: ["verified", address],
    staleTime: 10 * 60_000,
    refetchInterval: false,
    queryFn: async () => {
      const res = await fetch(`${BLOCKSCOUT_API}/smart-contracts/${address}`);
      if (!res.ok) return false;
      const body = (await res.json()) as { is_verified?: boolean };
      return Boolean(body.is_verified);
    },
  });
  if (!data) return <span className="w-[5.5rem]" />;
  return (
    <a
      href={explorer.code(address)}
      target="_blank"
      rel="noreferrer noopener"
      className="inline-flex w-[5.5rem] items-center gap-1 rounded-full border border-ok/40 px-2 py-0.5 text-xs text-ok hover:bg-ok/10"
      title={`Source code verified. View it on ${explorer.name}.`}
    >
      <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden>
        <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      Verified
    </a>
  );
}
