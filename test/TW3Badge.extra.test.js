const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time, loadFixture } = require("@nomicfoundation/hardhat-toolbox/network-helpers");

// Edge cases, security properties and documented limitations.
describe("TW3Badge (edge cases & security)", () => {
  const URI = "ipfs://tw3-member.json";
  const TYPES = {
    Claim: [
      { name: "to", type: "address" },
      { name: "deadline", type: "uint256" },
    ],
  };

  async function deploy() {
    const [owner, signer, alice, bob, carol] = await ethers.getSigners();
    const badge = await ethers.deployContract("TW3Badge", [owner.address, signer.address, URI]);
    await badge.waitForDeployment();
    const { chainId } = await ethers.provider.getNetwork();
    const address = await badge.getAddress();
    const sign = (who, deadline, by = signer, verifyingContract = address) =>
      by.signTypedData({ name: "TW3Badge", version: "1", chainId, verifyingContract }, TYPES, {
        to: who.address,
        deadline,
      });
    const future = async () => (await time.latest()) + 3600;
    return { badge, owner, signer, alice, bob, carol, sign, future };
  }

  it("supports ERC-721 and ERC-165 interfaces", async () => {
    const { badge } = await loadFixture(deploy);
    expect(await badge.supportsInterface("0x80ac58cd")).to.equal(true); // ERC-721
    expect(await badge.supportsInterface("0x01ffc9a7")).to.equal(true); // ERC-165
    expect(await badge.supportsInterface("0xffffffff")).to.equal(false);
  });

  it("tokenURI reverts for a token that does not exist", async () => {
    const { badge } = await loadFixture(deploy);
    await expect(badge.tokenURI(1)).to.be.revertedWithCustomError(badge, "ERC721NonexistentToken");
  });

  it("memberTokenId tracks the badge and is cleared on revoke", async () => {
    const { badge, alice } = await loadFixture(deploy);
    await badge.airdrop([alice.address]);
    expect(await badge.memberTokenId(alice.address)).to.equal(1);
    await badge.revoke(alice.address);
    expect(await badge.memberTokenId(alice.address)).to.equal(0);
  });

  it("airdrop reverts for an address that is already a member", async () => {
    const { badge, alice } = await loadFixture(deploy);
    await badge.airdrop([alice.address]);
    await expect(badge.airdrop([alice.address])).to.be.revertedWithCustomError(badge, "AlreadyMember");
  });

  it("revoking someone who is not a member reverts", async () => {
    const { badge, alice } = await loadFixture(deploy);
    await expect(badge.revoke(alice.address)).to.be.revertedWithCustomError(badge, "NotMember");
  });

  it("leaving frees a slot under maxSupply", async () => {
    const { badge, alice, bob, carol } = await loadFixture(deploy);
    await badge.setMaxSupply(2);
    await badge.airdrop([alice.address, bob.address]);
    await expect(badge.airdrop([carol.address])).to.be.revertedWithCustomError(badge, "SoldOut");
    await badge.connect(alice).leave();
    await badge.airdrop([carol.address]);
    expect(await badge.totalMembers()).to.equal(2);
  });

  it("lowering maxSupply below the member count keeps members but blocks new ones", async () => {
    const { badge, alice, bob, carol } = await loadFixture(deploy);
    await badge.airdrop([alice.address, bob.address]);
    await badge.setMaxSupply(1);
    expect(await badge.isMember(alice.address)).to.equal(true);
    expect(await badge.isMember(bob.address)).to.equal(true);
    await expect(badge.airdrop([carol.address])).to.be.revertedWithCustomError(badge, "SoldOut");
  });

  it("rejects a voucher signed for a different contract (domain separation)", async () => {
    const { badge, alice, sign, future } = await loadFixture(deploy);
    const deadline = await future();
    const other = ethers.Wallet.createRandom().address;
    const sig = await sign(alice, deadline, undefined, other);
    await expect(badge.connect(alice).claim(deadline, sig)).to.be.revertedWithCustomError(
      badge,
      "InvalidSignature"
    );
  });

  it("rejects a voucher whose deadline was altered after signing", async () => {
    const { badge, alice, sign, future } = await loadFixture(deploy);
    const deadline = await future();
    const sig = await sign(alice, deadline);
    await expect(badge.connect(alice).claim(deadline + 1000, sig)).to.be.revertedWithCustomError(
      badge,
      "InvalidSignature"
    );
  });

  it("rotating the signer invalidates vouchers from the old signer", async () => {
    const { badge, signer, alice, bob, sign, future } = await loadFixture(deploy);
    const deadline = await future();
    const oldSig = await sign(alice, deadline, signer);
    await badge.setSigner(bob.address);
    await expect(badge.connect(alice).claim(deadline, oldSig)).to.be.revertedWithCustomError(
      badge,
      "InvalidSignature"
    );
    const newSig = await sign(alice, deadline, bob);
    await badge.connect(alice).claim(deadline, newSig);
    expect(await badge.isMember(alice.address)).to.equal(true);
  });

  it("emits MemberJoined / MemberRemoved with the token id", async () => {
    const { badge, alice } = await loadFixture(deploy);
    await expect(badge.airdrop([alice.address])).to.emit(badge, "MemberJoined").withArgs(alice.address, 1);
    await expect(badge.connect(alice).leave()).to.emit(badge, "MemberRemoved").withArgs(alice.address, 1);
  });

  // Documented limitation (see README "Design decisions & limitations"):
  // vouchers are bound to (wallet, deadline) but have no nonce, so an unexpired voucher can be
  // reused to re-join after the owner revokes that wallet. Short voucher lifetimes mitigate it.
  it("KNOWN LIMITATION: an unexpired voucher can re-join a revoked wallet", async () => {
    const { badge, alice, sign, future } = await loadFixture(deploy);
    const deadline = await future();
    const sig = await sign(alice, deadline);
    await badge.connect(alice).claim(deadline, sig);
    await badge.revoke(alice.address);
    expect(await badge.isMember(alice.address)).to.equal(false);
    await badge.connect(alice).claim(deadline, sig); // succeeds: no per-voucher nonce
    expect(await badge.isMember(alice.address)).to.equal(true);
  });

  it("the same expired-then-reused voucher fails once the deadline passes", async () => {
    const { badge, alice, sign } = await loadFixture(deploy);
    const deadline = (await time.latest()) + 60;
    const sig = await sign(alice, deadline);
    await badge.connect(alice).claim(deadline, sig);
    await badge.revoke(alice.address);
    await time.increase(120);
    await expect(badge.connect(alice).claim(deadline, sig)).to.be.revertedWithCustomError(
      badge,
      "VoucherExpired"
    );
  });
});
