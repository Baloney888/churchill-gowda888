"use client";

import { useState } from "react";
import type { Abi, ContractFunctionArgs, ContractFunctionName, Hash, TransactionReceipt } from "viem";
import { useConnection, usePublicClient, useWriteContract } from "wagmi";
import { explainError } from "@/lib/errors";

export type TxState =
  | { status: "idle" }
  | { status: "wallet"; label: string } // waiting for the user to confirm in MetaMask
  | { status: "pending"; label: string; hash: Hash } // sent, waiting to be mined
  | { status: "success"; label: string; hash: Hash; receipt: TransactionReceipt }
  | { status: "error"; label: string; message: string; hash?: Hash };

type WriteArgs<abi extends Abi, fn extends ContractFunctionName<abi, "nonpayable" | "payable">> = {
  address: `0x${string}`;
  abi: abi;
  functionName: fn;
  args: ContractFunctionArgs<abi, "nonpayable" | "payable", fn>;
};

/**
 * Sends one contract transaction and tracks it through every state the UI shows:
 * simulate (catches reverts with a readable reason) -> MetaMask -> pending -> confirmed / failed.
 */
export function useTx() {
  const [state, setState] = useState<TxState>({ status: "idle" });
  const client = usePublicClient();
  const { address } = useConnection();
  const write = useWriteContract();

  async function send<const abi extends Abi, fn extends ContractFunctionName<abi, "nonpayable" | "payable">>(
    label: string,
    call: WriteArgs<abi, fn>,
  ): Promise<TransactionReceipt | undefined> {
    let hash: Hash | undefined;
    try {
      if (!client || !address) throw new Error("Connect MetaMask first.");
      setState({ status: "wallet", label });

      // 1. Dry-run the call on the RPC. If it would revert we show why, before MetaMask opens.
      // (The generic types of viem/wagmi don't narrow through this helper, hence the casts.)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { request } = await client.simulateContract({ ...(call as any), account: address });

      // 2. Ask MetaMask to sign and send it.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      hash = await write.mutateAsync(request as any);
      setState({ status: "pending", label, hash });

      // 3. Wait until a Sepolia block includes it.
      const receipt = await client.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") throw new Error("The transaction was mined but reverted.");
      setState({ status: "success", label, hash, receipt });
      return receipt;
    } catch (e) {
      setState({ status: "error", label, message: explainError(e), hash });
      return undefined;
    }
  }

  return {
    state,
    send,
    busy: state.status === "wallet" || state.status === "pending",
    reset: () => setState({ status: "idle" }),
  };
}
