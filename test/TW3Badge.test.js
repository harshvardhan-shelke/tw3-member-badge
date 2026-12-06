const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time, loadFixture } = require("@nomicfoundation/hardhat-toolbox/network-helpers");

describe("TW3Badge (membership)", () => {
  const URI = "ipfs://tw3-member.json";

  async function deploy() {
    const [owner, signer, alice, bob, carol] = await ethers.getSigners();
    const badge = await ethers.deployContract("TW3Badge", [owner.address, signer.address, URI]);
    await badge.waitForDeployment();
    const { chainId } = await ethers.provider.getNetwork();
    const domain = {
      name: "TW3Badge",
      version: "1",
      chainId,
      verifyingContract: await badge.getAddress(),
    };
    const types = {
      Claim: [
        { name: "to", type: "address" },
        { name: "deadline", type: "uint256" },
      ],
    };
    const voucher = async (who, deadline, by = signer) =>
      by.signTypedData(domain, types, { to: who.address, deadline });
    const future = async () => (await time.latest()) + 3600;
    return { badge, owner, signer, alice, bob, carol, voucher, future };
  }

  it("lets a wallet join with a valid signed voucher", async () => {
    const { badge, alice, voucher, future } = await loadFixture(deploy);
    const deadline = await future();
    expect(await badge.isMember(alice.address)).to.equal(false);
    await expect(badge.connect(alice).claim(deadline, await voucher(alice, deadline)))
      .to.emit(badge, "MemberJoined")
      .withArgs(alice.address, 1);
    expect(await badge.isMember(alice.address)).to.equal(true);
    expect(await badge.ownerOf(1)).to.equal(alice.address);
    expect(await badge.tokenURI(1)).to.equal(URI);
    expect(await badge.totalMembers()).to.equal(1);
  });

  it("rejects vouchers from the wrong signer", async () => {
    const { badge, alice, bob, voucher, future } = await loadFixture(deploy);
    const deadline = await future();
    await expect(
      badge.connect(alice).claim(deadline, await voucher(alice, deadline, bob))
    ).to.be.revertedWithCustomError(badge, "InvalidSignature");
  });

  it("rejects a voucher used by a different wallet", async () => {
    const { badge, alice, bob, voucher, future } = await loadFixture(deploy);
    const deadline = await future();
    await expect(
      badge.connect(bob).claim(deadline, await voucher(alice, deadline))
    ).to.be.revertedWithCustomError(badge, "InvalidSignature");
  });

  it("rejects expired vouchers", async () => {
    const { badge, alice, voucher } = await loadFixture(deploy);
    const deadline = (await time.latest()) + 60;
    const sig = await voucher(alice, deadline);
    await time.increase(120);
    await expect(badge.connect(alice).claim(deadline, sig)).to.be.revertedWithCustomError(
      badge,
      "VoucherExpired"
    );
  });

  it("allows only one badge per wallet", async () => {
    const { badge, alice, voucher, future } = await loadFixture(deploy);
    const deadline = await future();
    const sig = await voucher(alice, deadline);
    await badge.connect(alice).claim(deadline, sig);
    await expect(badge.connect(alice).claim(deadline, sig)).to.be.revertedWithCustomError(
      badge,
      "AlreadyMember"
    );
  });

  it("blocks claims when closed, but owner can still airdrop", async () => {
    const { badge, alice, bob, voucher, future } = await loadFixture(deploy);
    await badge.setClaimOpen(false);
    const deadline = await future();
    await expect(
      badge.connect(alice).claim(deadline, await voucher(alice, deadline))
    ).to.be.revertedWithCustomError(badge, "ClaimClosed");
    await badge.airdrop([bob.address]);
    expect(await badge.isMember(bob.address)).to.equal(true);
  });

  it("enforces max supply", async () => {
    const { badge, alice, bob, carol, voucher, future } = await loadFixture(deploy);
    await badge.setMaxSupply(2);
    const deadline = await future();
    await badge.connect(alice).claim(deadline, await voucher(alice, deadline));
    await badge.connect(bob).claim(deadline, await voucher(bob, deadline));
    await expect(
      badge.connect(carol).claim(deadline, await voucher(carol, deadline))
    ).to.be.revertedWithCustomError(badge, "SoldOut");
  });

  it("is soulbound: transfers are blocked", async () => {
    const { badge, alice, bob } = await loadFixture(deploy);
    await badge.airdrop([alice.address]);
    await expect(
      badge.connect(alice).transferFrom(alice.address, bob.address, 1)
    ).to.be.revertedWithCustomError(badge, "Soulbound");
    await expect(
      badge.connect(alice)["safeTransferFrom(address,address,uint256)"](alice.address, bob.address, 1)
    ).to.be.revertedWithCustomError(badge, "Soulbound");
    expect(await badge.isMember(bob.address)).to.equal(false);
  });

  it("lets the owner revoke a member, who can then rejoin", async () => {
    const { badge, alice } = await loadFixture(deploy);
    await badge.airdrop([alice.address]);
    await expect(badge.revoke(alice.address)).to.emit(badge, "MemberRemoved").withArgs(alice.address, 1);
    expect(await badge.isMember(alice.address)).to.equal(false);
    expect(await badge.totalMembers()).to.equal(0);
    await expect(badge.ownerOf(1)).to.be.reverted;
    await badge.airdrop([alice.address]);
    expect(await badge.isMember(alice.address)).to.equal(true);
    expect(await badge.ownerOf(2)).to.equal(alice.address);
  });

  it("lets a member leave on their own", async () => {
    const { badge, alice } = await loadFixture(deploy);
    await badge.airdrop([alice.address]);
    await badge.connect(alice).leave();
    expect(await badge.isMember(alice.address)).to.equal(false);
    await expect(badge.connect(alice).leave()).to.be.revertedWithCustomError(badge, "NotMember");
  });

  it("restricts admin functions to the owner", async () => {
    const { badge, alice } = await loadFixture(deploy);
    const denied = (p) => expect(p).to.be.revertedWithCustomError(badge, "OwnableUnauthorizedAccount");
    await denied(badge.connect(alice).airdrop([alice.address]));
    await denied(badge.connect(alice).revoke(alice.address));
    await denied(badge.connect(alice).setSigner(alice.address));
    await denied(badge.connect(alice).setMetadataURI("ipfs://x"));
    await denied(badge.connect(alice).setClaimOpen(false));
    await denied(badge.connect(alice).setMaxSupply(1));
  });

  it("lets the owner update metadata", async () => {
    const { badge, alice } = await loadFixture(deploy);
    await badge.airdrop([alice.address]);
    await badge.setMetadataURI("ipfs://new.json");
    expect(await badge.tokenURI(1)).to.equal("ipfs://new.json");
  });
});
