"use client";

import { useAccount, useConnect, useDisconnect } from "wagmi";
import { short } from "@/lib/config";
import { useMounted } from "./useMounted";

export function WalletBar() {
  const mounted = useMounted();
  const { address, isConnected } = useAccount();
  const { connectors, connect, isPending, error } = useConnect();
  const { disconnect } = useDisconnect();

  if (!mounted) return <div className="wallet-bar" aria-hidden="true" />;

  if (isConnected && address) {
    return (
      <div className="wallet-bar">
        <span className="pill">
          <span className="dot" />
          {short(address)}
        </span>
        <button className="btn ghost" onClick={() => disconnect()}>
          Disconnect
        </button>
      </div>
    );
  }

  // Prefer wallets discovered via EIP-6963; fall back to the generic injected connector.
  const discovered = connectors.filter((c) => c.id !== "injected");
  const list = discovered.length ? discovered : connectors;

  return (
    <div className="wallet-bar">
      {list.map((c) => (
        <button key={c.uid} className="btn" disabled={isPending} onClick={() => connect({ connector: c })}>
          {c.icon ? <img src={c.icon} alt="" width={18} height={18} /> : null}
          {discovered.length ? c.name : "Connect wallet"}
        </button>
      ))}
      {error ? (
        <p className="hint error" role="alert">
          {/provider not found/i.test(error.message)
            ? "No wallet found. Install MetaMask or Coinbase Wallet."
            : error.message}
        </p>
      ) : null}
    </div>
  );
}
