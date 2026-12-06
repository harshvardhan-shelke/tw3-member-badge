"use client";

import { useState, type FormEvent } from "react";
import { getAddress, isAddress, zeroAddress } from "viem";
import { useReadContract } from "wagmi";
import { badgeAbi } from "@/lib/abi";
import { CONTRACT, CONTRACT_CONFIGURED, TARGET_CHAIN, short } from "@/lib/config";

export function VerifyCard() {
  const [input, setInput] = useState("");
  const [target, setTarget] = useState<`0x${string}` | null>(null);
  const [formError, setFormError] = useState("");

  const q = useReadContract({
    address: CONTRACT,
    abi: badgeAbi,
    functionName: "isMember",
    args: [target ?? zeroAddress],
    chainId: TARGET_CHAIN.id,
    query: { enabled: Boolean(target) && CONTRACT_CONFIGURED },
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const v = input.trim();
    if (!isAddress(v)) {
      setTarget(null);
      setFormError("Enter a valid 0x… wallet address.");
      return;
    }
    setFormError("");
    setTarget(getAddress(v));
  }

  return (
    <section className="card">
      <h2>Verify a member</h2>
      <p className="muted">
        Anyone can check membership on-chain. Other apps do the same with a single call:{" "}
        <code>isMember(address)</code>.
      </p>
      <form className="field" onSubmit={onSubmit}>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="0x… wallet address"
          aria-label="Wallet address to verify"
          autoComplete="off"
          spellCheck={false}
        />
        <button className="btn ghost" type="submit">
          Verify
        </button>
      </form>
      {formError ? (
        <p className="hint error" role="alert">
          {formError}
        </p>
      ) : null}
      {target && !formError ? (
        <div className={`result ${q.data === true ? "yes" : q.data === false ? "no" : ""}`} role="status">
          {q.isFetching || q.data === undefined ? (
            <span className="muted">Checking {short(target)}…</span>
          ) : q.data ? (
            <span>
              ✓ <b>{short(target)}</b> is a TW3 member.
            </span>
          ) : (
            <span>
              ✗ <b>{short(target)}</b> is not a TW3 member.
            </span>
          )}
        </div>
      ) : null}
    </section>
  );
}
