// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/AccessControl.sol";

contract CertiChainAccessControl is AccessControl {
    bytes32 public constant REGISTRAR_ROLE = keccak256("REGISTRAR_ROLE");

    error AccessDenied(bytes32 requiredRole, address account);

    constructor(address admin) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }

    modifier onlyAdmin() {
        if (!hasRole(DEFAULT_ADMIN_ROLE, msg.sender)) {
            revert AccessDenied(DEFAULT_ADMIN_ROLE, msg.sender);
        }
        _;
    }

    modifier onlyRegistrar() {
        if (!hasRole(REGISTRAR_ROLE, msg.sender)) {
            revert AccessDenied(REGISTRAR_ROLE, msg.sender);
        }
        _;
    }
}
