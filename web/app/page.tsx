import { ClaimCard } from "@/components/ClaimCard";
import { Stats } from "@/components/Stats";
import { VerifyCard } from "@/components/VerifyCard";
import { WalletBar } from "@/components/WalletBar";
import { CONTRACT, CONTRACT_CONFIGURED, EXPLORER, TARGET_CHAIN } from "@/lib/config";

export default function Page() {
  return (
    <main className="shell">
      <header className="top">
        <div className="brand">
          <img src="/tw3-badge.png" width={30} height={30} alt="" />
          <span>TW3</span>
        </div>
        <WalletBar />
      </header>

      <section className="hero">
        <div className="badge-wrap">
          <img className="badge" src="/tw3-badge.png" width={240} height={240} alt="TW3 Member Badge" />
        </div>
        <h1>TW3 Member Badge</h1>
        <p className="lead">
          A soulbound on-chain proof of membership for Turismo Web3. One badge per wallet, it can&apos;t be sold or
          transferred, and anyone can verify it.
        </p>
        <Stats />
      </section>

      <ClaimCard />
      <VerifyCard />

      <footer>
        <div>
          Network: {TARGET_CHAIN.name}
          {CONTRACT_CONFIGURED ? (
            <>
              {" · "}
              <a href={`${EXPLORER}/address/${CONTRACT}`} target="_blank" rel="noreferrer">
                Contract ↗
              </a>
            </>
          ) : null}
        </div>
        {TARGET_CHAIN.testnet ? <div>Testnet demo. Badges have no monetary value.</div> : null}
      </footer>
    </main>
  );
}
