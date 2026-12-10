import type { TxState } from "@/hooks/useTx";
import { explorer } from "@/lib/explorer";
import { ExtLink, Notice, Spinner } from "./ui";

/** One line that tells the user exactly where their transaction is. */
export function TxStatus({ state, success }: { state: TxState; success?: React.ReactNode }) {
  switch (state.status) {
    case "idle":
      return null;
    case "wallet":
      return (
        <Notice tone="info">
          <span className="inline-flex items-center gap-2">
            <Spinner /> {state.label}: confirm in MetaMask.
          </span>
        </Notice>
      );
    case "pending":
      return (
        <Notice tone="info">
          <span className="inline-flex flex-wrap items-center gap-2">
            <Spinner /> {state.label}: waiting for Sepolia to confirm.{" "}
            <ExtLink href={explorer.tx(state.hash)}>View on {explorer.name}</ExtLink>
          </span>
        </Notice>
      );
    case "success":
      return (
        <Notice tone="ok">
          {success ?? `${state.label}: confirmed.`}{" "}
          <ExtLink href={explorer.tx(state.hash)}>View on {explorer.name}</ExtLink>
        </Notice>
      );
    case "error":
      return (
        <Notice tone="error">
          {state.message}{" "}
          {state.hash && <ExtLink href={explorer.tx(state.hash)}>View on {explorer.name}</ExtLink>}
        </Notice>
      );
  }
}
