"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { useConnect, useConnection, useConnectors, useDisconnect, useSwitchChain } from "wagmi";
import { CHAIN } from "@/lib/contracts";

/** Wallet state + actions in one place. Auto-prompts a switch to Sepolia once after connecting. */
export function useWallet() {
  const { address, chainId, isConnected, isConnecting, isReconnecting } = useConnection();
  const connectors = useConnectors();
  const connect = useConnect();
  const disconnect = useDisconnect();
  const switchChain = useSwitchChain();

  // The server has no window: assume "installed" there, then check for real in the browser.
  const hasMetaMask = useSyncExternalStore(
    () => () => {},
    () => Boolean((window as { ethereum?: unknown }).ethereum),
    () => true,
  );
  const wrongNetwork = isConnected && chainId !== CHAIN.id;

  // Ask MetaMask to switch to Sepolia automatically, but only once per connection.
  const prompted = useRef<string | null>(null);
  useEffect(() => {
    if (wrongNetwork && address && prompted.current !== address) {
      prompted.current = address;
      switchChain.mutate({ chainId: CHAIN.id });
    }
  }, [wrongNetwork, address, switchChain]);

  return {
    address,
    isConnected,
    isConnecting: isConnecting || isReconnecting || connect.isPending,
    hasMetaMask,
    wrongNetwork,
    ready: isConnected && !wrongNetwork,
    connect: () => connectors[0] && connect.mutate({ connector: connectors[0] }),
    connectError: connect.error,
    disconnect: () => disconnect.mutate(),
    switchToSepolia: () => switchChain.mutate({ chainId: CHAIN.id }),
    isSwitching: switchChain.isPending,
    switchError: switchChain.error,
  };
}
