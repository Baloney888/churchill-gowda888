"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useBalance, useWatchAsset } from "wagmi";
import { faucetTokenAbi } from "@/generated/abis";
import { useTokens } from "@/hooks/useTokens";
import { useTx } from "@/hooks/useTx";
import { useUserStats } from "@/hooks/useSwapPoints";
import { useWallet } from "@/hooks/useWallet";
import { TOKENS, type TokenSymbol } from "@/lib/contracts";
import { formatDuration, formatToken } from "@/lib/format";
import { TxStatus } from "./TxStatus";
import { Button, cx, ExtLink } from "./ui";

const FAUCETS = [
  { name: "Google Cloud faucet", note: "sign in with Google", url: "https://cloud.google.com/application/web3/faucet/ethereum/sepolia" },
  { name: "PoW faucet", note: "no account, mine for a few minutes", url: "https://sepolia-faucet.pk910.de/" },
];

export function GetStarted() {
  const w = useWallet();
  const eth = useBalance({ address: w.address, query: { enabled: w.ready, refetchInterval: 15_000 } });
  const { tokens, refetch } = useTokens(w.ready ? w.address : undefined);
  const stats = useUserStats(w.ready ? w.address : undefined);

  const hasEth = (eth.data?.value ?? 0n) > 0n;
  const hasTokens = !!tokens && (tokens.TUSD.balance > 0n || tokens.TGLD.balance > 0n);
  const hasSwapped = (stats.data?.swaps ?? 0n) > 0n;

  return (
    <section id="start" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-14">
      <h2 className="text-3xl font-bold sm:text-4xl">Get started</h2>
      <p className="mt-3 max-w-2xl text-muted">
        Everything runs on Sepolia, Ethereum&apos;s test network. Test ETH and test tokens are free and have no real value.
      </p>

      <ol className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Step n={1} title="Install MetaMask" done={w.hasMetaMask && w.isConnected}>
          {!w.hasMetaMask ? (
            <>
              <p>A browser wallet that signs your transactions.</p>
              <ExtLink href="https://metamask.io/download/" className="mt-3 inline-block text-text">
                Download MetaMask
              </ExtLink>
            </>
          ) : !w.isConnected ? (
            <>
              <p>MetaMask is installed. Connect it to this site.</p>
              <Button className="mt-3" onClick={w.connect} busy={w.isConnecting}>
                Connect MetaMask
              </Button>
            </>
          ) : (
            <p>Connected{w.wrongNetwork ? ", but on the wrong network. Switch to Sepolia using the bar at the top." : " to Sepolia."}</p>
          )}
        </Step>

        <Step n={2} title="Get Sepolia ETH" done={hasEth}>
          <p>
            Pays the gas for each transaction. A tiny amount is enough.
            {w.ready && eth.data && (
              <span className="num mt-1 block text-text">You have {formatToken(eth.data.value, 4)} ETH.</span>
            )}
          </p>
          <ul className="mt-3 space-y-1.5">
            {FAUCETS.map((f) => (
              <li key={f.url}>
                <ExtLink href={f.url} className="text-text">
                  {f.name}
                </ExtLink>{" "}
                <span className="text-muted">({f.note})</span>
              </li>
            ))}
          </ul>
        </Step>

        <Step n={3} title="Claim test tokens" done={hasTokens}>
          <p>Get 1,000 TUSD and 1,000 TGLD. Each faucet works once every 24 hours.</p>
          <div className="mt-3 space-y-2">
            {(["TUSD", "TGLD"] as const).map((s) => (
              <FaucetButton key={s} symbol={s} nextClaimAt={tokens?.[s].nextClaimAt} disabled={!w.ready} onDone={refetch} />
            ))}
          </div>
        </Step>

        <Step n={4} title="Swap" done={hasSwapped}>
          <p>Swap TUSD for TGLD or back. Each swap earns 10 points, plus 1 point for every whole token you sell.</p>
          <a href="#swap" className="mt-3 inline-block text-text underline decoration-line underline-offset-4 hover:decoration-gold">
            Go to the swap
          </a>
        </Step>
      </ol>
    </section>
  );
}

function Step({ n, title, done, children }: { n: number; title: string; done: boolean; children: ReactNode }) {
  return (
    <li className={cx("rounded-2xl border bg-panel p-5 text-sm text-muted", done ? "border-gold/40" : "border-line")}>
      <div className="mb-3 flex items-center gap-3">
        <span
          className={cx(
            "num grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold",
            done ? "bg-gold text-ink" : "border border-line text-text",
          )}
          aria-hidden
        >
          {done ? (
            <svg viewBox="0 0 16 16" className="size-4">
              <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : (
            n
          )}
        </span>
        <h3 className="text-base font-semibold text-text">
          {title}
          {done && <span className="sr-only"> (done)</span>}
        </h3>
      </div>
      {children}
    </li>
  );
}

function FaucetButton({
  symbol,
  nextClaimAt,
  disabled,
  onDone,
}: {
  symbol: TokenSymbol;
  nextClaimAt: bigint | undefined;
  disabled: boolean;
  onDone: () => void;
}) {
  const tx = useTx();
  const watchAsset = useWatchAsset();
  const now = useNow();
  const wait = nextClaimAt ? Number(nextClaimAt) - now : 0;

  async function claim() {
    const receipt = await tx.send(`Claim ${symbol}`, {
      address: TOKENS[symbol].address,
      abi: faucetTokenAbi,
      functionName: "faucet",
      args: [],
    });
    if (receipt) onDone();
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" onClick={claim} busy={tx.busy} disabled={disabled || wait > 0}>
          {wait > 0 ? `${symbol}: claim again in ${formatDuration(wait)}` : `Claim 1,000 ${symbol}`}
        </Button>
        <Button
          variant="ghost"
          className="px-2 text-xs"
          disabled={disabled}
          onClick={() =>
            watchAsset.mutate({
              type: "ERC20",
              options: { address: TOKENS[symbol].address, symbol, decimals: 18 },
            })
          }
        >
          Show in MetaMask
        </Button>
      </div>
      <TxStatus state={tx.state} success={`You received 1,000 ${symbol}.`} />
    </div>
  );
}

/** Current unix time in seconds, updated every 30 s (for cooldown countdowns). */
function useNow() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}
