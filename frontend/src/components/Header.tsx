"use client";

import { useWallet } from "@/hooks/useWallet";
import { explainError } from "@/lib/errors";
import { shortAddress } from "@/lib/format";
import { Button, ExtLink } from "./ui";

export function Header() {
  const w = useWallet();

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line/60 bg-ink/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5">
          <a href="#top" className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight">
            <Logo />
            SwapPoints
          </a>

          <nav className="hidden items-center gap-7 text-sm text-muted md:flex" aria-label="Sections">
            <a className="hover:text-text" href="#start">Get started</a>
            <a className="hover:text-text" href="#swap">Swap</a>
            <a className="hover:text-text" href="#leaderboard">Leaderboard</a>
            <a className="hover:text-text" href="#activity">Activity</a>
          </nav>

          <WalletButton {...w} />
        </div>
      </header>

      {w.wrongNetwork && (
        <div role="alert" className="border-b border-gold/30 bg-gold-soft">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
            <p>
              MetaMask is on a different network. SwapPoints runs on the <strong>Sepolia</strong> test network.
              {w.switchError && <span className="block text-danger">{explainError(w.switchError)}</span>}
            </p>
            <Button onClick={w.switchToSepolia} busy={w.isSwitching}>
              Switch to Sepolia
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

function WalletButton(w: ReturnType<typeof useWallet>) {
  if (w.isConnected && w.address) {
    return (
      <div className="flex items-center gap-1">
        <span className="hidden items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm sm:inline-flex">
          <span className={`size-2 rounded-full ${w.wrongNetwork ? "bg-danger" : "bg-ok"}`} aria-hidden />
          {w.wrongNetwork ? "Wrong network" : "Sepolia"}
        </span>
        <span className="rounded-xl border border-line bg-panel px-3 py-2 font-mono text-sm">{shortAddress(w.address)}</span>
        <Button variant="ghost" onClick={w.disconnect} className="px-2" aria-label="Disconnect wallet" title="Disconnect">
          <svg viewBox="0 0 20 20" className="size-4" aria-hidden>
            <path d="M8 4H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3M13 14l4-4-4-4M17 10H8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Button>
      </div>
    );
  }
  if (!w.hasMetaMask) {
    return (
      <ExtLink href="https://metamask.io/download/" className="rounded-xl bg-gold px-4 py-2.5 text-sm font-semibold text-ink no-underline">
        Install MetaMask
      </ExtLink>
    );
  }
  return (
    <Button onClick={w.connect} busy={w.isConnecting}>
      Connect MetaMask
    </Button>
  );
}

export function Logo({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <circle cx="16" cy="16" r="11" fill="none" stroke="var(--color-gold)" strokeWidth="2.5" />
      <circle cx="16" cy="16" r="4" fill="var(--color-gold)" />
    </svg>
  );
}
