import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createPublicClient, getAddress, http, isAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { badgeAbi } from "@/lib/abi";
import { CONTRACT, CONTRACT_CONFIGURED, TARGET_CHAIN } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VOUCHER_TTL_SECONDS = 15 * 60;

// Best-effort, in-memory rate limit (per server instance). See README "Limitations".
const hits = new Map<string, number[]>();
function rateLimited(key: string, max = 8, windowMs = 60_000) {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  return recent.length > max;
}

const digest = (s: string) => createHash("sha256").update(s).digest();
function codeMatches(input: string, codes: string[]) {
  const d = digest(input);
  // Compare digests in constant time; check every code so timing doesn't reveal which matched.
  return codes.map((c) => timingSafeEqual(d, digest(c))).some(Boolean);
}

export async function POST(req: Request) {
  const signerKey = process.env.SIGNER_KEY;
  const codes = (process.env.INVITE_CODES ?? "")
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);

  if (!CONTRACT_CONFIGURED || !signerKey || !/^0x[0-9a-fA-F]{64}$/.test(signerKey) || codes.length === 0) {
    return NextResponse.json({ error: "Voucher service is not configured." }, { status: 500 });
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (rateLimited(ip)) {
    return NextResponse.json({ error: "Too many attempts. Try again in a minute." }, { status: 429 });
  }

  const body = (await req.json().catch(() => null)) as { address?: unknown; code?: unknown } | null;
  if (!body || typeof body.address !== "string" || typeof body.code !== "string" || !isAddress(body.address)) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const member = getAddress(body.address);

  if (!codeMatches(body.code.trim(), codes)) {
    return NextResponse.json({ error: "That invite code isn't valid." }, { status: 403 });
  }

  // Don't hand out a voucher that can't be used.
  const client = createPublicClient({
    chain: TARGET_CHAIN,
    transport: http(process.env.NEXT_PUBLIC_RPC_URL || undefined),
  });
  try {
    const already = await client.readContract({
      address: CONTRACT,
      abi: badgeAbi,
      functionName: "isMember",
      args: [member],
    });
    if (already) {
      return NextResponse.json({ error: "This wallet already has a TW3 badge." }, { status: 409 });
    }
  } catch {
    return NextResponse.json({ error: "Couldn't reach the chain. Try again shortly." }, { status: 502 });
  }

  const account = privateKeyToAccount(signerKey as `0x${string}`);
  const deadline = BigInt(Math.floor(Date.now() / 1000) + VOUCHER_TTL_SECONDS);

  // Must match the contract: EIP712("TW3Badge", "1") and Claim(address to,uint256 deadline).
  const signature = await account.signTypedData({
    domain: {
      name: "TW3Badge",
      version: "1",
      chainId: TARGET_CHAIN.id,
      verifyingContract: CONTRACT,
    },
    types: {
      Claim: [
        { name: "to", type: "address" },
        { name: "deadline", type: "uint256" },
      ],
    },
    primaryType: "Claim",
    message: { to: member, deadline },
  });

  return NextResponse.json({ deadline: deadline.toString(), signature });
}
