"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { encodeAbiParameters, maxUint256, parseEventLogs, parseUnits, type Address } from "viem";
import { usePublicClient } from "wagmi";

import { faucetTokenAbi, poolSwapTestAbi, swapPointsHookAbi } from "@/generated/abis";
import { useTokens } from "@/hooks/useTokens";
import { useTx } from "@/hooks/useTx";
import { useWallet } from "@/hooks/useWallet";
import {
  ADDRESSES,
  MAX_SQRT_PRICE_LIMIT,
  MIN_SQRT_PRICE_LIMIT,
  POOL_KEY,
  pointsFor,
  TOKENS,
  type TokenSymbol,
} from "@/lib/contracts";
import { formatInt, formatToken } from "@/lib/format";
import { quoterAbi } from "@/lib/quoter";
import { TxStatus } from "./TxStatus";
import { Button, cx, Panel } from "./ui";

/** The user's address, abi-encoded. The hook decodes this to know who swapped (the router is not the user). */
const hookDataFor = (user: Address) => encodeAbiParameters([{ type: "address" }], [user]);

export function SwapPanel() {
  const w = useWallet();
  const client = usePublicClient();
  const queryClient = useQueryClient();
  const { tokens, refetch } = useTokens(w.ready ? w.address : undefined);
  const approveTx = useTx();
  const swapTx = useTx();

  const [from, setFrom] = useState<TokenSymbol>("TUSD");
  const to: TokenSymbol = from === "TUSD" ? "TGLD" : "TUSD";
  const [input, setInput] = useState("");

  const amount = parseAmount(input);
  const balance = tokens?.[from].balance;
  const allowance = tokens?.[from].allowance ?? 0n;
  const zeroForOne = TOKENS[from].address === POOL_KEY.currency0;

  // Live quote from Uniswap's official Quoter, 350 ms after the user stops typing.
  const debounced = useDebounced(amount, 350);
  const quote = useQuery({
    queryKey: ["quote", from, debounced?.toString()],
    enabled: !!client && !!debounced && debounced > 0n,
    staleTime: 15_000,
    queryFn: async () => {
      const { result } = await client!.simulateContract({
        address: ADDRESSES.quoter,
        abi: quoterAbi,
        functionName: "quoteExactInputSingle",
        args: [{ poolKey: POOL_KEY, zeroForOne, exactAmount: debounced!, hookData: "0x" }],
      });
      return result[0];
    },
  });

  // ----- what the main button should do -----
  const tooMuch = amount !== undefined && balance !== undefined && amount > balance;
  const needsApproval = amount !== undefined && amount > 0n && allowance < amount;
  const busy = approveTx.busy || swapTx.busy;

  async function approve() {
    swapTx.reset();
    const receipt = await approveTx.send(`Approve ${from}`, {
      address: TOKENS[from].address,
      abi: faucetTokenAbi,
      functionName: "approve",
      // Allow the router to spend this test token from now on, so later swaps need one click.
      args: [ADDRESSES.poolSwapTest, maxUint256],
    });
    if (receipt) await refetch();
  }

  async function swap() {
    if (!amount || !w.address) return;
    approveTx.reset();
    const receipt = await swapTx.send(`Swap ${from} for ${to}`, {
      address: ADDRESSES.poolSwapTest,
      abi: poolSwapTestAbi,
      functionName: "swap",
      args: [
        POOL_KEY,
        {
          zeroForOne,
          amountSpecified: -amount, // negative = "exact input": sell exactly this much
          sqrtPriceLimitX96: zeroForOne ? MIN_SQRT_PRICE_LIMIT : MAX_SQRT_PRICE_LIMIT,
        },
        { takeClaims: false, settleUsingBurn: false },
        hookDataFor(w.address),
      ],
    });
    if (receipt) {
      setInput("");
      await refetch();
      queryClient.invalidateQueries({ queryKey: ["swappoints"] });
    }
  }

  // Points earned, read from the SwapRecorded event in the confirmed transaction.
  const recorded =
    swapTx.state.status === "success"
      ? parseEventLogs({ abi: swapPointsHookAbi, eventName: "SwapRecorded", logs: swapTx.state.receipt.logs })[0]
      : undefined;

  return (
    <Panel id="swap" className="scroll-mt-20 p-5 sm:p-6">
      <div className="flex items-baseline justify-between">
        <h2 className="text-2xl font-bold">Swap</h2>
        <span className="text-sm text-muted">TUSD/TGLD pool, 0.30% fee</span>
      </div>

      {/* From */}
      <div className="mt-5 rounded-xl border border-line bg-panel-2 p-4 focus-within:border-gold/60">
        <div className="flex items-center justify-between text-sm text-muted">
          <label htmlFor="swap-amount">You sell</label>
          {balance !== undefined && (
            <span className="num">
              Balance {formatToken(balance)}{" "}
              {balance > 0n && (
                <button type="button" className="ml-1 font-semibold text-gold hover:underline" onClick={() => setInput(trimmed(balance))}>
                  Max
                </button>
              )}
            </span>
          )}
        </div>
        <div className="mt-2 flex items-center gap-3">
          <input
            id="swap-amount"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            value={input}
            onChange={(e) => /^\d*\.?\d{0,18}$/.test(e.target.value) && setInput(e.target.value)}
            className="num w-0 flex-1 bg-transparent font-display text-3xl font-semibold outline-none placeholder:text-muted/50"
          />
          <TokenTag symbol={from} />
        </div>
      </div>

      {/* Flip */}
      <div className="relative z-10 -my-3 flex justify-center">
        <button
          type="button"
          onClick={() => {
            setFrom(to);
            approveTx.reset();
            swapTx.reset();
          }}
          className="grid size-10 place-items-center rounded-xl border border-line bg-panel text-muted transition-colors hover:border-gold hover:text-gold"
          aria-label={`Switch direction: sell ${to} instead`}
        >
          <svg viewBox="0 0 20 20" className="size-5" aria-hidden>
            <path d="M6 3v13m0 0l-3-3m3 3l3-3M14 17V4m0 0l-3 3m3-3l3 3" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>

      {/* To */}
      <div className="rounded-xl border border-line bg-panel-2 p-4">
        <div className="text-sm text-muted">You receive about</div>
        <div className="mt-2 flex items-center gap-3">
          <output className={cx("num flex-1 font-display text-3xl font-semibold", !quote.data && "text-muted/50")}>
            {quote.isFetching && !quote.data ? <span className="skeleton inline-block h-8 w-32" /> : quote.data ? formatToken(quote.data, 4) : "0"}
          </output>
          <TokenTag symbol={to} />
        </div>
      </div>

      {/* Points preview */}
      <p className="mt-4 flex items-center justify-between rounded-xl bg-gold-soft px-4 py-3 text-sm">
        <span>Points for this swap</span>
        <span className="num font-semibold text-gold">{amount && amount > 0n ? `+${formatInt(pointsFor(amount))}` : "+10 or more"}</span>
      </p>

      {/* Main action */}
      <div className="mt-5">
        {!w.isConnected ? (
          <Button className="w-full py-3.5 text-base" onClick={w.connect} busy={w.isConnecting}>
            Connect MetaMask
          </Button>
        ) : w.wrongNetwork ? (
          <Button className="w-full py-3.5 text-base" onClick={w.switchToSepolia} busy={w.isSwitching}>
            Switch to Sepolia
          </Button>
        ) : !amount ? (
          <Button className="w-full py-3.5 text-base" disabled>
            Enter an amount
          </Button>
        ) : tooMuch ? (
          <Button className="w-full py-3.5 text-base" disabled>
            Not enough {from}
          </Button>
        ) : needsApproval ? (
          <Button className="w-full py-3.5 text-base" onClick={approve} busy={busy}>
            Approve {from}
          </Button>
        ) : (
          <Button className="w-full py-3.5 text-base" onClick={swap} busy={busy}>
            Swap {from} for {to}
          </Button>
        )}

        {tooMuch && balance === 0n && (
          <p className="mt-3 text-sm text-muted">
            You have no {from} yet. <a href="#start" className="text-text underline underline-offset-4">Claim free test tokens</a> first.
          </p>
        )}
        {needsApproval && approveTx.state.status === "idle" && !tooMuch && (
          <p className="mt-3 text-sm text-muted">
            One-time step: let the Uniswap router move your {from}. After that, every {from} swap is a single click.
          </p>
        )}

        <TxStatus state={approveTx.state} success={`${from} approved. Now click Swap.`} />
        <TxStatus
          state={swapTx.state}
          success={
            recorded ? (
              <>
                Swap confirmed. The hook gave you <strong>{formatInt(recorded.args.pointsEarned)} points</strong> (total{" "}
                {formatInt(recorded.args.totalPoints)}).
              </>
            ) : (
              "Swap confirmed."
            )
          }
        />
      </div>
    </Panel>
  );
}

function TokenTag({ symbol }: { symbol: TokenSymbol }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-2 rounded-full border border-line bg-panel py-1.5 pr-3.5 pl-1.5 font-semibold">
      <TokenIcon symbol={symbol} />
      {symbol}
    </span>
  );
}

export function TokenIcon({ symbol, className = "size-6" }: { symbol: TokenSymbol; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <circle cx="12" cy="12" r="12" fill={symbol === "TGLD" ? "var(--color-gold)" : "var(--color-text)"} />
      <text x="12" y="16" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f1424" fontFamily="var(--font-sans)">
        {symbol === "TGLD" ? "G" : "$"}
      </text>
    </svg>
  );
}

function parseAmount(s: string): bigint | undefined {
  if (!s || s === ".") return undefined;
  try {
    const v = parseUnits(s, 18);
    return v > 0n ? v : undefined;
  } catch {
    return undefined;
  }
}

/** Full-precision string of a balance (for the Max button), without trailing zeros. */
function trimmed(v: bigint) {
  const whole = v / 10n ** 18n;
  const frac = (v % 10n ** 18n).toString().padStart(18, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole.toString();
}

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}
