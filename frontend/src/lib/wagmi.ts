import { createConfig, fallback, http } from "wagmi";
import { sepolia } from "wagmi/chains";
import { injected } from "wagmi/connectors";

// Read-only RPCs for chain data. MetaMask itself is used for signing and sending.
// Optional override first (e.g. your own Alchemy/Infura URL), then a free public endpoint.
const rpcUrls = [
  process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL,
  "https://ethereum-sepolia-rpc.publicnode.com",
].filter((u): u is string => Boolean(u));

export const wagmiConfig = createConfig({
  chains: [sepolia],
  connectors: [injected({ target: "metaMask" })],
  transports: {
    [sepolia.id]: fallback(rpcUrls.map((url) => http(url, { batch: true }))),
  },
  pollingInterval: 4_000,
  ssr: true,
});

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}
