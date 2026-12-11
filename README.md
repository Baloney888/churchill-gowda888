# SwapPoints: a Uniswap v4 loyalty hook on Sepolia

SwapPoints is a [Uniswap v4 hook](https://docs.uniswap.org/contracts/v4/concepts/hooks) attached to a real
TUSD/TGLD pool on the Sepolia test network. Every time a wallet swaps in that pool, the hook's `afterSwap`
callback records, for that wallet:

- how many swaps it made,
- how much volume it traded, and
- how many loyalty points it earned.

A web app lets anyone connect MetaMask, claim free test tokens, swap, and watch a live leaderboard.
**Nothing is simulated.** Every number on the site is read from the contracts or from their events on Sepolia.

<!-- DEPLOYMENT:START -->
**Try it:** deploy the site with one of the two free options in [Deploy the frontend](#deploy-the-frontend-to-vercel) (MetaMask on Sepolia). Contracts and addresses: [Deployed on Sepolia](#deployed-on-sepolia).
<!-- DEPLOYMENT:END -->

---

## Contents

0. [Deployed on Sepolia](#deployed-on-sepolia)
1. [Architecture](#architecture)
2. [How the hook works](#how-the-hook-works)
3. [Who is the user? (`hookData`)](#who-is-the-user-hookdata)
4. [Why Sepolia](#why-sepolia)
5. [Repository layout](#repository-layout)
6. [Run the tests](#run-the-tests)
7. [Deploy the contracts](#deploy-the-contracts)
8. [Run the frontend locally](#run-the-frontend-locally)
9. [Deploy the frontend to Vercel](#deploy-the-frontend-to-vercel)
10. [Where the website's data comes from](#where-the-websites-data-comes-from)
11. [Known limitations](#known-limitations)

## Deployed on Sepolia

**Live site:** add your Vercel or Netlify link here after deploying.

| Contract | Address (Blockscout, verified) | Etherscan | Notes |
|---|---|---|---|
| SwapPointsHook | [`0x19F59BB824A1f666B334E456636EcA18b1080040`](https://eth-sepolia.blockscout.com/address/0x19F59BB824A1f666B334E456636EcA18b1080040?tab=contract) | [Etherscan](https://sepolia.etherscan.io/address/0x19F59BB824A1f666B334E456636EcA18b1080040#code) | Address ends in `0x0040` = AFTER_SWAP_FLAG only |
| Test USD (TUSD) | [`0x951b3CBe3F4A6D9E95F7214a7B6CB43B47A3AE4a`](https://eth-sepolia.blockscout.com/address/0x951b3CBe3F4A6D9E95F7214a7B6CB43B47A3AE4a?tab=contract) | [Etherscan](https://sepolia.etherscan.io/address/0x951b3CBe3F4A6D9E95F7214a7B6CB43B47A3AE4a#code) | FaucetToken, 1,000 per claim per 24 h |
| Test Gold (TGLD) | [`0x25C317018141Ba72Cb041410bb110368162A7C4e`](https://eth-sepolia.blockscout.com/address/0x25C317018141Ba72Cb041410bb110368162A7C4e?tab=contract) | [Etherscan](https://sepolia.etherscan.io/address/0x25C317018141Ba72Cb041410bb110368162A7C4e#code) | FaucetToken, 1,000 per claim per 24 h |
| PoolManager (Uniswap) | [`0xE03A1074c86CFeDd5C142C4F04F1a1536e203543`](https://eth-sepolia.blockscout.com/address/0xE03A1074c86CFeDd5C142C4F04F1a1536e203543?tab=contract) | [Etherscan](https://sepolia.etherscan.io/address/0xE03A1074c86CFeDd5C142C4F04F1a1536e203543#code) | Official |
| PoolSwapTest (Uniswap) | [`0x9B6b46e2c869aa39918Db7f52f5557FE577B6eEe`](https://eth-sepolia.blockscout.com/address/0x9B6b46e2c869aa39918Db7f52f5557FE577B6eEe?tab=contract) | [Etherscan](https://sepolia.etherscan.io/address/0x9B6b46e2c869aa39918Db7f52f5557FE577B6eEe#code) | Official router used by the site |
| PositionManager (Uniswap) | [`0x429ba70129df741B2Ca2a85BC3A2a3328e5c09b4`](https://eth-sepolia.blockscout.com/address/0x429ba70129df741B2Ca2a85BC3A2a3328e5c09b4?tab=contract) | [Etherscan](https://sepolia.etherscan.io/address/0x429ba70129df741B2Ca2a85BC3A2a3328e5c09b4#code) | Official, used to add liquidity |

- **Pool:** TUSD/TGLD, fee 0.30% (`3000`), tick spacing `60`, hook = SwapPointsHook.
  Pool id `0xcf2e2f42110c6019e959d34fdfc84503f7c131f3fe51bb4cb92c66a84e92e8b8`. Started at a 1:1 price with 100,000 of each token as full-range liquidity
  (LP NFT #43083). Nobody holds TUSD or TGLD except the pool until people use the faucet.
- **Deployed at block** [12307187](https://eth-sepolia.blockscout.com/block/12307187). Hook CREATE2 salt `0x000000000000000000000000000000000000000000000000000000000000bfd4`.
- **Source code verified** on Blockscout and Sourcify (exact match), so anyone can read it on the explorer.
- Deployment transactions:
  - Deploy TUSD: [`0x058319ba…`](https://eth-sepolia.blockscout.com/tx/0x058319ba9ff5bf9aee5f7dcb29a18d169266d4667c0ad5ea27ece248207f4076)
  - Deploy TGLD: [`0x346ba90c…`](https://eth-sepolia.blockscout.com/tx/0x346ba90cf2da4c5bade64c94a0f937d5679964fb871258efb390bd2801eeafdd)
  - Deploy hook (CREATE2, mined salt): [`0x029d0048…`](https://eth-sepolia.blockscout.com/tx/0x029d0048bb66237c79c925dc5f468cf59c2e5193538aaa328a5547abd45626c7)
  - Initialize pool at 1:1: [`0x6aa7095f…`](https://eth-sepolia.blockscout.com/tx/0x6aa7095f736678149da025b87c87c1080f201c6d3cd75bac9cd41dad1d5e3a7c)
  - Add 100,000 TUSD + 100,000 TGLD liquidity: [`0xa93d9b3b…`](https://eth-sepolia.blockscout.com/tx/0xa93d9b3b1143e43bef725ee38777bca6cd0a9f88820c80669e9b3bb48de9a3e6)

---

## Architecture

```mermaid
flowchart LR
    U["User<br/>(MetaMask)"] -- "1. swap(key, params, settings, hookData)" --> R["PoolSwapTest<br/>(official Uniswap router)"]
    R -- "2. unlock()" --> PM["PoolManager<br/>(official Uniswap v4)"]
    PM -- "3. unlockCallback()" --> R
    R -- "4. swap(key, params, hookData)" --> PM
    PM -- "5. afterSwap(sender, key, params, delta, hookData)" --> H["SwapPointsHook<br/>(our contract)"]
    H -- "6. emit SwapRecorded" --> E[("Sepolia<br/>event log")]

    W["Website<br/>(Next.js + wagmi)"] -. "getAllUsers / getUserStats" .-> H
    W -. "watch SwapRecorded" .-> E
    W -. "faucet() / approve()" .-> T["TUSD and TGLD<br/>(FaucetToken)"]
```

The same swap as a timeline:

```mermaid
sequenceDiagram
    actor User
    participant Web as Website
    participant Router as PoolSwapTest
    participant PM as PoolManager
    participant Hook as SwapPointsHook

    User->>Web: Click "Swap TUSD for TGLD"
    Web->>Router: swap(poolKey, {zeroForOne, -amount, limit}, settings, abi.encode(user))
    Router->>PM: unlock(...)
    PM->>Router: unlockCallback(...)
    Router->>PM: swap(poolKey, params, hookData)
    Note over PM: swap math: price moves, delta computed
    PM->>Hook: afterSwap(router, poolKey, params, delta, hookData)
    Note over Hook: user = decode(hookData)<br/>amountIn = -delta of sold token<br/>points += 10 + amountIn / 1e18
    Hook-->>PM: (afterSwap.selector, 0)
    Router->>PM: settle (pay TUSD) and take (receive TGLD)
    Hook--)Web: SwapRecorded(user, amount, pointsEarned, totalPoints)
    Web->>Web: refresh leaderboard, stats, activity
```

| Contract | What it is | Source |
|---|---|---|
| `SwapPointsHook` | Our hook. Only the `afterSwap` permission. | [`contracts/src/SwapPointsHook.sol`](contracts/src/SwapPointsHook.sol) |
| `FaucetToken` ×2 | TUSD and TGLD. `faucet()` gives 1,000 tokens once per 24 h per wallet. | [`contracts/src/FaucetToken.sol`](contracts/src/FaucetToken.sol) |
| PoolManager | Uniswap v4's singleton contract that holds every pool. | Official deployment |
| PoolSwapTest | Uniswap's router for testnets. Forwards `hookData` untouched. | Official deployment |
| PositionManager | Used once, by the deploy script, to add liquidity. | Official deployment |

All Uniswap addresses live in **one file**, [`config/sepolia.json`](config/sepolia.json). They were copied from the
official [Uniswap v4 deployments page](https://docs.uniswap.org/contracts/v4/deployments) (Sepolia section), and the
file cites the exact source commit. Before deploying we checked on-chain that every address has code and that
PoolSwapTest's `manager()` is that PoolManager.

---

## How the hook works

### 1. Permissions and the hook address

A v4 hook can implement up to 14 callbacks (`beforeSwap`, `afterSwap`, `beforeAddLiquidity`, ...). The
PoolManager does **not** ask the hook which ones it implements. It reads them from the **last 14 bits of the hook's
address**. SwapPoints only uses `afterSwap`, so its address must end in exactly the `AFTER_SWAP_FLAG` bit (`0x0040`).

To get such an address we deploy with **CREATE2**, whose address is
`keccak256(0xff, factory, salt, keccak256(initcode))`. The script
[`02_DeployHook.s.sol`](contracts/script/02_DeployHook.s.sol) uses Uniswap's `HookMiner` to try salts 0, 1, 2, ...
until the address has the right bits, then deploys with that salt. `BaseHook`'s constructor double-checks the address
and reverts if the bits don't match `getHookPermissions()`.

### 2. `afterSwap`

```solidity
function _afterSwap(address /* sender */, PoolKey calldata key, SwapParams calldata params,
                    BalanceDelta delta, bytes calldata hookData)
    internal override returns (bytes4, int128)
{
    if (_isRewardedPool(key)) {
        address user     = _resolveUser(hookData);               // who swapped
        uint256 amountIn = _inputAmount(params.zeroForOne, delta); // how much they sold
        _recordSwap(user, amountIn);                               // update stats + emit event
    }
    return (BaseHook.afterSwap.selector, 0);  // 0 = the hook takes no tokens
}
```

- **`delta`** is the balance change from the swapper's point of view: the token paid in is negative. If
  `zeroForOne`, the user sold `currency0`, so the volume is `-delta.amount0()`; otherwise `-delta.amount1()`. This works
  for exact-input and exact-output swaps alike, because it is what the user *actually* paid.
- **Only the official pool counts.** Anyone can create a new pool that names an existing hook. Without a check,
  someone could create a pool of worthless tokens, attach our hook and farm unlimited points. The hook stores the
  token pair, fee and tick spacing of the real pool and ignores swaps from any other pool (it doesn't block them,
  they just earn nothing).
- **Only the PoolManager can call it.** `BaseHook` adds `onlyPoolManager`, so nobody can call `afterSwap` directly to
  award themselves points (covered by a test).

### 3. Points formula

```
pointsEarned = 10 + floor(amountIn / 1e18)
```

10 points for every swap, plus 1 point per whole token sold (both tokens have 18 decimals).
Example: selling 25.5 TUSD earns 10 + 25 = **35 points**.

### 4. Storage and view functions

| Storage | Meaning |
|---|---|
| `swapCount[user]`, `volume[user]`, `points[user]` | Per-wallet stats |
| `users[]` + `isRegistered[user]` | Every wallet that ever swapped, in order of first swap, without duplicates |
| `totalSwaps`, `totalVolume` | Totals |

| View | Used by the website for |
|---|---|
| `getUserStats(address)` | "My stats" card and each leaderboard row |
| `getAllUsers()` | Building the leaderboard |
| `getTotalSwaps()`, `getUserCount()`, `totalVolume()` | Hero totals |
| `getUsers(start, count)` | Paging, if the list ever gets long |

Event: `SwapRecorded(address indexed user, uint256 amount, uint256 pointsEarned, uint256 totalPoints)`.

---

## Who is the user? (`hookData`)

Inside a hook, the `sender` argument is **not** the person who clicked "Swap". It is the contract that called
`PoolManager.swap()`, which is the **router** (PoolSwapTest). If we credited `sender`, the router would collect
everyone's points.

So the website passes the user's address explicitly:

```ts
hookData = encodeAbiParameters([{ type: "address" }], [userAddress]); // 32 bytes
```

The router forwards `hookData` to the PoolManager unchanged, and the PoolManager forwards it to `afterSwap`, where
we decode it:

```solidity
function _resolveUser(bytes calldata hookData) internal view returns (address user) {
    if (hookData.length == 32) user = abi.decode(hookData, (address));
    if (user == address(0)) user = tx.origin;   // last resort
}
```

**Fallback: `tx.origin`.** If `hookData` is empty or malformed (for example, someone swaps through a different
frontend), we fall back to `tx.origin`, the account that signed the transaction. That is correct for normal MetaMask
accounts but wrong for smart-contract wallets (Safe, account abstraction), where `tx.origin` is a bundler or relayer.
That's why `hookData` is the primary source and `tx.origin` is documented as a last resort only. Relying on
`tx.origin` for anything security-related would be dangerous; here it only decides who gets loyalty points.

**What about lying in `hookData`?** Anyone can put any address in `hookData`. The only effect is that *their own*
swap (which they pay for) credits *someone else*, so it can give points away but never take them. Tests cover the
router never being credited, hookData taking priority over `tx.origin`, and the empty, malformed and zero-address
fallbacks.

---

## Why Sepolia

- **Uniswap v4 is officially deployed there.** We use the real PoolManager, PositionManager and PoolSwapTest, not
  copies, so the project demonstrates the actual protocol.
- **It's free.** Sepolia ETH comes from faucets and has no value, so classmates can try it without spending money.
- **It's the main Ethereum testnet**, with explorers (Blockscout, Etherscan) that show verified source code and
  full transaction traces, which we use in the demo to show the hook being called.
- Mainnet would cost real money for every deployment and swap, and an L2 testnet would add bridging steps for users.

---

## Repository layout

```
config/sepolia.json          One source of truth for all addresses (Uniswap + ours)
contracts/                   Foundry project, based on Uniswap's official v4-template
  src/SwapPointsHook.sol       The hook
  src/FaucetToken.sol          TUSD / TGLD test tokens with a 24 h faucet
  test/                        Foundry tests (35, all passing)
  script/01..04_*.s.sol        Deployment steps; each writes its result to config/sepolia.json
  deploy.sh                    Runs steps 01-04
  verify.sh                    Publishes source code on Blockscout + Sourcify (+ Etherscan if a key is set)
frontend/                    Next.js (App Router) + TypeScript + Tailwind + wagmi + viem
  scripts/sync-contracts.mjs   Copies addresses + ABIs from the contracts side
  src/hooks/useSwapPoints.ts   All on-chain reads (leaderboard, stats, activity, live events)
  src/components/              One file per section of the page
DEMO.md                      Script for presenting the project
```

---

## Run the tests

Needs [Foundry](https://book.getfoundry.sh/getting-started/installation) (on Windows, inside WSL).

```bash
git clone --recurse-submodules https://github.com/Baloney888/churchill-gowda.git swappoints
```

```bash
cd swappoints/contracts && forge test -vv
```

Coverage: points after a swap, the `SwapRecorded` event, both swap directions, exact-output swaps, a fuzz test of
the formula, `hookData` decoding and every fallback, multiple users tracked separately, leaderboard order and
uniqueness, paging, pools other than ours being ignored, `onlyPoolManager`, address flags, and the faucet cooldown.
Swaps in the tests go through `PoolSwapTest`, the same router the website uses.

## Deploy the contracts

1. Create `contracts/.env` from the template and fill it in. The deployer only needs a tiny amount of
   Sepolia ETH, because Sepolia gas is nearly free.
   ```bash
   cp contracts/.env.example contracts/.env
   ```
2. Deploy (tokens, then hook, then pool, then liquidity). Each step saves its output into `config/sepolia.json`:
   ```bash
   ./contracts/deploy.sh
   ```
3. Publish the source code (Blockscout and Sourcify need no account; Etherscan is used too if `ETHERSCAN_API_KEY` is set):
   ```bash
   ./contracts/verify.sh
   ```
4. Copy the new addresses and ABIs into the frontend, then commit:
   ```bash
   cd frontend && npm run sync
   ```

Dry run first (optional): start `anvil --fork-url $SEPOLIA_RPC_URL`, then run
`RPC_URL=http://127.0.0.1:8545 DEPLOYMENT_FILE=$PWD/config/sepolia.fork.json ./contracts/deploy.sh`
after copying `config/sepolia.json` to `config/sepolia.fork.json`. This is exactly how the deployment was rehearsed.

## Run the frontend locally

Needs Node.js 20 or newer.

```bash
cd frontend && npm install && npm run dev
```

Open http://localhost:3000. Optional settings are listed in [`frontend/.env.example`](frontend/.env.example)
(your own RPC URL, or `NEXT_PUBLIC_EXPLORER=etherscan` to link to Etherscan instead of Blockscout).

## Deploy the frontend to Vercel

1. Push this repository to GitHub.
2. On [vercel.com](https://vercel.com), choose **Add New → Project** and import the repository.
3. Leave every setting as it is. The root `vercel.json` tells Vercel to build `frontend/` and serve `frontend/out`.
4. Optional environment variables: `NEXT_PUBLIC_SEPOLIA_RPC_URL`, `NEXT_PUBLIC_EXPLORER`.
5. Click **Deploy**. Every later push to `main` redeploys automatically.

The frontend needs no server and no secrets: addresses and ABIs are committed in `frontend/src/generated/`.

**No-Git option (Netlify Drop, free).** The site is a static export (`output: "export"` in `next.config.ts`),
so `npm run build` in `frontend/` writes plain HTML/JS files to `frontend/out/`. Drag that `out` folder onto
[app.netlify.com/drop](https://app.netlify.com/drop) and Netlify gives you a public link in seconds.
Sign in (free) to keep the site online; anonymous drops expire.

---

## Where the website's data comes from

| Section | Source |
|---|---|
| Leaderboard | `getAllUsers()` + one multicall of `getUserStats(user)` on the hook, sorted by points |
| My stats | `getUserStats(me)`; rank from the leaderboard |
| Hero totals | `getTotalSwaps()`, `getUserCount()`, `totalVolume()` |
| Balances, approvals, faucet cooldown | `balanceOf`, `allowance`, `nextClaimAt` on the tokens |
| Swap estimate | Uniswap's official V4 Quoter (`quoteExactInputSingle`) |
| Activity feed | `SwapRecorded` logs. Raw logs come from Blockscout's indexer (full history) merged with `eth_getLogs` for the last ~2,000 blocks; the site decodes them with the hook's ABI. Token direction comes from the PoolManager's `Swap` event in the same transaction. |
| Live refresh | Watches `SwapRecorded`; on each new event re-reads leaderboard, stats and totals |
| "Verified" badges | Asked live from Blockscout's API (`is_verified`), not hardcoded |

Why Blockscout for history: free public RPC nodes prune old logs, so a plain `eth_getLogs` from the deploy block
can fail. The leaderboard doesn't have this problem because it reads contract storage, not events.

---

## Known limitations

- **No slippage limit.** Swaps use the widest price limit. Fine for a test pool with stable liquidity; a production
  app would set `sqrtPriceLimitX96` from a slippage setting or use the Universal Router with a minimum output.
- **PoolSwapTest is a test router.** It is an official Uniswap contract, but meant for testnets. A production app
  would use the Universal Router, which also forwards `hookData` but needs Permit2 signatures and command encoding.
- **Points can be farmed by trading back and forth**, at the cost of the 0.30% fee each time. Real loyalty programs
  add caps, cooldowns or minimum sizes.
- **`getAllUsers()` returns the whole list.** Fine for a class; thousands of users would need paging
  (`getUsers(start, count)` exists) or an off-chain indexer.
- **Gas for a wallet's first swap is higher** because the hook writes new storage slots for that wallet. Later swaps
  are cheaper.
