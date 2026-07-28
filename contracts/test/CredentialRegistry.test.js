const { expect } = require("chai");
const { ethers } = require("hardhat");

// Helper to generate a simple OpenZeppelin-compatible Merkle tree/proof for testing
function buildMerkleTree(leaves) {
  let depth = [];
  depth.push(leaves);

  while (depth[depth.length - 1].length > 1) {
    let level = [];
    let prev = depth[depth.length - 1];
    for (let i = 0; i < prev.length; i += 2) {
      if (i + 1 < prev.length) {
        let hash = prev[i] < prev[i + 1]
          ? ethers.solidityPackedKeccak256(["bytes32", "bytes32"], [prev[i], prev[i + 1]])
          : ethers.solidityPackedKeccak256(["bytes32", "bytes32"], [prev[i + 1], prev[i]]);
        level.push(hash);
      } else {
        level.push(prev[i]);
      }
    }
    depth.push(level);
  }

  const root = depth[depth.length - 1][0];

  const getProof = (index) => {
    let proof = [];
    let idx = index;
    for (let i = 0; i < depth.length - 1; i++) {
      let level = depth[i];
      let siblingIdx = idx % 2 === 0 ? idx + 1 : idx - 1;
      if (siblingIdx < level.length) {
        proof.push(level[siblingIdx]);
      }
      idx = Math.floor(idx / 2);
    }
    return proof;
  };

  return { root, getProof };
}

describe("CredentialRegistry", function () {
  let IssuerRegistry, CredentialRegistry;
  let issuerRegistry, credentialRegistry;
  let admin1, admin2, registrar, nonRegistrar;

  beforeEach(async function () {
    [admin1, admin2, registrar, nonRegistrar] = await ethers.getSigners();
    
    // Deploy IssuerRegistry
    IssuerRegistry = await ethers.getContractFactory("IssuerRegistry");
    issuerRegistry = await IssuerRegistry.deploy([admin1.address, admin2.address, registrar.address]);

    // Deploy CredentialRegistry
    CredentialRegistry = await ethers.getContractFactory("CredentialRegistry");
    credentialRegistry = await CredentialRegistry.deploy(await issuerRegistry.getAddress());

    // Register "registrar" account as authorized issuer
    await issuerRegistry.connect(admin1).proposeIssuer(registrar.address, "State University");
    await issuerRegistry.connect(admin2).approveProposal(0);
  });

  it("should deploy correctly and save issuer registry address", async function () {
    expect(await credentialRegistry.issuerRegistry()).to.equal(await issuerRegistry.getAddress());
  });

  it("should allow registrar to issue single credential", async function () {
    const commitment = ethers.id("Alice Degree Data");
    const signature = "0x1234";
    
    await expect(credentialRegistry.connect(registrar).issueSingle(commitment, signature))
      .to.emit(credentialRegistry, "SingleIssued")
      .withArgs(commitment, registrar.address, signature);

    expect(await credentialRegistry.isIssued(commitment)).to.be.true;
    expect(await credentialRegistry.commitmentIssuers(commitment)).to.equal(registrar.address);
    expect(await credentialRegistry.getSignature(commitment)).to.equal(signature);
  });

  it("should reject direct issuance from non-registrar", async function () {
    const commitment = ethers.id("Bob Degree Data");
    await expect(
      credentialRegistry.connect(nonRegistrar).issueSingle(commitment, "0x1234")
    ).to.be.revertedWithCustomError(credentialRegistry, "AccessDenied");
  });

  it("should allow registrar to issue batch Merkle root", async function () {
    const leaves = [
      ethers.id("Alice Credential"),
      ethers.id("Bob Credential"),
      ethers.id("Charlie Credential"),
      ethers.id("Dave Credential")
    ];

    const { root, getProof } = buildMerkleTree(leaves);
    const metadataURI = "ipfs://QmSomeMetadataCID";

    await expect(credentialRegistry.connect(registrar).issueBatch(root, metadataURI))
      .to.emit(credentialRegistry, "BatchIssued")
      .withArgs(root, registrar.address, metadataURI);

    expect(await credentialRegistry.registeredRoots(root)).to.be.true;
    expect(await credentialRegistry.rootIssuers(root)).to.equal(registrar.address);
    expect(await credentialRegistry.rootMetadataURIs(root)).to.equal(metadataURI);

    // Verify valid leaf
    const proofAlice = getProof(0);
    expect(await credentialRegistry.verifyBatchCredential(leaves[0], proofAlice, root)).to.be.true;

    // Verify invalid leaf / proof
    const fakeLeaf = ethers.id("Fake Credential");
    expect(await credentialRegistry.verifyBatchCredential(fakeLeaf, proofAlice, root)).to.be.false;
  });
});
