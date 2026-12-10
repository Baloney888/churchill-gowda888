# Demo script (about 10 minutes)

A step-by-step script for presenting SwapPoints to faculty. Each step says **what to do** and **what to say**.

## Before the presentation (the day before)

- [ ] MetaMask is installed, on **Sepolia**, and the account has a little Sepolia ETH (any faucet amount is plenty).
- [ ] You already claimed TUSD and TGLD once (the faucet has a 24 h cooldown, so do it the day before, or use a
      second MetaMask account for the live claim).
- [ ] You have done at least one swap, so you know where every button is.
- [ ] Open these tabs:
  1. The live website.
  2. The hook contract on Blockscout (link in the website footer, or in the README's deployed-addresses table).
  3. [`contracts/src/SwapPointsHook.sol`](contracts/src/SwapPointsHook.sol) on GitHub.
- [ ] Optional backup: a short screen recording of a swap, in case the venue's network is bad.

---

## 1. The idea (1 min)

**Show:** the website's hero section.

**Say:**
> "Uniswap is the largest decentralized exchange. Its new version, v4, lets each pool attach a small contract
> called a *hook*, which Uniswap calls at fixed moments of a trade. I wrote a hook that runs after every swap and
> gives the trader loyalty points: 10 per swap plus 1 per token traded. It's deployed on Sepolia, Ethereum's
> official test network, on Uniswap's real v4 contracts."

Point at the animated diagram:
> "When you swap, your wallet calls a router, the router calls Uniswap's PoolManager, and after the swap math the
> PoolManager calls my hook. The hook records your points on-chain."

## 2. Getting started as a new user (2 min)

**Do:** click **Connect MetaMask**. If MetaMask is on another network, the site asks to switch to Sepolia
automatically.

**Say:**
> "Everything is free test money. Step 2 links to faucets for test ETH. Step 3 is my token contract's own faucet:
> anyone can claim 1,000 tokens once a day, so I never had to send tokens to anyone."

**Do:** click **Claim 1,000 TGLD** (or show that the button now says *claim again in ... h*, which is the 24 h
cooldown enforced by the contract).

## 3. Swap and earn points (2 min)

**Do:**
1. In the swap panel, sell **25.5 TUSD**. Point at "Points for this swap: +35".
2. If asked, click **Approve TUSD** first (one time) and confirm in MetaMask.
3. Click **Swap TUSD for TGLD** and confirm in MetaMask.
4. Wait for "Swap confirmed. The hook gave you 35 points".

**Say while it confirms:**
> "The site puts my wallet address into a field called `hookData`. Inside the hook, the `sender` is the router
> contract, not me, so without `hookData` the router would get everyone's points."

**Show:** the member card updated (points, swaps, volume, rank), the new row in **Activity**, and the leaderboard,
all without reloading the page.
> "None of this is stored by the website. The leaderboard is `getAllUsers()` plus `getUserStats()` read from the
> contract, and the page refreshes when the hook emits its `SwapRecorded` event."

## 4. Prove the hook was called: the transaction trace (3 min)

This is the most convincing part. It shows the hook running inside a real Uniswap transaction.

**Do:** in the swap's success message (or the Activity row), click **View on Blockscout**.

On the transaction page:

1. **Overview:** *From* is your wallet, *To* is **PoolSwapTest** (Uniswap's router), status *Success*.
2. Open the **Internal txns** tab. You'll see the chain of contract calls:
   ```
   PoolSwapTest   -> PoolManager      (unlock)
   PoolManager    -> PoolSwapTest     (unlockCallback)
   PoolSwapTest   -> PoolManager      (swap)
   PoolManager    -> SwapPointsHook   (afterSwap)   <- my hook, called by Uniswap
   PoolSwapTest   -> TUSD             (transferFrom: you pay)
   PoolManager    -> TGLD             (transfer: you receive)
   ```
   Blockscout also lists `staticcall` rows (read-only balance checks); skip those and follow the `call` rows.

   **Say:** "Here the PoolManager, Uniswap's contract, calls `afterSwap` on my hook, in the same transaction as the
   swap."
3. Open the **Logs** tab. Find **SwapRecorded** from the hook: `user` = your address, `amount` = 25.5 × 10¹⁸,
   `pointsEarned` = 35, `totalPoints` = your new total. Next to it is Uniswap's own **Swap** event from the
   PoolManager.
4. (Optional) Open **Raw trace** to show the full call tree with input data.

**If they ask for Etherscan:** open the same transaction hash on `sepolia.etherscan.io`, then
*More* (⋮) → **Parity Trace** or **Geth Debug Trace** shows the same calls. The website can link to Etherscan by
setting `NEXT_PUBLIC_EXPLORER=etherscan`.

**Fully decoded trace from a terminal** (with Foundry installed), with every function name:

```bash
cast run <TX_HASH> --rpc-url https://ethereum-sepolia-rpc.publicnode.com
```

Expected shape (from our rehearsal on a Sepolia fork):

```
PoolSwapTest::swap(...)
├─ PoolManager::unlock(...)
│  ├─ PoolSwapTest::unlockCallback(...)
│  │  ├─ PoolManager::swap(...)
│  │  │  ├─ SwapPointsHook::afterSwap(...)
│  │  │  │  └─ emit SwapRecorded(user, 25500000000000000000, 35, 35)
│  │  ├─ PoolManager::sync(TUSD) / TUSD::transferFrom(...) / PoolManager::settle()
│  │  └─ PoolManager::take(TGLD, you, ...)
```

## 5. The code (2 min)

**Show:** `SwapPointsHook.sol` on GitHub or Blockscout's *Contract* tab (green *verified* check). Walk through:

1. `getHookPermissions()`: only `afterSwap: true`.
2. "The hook address ends in `0040`." Show the address. "In v4 the PoolManager reads a hook's permissions from the
   last bits of its address, so I mined a CREATE2 salt to get an address with exactly the afterSwap bit."
3. `_afterSwap`: `_isRewardedPool` (only our pool counts, so nobody can farm points with fake tokens),
   `_resolveUser` (hookData first, `tx.origin` as a last resort), `_inputAmount` (from `delta`),
   `_recordSwap` (update mappings, add to the user list, emit the event).
4. Tests: run `forge test` or show the result: **35 tests passing**.

---

## Likely viva questions

| Question | Short answer |
|---|---|
| What is a hook? | A contract the v4 PoolManager calls at fixed points of a pool's life (before/after initialize, add/remove liquidity, swap, donate). Lets pools add custom logic without forking Uniswap. |
| Why `afterSwap` and not `beforeSwap`? | We need the final amounts the user paid. They exist only after the swap math, in `delta`. |
| How does the PoolManager know which callbacks your hook has? | From the last 14 bits of the hook address. We mined a CREATE2 salt with HookMiner so only the afterSwap bit (0x40) is set. |
| Why pass the user in `hookData`? | `sender` is the router contract. `hookData` is the only channel from the frontend to the hook. |
| Why not just use `tx.origin`? | Wrong for smart-contract wallets and relayers, so it's only the fallback. |
| Can someone fake points? | They can't call `afterSwap` directly (`onlyPoolManager`), and swaps in other pools are ignored. They can name another address in `hookData`, but that only gives away points from their own swap. Trading back and forth earns points but costs 0.3% each time. |
| What is `BalanceDelta`? | Two int128s packed into one value: how much of token0 and token1 changed for the swapper. Negative = paid in. |
| Why Sepolia? | Uniswap v4 is officially deployed there, it's free, and its explorers show traces. |
| Where does the leaderboard data come from? | Contract storage: `getAllUsers()` + `getUserStats()`. Not from a database. |
| What's PoolSwapTest? | An official Uniswap router for testnets that forwards `hookData` as-is. Production apps use the Universal Router. |
| Singleton / flash accounting? | v4 keeps all pools in one contract (PoolManager). Inside `unlock`, balances are tracked as deltas and settled once at the end (`settle`/`take`), which saves gas. |
