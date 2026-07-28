const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("RevocationRegistry", function () {
  let IssuerRegistry, RevocationRegistry;
  let issuerRegistry, revocationRegistry;
  let admin1, admin2, registrar, nonRegistrar;

  beforeEach(async function () {
    [admin1, admin2, registrar, nonRegistrar] = await ethers.getSigners();
    
    // Deploy IssuerRegistry
    IssuerRegistry = await ethers.getContractFactory("IssuerRegistry");
    issuerRegistry = await IssuerRegistry.deploy([admin1.address, admin2.address, registrar.address]);

    // Deploy RevocationRegistry
    RevocationRegistry = await ethers.getContractFactory("RevocationRegistry");
    revocationRegistry = await RevocationRegistry.deploy(await issuerRegistry.getAddress());

    // Register "registrar" account as authorized issuer
    await issuerRegistry.connect(admin1).proposeIssuer(registrar.address, "State University");
    await issuerRegistry.connect(admin2).approveProposal(0);
  });

  it("should allow registrar to revoke credential with reason", async function () {
    const commitment = ethers.id("Alice Degree Data");
    const reason = "Diploma reprint requested";

    await expect(revocationRegistry.connect(registrar).revokeCredential(commitment, reason))
      .to.emit(revocationRegistry, "CredentialRevoked")
      .withArgs(commitment, registrar.address, reason);

    const [revoked, revReason] = await revocationRegistry.isRevoked(commitment);
    expect(revoked).to.be.true;
    expect(revReason).to.equal(reason);
  });

  it("should fail to revoke if not registrar", async function () {
    const commitment = ethers.id("Bob Degree Data");
    await expect(
      revocationRegistry.connect(nonRegistrar).revokeCredential(commitment, "Malfeasance")
    ).to.be.revertedWithCustomError(revocationRegistry, "AccessDenied");
  });

  it("should fail to revoke already revoked credential", async function () {
    const commitment = ethers.id("Charlie Degree Data");
    await revocationRegistry.connect(registrar).revokeCredential(commitment, "Initial Reason");

    await expect(
      revocationRegistry.connect(registrar).revokeCredential(commitment, "Second Reason")
    ).to.be.revertedWithCustomError(revocationRegistry, "AlreadyRevoked");
  });

  it("should return false for unrevoked credentials", async function () {
    const commitment = ethers.id("Unrevoked");
    const [revoked, reason] = await revocationRegistry.isRevoked(commitment);
    expect(revoked).to.be.false;
    expect(reason).to.equal("");
  });
});
