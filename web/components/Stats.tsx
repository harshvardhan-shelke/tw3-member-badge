"use client";

import { useReadContract } from "wagmi";
import { badgeAbi } from "@/lib/abi";
import { CONTRACT, CONTRACT_CONFIGURED, TARGET_CHAIN } from "@/lib/config";

export function Stats() {
  const base = {
    address: CONTRACT,
    abi: badgeAbi,
    chainId: TARGET_CHAIN.id,
    query: { enabled: CONTRACT_CONFIGURED },
  } as const;

  const total = useReadContract({ ...base, functionName: "totalMembers" });
  const max = useReadContract({ ...base, functionName: "maxSupply" });
  const open = useReadContract({ ...base, functionName: "claimOpen" });

  const dash = "—";
  return (
    <div className="stats" aria-label="Badge statistics">
      <div className="stat">
        <b>{total.data !== undefined ? total.data.toString() : dash}</b>
        <span>Members</span>
      </div>
      <div className="stat">
        <b>{max.data !== undefined ? (max.data === 0n ? "∞" : max.data.toString()) : dash}</b>
        <span>Supply cap</span>
      </div>
      <div className="stat">
        <b>{open.data === undefined ? dash : open.data ? "Open" : "Closed"}</b>
        <span>Claims</span>
      </div>
    </div>
  );
}
