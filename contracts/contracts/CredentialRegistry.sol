// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";
import "./IssuerRegistry.sol";

contract CredentialRegistry {
    
    IssuerRegistry public immutable issuerRegistry;

    // Mapping to track registered batch Merkle roots
    mapping(bytes32 => bool) public registeredRoots;
    // Mapping to track who registered the root
    mapping(bytes32 => address) public rootIssuers;
    // Mapping to track metadata URI of a root
    mapping(bytes32 => string) public rootMetadataURIs;

    // Mapping to track individual single-credential commitments registered directly on-chain
    mapping(bytes32 => bool) public registeredCommitments;
    mapping(bytes32 => address) public commitmentIssuers;
    mapping(bytes32 => bytes) public commitmentSignatures;

    // Custom errors
    error AccessDenied();
    error RootAlreadyRegistered();
    error CommitmentAlreadyRegistered();
    error InvalidIssuer();

    event BatchIssued(bytes32 indexed root, address indexed issuer, string metadataURI);
    event SingleIssued(bytes32 indexed commitment, address indexed issuer, bytes signature);

    constructor(address _issuerRegistry) {
        if (_issuerRegistry == address(0)) revert InvalidIssuer();
        issuerRegistry = IssuerRegistry(_issuerRegistry);
    }

    modifier onlyRegistrar() {
        if (!issuerRegistry.isIssuer(msg.sender)) {
            revert AccessDenied();
        }
        _;
    }

    function issueBatch(bytes32 merRoot, string calldata metadataURI) external onlyRegistrar {
        if (registeredRoots[merRoot]) revert RootAlreadyRegistered();
        
        registeredRoots[merRoot] = true;
        rootIssuers[merRoot] = msg.sender;
        rootMetadataURIs[merRoot] = metadataURI;

        emit BatchIssued(merRoot, msg.sender, metadataURI);
    }

    function issueSingle(bytes32 commitment, bytes calldata signature) external onlyRegistrar {
        if (registeredCommitments[commitment]) revert CommitmentAlreadyRegistered();

        registeredCommitments[commitment] = true;
        commitmentIssuers[commitment] = msg.sender;
        commitmentSignatures[commitment] = signature;

        emit SingleIssued(commitment, msg.sender, signature);
    }

    function isIssued(bytes32 commitment) external view returns (bool) {
        return registeredCommitments[commitment];
    }

    function getSignature(bytes32 commitment) external view returns (bytes memory) {
        return commitmentSignatures[commitment];
    }

    function verifyBatchCredential(
        bytes32 commitment,
        bytes32[] calldata proof,
        bytes32 root
    ) external view returns (bool) {
        if (!registeredRoots[root]) {
            return false;
        }
        // Verify leaf membership using OpenZeppelin's MerkleProof
        return MerkleProof.verify(proof, root, commitment);
    }
}
