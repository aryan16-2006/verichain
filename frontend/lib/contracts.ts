import { ethers } from "ethers";

// Constants for local Hardhat node deployment defaults.
// These will be overridden by process.env.NEXT_PUBLIC_... in production.
export const ISSUER_REGISTRY_ADDRESS = process.env.NEXT_PUBLIC_ISSUER_REGISTRY_ADDRESS || "0x5FbDB2315678afecb367f032d93F642f64180aa3";
export const CREDENTIAL_REGISTRY_ADDRESS = process.env.NEXT_PUBLIC_CREDENTIAL_REGISTRY_ADDRESS || "0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512";
export const REVOCATION_REGISTRY_ADDRESS = process.env.NEXT_PUBLIC_REVOCATION_REGISTRY_ADDRESS || "0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0";

// Simplified ABIs for our contract interfaces
const ISSUER_REGISTRY_ABI = [
  "function proposeIssuer(address issuer, string calldata details) external returns (uint256)",
  "function proposeRevocation(address issuer, string calldata details) external returns (uint256)",
  "function approveProposal(uint256 proposalId) external",
  "function isIssuer(address account) external view returns (bool)",
  "function isAdmin(address account) external view returns (bool)",
  "function getProposalsCount() external view returns (uint256)",
  "function proposals(uint256 idx) external view returns (address issuer, string memory details, uint8 action, uint8 approvalCount, bool executed)"
];

const CREDENTIAL_REGISTRY_ABI = [
  "function issueBatch(bytes32 merRoot, string calldata metadataURI) external",
  "function issueSingle(bytes32 commitment, bytes calldata signature) external",
  "function isIssued(bytes32 commitment) external view returns (bool)",
  "function getSignature(bytes32 commitment) external view returns (bytes memory)",
  "function verifyBatchCredential(bytes32 commitment, bytes32[] calldata proof, bytes32 root) external view returns (bool)"
];

const REVOCATION_REGISTRY_ABI = [
  "function revokeCredential(bytes32 commitment, string calldata reason) external",
  "function isRevoked(bytes32 commitment) external view returns (bool, string memory)"
];

export interface Web3ProviderState {
  provider: ethers.BrowserProvider;
  signer: ethers.Signer;
  address: string;
}

export async function connectWallet(): Promise<Web3ProviderState> {
  if (typeof window === "undefined" || !(window as any).ethereum) {
    throw new Error("MetaMask is not installed. Please install the browser extension.");
  }
  
  const targetChainId = "0x7a69"; // 31337 in hex for Hardhat
  
  try {
    // Attempt to switch MetaMask network to Localhost
    await (window as any).ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: targetChainId }],
    });
  } catch (switchError: any) {
    // Error code 4902 means the chain has not been added to MetaMask
    if (switchError.code === 4902) {
      try {
        await (window as any).ethereum.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: targetChainId,
              chainName: "Hardhat Localhost",
              rpcUrls: ["http://127.0.0.1:8545"],
              nativeCurrency: {
                name: "Ethereum",
                symbol: "ETH",
                decimals: 18,
              },
            },
          ],
        });
      } catch (addError) {
        console.warn("Failed to add local Hardhat chain:", addError);
      }
    } else {
      console.warn("Failed to switch to local Hardhat chain:", switchError);
    }
  }

  const provider = new ethers.BrowserProvider((window as any).ethereum);
  // Request account access
  await provider.send("eth_requestAccounts", []);
  const signer = await provider.getSigner();
  const address = await signer.getAddress();
  
  return { provider, signer, address };
}

// ----------------------------------------------------
// ISSUER REGISTRY FUNCTIONS
// ----------------------------------------------------

export async function checkIsIssuer(address: string): Promise<boolean> {
  const provider = new ethers.JsonRpcProvider(process.env.NEXT_PUBLIC_RPC_URL || "http://127.0.0.1:8545");
  const contract = new ethers.Contract(ISSUER_REGISTRY_ADDRESS, ISSUER_REGISTRY_ABI, provider);
  return await contract.isIssuer(address);
}

export async function checkIsAdmin(address: string): Promise<boolean> {
  const provider = new ethers.JsonRpcProvider(process.env.NEXT_PUBLIC_RPC_URL || "http://127.0.0.1:8545");
  const contract = new ethers.Contract(ISSUER_REGISTRY_ADDRESS, ISSUER_REGISTRY_ABI, provider);
  return await contract.isAdmin(address);
}

