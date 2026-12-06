import { base, baseSepolia } from "viem/chains";

const chainId = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? "84532");

/** The one chain this deployment of the app talks to. */
export const TARGET_CHAIN = chainId === 8453 ? base : baseSepolia;

export const CONTRACT = (process.env.NEXT_PUBLIC_CONTRACT_ADDRESS ??
  "0x0000000000000000000000000000000000000000") as `0x${string}`;

export const CONTRACT_CONFIGURED = /^0x[0-9a-fA-F]{40}$/.test(CONTRACT) && !/^0x0{40}$/.test(CONTRACT);

export const EXPLORER = TARGET_CHAIN.blockExplorers.default.url;

export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
