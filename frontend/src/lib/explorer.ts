// Block explorer links. Default: Blockscout (free, no account, works where Etherscan is blocked).
// Set NEXT_PUBLIC_EXPLORER=etherscan to switch every link to sepolia.etherscan.io.
const EXPLORERS = {
  blockscout: { name: "Blockscout", url: "https://eth-sepolia.blockscout.com" },
  etherscan: { name: "Etherscan", url: "https://sepolia.etherscan.io" },
} as const;

const choice = process.env.NEXT_PUBLIC_EXPLORER === "etherscan" ? "etherscan" : "blockscout";

export const explorer = {
  name: EXPLORERS[choice].name,
  tx: (hash: string) => `${EXPLORERS[choice].url}/tx/${hash}`,
  address: (address: string) => `${EXPLORERS[choice].url}/address/${address}`,
  code: (address: string) =>
    `${EXPLORERS[choice].url}/address/${address}${choice === "etherscan" ? "#code" : "?tab=contract"}`,
};

/** Blockscout's public API (CORS-enabled). Used for event history and the "verified" check. */
export const BLOCKSCOUT_API = "https://eth-sepolia.blockscout.com/api/v2";
