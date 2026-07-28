// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./IssuerRegistry.sol";

contract RevocationRegistry {
    
    IssuerRegistry public immutable issuerRegistry;

    // Mapping from commitment (credential hash) to revocation status
    mapping(bytes32 => bool) public revokedCredentials;
    
    // Mapping from commitment to revocation reason
    mapping(bytes32 => string) public revocationReasons;

    // Custom errors
    error AccessDenied();
    error AlreadyRevoked();
    error InvalidIssuer();

    event CredentialRevoked(bytes32 indexed commitment, address indexed registrar, string reason);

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

    function revokeCredential(bytes32 commitment, string calldata reason) external onlyRegistrar {
        if (revokedCredentials[commitment]) revert AlreadyRevoked();

        revokedCredentials[commitment] = true;
        revocationReasons[commitment] = reason;

        emit CredentialRevoked(commitment, msg.sender, reason);
    }

    function isRevoked(bytes32 commitment) external view returns (bool, string memory) {
        return (revokedCredentials[commitment], revocationReasons[commitment]);
    }
}
