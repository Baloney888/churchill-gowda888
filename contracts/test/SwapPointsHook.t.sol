// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {IPoolManager, SwapParams} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {BalanceDelta, toBalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {PoolSwapTest} from "@uniswap/v4-core/src/test/PoolSwapTest.sol";
import {LiquidityAmounts} from "@uniswap/v4-core/test/utils/LiquidityAmounts.sol";
import {Constants} from "@uniswap/v4-core/test/utils/Constants.sol";
import {IPositionManager} from "@uniswap/v4-periphery/src/interfaces/IPositionManager.sol";
import {BaseHook} from "@openzeppelin/uniswap-hooks/src/base/BaseHook.sol";

import {EasyPosm} from "./utils/libraries/EasyPosm.sol";
import {BaseTest} from "./utils/BaseTest.sol";

import {SwapPointsHook} from "../src/SwapPointsHook.sol";
import {FaucetToken} from "../src/FaucetToken.sol";

/// @notice Tests for SwapPointsHook.
/// Setup mirrors production on Sepolia as closely as possible:
///   - a real PoolManager and PositionManager (deployed locally by the template),
///   - our two FaucetTokens (TUSD, TGLD),
///   - liquidity added through the PositionManager,
///   - swaps made through Uniswap's PoolSwapTest router, exactly like the frontend does,
///   - users get tokens from faucet(), exactly like classmates will.
contract SwapPointsHookTest is BaseTest {
    using EasyPosm for IPositionManager;

    uint24 constant FEE = 3000; // 0.30%
    int24 constant TICK_SPACING = 60;

    FaucetToken tusd;
    FaucetToken tgld;
    SwapPointsHook hook;
    PoolSwapTest router; // the same router contract type the frontend uses on Sepolia
    PoolKey poolKey;

    address alice = makeAddr("alice");
    address bob = makeAddr("bob");
    address carol = makeAddr("carol");

    // Copy of the hook's event so we can use vm.expectEmit.
    event SwapRecorded(address indexed user, uint256 amount, uint256 pointsEarned, uint256 totalPoints);

    function setUp() public {
        // 1. Uniswap core contracts (PoolManager, PositionManager, Permit2) – from the template.
        deployArtifactsAndLabel();

        // 2. Our test tokens. The test contract plays "the deployer" and gets the initial supply.
        tusd = new FaucetToken("Test USD", "TUSD", 1_000_000 ether);
        tgld = new FaucetToken("Test Gold", "TGLD", 1_000_000 ether);
        vm.label(address(tusd), "TUSD");
        vm.label(address(tgld), "TGLD");

        // 3. Deploy the hook at an address whose low bits contain ONLY the afterSwap flag.
        //    (On Sepolia we mine a CREATE2 salt for this; in tests deployCodeTo lets us pick the address.)
        address hookAddress = address(uint160(Hooks.AFTER_SWAP_FLAG) ^ (0x4444 << 144));
        deployCodeTo(
            "SwapPointsHook.sol:SwapPointsHook",
            abi.encode(poolManager, address(tusd), address(tgld), FEE, TICK_SPACING),
            hookAddress
        );
        hook = SwapPointsHook(hookAddress);

        // 4. The swap router.
        router = new PoolSwapTest(poolManager);

        // 5. Create the TUSD/TGLD pool with our hook at a 1:1 price.
        poolKey = _key(FEE, TICK_SPACING);
        poolManager.initialize(poolKey, Constants.SQRT_PRICE_1_1);

        // 6. Add 100k of each token as full-range liquidity.
        _addLiquidity(poolKey, 100_000 ether);

        // 7. Give alice, bob and carol tokens the same way real users get them.
        _fundWithFaucet(alice);
        _fundWithFaucet(bob);
        _fundWithFaucet(carol);
    }

    // =====================================================================
    // 1. Points are awarded after a swap
    // =====================================================================

    function test_swapAwardsPoints() public {
        // 25.5 TUSD in -> 10 base points + 25 volume points = 35
        _swap(alice, address(tusd), 25.5 ether, abi.encode(alice));

        (uint256 count, uint256 vol, uint256 pts) = hook.getUserStats(alice);
        assertEq(count, 1, "swap count");
        assertEq(vol, 25.5 ether, "volume = exact input amount");
        assertEq(pts, 35, "points = 10 + floor(25.5)");
        assertEq(hook.getTotalSwaps(), 1);
        assertEq(hook.totalVolume(), 25.5 ether);
    }

    function test_swapEmitsSwapRecorded() public {
        vm.expectEmit(true, false, false, true, address(hook));
        emit SwapRecorded(alice, 100 ether, 110, 110);
        _swap(alice, address(tusd), 100 ether, abi.encode(alice));

        vm.expectEmit(true, false, false, true, address(hook));
        emit SwapRecorded(alice, 5 ether, 15, 125); // totalPoints accumulates
        _swap(alice, address(tusd), 5 ether, abi.encode(alice));
    }

    function test_tinySwapStillEarnsBasePoints() public {
        _swap(alice, address(tusd), 0.5 ether, abi.encode(alice)); // less than one whole token
        (,, uint256 pts) = hook.getUserStats(alice);
        assertEq(pts, 10, "base points only");
    }

    function test_pointsAccumulateOverSwaps() public {
        _swap(alice, address(tusd), 10 ether, abi.encode(alice)); // 20
        _swap(alice, address(tusd), 20 ether, abi.encode(alice)); // 30
        _swap(alice, address(tusd), 3 ether, abi.encode(alice)); //  13

        (uint256 count, uint256 vol, uint256 pts) = hook.getUserStats(alice);
        assertEq(count, 3);
        assertEq(vol, 33 ether);
        assertEq(pts, 63);
    }

    function test_bothDirectionsCountInputToken() public {
        // TUSD -> TGLD, then TGLD -> TUSD. Volume must be the token SOLD each time.
        _swap(alice, address(tusd), 40 ether, abi.encode(alice));
        _swap(alice, address(tgld), 7 ether, abi.encode(alice));

        (uint256 count, uint256 vol, uint256 pts) = hook.getUserStats(alice);
        assertEq(count, 2);
        assertEq(vol, 47 ether);
        assertEq(pts, (10 + 40) + (10 + 7));
    }

    function test_exactOutputSwapUsesActualInputPaid() public {
        // Ask for exactly 50 TGLD out (positive amountSpecified = exact output).
        uint256 tusdBefore = tusd.balanceOf(alice);
        _swapExactOut(alice, address(tusd), 50 ether, abi.encode(alice));
        uint256 paid = tusdBefore - tusd.balanceOf(alice);

        (, uint256 vol, uint256 pts) = hook.getUserStats(alice);
        assertEq(vol, paid, "volume is what the user actually paid in");
        assertGt(paid, 50 ether, "paid more than 50 because of fee + price impact");
        assertEq(pts, 10 + paid / 1 ether);
    }

    function testFuzz_pointsFormula(uint256 amountIn) public {
        amountIn = bound(amountIn, 1, 900 ether); // stays within alice's 1,000 faucet tokens
        _swap(alice, address(tusd), amountIn, abi.encode(alice));

        (, uint256 vol, uint256 pts) = hook.getUserStats(alice);
        assertEq(vol, amountIn);
        assertEq(pts, hook.BASE_POINTS() + amountIn / hook.VOLUME_UNIT());
    }

    // =====================================================================
    // 2. hookData decoding: who gets the points?
    // =====================================================================

    function test_routerIsNotCredited() public {
        // The hook's `sender` argument is the router. Make sure the router never earns points.
        _swap(alice, address(tusd), 10 ether, abi.encode(alice));

        (uint256 routerSwaps,,) = hook.getUserStats(address(router));
        assertEq(routerSwaps, 0, "router must not be credited");
        (uint256 aliceSwaps,,) = hook.getUserStats(alice);
        assertEq(aliceSwaps, 1, "alice is credited via hookData");
    }

    function test_hookDataUserWinsOverTxOrigin() public {
        // Bob signs and pays for the transaction (tx.origin = bob),
        // but hookData names alice. hookData takes priority.
        _swap(bob, address(tusd), 10 ether, abi.encode(alice));

        (uint256 aliceSwaps,,) = hook.getUserStats(alice);
        (uint256 bobSwaps,,) = hook.getUserStats(bob);
        assertEq(aliceSwaps, 1);
        assertEq(bobSwaps, 0);
    }

    function test_emptyHookDataFallsBackToTxOrigin() public {
        _swap(alice, address(tusd), 10 ether, ""); // no hookData at all

        (uint256 aliceSwaps,,) = hook.getUserStats(alice);
        assertEq(aliceSwaps, 1, "fell back to tx.origin");
    }

    function test_malformedHookDataFallsBackToTxOrigin() public {
        // 64 bytes instead of exactly 32: not a single abi-encoded address.
        _swap(alice, address(tusd), 10 ether, abi.encode(bob, uint256(1)));

        (uint256 aliceSwaps,,) = hook.getUserStats(alice);
        (uint256 bobSwaps,,) = hook.getUserStats(bob);
        assertEq(aliceSwaps, 1, "fell back to tx.origin");
        assertEq(bobSwaps, 0, "malformed data ignored");
    }

    function test_zeroAddressHookDataFallsBackToTxOrigin() public {
        _swap(alice, address(tusd), 10 ether, abi.encode(address(0)));

        (uint256 aliceSwaps,,) = hook.getUserStats(alice);
        (uint256 zeroSwaps,,) = hook.getUserStats(address(0));
        assertEq(aliceSwaps, 1);
        assertEq(zeroSwaps, 0, "address(0) never gets points");
    }

    // =====================================================================
    // 3. Multiple users are tracked separately
    // =====================================================================

    function test_multipleUsersTrackedSeparately() public {
        _swap(alice, address(tusd), 100 ether, abi.encode(alice)); // 110
        _swap(bob, address(tgld), 30 ether, abi.encode(bob)); //       40
        _swap(alice, address(tgld), 2 ether, abi.encode(alice)); //    12
        _swap(carol, address(tusd), 1 ether, abi.encode(carol)); //    11

        _assertStats(alice, 2, 102 ether, 122);
        _assertStats(bob, 1, 30 ether, 40);
        _assertStats(carol, 1, 1 ether, 11);

        assertEq(hook.getTotalSwaps(), 4);
        assertEq(hook.totalVolume(), 133 ether);
    }

    function test_unknownUserHasZeroStats() public {
        _assertStats(makeAddr("nobody"), 0, 0, 0);
        assertFalse(hook.isRegistered(makeAddr("nobody")));
    }

    // =====================================================================
    // 4. Leaderboard list correctness
    // =====================================================================

    function test_leaderboardStartsEmpty() public view {
        assertEq(hook.getAllUsers().length, 0);
        assertEq(hook.getUserCount(), 0);
        assertEq(hook.getTotalSwaps(), 0);
    }

    function test_leaderboardListsEachUserOnceInFirstSwapOrder() public {
        _swap(bob, address(tusd), 1 ether, abi.encode(bob));
        _swap(alice, address(tusd), 1 ether, abi.encode(alice));
        _swap(bob, address(tusd), 1 ether, abi.encode(bob)); // repeat: must NOT duplicate
        _swap(carol, address(tusd), 1 ether, abi.encode(carol));
        _swap(alice, address(tgld), 1 ether, abi.encode(alice)); // repeat

        address[] memory list = hook.getAllUsers();
        assertEq(list.length, 3, "three unique users");
        assertEq(list[0], bob);
        assertEq(list[1], alice);
        assertEq(list[2], carol);
        assertEq(hook.getUserCount(), 3);
        assertEq(hook.getTotalSwaps(), 5);
    }

    function test_leaderboardRankingFromOnChainData() public {
        // Rebuild the leaderboard the way the frontend does: getAllUsers + getUserStats, sort by points.
        _swap(alice, address(tusd), 5 ether, abi.encode(alice)); //    15
        _swap(bob, address(tusd), 200 ether, abi.encode(bob)); //     210
        _swap(carol, address(tusd), 50 ether, abi.encode(carol)); //   60

        address[] memory list = hook.getAllUsers();
        address top;
        uint256 topPoints;
        for (uint256 i; i < list.length; i++) {
            (,, uint256 p) = hook.getUserStats(list[i]);
            if (p > topPoints) (top, topPoints) = (list[i], p);
        }
        assertEq(top, bob);
        assertEq(topPoints, 210);
    }

    function test_getUsersPaging() public {
        _swap(alice, address(tusd), 1 ether, abi.encode(alice));
        _swap(bob, address(tusd), 1 ether, abi.encode(bob));
        _swap(carol, address(tusd), 1 ether, abi.encode(carol));

        address[] memory page = hook.getUsers(1, 10); // clipped to the end
        assertEq(page.length, 2);
        assertEq(page[0], bob);
        assertEq(page[1], carol);

        assertEq(hook.getUsers(0, 1).length, 1);
        assertEq(hook.getUsers(3, 5).length, 0, "start past end -> empty");
    }

    // =====================================================================
    // 5. Safety: only the official pool, only the PoolManager
    // =====================================================================

    function test_swapsInOtherPoolsAreIgnored() public {
        // Someone creates a second TUSD/TGLD pool with a different fee that also uses our hook.
        PoolKey memory otherKey = _key(500, 10);
        poolManager.initialize(otherKey, Constants.SQRT_PRICE_1_1);
        _addLiquidity(otherKey, 10_000 ether);

        // Swapping there still works (we don't block it)...
        vm.startPrank(alice, alice);
        router.swap(
            otherKey,
            SwapParams({zeroForOne: true, amountSpecified: -10 ether, sqrtPriceLimitX96: TickMath.MIN_SQRT_PRICE + 1}),
            PoolSwapTest.TestSettings({takeClaims: false, settleUsingBurn: false}),
            abi.encode(alice)
        );
        vm.stopPrank();

        // ...but earns no points.
        _assertStats(alice, 0, 0, 0);
        assertEq(hook.getTotalSwaps(), 0);
    }

    function test_onlyPoolManagerCanCallAfterSwap() public {
        // An attacker calling afterSwap directly to give themselves points must fail.
        vm.prank(alice);
        vm.expectRevert(); // BaseHook: NotPoolManager
        hook.afterSwap(
            alice,
            poolKey,
            SwapParams({zeroForOne: true, amountSpecified: -1000 ether, sqrtPriceLimitX96: 0}),
            toBalanceDelta(-1000 ether, 1000 ether),
            abi.encode(alice)
        );
    }

    function test_onlyAfterSwapPermissionEnabled() public view {
        Hooks.Permissions memory p = hook.getHookPermissions();
        assertTrue(p.afterSwap);
        assertFalse(p.beforeSwap);
        assertFalse(p.beforeInitialize);
        assertFalse(p.afterInitialize);
        assertFalse(p.beforeAddLiquidity);
        assertFalse(p.afterAddLiquidity);
        assertFalse(p.beforeRemoveLiquidity);
        assertFalse(p.afterRemoveLiquidity);
        assertFalse(p.beforeDonate);
        assertFalse(p.afterDonate);
        assertFalse(p.afterSwapReturnDelta);

        // The address bits must agree: only AFTER_SWAP_FLAG is set in the low 14 bits.
        assertEq(uint160(address(hook)) & Hooks.ALL_HOOK_MASK, Hooks.AFTER_SWAP_FLAG);
    }

    function test_constructorSortsCurrencies() public view {
        (address lo, address hi) =
            address(tusd) < address(tgld) ? (address(tusd), address(tgld)) : (address(tgld), address(tusd));
        assertEq(Currency.unwrap(hook.currency0()), lo);
        assertEq(Currency.unwrap(hook.currency1()), hi);
        assertEq(hook.poolFee(), FEE);
        assertEq(hook.poolTickSpacing(), TICK_SPACING);
    }

    function test_deployAtAddressWithWrongFlagsReverts() public {
        // An address with beforeSwap set too does not match getHookPermissions -> BaseHook reverts.
        address wrong = address(uint160(Hooks.AFTER_SWAP_FLAG | Hooks.BEFORE_SWAP_FLAG) ^ (0x5555 << 144));
        vm.expectRevert();
        deployCodeTo(
            "SwapPointsHook.sol:SwapPointsHook",
            abi.encode(poolManager, address(tusd), address(tgld), FEE, TICK_SPACING),
            wrong
        );
    }

    // =====================================================================
    // Helpers
    // =====================================================================

    function _key(uint24 fee, int24 tickSpacing) internal view returns (PoolKey memory) {
        (address c0, address c1) =
            address(tusd) < address(tgld) ? (address(tusd), address(tgld)) : (address(tgld), address(tusd));
        return PoolKey(Currency.wrap(c0), Currency.wrap(c1), fee, tickSpacing, IHooks(address(hook)));
    }

    /// @dev Full-range liquidity through the PositionManager (same as our Sepolia deploy script).
    function _addLiquidity(PoolKey memory key, uint256 amountEach) internal {
        tusd.approve(address(permit2), type(uint256).max);
        tgld.approve(address(permit2), type(uint256).max);
        permit2.approve(address(tusd), address(positionManager), type(uint160).max, type(uint48).max);
        permit2.approve(address(tgld), address(positionManager), type(uint160).max, type(uint48).max);

        int24 lower = TickMath.minUsableTick(key.tickSpacing);
        int24 upper = TickMath.maxUsableTick(key.tickSpacing);
        uint128 liquidity = LiquidityAmounts.getLiquidityForAmounts(
            Constants.SQRT_PRICE_1_1,
            TickMath.getSqrtPriceAtTick(lower),
            TickMath.getSqrtPriceAtTick(upper),
            amountEach,
            amountEach
        );
        positionManager.mint(
            key, lower, upper, liquidity, amountEach + 1, amountEach + 1, address(this), block.timestamp, ""
        );
    }

    /// @dev A user claims both faucets and approves the router, like on the website.
    function _fundWithFaucet(address user) internal {
        vm.startPrank(user);
        tusd.faucet();
        tgld.faucet();
        tusd.approve(address(router), type(uint256).max);
        tgld.approve(address(router), type(uint256).max);
        vm.stopPrank();
    }

    /// @dev Exact-input swap of `amountIn` of `tokenIn`, sent by `signer` (who is also tx.origin).
    function _swap(address signer, address tokenIn, uint256 amountIn, bytes memory hookData) internal {
        _doSwap(signer, tokenIn, -int256(amountIn), hookData);
    }

    /// @dev Exact-output swap: receive exactly `amountOut` of the OTHER token.
    function _swapExactOut(address signer, address tokenIn, uint256 amountOut, bytes memory hookData) internal {
        _doSwap(signer, tokenIn, int256(amountOut), hookData);
    }

    function _doSwap(address signer, address tokenIn, int256 amountSpecified, bytes memory hookData) internal {
        bool zeroForOne = tokenIn == Currency.unwrap(poolKey.currency0);
        vm.startPrank(signer, signer); // msg.sender = signer, tx.origin = signer
        router.swap(
            poolKey,
            SwapParams({
                zeroForOne: zeroForOne,
                amountSpecified: amountSpecified,
                // No price limit: let the swap move the price as far as needed.
                sqrtPriceLimitX96: zeroForOne ? TickMath.MIN_SQRT_PRICE + 1 : TickMath.MAX_SQRT_PRICE - 1
            }),
            PoolSwapTest.TestSettings({takeClaims: false, settleUsingBurn: false}),
            hookData
        );
        vm.stopPrank();
    }

    function _assertStats(address user, uint256 count, uint256 vol, uint256 pts) internal view {
        (uint256 c, uint256 v, uint256 p) = hook.getUserStats(user);
        assertEq(c, count, "swapCount");
        assertEq(v, vol, "volume");
        assertEq(p, pts, "points");
    }
}
