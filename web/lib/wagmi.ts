// Import injected() from the core export, not "wagmi/connectors": that barrel pulls in every
// connector (and their optional SDKs), which breaks the Next.js build.
import { createConfig, http, injected } from "wagmi";
import { base, baseSepolia } from "viem/chains";
import { TARGET_CHAIN } from "./config";

const rpc = process.env.NEXT_PUBLIC_RPC_URL || undefined;

// Wallets that announce themselves via EIP-6963 (MetaMask, Coinbase Wallet, Rabby, ...) are
// discovered automatically; injected() is the fallback for wallets that only set window.ethereum.
export const wagmiConfig = createConfig({
  chains: [baseSepolia, base],
  connectors: [injected()],
  transports: {
    [baseSepolia.id]: http(TARGET_CHAIN.id === baseSepolia.id ? rpc : undefined),
    [base.id]: http(TARGET_CHAIN.id === base.id ? rpc : undefined),
  },
  ssr: true,
});
