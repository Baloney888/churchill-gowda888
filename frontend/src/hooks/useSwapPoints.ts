"use client";

// All reads of SwapPoints data. Nothing here is mocked: every value comes from
//   - the hook contract's storage (leaderboard, stats, totals), or
//   - SwapRecorded events emitted by the hook (activity feed).
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { decodeEventLog, getAddress, parseEventLogs, type Address, type Hex, type Log } from "viem";
import { usePublicClient, useWatchContractEvent } from "wagmi";

import { poolManagerSwapEventAbi, swapPointsHookAbi } from "@/generated/abis";
import { ADDRESSES, DEPLOY_BLOCK, IS_DEPLOYED, POOL_KEY, symbolOf, type TokenSymbol } from "@/lib/contracts";
import { BLOCKSCOUT_API } from "@/lib/explorer";

const hook = { address: ADDRESSES.hook, abi: swapPointsHookAbi } as const;

// ---------------------------------------------------------------------------
// Totals shown in the hero: total swaps, unique users, total volume
// ---------------------------------------------------------------------------
export function useProtocolTotals() {
  const client = usePublicClient();
  return useQuery({
    queryKey: ["swappoints", "totals"],
    enabled: IS_DEPLOYED && !!client,
    queryFn: async () => {
      const [swaps, users, volume] = await client!.multicall({
        allowFailure: false,
        contracts: [
          { ...hook, functionName: "getTotalSwaps" },
          { ...hook, functionName: "getUserCount" },
          { ...hook, functionName: "totalVolume" },
        ],
      });
      return { swaps, users, volume };
    },
  });
}

// ---------------------------------------------------------------------------
// Leaderboard: getAllUsers() + getUserStats(user) for each, sorted by points
// ---------------------------------------------------------------------------
export type LeaderRow = {
  rank: number;
  user: Address;
  swaps: bigint;
  volume: bigint;
  points: bigint;
};

export function useLeaderboard() {
  const client = usePublicClient();
  return useQuery({
    queryKey: ["swappoints", "leaderboard"],
    enabled: IS_DEPLOYED && !!client,
    queryFn: async (): Promise<LeaderRow[]> => {
      const users = await client!.readContract({ ...hook, functionName: "getAllUsers" });
      if (users.length === 0) return [];

      // One multicall = one RPC request for all users' stats.
      const stats = await client!.multicall({
        allowFailure: false,
        contracts: users.map((user) => ({ ...hook, functionName: "getUserStats", args: [user] }) as const),
      });

      return users
        .map((user, i) => {
          const [swaps, volume, points] = stats[i] as readonly [bigint, bigint, bigint];
          return { user, swaps, volume, points, firstSeen: i };
        })
        // Most points first. Ties: more volume, then whoever swapped first.
        .sort((a, b) =>
          a.points !== b.points
            ? Number(b.points - a.points)
            : a.volume !== b.volume
              ? Number(b.volume - a.volume)
              : a.firstSeen - b.firstSeen,
        )
        .map(({ user, swaps, volume, points }, i) => ({ rank: i + 1, user, swaps, volume, points }));
    },
  });
}

// ---------------------------------------------------------------------------
// One user's stats (read straight from the contract) + their rank
// ---------------------------------------------------------------------------
export function useUserStats(user: Address | undefined) {
  const client = usePublicClient();
  const leaderboard = useLeaderboard();
  const stats = useQuery({
    queryKey: ["swappoints", "user", user],
    enabled: IS_DEPLOYED && !!client && !!user,
    queryFn: async () => {
      const [swaps, volume, points] = await client!.readContract({
        ...hook,
        functionName: "getUserStats",
        args: [user!],
      });
      return { swaps, volume, points };
    },
  });
  const rank = leaderboard.data?.find((r) => r.user === user)?.rank;
  return { ...stats, rank, totalRanked: leaderboard.data?.length };
}

// ---------------------------------------------------------------------------
// Activity feed: recent SwapRecorded events
// ---------------------------------------------------------------------------
export type Activity = {
  id: string; // txHash:logIndex
  txHash: Hex;
  blockNumber: bigint;
  timestamp?: Date;
  user: Address;
  amount: bigint;
  pointsEarned: bigint;
  totalPoints: bigint;
  tokenIn?: TokenSymbol; // which token was sold (from the PoolManager's Swap event in the same tx)
};

const FEED_SIZE = 15;

/** Raw log -> Activity, decoded with the hook's own ABI. */
function toActivity(log: { topics: Hex[]; data: Hex; transactionHash: Hex; logIndex: number; blockNumber: bigint }) {
  const { args } = decodeEventLog({ abi: swapPointsHookAbi, eventName: "SwapRecorded", topics: log.topics as [Hex], data: log.data });
  if (!args) throw new Error("not a SwapRecorded log");
  return {
    id: `${log.transactionHash}:${log.logIndex}`,
    txHash: log.transactionHash,
    blockNumber: log.blockNumber,
    user: getAddress(args.user),
    amount: args.amount,
    pointsEarned: args.pointsEarned,
    totalPoints: args.totalPoints,
  } satisfies Activity;
}

/**
 * Two sources, merged and de-duplicated:
 *   1. Blockscout's indexer: keeps every log with timestamps, because free public RPC
 *      nodes prune old logs. We still decode the raw topics/data ourselves with our ABI.
 *   2. eth_getLogs over the last ~2,000 blocks straight from the RPC: recent blocks are
 *      never pruned, and this catches swaps the indexer has not processed yet.
 * Either source may fail; the feed shows whatever the other one returned.
 */
