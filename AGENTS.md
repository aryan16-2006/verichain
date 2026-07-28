# AGENTS.md — CertiChain Project Memory

## Tech Stack
| Layer | Technology |
|---|---|
| Smart contracts | Solidity ^0.8.20, Hardhat, OpenZeppelin contracts |
| Chain | Polygon Amoy testnet / Local Hardhat Network |
| Backend | Python, FastAPI |
| Database | PostgreSQL (SQLAlchemy + Alembic) |
| Dec. Storage | IPFS (web3.storage / local filesystem mock fallback) |
| Frontend | Next.js (App Router), React, TypeScript, TailwindCSS |
| Wallet/Web3 | Ethers.js v6 |
| Auth | SIWE (Sign-In With Ethereum) |
| ZK Proofs | Circom + SnarkJS (Fallback: Server-Attested Range Proofs via ECDSA backend signing) |
| OCR | Tesseract.js |

## Repository Layout
```
certichain/
├── AGENTS.md
├── README.md
├── .gitignore
├── contracts/
│   ├── contracts/
│   │   ├── AccessControl.sol
│   │   ├── IssuerRegistry.sol
│   │   ├── CredentialRegistry.sol
│   │   └── RevocationRegistry.sol
│   ├── test/
│   ├── scripts/deploy.js
│   └── hardhat.config.js
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── routes/
│   │   ├── services/
│   │   └── models/
│   ├── requirements.txt
│   └── alembic/
├── frontend/
│   ├── app/
│   ├── components/
│   ├── lib/
│   │   ├── contracts.ts
│   │   └── api.ts
│   └── package.json
├── circuits/
│   ├── threshold.circom
│   └── scripts/
└── docs/
    └── architecture.md
```

## Non-Negotiable Mechanics
1. **PII Off-Chain**: Direct identifiers (name, dob, roll number) must never be saved on-chain or in the PostgreSQL database.
2. **Commitment Double-Hash**: `commitment = SHA256(CID + non-PII metadata + issuer address + random nonce)`. Nonce is mandatory.
3. **Batch Issuance**: Standard Merkle tree batching; roots stored on-chain, sibling proof paths stored off-chain.
4. **Additive Revocation**: `RevocationRegistry` checks `commitment -> revoked bool + reason`. No deletion of past issuance.
5. **Multisig University Approval**: 2-of-3 on-chain approvals required to register a university registrar.
6. **Server-Attested Fallback**: Since `circom` is not available, we use `ZK_MODE = "attested"`. The backend checks the CGPA and returns a signed range-proof assertion. The UI displays `Verification mode: Server-Attested (ZK unavailable)`.
7. **SIWE Session**: Nonce request -> sign via wallet -> verify signature -> return JWT session. No password DB.

## Security Checklist
- [ ] OpenZeppelin `ReentrancyGuard` on value/external state changes.
- [ ] Role-based access control modifier on state changes.
- [ ] Custom error messages over `require` strings.
- [ ] No `SafeMath` (using built-in 0.8+ overflow protection).
- [ ] No PII columns (`name`, `student_name`, `roll_no`, `dob`, `date_of_birth`) in database schemas. Verified via regression test.

## Build and Test Commands
- **Contracts**:
  - Install dependencies: `npm install`
  - Compile: `npx hardhat compile`
  - Test: `npx hardhat test`
- **Backend**:
  - Install: `pip install -r requirements.txt`
  - Run: `uvicorn app.main:app --reload`
  - Test: `pytest`
- **Frontend**:
  - Install: `npm install`
  - Dev: `npm run dev`
  - Build: `npm run build`
