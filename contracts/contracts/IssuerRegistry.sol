// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./AccessControl.sol";

contract IssuerRegistry is CertiChainAccessControl {
    
    enum Action { REGISTER, REVOKE }

    struct Proposal {
        address issuer;
        string details;
        Action action;
        uint8 approvalCount;
        bool executed;
    }

    address[] public adminsList;
    mapping(address => bool) public isAdmin;
    mapping(address => bool) public isIssuer;

    Proposal[] public proposals;
    // proposalId => admin => hasApproved
    mapping(uint256 => mapping(address => bool)) public hasApproved;

    // Custom errors
    error NotAdmin();
    error InvalidAdminCount();
    error AlreadyApproved();
    error ProposalExecuted();
    error ProposalNotFound();
    error SelfApprovalNotAllowed();

    event ProposalCreated(uint256 indexed proposalId, address indexed issuer, Action action, string details);
    event ProposalApproved(uint256 indexed proposalId, address indexed admin);
    event ProposalExecutedEvent(uint256 indexed proposalId, address indexed issuer, Action action);

    constructor(address[3] memory _admins) CertiChainAccessControl(_admins[0]) {
        for (uint256 i = 0; i < 3; i++) {
            if (_admins[i] == address(0)) revert InvalidAdminCount();
            adminsList.push(_admins[i]);
            isAdmin[_admins[i]] = true;
            _grantRole(DEFAULT_ADMIN_ROLE, _admins[i]);
        }
    }

    modifier onlyMultisigAdmin() {
        if (!isAdmin[msg.sender]) revert NotAdmin();
        _;
    }

    function getProposalsCount() external view returns (uint256) {
        return proposals.length;
    }

    function proposeIssuer(address issuer, string calldata details) external onlyMultisigAdmin returns (uint256) {
        if (issuer == address(0)) revert InvalidAdminCount();
        
        proposals.push(Proposal({
            issuer: issuer,
            details: details,
            action: Action.REGISTER,
            approvalCount: 1,
            executed: false
        }));

        uint256 proposalId = proposals.length - 1;
        hasApproved[proposalId][msg.sender] = true;

        emit ProposalCreated(proposalId, issuer, Action.REGISTER, details);
        emit ProposalApproved(proposalId, msg.sender);

        return proposalId;
    }

    function proposeRevocation(address issuer, string calldata details) external onlyMultisigAdmin returns (uint256) {
        proposals.push(Proposal({
            issuer: issuer,
            details: details,
            action: Action.REVOKE,
            approvalCount: 1,
            executed: false
        }));

        uint256 proposalId = proposals.length - 1;
        hasApproved[proposalId][msg.sender] = true;

        emit ProposalCreated(proposalId, issuer, Action.REVOKE, details);
        emit ProposalApproved(proposalId, msg.sender);

        return proposalId;
    }

    function approveProposal(uint256 proposalId) external onlyMultisigAdmin {
        if (proposalId >= proposals.length) revert ProposalNotFound();
        Proposal storage proposal = proposals[proposalId];
        if (proposal.executed) revert ProposalExecuted();
        if (hasApproved[proposalId][msg.sender]) revert AlreadyApproved();

        hasApproved[proposalId][msg.sender] = true;
        proposal.approvalCount++;

        emit ProposalApproved(proposalId, msg.sender);

        if (proposal.approvalCount >= 2) {
            proposal.executed = true;
            if (proposal.action == Action.REGISTER) {
                isIssuer[proposal.issuer] = true;
                _grantRole(REGISTRAR_ROLE, proposal.issuer);
            } else if (proposal.action == Action.REVOKE) {
                isIssuer[proposal.issuer] = false;
                _revokeRole(REGISTRAR_ROLE, proposal.issuer);
            }
            emit ProposalExecutedEvent(proposalId, proposal.issuer, proposal.action);
        }
    }
}
