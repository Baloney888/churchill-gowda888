#!/usr/bin/env bash
# Deploys SwapPoints to Sepolia in four steps. Run from anywhere:   ./contracts/deploy.sh
#
# Needs contracts/.env with SEPOLIA_RPC_URL and PRIVATE_KEY (see .env.example).
# Each step writes its result into config/sepolia.json, which the next step reads.
# Optional: RPC_URL=http://127.0.0.1:8545 ./deploy.sh   -> deploy to a local fork instead (dry run).
set -euo pipefail
cd "$(dirname "$0")"
set -a; source .env; set +a

RPC="${RPC_URL:-$SEPOLIA_RPC_URL}"
echo "Deploying with $(cast wallet address --private-key "$PRIVATE_KEY") to chain $(cast chain-id --rpc-url "$RPC")"

run_step () {
  echo; echo "=== $1 ==="
  # --slow waits for each transaction to be mined before sending the next one.
  forge script "script/$1.s.sol:$2" --rpc-url "$RPC" --private-key "$PRIVATE_KEY" --broadcast --slow
}

run_step 01_DeployTokens  DeployTokens
run_step 02_DeployHook    DeployHook
run_step 03_InitializePool InitializePool
run_step 04_AddLiquidity  AddLiquidity

echo; echo "Done. Addresses saved in config/sepolia.json:"
python3 -c "import json;print(json.dumps(json.load(open('${DEPLOYMENT_FILE:-../config/sepolia.json}'))['swappoints'],indent=2))"