export async function proposeIssuerOnChain(signer: ethers.Signer, issuerAddress: string, details: string) {
  const contract = new ethers.Contract(ISSUER_REGISTRY_ADDRESS, ISSUER_REGISTRY_ABI, signer);
  const tx = await contract.proposeIssuer(issuerAddress, details);
  return await tx.wait();
}

export async function approveProposalOnChain(signer: ethers.Signer, proposalId: number) {
  const contract = new ethers.Contract(ISSUER_REGISTRY_ADDRESS, ISSUER_REGISTRY_ABI, signer);
  const tx = await contract.approveProposal(proposalId);
  return await tx.wait();
}

export async function getProposalsList(): Promise<any[]> {
  const provider = new ethers.JsonRpcProvider(process.env.NEXT_PUBLIC_RPC_URL || "http://127.0.0.1:8545");
  const contract = new ethers.Contract(ISSUER_REGISTRY_ADDRESS, ISSUER_REGISTRY_ABI, provider);
  const count = await contract.getProposalsCount();
  const list = [];
  for (let i = 0; i < Number(count); i++) {
    const prop = await contract.proposals(i);
    list.push({
      id: i,
      issuer: prop.issuer,
      details: prop.details,
      action: prop.action, // 0 = Register, 1 = Revoke
      approvalCount: Number(prop.approvalCount),
      executed: prop.executed
    });
  }
  return list;
}

// ----------------------------------------------------
// CREDENTIAL REGISTRY FUNCTIONS
// ----------------------------------------------------

export async function issueSingleOnChain(signer: ethers.Signer, commitment: string, signature: string) {
  const contract = new ethers.Contract(CREDENTIAL_REGISTRY_ADDRESS, CREDENTIAL_REGISTRY_ABI, signer);
  const tx = await contract.issueSingle(commitment, signature);
  return await tx.wait();
}

export async function getOnChainSignature(commitment: string): Promise<string> {
  const provider = new ethers.JsonRpcProvider(process.env.NEXT_PUBLIC_RPC_URL || "http://127.0.0.1:8545");
  const contract = new ethers.Contract(CREDENTIAL_REGISTRY_ADDRESS, CREDENTIAL_REGISTRY_ABI, provider);
  return await contract.getSignature(commitment);
}

export async function issueBatchOnChain(signer: ethers.Signer, root: string, metadataURI: string) {
  const contract = new ethers.Contract(CREDENTIAL_REGISTRY_ADDRESS, CREDENTIAL_REGISTRY_ABI, signer);
  const tx = await contract.issueBatch(root, metadataURI);
  return await tx.wait();
}

export async function verifyOnChainCommitment(commitment: string): Promise<boolean> {
  const provider = new ethers.JsonRpcProvider(process.env.NEXT_PUBLIC_RPC_URL || "http://127.0.0.1:8545");
  const contract = new ethers.Contract(CREDENTIAL_REGISTRY_ADDRESS, CREDENTIAL_REGISTRY_ABI, provider);
  return await contract.isIssued(commitment);
}

export async function verifyBatchOnChain(commitment: string, proof: string[], root: string): Promise<boolean> {
  const provider = new ethers.JsonRpcProvider(process.env.NEXT_PUBLIC_RPC_URL || "http://127.0.0.1:8545");
  const contract = new ethers.Contract(CREDENTIAL_REGISTRY_ADDRESS, CREDENTIAL_REGISTRY_ABI, provider);
  return await contract.verifyBatchCredential(commitment, proof, root);
}

// ----------------------------------------------------
// REVOCATION REGISTRY FUNCTIONS
// ----------------------------------------------------

export async function revokeOnChain(signer: ethers.Signer, commitment: string, reason: string) {
  const contract = new ethers.Contract(REVOCATION_REGISTRY_ADDRESS, REVOCATION_REGISTRY_ABI, signer);
  const tx = await contract.revokeCredential(commitment, reason);
  return await tx.wait();
}

export async function checkRevocationOnChain(commitment: string): Promise<{ revoked: boolean; reason: string }> {
  const provider = new ethers.JsonRpcProvider(process.env.NEXT_PUBLIC_RPC_URL || "http://127.0.0.1:8545");
  const contract = new ethers.Contract(REVOCATION_REGISTRY_ADDRESS, REVOCATION_REGISTRY_ABI, provider);
  const res = await contract.isRevoked(commitment);
  return {
    revoked: res[0],
    reason: res[1]
  };
}
