# CertiChain — Academic Credential Verification

CertiChain is a decentralized academic credential verification system that allows universities to issue tamper-proof certificates, students to store them in non-custodial wallets, and verifiers to authenticate them instantly without contacting the university and without exposing PII on-chain or off-chain.

---

## Technical Architecture Overview

1. **Smart Contracts (Solidity)**:
   - `IssuerRegistry.sol`: 2-of-3 multisig registry for approved university registrars.
   - `CredentialRegistry.sol`: Records Merkle tree batch roots and individual single-certificate commitments.
   - `RevocationRegistry.sol`: Immutable additive revocation register.

2. **Backend (FastAPI)**:
   - Client-side/Server-side AES-256-GCM encryption helper.
   - Merkle Tree generator compatible with OpenZeppelin `MerkleProof.sol` sorting.
   - Nonce-challenge challenge SIWE signature validator.
   - **Server-Attested Range Proofs** fallback signer (under `ZK_MODE = "attested"`).

3. **Frontend (Next.js / App Router)**:
   - Unified portal incorporating the **Verifier Portal**, **Student Wallet**, **Registrar Console**, and **Auditor Dashboard**.
   - Integrates MetaMask connection (Ethers.js v6) and client-side legacy certificate OCR parser (Tesseract.js).

---

## Directory Structure

```
certichain/
├── CLAUDE.md                  # Developer guidelines and memory
├── README.md                  # This setup document
├── .gitignore
├── contracts/                 # Solidity smart contracts (Hardhat)
├── backend/                   # Python FastAPI backend
├── frontend/                  # Next.js React frontend
├── circuits/                  # Circom ZK threshold proof circuit
└── docs/                      # Technical specification diagrams
```

---

## Setup and Running Instructions

### 1. Smart Contracts
Navigate to the `contracts/` directory:
```bash
cd contracts
npm install
```

- **Compile contracts**:
  ```bash
  npx hardhat compile
  ```
- **Run Mocha test suite**:
  ```bash
  npx hardhat test
  ```
- **Start a local Hardhat Node**:
  ```bash
  npx hardhat node
  ```
- **Deploy contracts to local testnet**:
  ```bash
  npx hardhat run scripts/deploy.js --network localhost
  ```

### 2. Python Backend
Navigate to the `backend/` directory:
```bash
cd backend
python -m venv venv
# On Windows:
.\venv\Scripts\activate
# On macOS/Linux:
source venv/bin/activate

pip install -r requirements.txt
```

- **Run Pytest suite**:
  ```bash
  python -m pytest
  ```
- **Start local API server**:
  ```bash
  uvicorn app.main:app --reload --port 8000
  ```

### 3. Next.js Frontend
Navigate to the `frontend/` directory:
```bash
cd frontend
npm install
```

- **Run development server**:
  ```bash
  npm run dev
  ```
- **Build production bundle**:
  ```bash
  npm run build
  ```

---

## Safety Controls & GDPR Compliance

- **No PII in Relational Database**: Tested via database-level SQLAlchemy column regression tests, asserting that names, roll numbers, emails, and DOBs never touch the database.
- **Client-Side Encryption**: Student names, roll numbers, and dates of birth are encrypted using AES-256-GCM *client-side* before upload to IPFS. The encryption key never leaves the client's wallet.
- **Right to be Forgotten**: Satisfied by deleting the encrypted IPFS blob and destroying the local client AES key. The immutable on-chain hash remains permanently irreversible.
