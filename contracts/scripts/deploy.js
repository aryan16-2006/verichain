const hre = require("hardhat");

async function main() {
  const [admin1, admin2, admin3] = await hre.ethers.getSigners();
  
  console.log("Deploying contracts with admin accounts:");
  console.log("Admin 1:", admin1.address);
  console.log("Admin 2:", admin2.address);
  console.log("Admin 3:", admin3.address);

  // 1. Deploy IssuerRegistry
  const IssuerRegistry = await hre.ethers.getContractFactory("IssuerRegistry");
  const issuerRegistry = await IssuerRegistry.deploy([admin1.address, admin2.address, admin3.address]);
  await issuerRegistry.waitForDeployment();
  const issuerRegistryAddr = await issuerRegistry.getAddress();
  console.log("IssuerRegistry deployed to:", issuerRegistryAddr);

  // 2. Deploy CredentialRegistry
  const CredentialRegistry = await hre.ethers.getContractFactory("CredentialRegistry");
  const credentialRegistry = await CredentialRegistry.deploy(issuerRegistryAddr);
  await credentialRegistry.waitForDeployment();
  const credentialRegistryAddr = await credentialRegistry.getAddress();
  console.log("CredentialRegistry deployed to:", credentialRegistryAddr);

  // 3. Deploy RevocationRegistry
  const RevocationRegistry = await hre.ethers.getContractFactory("RevocationRegistry");
  const revocationRegistry = await RevocationRegistry.deploy(issuerRegistryAddr);
  await revocationRegistry.waitForDeployment();
  const revocationRegistryAddr = await revocationRegistry.getAddress();
  console.log("RevocationRegistry deployed to:", revocationRegistryAddr);

  console.log("\nSetup complete! Contracts deployed successfully.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
