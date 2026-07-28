const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("IssuerRegistry Multisig", function () {
  let IssuerRegistry;
  let registry;
  let admin1, admin2, admin3, proposedIssuer, nonAdmin;

  beforeEach(async function () {
    [admin1, admin2, admin3, proposedIssuer, nonAdmin] = await ethers.getSigners();
    IssuerRegistry = await ethers.getContractFactory("IssuerRegistry");
    registry = await IssuerRegistry.deploy([admin1.address, admin2.address, admin3.address]);
  });

  it("should initialize admins correctly", async function () {
    expect(await registry.isAdmin(admin1.address)).to.be.true;
    expect(await registry.isAdmin(admin2.address)).to.be.true;
    expect(await registry.isAdmin(admin3.address)).to.be.true;
    expect(await registry.isAdmin(nonAdmin.address)).to.be.false;
  });

  it("should fail constructor with address(0)", async function () {
    const zeroAddr = ethers.ZeroAddress;
    await expect(
      IssuerRegistry.deploy([admin1.address, admin2.address, zeroAddr])
    ).to.be.revertedWithCustomError(registry, "InvalidAdminCount");
  });

  it("should allow admin to propose a new issuer", async function () {
    await expect(registry.connect(admin1).proposeIssuer(proposedIssuer.address, "Harvard University"))
      .to.emit(registry, "ProposalCreated")
      .withArgs(0, proposedIssuer.address, 0, "Harvard University");

    const proposal = await registry.proposals(0);
    expect(proposal.issuer).to.equal(proposedIssuer.address);
    expect(proposal.approvalCount).to.equal(1);
    expect(proposal.executed).to.be.false;

    // Proposing admin is automatically recorded as approved
    expect(await registry.hasApproved(0, admin1.address)).to.be.true;
    expect(await registry.hasApproved(0, admin2.address)).to.be.false;
  });

  it("should reject proposals from non-admins", async function () {
    await expect(
      registry.connect(nonAdmin).proposeIssuer(proposedIssuer.address, "Fake University")
    ).to.be.revertedWithCustomError(registry, "NotAdmin");
  });

  it("should execute registration when second admin approves", async function () {
    await registry.connect(admin1).proposeIssuer(proposedIssuer.address, "MIT");

    // Second approval
    await expect(registry.connect(admin2).approveProposal(0))
      .to.emit(registry, "ProposalApproved")
      .withArgs(0, admin2.address)
      .and.to.emit(registry, "ProposalExecutedEvent")
      .withArgs(0, proposedIssuer.address, 0);

    const proposal = await registry.proposals(0);
    expect(proposal.approvalCount).to.equal(2);
    expect(proposal.executed).to.be.true;

    // Check registrar role assignment
    expect(await registry.isIssuer(proposedIssuer.address)).to.be.true;
    const REGISTRAR_ROLE = await registry.REGISTRAR_ROLE();
    expect(await registry.hasRole(REGISTRAR_ROLE, proposedIssuer.address)).to.be.true;
  });

  it("should not allow duplicate approval from same admin", async function () {
    await registry.connect(admin1).proposeIssuer(proposedIssuer.address, "Yale");
    await expect(
      registry.connect(admin1).approveProposal(0)
    ).to.be.revertedWithCustomError(registry, "AlreadyApproved");
  });

  it("should allow revoking an issuer via multisig", async function () {
    // 1. Approve issuer first
    await registry.connect(admin1).proposeIssuer(proposedIssuer.address, "Stanford");
    await registry.connect(admin2).approveProposal(0);
    expect(await registry.isIssuer(proposedIssuer.address)).to.be.true;

    // 2. Propose revocation
    await registry.connect(admin2).proposeRevocation(proposedIssuer.address, "Compromised keys");
    
    // 3. Approve revocation
    await expect(registry.connect(admin3).approveProposal(1))
      .to.emit(registry, "ProposalExecutedEvent")
      .withArgs(1, proposedIssuer.address, 1);

    expect(await registry.isIssuer(proposedIssuer.address)).to.be.false;
    const REGISTRAR_ROLE = await registry.REGISTRAR_ROLE();
    expect(await registry.hasRole(REGISTRAR_ROLE, proposedIssuer.address)).to.be.false;
  });
});
