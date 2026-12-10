// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {SwapPointsScript} from "./base/SwapPointsScript.sol";
import {FaucetToken} from "../src/FaucetToken.sol";

/// @notice STEP 1 – Deploy the two test tokens, TUSD and TGLD.
/// The deployer receives the initial supply of each token. Step 4 puts ALL of it into
/// the pool as liquidity, so after deployment nobody holds tokens except the pool.
/// Everyone else gets tokens only through faucet().
contract DeployTokens is SwapPointsScript {
    uint256 constant INITIAL_SUPPLY = 100_000 ether; // 100,000 tokens (18 decimals)

    function run() external {
        vm.startBroadcast();
        FaucetToken tusd = new FaucetToken("Test USD", "TUSD", INITIAL_SUPPLY);
        FaucetToken tgld = new FaucetToken("Test Gold", "TGLD", INITIAL_SUPPLY);
        vm.stopBroadcast();

        save(".swappoints.testUSD", address(tusd));
        save(".swappoints.testGold", address(tgld));
        save(".swappoints.deployBlock", block.number); // the frontend starts reading events from here
    }
}
