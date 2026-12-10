// Everything the website needs to know about the chain lives here.
// Addresses come from src/generated/deployment.json, which `npm run sync` copies
// from config/sepolia.json (written by the Foundry deploy scripts).
import { getAddress, zeroAddress, type Address } from "viem";
import { sepolia } from "wagmi/chains";
import deployment from "@/generated/deployment.json";

export const CHAIN = sepolia;

const addr = (a: string): Address => (a ? getAddress(a) : zeroAddress);

export const ADDRESSES = {
  // Official Uniswap v4 (Sepolia) – see config/sepolia.json for the source
  poolManager: addr(deployment.uniswap.poolManager),
  poolSwapTest: addr(deployment.uniswap.poolSwapTest),
  quoter: addr(deployment.uniswap.quoter),
  // Ours
  testUSD: addr(deployment.swappoints.testUSD),
  testGold: addr(deployment.swappoints.testGold),
  hook: addr(deployment.swappoints.hook),
} as const;

/** False until the deploy scripts have filled in config/sepolia.json. */
export const IS_DEPLOYED = ADDRESSES.hook !== zeroAddress;

export const DEPLOY_BLOCK = BigInt(deployment.swappoints.deployBlock || 0);

export type TokenSymbol = "TUSD" | "TGLD";

export const TOKENS: Record<TokenSymbol, { symbol: TokenSymbol; name: string; address: Address; decimals: 18 }> = {
  TUSD: { symbol: "TUSD", name: "Test USD", address: ADDRESSES.testUSD, decimals: 18 },
  TGLD: { symbol: "TGLD", name: "Test Gold", address: ADDRESSES.testGold, decimals: 18 },
};

// Uniswap identifies a pool by its PoolKey. currency0 must be the lower address.
const [currency0, currency1] =
  BigInt(ADDRESSES.testUSD) < BigInt(ADDRESSES.testGold)
    ? [ADDRESSES.testUSD, ADDRESSES.testGold]
    : [ADDRESSES.testGold, ADDRESSES.testUSD];

export const POOL_KEY = {
  currency0,
  currency1,
  fee: deployment.swappoints.poolFee,
  tickSpacing: deployment.swappoints.poolTickSpacing,
  hooks: ADDRESSES.hook,
} as const;

export const symbolOf = (token: Address): TokenSymbol =>
  getAddress(token) === ADDRESSES.testUSD ? "TUSD" : "TGLD";

// Price limits = "no limit" (the swap may move the price as far as needed).
// TickMath.MIN_SQRT_PRICE + 1 and TickMath.MAX_SQRT_PRICE - 1 from v4-core.
export const MIN_SQRT_PRICE_LIMIT = 4295128739n + 1n;
export const MAX_SQRT_PRICE_LIMIT = 1461446703485210103287273052203988822378723970342n - 1n;

// Points formula, mirrored from SwapPointsHook.sol for previews only (the contract is the source of truth).
export const BASE_POINTS = 10n;
export const pointsFor = (amountIn: bigint) => BASE_POINTS + amountIn / 10n ** 18n;
