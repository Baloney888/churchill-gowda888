// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Script} from "forge-std/Script.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {IPositionManager} from "@uniswap/v4-periphery/src/interfaces/IPositionManager.sol";
import {IPermit2} from "permit2/src/interfaces/IPermit2.sol";

/// @notice Shared helpers for the numbered deploy scripts.
/// All addresses are read from (and written back to) ONE file: config/sepolia.json.
///   - The "uniswap" block holds the official Uniswap v4 addresses (never written by us).
///   - The "swappoints" block is filled in step by step by scripts 01-04.
/// Set DEPLOYMENT_FILE to use another file (we do this for dry runs on a fork).
abstract contract SwapPointsScript is Script {
    function configPath() internal view returns (string memory) {
        return vm.envOr("DEPLOYMENT_FILE", string.concat(vm.projectRoot(), "/../config/sepolia.json"));
    }

    function readJson() internal view returns (string memory) {
        return vm.readFile(configPath());
    }

    // ---- Official Uniswap v4 contracts ----
    function poolManager() internal view returns (IPoolManager) {
        return IPoolManager(vm.parseJsonAddress(readJson(), ".uniswap.poolManager"));
    }

    function positionManager() internal view returns (IPositionManager) {
        return IPositionManager(vm.parseJsonAddress(readJson(), ".uniswap.positionManager"));
    }

    function permit2() internal view returns (IPermit2) {
        return IPermit2(vm.parseJsonAddress(readJson(), ".uniswap.permit2"));
    }

    // ---- Our contracts (filled in by earlier steps) ----
    function testUSD() internal view returns (address) {
        return vm.parseJsonAddress(readJson(), ".swappoints.testUSD");
    }

    function testGold() internal view returns (address) {
        return vm.parseJsonAddress(readJson(), ".swappoints.testGold");
    }

    function hook() internal view returns (address) {
        return vm.parseJsonAddress(readJson(), ".swappoints.hook");
    }

    function poolFee() internal view returns (uint24) {
        return uint24(vm.parseJsonUint(readJson(), ".swappoints.poolFee"));
    }

    function poolTickSpacing() internal view returns (int24) {
        return int24(vm.parseJsonInt(readJson(), ".swappoints.poolTickSpacing"));
    }

    /// @notice The pool's full identity. Tokens are sorted because Uniswap requires currency0 < currency1.
    function poolKey() internal view returns (PoolKey memory) {
        (address a, address b) = (testUSD(), testGold());
        (address c0, address c1) = a < b ? (a, b) : (b, a);
        return PoolKey(Currency.wrap(c0), Currency.wrap(c1), poolFee(), poolTickSpacing(), IHooks(hook()));
    }

    /// @notice Save a value into config/sepolia.json, e.g. save(".swappoints.hook", addr).
    function save(string memory key, address value) internal {
        vm.writeJson(string.concat('"', vm.toString(value), '"'), configPath(), key);
    }

    function save(string memory key, uint256 value) internal {
        vm.writeJson(vm.toString(value), configPath(), key);
    }

    function save(string memory key, bytes32 value) internal {
        vm.writeJson(string.concat('"', vm.toString(value), '"'), configPath(), key);
    }
}
