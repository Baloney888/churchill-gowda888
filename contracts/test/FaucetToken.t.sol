// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "forge-std/Test.sol";
import {FaucetToken} from "../src/FaucetToken.sol";

contract FaucetTokenTest is Test {
    FaucetToken token;
    address deployer = address(this);
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");

    event FaucetClaimed(address indexed account, uint256 amount);

    function setUp() public {
        vm.warp(1_700_000_000); // a realistic timestamp
        token = new FaucetToken("Test USD", "TUSD", 1_000_000 ether);
    }

    function test_metadataAndInitialSupply() public view {
        assertEq(token.name(), "Test USD");
        assertEq(token.symbol(), "TUSD");
        assertEq(token.decimals(), 18);
        assertEq(token.totalSupply(), 1_000_000 ether);
        assertEq(token.balanceOf(deployer), 1_000_000 ether, "initial supply goes to the deployer only");
        assertEq(token.balanceOf(alice), 0, "no tokens pre-distributed");
    }

    function test_firstClaimMintsFaucetAmount() public {
        assertEq(token.nextClaimAt(alice), 0, "never claimed -> can claim now");

        vm.expectEmit(true, false, false, true, address(token));
        emit FaucetClaimed(alice, 1_000 ether);
        vm.prank(alice);
        token.faucet();

        assertEq(token.balanceOf(alice), 1_000 ether);
        assertEq(token.lastClaimedAt(alice), block.timestamp);
        assertEq(token.nextClaimAt(alice), block.timestamp + 24 hours);
    }

    function test_secondClaimWithin24hRevertsWithNextClaimTime() public {
        vm.prank(alice);
        token.faucet();
        uint256 expectedNext = block.timestamp + 24 hours;

        vm.warp(block.timestamp + 24 hours - 1); // one second too early
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(FaucetToken.FaucetCooldown.selector, expectedNext));
        token.faucet();

        assertEq(token.balanceOf(alice), 1_000 ether, "still only one claim");
    }

    function test_canClaimAgainAfter24h() public {
        vm.prank(alice);
        token.faucet();

        vm.warp(block.timestamp + 24 hours);
        vm.prank(alice);
        token.faucet();

        assertEq(token.balanceOf(alice), 2_000 ether);
    }

    function test_cooldownIsPerWallet() public {
        vm.prank(alice);
        token.faucet();

        vm.prank(bob); // bob is not affected by alice's cooldown
        token.faucet();

        assertEq(token.balanceOf(alice), 1_000 ether);
        assertEq(token.balanceOf(bob), 1_000 ether);
    }

    function test_claimedTokensAreTransferable() public {
        vm.prank(alice);
        token.faucet();
        vm.prank(alice);
        token.transfer(bob, 400 ether);
        assertEq(token.balanceOf(bob), 400 ether);
    }
}
