// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {HookMiner} from "@uniswap/v4-periphery/src/utils/HookMiner.sol";

import {SwapPointsScript} from "./base/SwapPointsScript.sol";
import {SwapPointsHook} from "../src/SwapPointsHook.sol";

/// @notice STEP 2 – Mine a hook address and deploy SwapPointsHook with CREATE2.
///
/// Why mining? In Uniswap v4 the PoolManager decides WHICH callbacks to call by looking
/// at the last 14 bits of the hook's address. Our hook only uses afterSwap, so its address
/// must end in exactly the AFTER_SWAP_FLAG bit pattern. With CREATE2, the address is
///   keccak256(0xff, factory, salt, keccak256(creationCode + constructorArgs))
/// so we try salts (0, 1, 2, ...) until the resulting address has the right bits.
contract DeployHook is SwapPointsScript {
    function run() external {
        uint160 flags = uint160(Hooks.AFTER_SWAP_FLAG);

        bytes memory constructorArgs = abi.encode(poolManager(), testUSD(), testGold(), poolFee(), poolTickSpacing());

        // CREATE2_FACTORY is Foundry's deterministic deployer; `new X{salt: s}()` in a script goes through it.
        (address expected, bytes32 salt) =
            HookMiner.find(CREATE2_FACTORY, flags, type(SwapPointsHook).creationCode, constructorArgs);

        vm.startBroadcast();
        SwapPointsHook hook =
            new SwapPointsHook{salt: salt}(poolManager(), testUSD(), testGold(), poolFee(), poolTickSpacing());
        vm.stopBroadcast();

        require(address(hook) == expected, "DeployHook: address mismatch");
        save(".swappoints.hook", address(hook));
        save(".swappoints.hookSalt", salt);
    }
}
