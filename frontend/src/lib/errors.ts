import { BaseError, ContractFunctionRevertedError, UserRejectedRequestError } from "viem";
import { formatDuration } from "./format";

/**
 * Turns any wallet / contract error into one plain sentence that says what happened
 * and what to do next. Used by every button that sends a transaction.
 */
export function explainError(error: unknown): string {
  if (!(error instanceof BaseError)) {
    return error instanceof Error ? error.message : "Something went wrong. Try again.";
  }

  // 1. The user clicked "Reject" in MetaMask
  if (error.walk((e) => e instanceof UserRejectedRequestError) || /rejected|denied/i.test(error.message)) {
    return "You rejected the request in MetaMask, so nothing was sent.";
  }

  // 2. Not enough Sepolia ETH to pay for gas
  if (/insufficient funds/i.test(error.message)) {
    return "Your wallet has no Sepolia ETH for gas. Get some for free (step 2 above), then try again.";
  }

  // 3. A custom error from our contracts
  const revert = error.walk((e) => e instanceof ContractFunctionRevertedError);
  if (revert instanceof ContractFunctionRevertedError) {
    if (revert.data?.errorName === "FaucetCooldown") {
      const next = Number(revert.data.args?.[0] ?? 0);
      const wait = Math.max(0, next - Math.floor(Date.now() / 1000));
      return `You already claimed today. You can claim again in ${formatDuration(wait)}.`;
    }
    if (revert.data?.errorName === "ERC20InsufficientBalance") {
      return "Your token balance is too low for this amount.";
    }
    if (revert.data?.errorName === "ERC20InsufficientAllowance") {
      return "The router is not approved to spend this token yet. Approve it first.";
    }
    if (revert.reason) return `The contract refused: ${revert.reason}`;
  }

  // 4. Wrong network
  if (/chain mismatch|does not match the target chain/i.test(error.message)) {
    return "MetaMask is on the wrong network. Switch to Sepolia and try again.";
  }

  return error.shortMessage || "The transaction failed. Try again.";
}