async function fetchHistory(client: NonNullable<ReturnType<typeof usePublicClient>>): Promise<Activity[]> {
  const [indexed, recent] = await Promise.allSettled([fetchFromBlockscout(), fetchRecentFromRpc(client)]);
  if (indexed.status === "rejected" && recent.status === "rejected") throw recent.reason;
  return mergeActivity(
    recent.status === "fulfilled" ? recent.value : [],
    indexed.status === "fulfilled" ? indexed.value : [],
  );
}

async function fetchFromBlockscout(): Promise<Activity[]> {
  const res = await fetch(`${BLOCKSCOUT_API}/addresses/${ADDRESSES.hook}/logs`);
  if (!res.ok) throw new Error(`Blockscout ${res.status}`);
  const body = (await res.json()) as {
    items: { topics: (Hex | null)[]; data: Hex; transaction_hash: Hex; index: number; block_number: number; block_timestamp: string }[];
  };
  const out: Activity[] = [];
  for (const item of body.items ?? []) {
    try {
      const a = toActivity({
        topics: item.topics.filter((t): t is Hex => t !== null),
        data: item.data,
        transactionHash: item.transaction_hash,
        logIndex: item.index,
        blockNumber: BigInt(item.block_number),
      });
      out.push({ ...a, timestamp: new Date(item.block_timestamp) });
    } catch {
      /* not a SwapRecorded log */
    }
  }
  return out;
}

async function fetchRecentFromRpc(client: NonNullable<ReturnType<typeof usePublicClient>>): Promise<Activity[]> {
  const latest = await client.getBlockNumber();
  const from = latest > DEPLOY_BLOCK + 2_000n ? latest - 2_000n : DEPLOY_BLOCK;
  const logs = await client.getContractEvents({ ...hook, eventName: "SwapRecorded", fromBlock: from, toBlock: latest });
  return logs.map((l) => toActivity({ ...l, topics: l.topics as Hex[], logIndex: l.logIndex, blockNumber: l.blockNumber }));
}

/** Newest first, no duplicates, at most FEED_SIZE rows. Earlier lists win (they may carry more detail). */
function mergeActivity(...lists: Activity[][]): Activity[] {
  const byId = new Map<string, Activity>();
  for (const list of lists) for (const a of list) byId.set(a.id, { ...a, ...byId.get(a.id) });
  return [...byId.values()]
    .sort((a, b) => (a.blockNumber === b.blockNumber ? b.id.localeCompare(a.id) : Number(b.blockNumber - a.blockNumber)))
    .slice(0, FEED_SIZE);
}

/** Which token did the user sell? Read the PoolManager's Swap event from the same transaction. */
async function addDirection(client: NonNullable<ReturnType<typeof usePublicClient>>, items: Activity[]) {
  return Promise.all(
    items.map(async (a) => {
      if (a.tokenIn) return a;
      try {
        const receipt = await client.getTransactionReceipt({ hash: a.txHash });
        const [swap] = parseEventLogs({ abi: poolManagerSwapEventAbi, logs: receipt.logs as Log[], eventName: "Swap" });
        // amount0 < 0 means the swapper paid currency0 into the pool.
        const tokenIn = swap ? symbolOf(swap.args.amount0 < 0n ? POOL_KEY.currency0 : POOL_KEY.currency1) : undefined;
        const timestamp = a.timestamp ?? new Date(Number((await client.getBlock({ blockNumber: a.blockNumber })).timestamp) * 1000);
        return { ...a, tokenIn, timestamp };
      } catch {
        return a; // still show the row, just without the token symbol
      }
    }),
  );
}

export function useActivity() {
  const client = usePublicClient();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: ["swappoints", "activity"],
    enabled: IS_DEPLOYED && !!client,
    queryFn: async () => {
      // Keep rows already on screen (e.g. inserted live a moment ago) when merging fresh results.
      const onScreen = queryClient.getQueryData<Activity[]>(["swappoints", "activity"]) ?? [];
      return addDirection(client!, mergeActivity(onScreen, await fetchHistory(client!)));
    },
  });
}

// ---------------------------------------------------------------------------
// Live updates: when the hook emits SwapRecorded, refresh everything
// ---------------------------------------------------------------------------
export function useLiveSwapEvents() {
  const queryClient = useQueryClient();
  const client = usePublicClient();
  const [latest, setLatest] = useState<Activity | null>(null);
  const seen = useRef(new Set<string>());

  useWatchContractEvent({
    ...hook,
    eventName: "SwapRecorded",
    enabled: IS_DEPLOYED,
    onLogs: async (logs) => {
      const fresh = logs
        .filter((l) => !l.removed)
        .map((l) => toActivity({ ...l, topics: l.topics as Hex[], logIndex: l.logIndex!, blockNumber: l.blockNumber! }))
        .filter((a) => !seen.current.has(a.id));
      if (fresh.length === 0) return;
      fresh.forEach((a) => seen.current.add(a.id));

      // Put the new events at the top of the feed immediately (Blockscout may index a few seconds later).
      const withDirection = client ? await addDirection(client, fresh.reverse()) : fresh.reverse();
      queryClient.setQueryData<Activity[]>(["swappoints", "activity"], (old = []) => mergeActivity(withDirection, old));
      setLatest(withDirection[0]);

      // Re-read leaderboard, stats and totals from the contract.
      queryClient.invalidateQueries({ queryKey: ["swappoints", "leaderboard"] });
      queryClient.invalidateQueries({ queryKey: ["swappoints", "totals"] });
      queryClient.invalidateQueries({ queryKey: ["swappoints", "user"] });
    },
  });

  // Keep "x min ago" labels fresh.
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  return latest;
}
