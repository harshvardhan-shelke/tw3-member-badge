"use client";

import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  BaseError,
  ContractFunctionRevertedError,
  UserRejectedRequestError,
  zeroAddress,
  type Hex,
} from "viem";
import { useAccount, usePublicClient, useReadContract, useSwitchChain, useWriteContract } from "wagmi";
import { badgeAbi } from "@/lib/abi";
import { CONTRACT, CONTRACT_CONFIGURED, EXPLORER, TARGET_CHAIN, short } from "@/lib/config";
import { useMounted } from "./useMounted";

type Phase = "idle" | "voucher" | "wallet" | "confirming";

const REVERTS: Record<string, string> = {
  AlreadyMember: "This wallet already has a TW3 badge.",
  ClaimClosed: "Claiming is currently closed.",
  SoldOut: "All badges have been claimed.",
  VoucherExpired: "The voucher expired. Please try again.",
  InvalidSignature: "The contract rejected the voucher. Please try again.",
};

function friendly(err: unknown): string {
  if (err instanceof BaseError) {
    if (err.walk((e) => e instanceof UserRejectedRequestError)) return "Cancelled in your wallet.";
    const revert = err.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) {
      return REVERTS[revert.data?.errorName ?? ""] ?? revert.shortMessage;
    }
    return err.shortMessage;
  }
  return err instanceof Error ? err.message : "Something went wrong.";
}

const PHASE_LABEL: Record<Exclude<Phase, "idle">, string> = {
  voucher: "Checking invite code…",
  wallet: "Confirm in your wallet…",
  confirming: "Waiting for confirmation…",
};

export function ClaimCard() {
  const mounted = useMounted();
  const queryClient = useQueryClient();
  const { address, isConnected, chainId } = useAccount();
  const { switchChainAsync, isPending: switching } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const publicClient = usePublicClient({ chainId: TARGET_CHAIN.id });

  const [code, setCode] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [tx, setTx] = useState<Hex | null>(null);

  const enabled = Boolean(address) && CONTRACT_CONFIGURED;
  const member = useReadContract({
    address: CONTRACT,
    abi: badgeAbi,
    functionName: "isMember",
    args: [address ?? zeroAddress],
    chainId: TARGET_CHAIN.id,
    query: { enabled },
  });
  const tokenId = useReadContract({
    address: CONTRACT,
    abi: badgeAbi,
    functionName: "memberTokenId",
    args: [address ?? zeroAddress],
    chainId: TARGET_CHAIN.id,
    query: { enabled: enabled && member.data === true },
  });

  async function onClaim(e: FormEvent) {
    e.preventDefault();
    if (!address || !publicClient) return;
    setError(null);
    setTx(null);
    try {
      setPhase("voucher");
      const res = await fetch("/api/voucher", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address, code }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; deadline?: string; signature?: Hex };
      if (!res.ok || !data.deadline || !data.signature) {
        throw new Error(data.error ?? "Could not get a voucher.");
      }

      const args = [BigInt(data.deadline), data.signature] as const;
      // Simulate first so contract errors (closed, sold out, ...) surface as readable messages.
      await publicClient.simulateContract({
        address: CONTRACT,
        abi: badgeAbi,
        functionName: "claim",
        args,
        account: address,
      });

      setPhase("wallet");
      const hash = await writeContractAsync({
        address: CONTRACT,
        abi: badgeAbi,
        functionName: "claim",
        args,
        chainId: TARGET_CHAIN.id,
      });
      setTx(hash);

      setPhase("confirming");
      await publicClient.waitForTransactionReceipt({ hash });
      await queryClient.invalidateQueries();
    } catch (err) {
      setError(friendly(err));
    } finally {
      setPhase("idle");
    }
  }

  if (!mounted) {
    return (
      <section className="card">
        <h2>Claim your badge</h2>
        <p className="muted">Loading…</p>
      </section>
    );
  }

  if (!CONTRACT_CONFIGURED) {
    return (
      <section className="card">
        <h2>Claim your badge</h2>
        <p className="hint error">
          No contract configured. Set <code>NEXT_PUBLIC_CONTRACT_ADDRESS</code> (see <code>web/.env.example</code>).
        </p>
      </section>
    );
  }

  if (!isConnected || !address) {
    return (
      <section className="card">
        <h2>Claim your badge</h2>
        <p className="muted">Connect a wallet (top right) to check your membership and claim your badge.</p>
      </section>
    );
  }

  if (member.isLoading) {
    return (
      <section className="card">
        <h2>Claim your badge</h2>
        <p className="muted">Checking membership…</p>
      </section>
    );
  }

  if (member.data === true) {
    return (
      <section className="card success">
        <div className="check" aria-hidden="true">
          ✓
        </div>
        <h2>You&apos;re a TW3 member</h2>
        <p className="muted">
          Badge {tokenId.data !== undefined ? `#${tokenId.data.toString()} ` : ""}is held by {short(address)}. It&apos;s
          soulbound, so it stays with this wallet.
        </p>
        <p>
          {tx ? (
            <>
              <a href={`${EXPLORER}/tx/${tx}`} target="_blank" rel="noreferrer">
                View transaction ↗
              </a>
              {" · "}
            </>
          ) : null}
          <a
            href={
              tokenId.data !== undefined
                ? `${EXPLORER}/token/${CONTRACT}?a=${tokenId.data.toString()}`
                : `${EXPLORER}/address/${CONTRACT}`
            }
            target="_blank"
            rel="noreferrer"
          >
            View on Basescan ↗
          </a>
        </p>
      </section>
    );
  }

  if (chainId !== TARGET_CHAIN.id) {
    return (
      <section className="card">
        <h2>Claim your badge</h2>
        <p className="muted">Your wallet is on a different network. Switch to {TARGET_CHAIN.name} to continue.</p>
        <div className="field">
          <button
            className="btn"
            disabled={switching}
            onClick={() => switchChainAsync({ chainId: TARGET_CHAIN.id }).catch((e) => setError(friendly(e)))}
          >
            Switch to {TARGET_CHAIN.name}
          </button>
        </div>
        {error ? <p className="hint error">{error}</p> : null}
      </section>
    );
  }

  const busy = phase !== "idle";
  return (
    <section className="card">
      <h2>Claim your badge</h2>
      <p className="muted">
        Enter the invite code from the TW3 community. Your wallet signs one transaction; the badge is minted to{" "}
        {short(address)}.
      </p>
      <form className="field" onSubmit={onClaim}>
        <input
          type="text"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Invite code"
          aria-label="Invite code"
          autoComplete="off"
          disabled={busy}
        />
        <button className="btn" type="submit" disabled={busy || code.trim().length === 0}>
          {busy ? PHASE_LABEL[phase as Exclude<Phase, "idle">] : "Claim badge"}
        </button>
      </form>
      {error ? (
        <p className="hint error" role="alert">
          {error}
        </p>
      ) : null}
      {tx && busy ? (
        <p className="hint">
          <a href={`${EXPLORER}/tx/${tx}`} target="_blank" rel="noreferrer">
            Transaction submitted ↗
          </a>
        </p>
      ) : null}
    </section>
  );
}
