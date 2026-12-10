#!/usr/bin/env bash
# Publishes the source code of our 3 contracts so anyone can read it on the block explorer.
# Free, no account or API key needed:
#   - Blockscout (eth-sepolia.blockscout.com)  -> green "verified" checkmark
#   - Sourcify   (sourcify.dev)                -> open, decentralized verification
# If ETHERSCAN_API_KEY is set in .env, it also verifies on sepolia.etherscan.io.
set -euo pipefail
cd "$(dirname "$0")"
set -a; source .env; set +a
CFG="${DEPLOYMENT_FILE:-../config/sepolia.json}"
get(){ python3 -c "import json;print(json.load(open('$CFG'))$1)"; }

TUSD=$(get "['swappoints']['testUSD']"); TGLD=$(get "['swappoints']['testGold']"); HOOK=$(get "['swappoints']['hook']")
PM=$(get "['uniswap']['poolManager']"); FEE=$(get "['swappoints']['poolFee']"); TS=$(get "['swappoints']['poolTickSpacing']")

SUPPLY=100000000000000000000000   # 100,000e18, must match INITIAL_SUPPLY in 01_DeployTokens.s.sol
TUSD_ARGS=$(cast abi-encode "constructor(string,string,uint256)" "Test USD" "TUSD" $SUPPLY)
TGLD_ARGS=$(cast abi-encode "constructor(string,string,uint256)" "Test Gold" "TGLD" $SUPPLY)
HOOK_ARGS=$(cast abi-encode "constructor(address,address,address,uint24,int24)" $PM $TUSD $TGLD $FEE $TS)

verify_all () { # $@ = verifier flags
  forge verify-contract $TUSD src/FaucetToken.sol:FaucetToken --constructor-args $TUSD_ARGS --chain sepolia --watch "$@" || true
  forge verify-contract $TGLD src/FaucetToken.sol:FaucetToken --constructor-args $TGLD_ARGS --chain sepolia --watch "$@" || true
  forge verify-contract $HOOK src/SwapPointsHook.sol:SwapPointsHook --constructor-args $HOOK_ARGS --chain sepolia --watch "$@" || true
}

echo "=== Blockscout ==="; verify_all --verifier blockscout --verifier-url https://eth-sepolia.blockscout.com/api/
echo "=== Sourcify ===";   verify_all --verifier sourcify
if [ -n "${ETHERSCAN_API_KEY:-}" ]; then
  echo "=== Etherscan ==="; verify_all --verifier etherscan --etherscan-api-key "$ETHERSCAN_API_KEY"
fi
