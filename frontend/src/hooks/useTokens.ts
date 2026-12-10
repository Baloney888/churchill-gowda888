"use client";

import { useReadContracts } from "wagmi";
import { zeroAddress, type Address } from "viem";
import { faucetTokenAbi } from "@/generated/abis";
import { ADDRESSES, IS_DEPLOYED, TOKENS, type TokenSymbol } from "@/lib/contracts";

export type TokenState = { balance: bigint; allowance: bigint; nextClaimAt: bigint };

/** Balance, router allowance and faucet cooldown for TUSD and TGLD, in one multicall. */
export function useTokens(user: Address | undefined) {
  const symbols: TokenSymbol[] = ["TUSD", "TGLD"];
  const query = useReadContracts({
    allowFailure: false,
    query: { enabled: IS_DEPLOYED && !!user, refetchInterval: 15_000 },
    contracts: symbols.flatMap((s) => {
      const t = { address: TOKENS[s].address, abi: faucetTokenAbi } as const;
      const u = user ?? zeroAddress;
      return [
        { ...t, functionName: "balanceOf", args: [u] },
        { ...t, functionName: "allowance", args: [u, ADDRESSES.poolSwapTest] },
        { ...t, functionName: "nextClaimAt", args: [u] },
      ] as const;
    }),
  });

  const d = query.data as readonly bigint[] | undefined;
  const tokens: Record<TokenSymbol, TokenState> | undefined = d && {
    TUSD: { balance: d[0], allowance: d[1], nextClaimAt: d[2] },
    TGLD: { balance: d[3], allowance: d[4], nextClaimAt: d[5] },
  };
  return { tokens, isLoading: query.isLoading, refetch: query.refetch };
}
