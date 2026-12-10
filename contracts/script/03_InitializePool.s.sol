// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";

import {SwapPointsScript} from "./base/SwapPointsScript.sol";

/// @notice STEP 3 – Create the TUSD/TGLD pool on the official PoolManager, with our hook attached.
/// Starting price is 1 TUSD = 1 TGLD.
contract InitializePool is SwapPointsScript {
    using PoolIdLibrary for PoolKey;

    // sqrt(1) * 2^96: Uniswap stores prices as the square root of the price in Q64.96 fixed point.
    uint160 constant SQRT_PRICE_1_1 = 79228162514264337593543950336;

    function run() external {
        PoolKey memory key = poolKey();

        vm.startBroadcast();
        poolManager().initialize(key, SQRT_PRICE_1_1);
        vm.stopBroadcast();

        save(".swappoints.poolId", PoolId.unwrap(key.toId()));
    }
}
