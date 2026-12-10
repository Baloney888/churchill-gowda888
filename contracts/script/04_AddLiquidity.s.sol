// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {IERC20} from "forge-std/interfaces/IERC20.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {LiquidityAmounts} from "@uniswap/v4-core/test/utils/LiquidityAmounts.sol";
import {IPositionManager} from "@uniswap/v4-periphery/src/interfaces/IPositionManager.sol";
import {Actions} from "@uniswap/v4-periphery/src/libraries/Actions.sol";

import {SwapPointsScript} from "./base/SwapPointsScript.sol";

/// @notice STEP 4 – Put the deployer's tokens into the pool as full-range liquidity,
/// using the official Uniswap v4 PositionManager. The deployer receives an LP NFT.
contract AddLiquidity is SwapPointsScript {
    uint160 constant SQRT_PRICE_1_1 = 79228162514264337593543950336;

    function run() external {
        PoolKey memory key = poolKey();
        address token0 = Currency.unwrap(key.currency0);
        address token1 = Currency.unwrap(key.currency1);

        // Deposit everything the deployer holds (100,000 of each from step 1).
        // msg.sender is the --private-key wallet when broadcasting.
        uint256 amount0 = IERC20(token0).balanceOf(msg.sender);
        uint256 amount1 = IERC20(token1).balanceOf(msg.sender);

        vm.startBroadcast();
        // The PositionManager pulls tokens through Permit2:
        // approve Permit2 on each token, then let Permit2 allow the PositionManager.
        _approve(token0);
        _approve(token1);
        uint256 tokenId = _mintFullRange(key, amount0, amount1);
        vm.stopBroadcast();

        save(".swappoints.liquidityTokenId", tokenId);
    }

    /// @dev Full range = the widest ticks allowed for this tick spacing, so the pool works at any price.
    function _mintFullRange(PoolKey memory key, uint256 amount0, uint256 amount1) internal returns (uint256 tokenId) {
        int24 tickLower = TickMath.minUsableTick(key.tickSpacing);
        int24 tickUpper = TickMath.maxUsableTick(key.tickSpacing);
        uint128 liquidity = LiquidityAmounts.getLiquidityForAmounts(
            SQRT_PRICE_1_1,
            TickMath.getSqrtPriceAtTick(tickLower),
            TickMath.getSqrtPriceAtTick(tickUpper),
            amount0,
            amount1
        );

        IPositionManager posm = positionManager();
        tokenId = posm.nextTokenId(); // the id our new LP NFT will get

        // The PositionManager takes a list of actions plus one parameter blob per action:
        //   1. MINT_POSITION – create the position (amount0/amount1 are the MOST it may take)
        //   2. SETTLE_PAIR   – pay the PoolManager both tokens owed (pulled from us via Permit2)
        bytes memory actions = abi.encodePacked(uint8(Actions.MINT_POSITION), uint8(Actions.SETTLE_PAIR));
        bytes[] memory params = new bytes[](2);
        params[0] = abi.encode(key, tickLower, tickUpper, liquidity, amount0, amount1, msg.sender, bytes(""));
        params[1] = abi.encode(key.currency0, key.currency1);

        posm.modifyLiquidities(abi.encode(actions, params), block.timestamp + 600);
    }

    function _approve(address token) internal {
        IERC20(token).approve(address(permit2()), type(uint256).max);
        permit2().approve(token, address(positionManager()), type(uint160).max, type(uint48).max);
    }
}
