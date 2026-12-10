// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {BaseHook} from "@openzeppelin/uniswap-hooks/src/base/BaseHook.sol";

import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {IPoolManager, SwapParams} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";

/// @title SwapPointsHook – a Uniswap v4 loyalty-points hook
/// @notice Every swap in the TUSD/TGLD pool earns the swapper loyalty points.
///
/// How it works (the whole idea in five lines):
///   1. A user swaps through a router (we use Uniswap's PoolSwapTest).
///   2. The router calls PoolManager.swap(key, params, hookData).
///   3. After the swap math is done, PoolManager calls this contract's afterSwap().
///   4. We read the real user's address from hookData and the input amount from `delta`.
///   5. We update that user's swap count, volume and points, and emit SwapRecorded.
///
/// Points formula (kept deliberately simple):
///   pointsEarned = BASE_POINTS + (inputAmount / 1e18)
///   i.e. 10 points for every swap, plus 1 point for every whole token you sell.
///   Example: swapping 25.5 TUSD -> TGLD earns 10 + 25 = 35 points.
contract SwapPointsHook is BaseHook {
    // ------------------------------------------------------------------
    // Constants
    // ------------------------------------------------------------------

    /// @notice Flat points awarded for every swap, no matter how small.
    uint256 public constant BASE_POINTS = 10;

    /// @notice One extra point per this many token base units (1e18 = 1 whole token, both tokens use 18 decimals).
    uint256 public constant VOLUME_UNIT = 1e18;

    // ------------------------------------------------------------------
    // The one pool this hook rewards
    // ------------------------------------------------------------------
    // Anyone can create a *new* Uniswap v4 pool that points at an existing hook.
    // If we rewarded every pool, someone could create a pool of worthless tokens,
    // attach our hook, and farm unlimited points. So we only count swaps in the
    // official pool, identified by its full PoolKey (tokens, fee, tick spacing, hook).
    // (The pool id cannot be stored directly: it depends on this contract's own
    //  address, which does not exist yet when the constructor runs.)

    Currency public immutable currency0;
    Currency public immutable currency1;
    uint24 public immutable poolFee;
    int24 public immutable poolTickSpacing;

    // ------------------------------------------------------------------
    // Per-user storage
    // ------------------------------------------------------------------

    /// @notice Number of swaps a user has made in the pool.
    mapping(address user => uint256) public swapCount;

    /// @notice Total input volume a user has swapped, in token base units (18 decimals).
    mapping(address user => uint256) public volume;

    /// @notice Loyalty points a user has earned.
    mapping(address user => uint256) public points;

    /// @notice True once a user has swapped at least once (avoids duplicates in `users`).
    mapping(address user => bool) public isRegistered;

    /// @dev Every unique user, in order of their first swap. Used to build the leaderboard.
    address[] private users;

    /// @notice Total swaps recorded across all users.
    uint256 public totalSwaps;

    /// @notice Total input volume across all users (token base units).
    uint256 public totalVolume;

    // ------------------------------------------------------------------
    // Events
    // ------------------------------------------------------------------

    /// @notice Emitted on every rewarded swap. The frontend's activity feed and
    ///         leaderboard refresh are driven by this event.
    /// @param user         The real end user (decoded from hookData).
    /// @param amount       Input amount of this swap (token base units).
    /// @param pointsEarned Points awarded for this swap.
    /// @param totalPoints  The user's new points total.
    event SwapRecorded(address indexed user, uint256 amount, uint256 pointsEarned, uint256 totalPoints);

    // ------------------------------------------------------------------
    // Constructor
    // ------------------------------------------------------------------

    /// @param _poolManager The Uniswap v4 PoolManager on this chain.
    /// @param tokenA       One token of the rewarded pool (order does not matter).
    /// @param tokenB       The other token of the rewarded pool.
    /// @param _fee         Fee tier of the rewarded pool (e.g. 3000 = 0.30%).
    /// @param _tickSpacing Tick spacing of the rewarded pool (e.g. 60).
    constructor(IPoolManager _poolManager, address tokenA, address tokenB, uint24 _fee, int24 _tickSpacing)
        BaseHook(_poolManager) // BaseHook also checks that this contract's address has the right hook flags

    {
        // Uniswap always orders a pool's tokens by address: currency0 < currency1.
        (address t0, address t1) = tokenA < tokenB ? (tokenA, tokenB) : (tokenB, tokenA);
        currency0 = Currency.wrap(t0);
        currency1 = Currency.wrap(t1);
        poolFee = _fee;
        poolTickSpacing = _tickSpacing;
    }

    // ------------------------------------------------------------------
    // Hook permissions
    // ------------------------------------------------------------------

    /// @notice We only need ONE callback: afterSwap. Everything else is off.
    /// @dev These flags must also be encoded in the low bits of the hook's address
    ///      (that is why we "mine" a CREATE2 salt with HookMiner when deploying).
    function getHookPermissions() public pure override returns (Hooks.Permissions memory) {
        return Hooks.Permissions({
            beforeInitialize: false,
            afterInitialize: false,
            beforeAddLiquidity: false,
            afterAddLiquidity: false,
            beforeRemoveLiquidity: false,
            afterRemoveLiquidity: false,
            beforeSwap: false,
            afterSwap: true,
            beforeDonate: false,
            afterDonate: false,
            beforeSwapReturnDelta: false,
            afterSwapReturnDelta: false,
            afterAddLiquidityReturnDelta: false,
            afterRemoveLiquidityReturnDelta: false
        });
    }

    // ------------------------------------------------------------------
    // The hook callback
    // ------------------------------------------------------------------

    /// @dev Called by the PoolManager (BaseHook enforces `onlyPoolManager`) after every swap.
    /// @param key      The pool that was swapped in.
    /// @param params   The swap parameters (we only need the direction, zeroForOne).
    /// @param delta    Token balance changes for the swapper. Negative = tokens the swapper paid in.
    /// @param hookData Extra bytes the router forwarded. Our frontend puts abi.encode(userAddress) here.
    ///
    /// NOTE: the first argument (`sender`) is deliberately ignored. It is the ROUTER contract
    /// that called the PoolManager, not the person who clicked "Swap". See _resolveUser().
    function _afterSwap(
        address, /* sender */
        PoolKey calldata key,
        SwapParams calldata params,
        BalanceDelta delta,
        bytes calldata hookData
    ) internal override returns (bytes4, int128) {
        // Only reward the official pool; ignore (but don't block) swaps in any other pool.
        if (_isRewardedPool(key)) {
            address user = _resolveUser(hookData);
            uint256 amountIn = _inputAmount(params.zeroForOne, delta);
            _recordSwap(user, amountIn);
        }

        // Return our selector so the PoolManager knows the call succeeded.
        // The int128 is a "hook delta"; 0 means we don't take or give any tokens.
        return (BaseHook.afterSwap.selector, 0);
    }

    // ------------------------------------------------------------------
    // Internal helpers
    // ------------------------------------------------------------------

    /// @dev True if `key` is exactly the pool this hook was deployed for.
    function _isRewardedPool(PoolKey calldata key) internal view returns (bool) {
        return Currency.unwrap(key.currency0) == Currency.unwrap(currency0)
            && Currency.unwrap(key.currency1) == Currency.unwrap(currency1) && key.fee == poolFee
            && key.tickSpacing == poolTickSpacing;
        // key.hooks is always this contract, otherwise the PoolManager would not be calling us.
    }

    /// @dev Works out who the real user is.
    ///      1st choice: the address the frontend abi-encoded into hookData (exactly 32 bytes).
    ///      Last resort: tx.origin, the EOA that signed the transaction. This is correct for a
    ///      normal MetaMask user but wrong for smart-contract wallets, which is why we prefer hookData.
    function _resolveUser(bytes calldata hookData) internal view returns (address user) {
        if (hookData.length == 32) {
            user = abi.decode(hookData, (address));
        }
        if (user == address(0)) {
            user = tx.origin; // documented fallback, see README "Who is the user?"
        }
    }

    /// @dev The amount of the token the user SOLD in this swap.
    ///      `delta` is from the swapper's point of view: the token paid in is negative.
    ///      zeroForOne = true  -> user sold currency0 -> use amount0
    ///      zeroForOne = false -> user sold currency1 -> use amount1
    function _inputAmount(bool zeroForOne, BalanceDelta delta) internal pure returns (uint256) {
        int128 paid = zeroForOne ? delta.amount0() : delta.amount1();
        // paid is negative (e.g. -25e18). Convert to a positive uint256.
        // (int256 cast first so that negating type(int128).min cannot overflow.)
        return paid < 0 ? uint256(-int256(paid)) : uint256(int256(paid));
    }

    /// @dev Updates all stats for `user` and emits SwapRecorded.
    function _recordSwap(address user, uint256 amountIn) internal {
        // First swap ever? Add the user to the leaderboard list.
        if (!isRegistered[user]) {
            isRegistered[user] = true;
            users.push(user);
        }

        uint256 earned = BASE_POINTS + amountIn / VOLUME_UNIT;

        swapCount[user] += 1;
        volume[user] += amountIn;
        points[user] += earned;

        totalSwaps += 1;
        totalVolume += amountIn;

        emit SwapRecorded(user, amountIn, earned, points[user]);
    }

    // ------------------------------------------------------------------
    // View functions (read by the frontend)
    // ------------------------------------------------------------------

    /// @notice All stats for one user in a single call.
    function getUserStats(address user)
        external
        view
        returns (uint256 userSwapCount, uint256 userVolume, uint256 userPoints)
    {
        return (swapCount[user], volume[user], points[user]);
    }

    /// @notice Every address that has ever swapped in the pool (in order of first swap).
    /// @dev Fine for a demo-sized class. A production system with thousands of users would
    ///      page through this (see getUsers) or index events off-chain instead.
    function getAllUsers() external view returns (address[] memory) {
        return users;
    }

    /// @notice A slice of the users array: users[start .. start+count), clipped to the end.
    function getUsers(uint256 start, uint256 count) external view returns (address[] memory page) {
        uint256 len = users.length;
        if (start >= len) return new address[](0);
        uint256 end = start + count > len ? len : start + count;
        page = new address[](end - start);
        for (uint256 i = start; i < end; i++) {
            page[i - start] = users[i];
        }
    }

    /// @notice Number of unique users.
    function getUserCount() external view returns (uint256) {
        return users.length;
    }

    /// @notice Total swaps recorded across all users.
    function getTotalSwaps() external view returns (uint256) {
        return totalSwaps;
    }
}
