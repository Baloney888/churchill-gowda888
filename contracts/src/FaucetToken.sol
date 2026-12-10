// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title FaucetToken – a test ERC20 anyone can claim once every 24 hours
/// @notice Deployed twice for this project: "Test USD" (TUSD) and "Test Gold" (TGLD).
///         These tokens have NO real value. They exist so classmates can get tokens
///         themselves and try the swap, instead of us pre-sending tokens to accounts.
contract FaucetToken is ERC20 {
    /// @notice Amount minted per faucet claim: 1,000 tokens (18 decimals).
    uint256 public constant FAUCET_AMOUNT = 1_000 ether;

    /// @notice Time a wallet must wait between claims.
    uint256 public constant FAUCET_COOLDOWN = 24 hours;

    /// @notice Timestamp of each wallet's last claim (0 = never claimed).
    mapping(address account => uint256) public lastClaimedAt;

    /// @notice Emitted on every successful faucet claim.
    event FaucetClaimed(address indexed account, uint256 amount);

    /// @notice Reverted when a wallet claims again too early. Tells the UI when it can retry.
    error FaucetCooldown(uint256 nextClaimAt);

    /// @param name_          e.g. "Test USD"
    /// @param symbol_        e.g. "TUSD"
    /// @param initialSupply  Minted once to the deployer, used only to seed pool liquidity.
    constructor(string memory name_, string memory symbol_, uint256 initialSupply) ERC20(name_, symbol_) {
        _mint(msg.sender, initialSupply);
    }

    /// @notice Mint FAUCET_AMOUNT tokens to yourself. Works once every 24 hours per wallet.
    function faucet() external {
        uint256 next = nextClaimAt(msg.sender);
        if (block.timestamp < next) revert FaucetCooldown(next);

        lastClaimedAt[msg.sender] = block.timestamp;
        _mint(msg.sender, FAUCET_AMOUNT);
        emit FaucetClaimed(msg.sender, FAUCET_AMOUNT);
    }

    /// @notice When `account` may claim next (0 if it never claimed, so: right now).
    function nextClaimAt(address account) public view returns (uint256) {
        uint256 last = lastClaimedAt[account];
        return last == 0 ? 0 : last + FAUCET_COOLDOWN;
    }
}
