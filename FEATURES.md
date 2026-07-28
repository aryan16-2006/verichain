# CertiChain Features and Technology Map

CertiChain is a decentralized academic credential verification system. It combines smart contracts, a FastAPI backend, a Next.js portal, wallet-based authentication, off-chain storage, and cryptographic commitments so universities can issue credentials and recruiters/verifiers can validate them.

## Overall Thoughts

The project idea is strong because it separates trust responsibilities well:

- Blockchain is used for public, tamper-resistant proof of issuance and revocation.
- The backend handles workflows that need indexing, search, OCR mocks, consent, audit logs, and PDF generation.
- The frontend gives students, registrars, recruiters, and admins one usable portal.
- Wallet login avoids password storage and fits the blockchain identity model.

The main thing to improve is privacy alignment. The project memory says PII must never be stored in PostgreSQL and commitments must include CID, non-PII metadata, issuer address, and a random nonce. The current backend still stores direct PII fields like `student_name` and `enrollment_number`, and the current hash is built from PII. That is okay for a demo, but should be fixed before calling it production-ready.

## Feature List

### 1. Wallet Login and SIWE-Style Authentication

What it does:

- User connects MetaMask from the frontend.
- Backend creates a short-lived nonce.
- User signs a login message with their wallet.
- Backend verifies the signature and returns a JWT session token.

Used technologies:

- MetaMask wallet
- Ethers.js v6
- FastAPI
- `eth-account`
- `python-jose`
- JWT using HS256

Where it is implemented:

- Frontend wallet connection: `frontend/lib/contracts.ts`
- Frontend login flow: `frontend/app/page.tsx`
- Backend nonce and verification routes: `backend/app/routes/auth.py`
- Nonce database table: `backend/app/models/models.py`

Important details:

- Nonces expire after 5 minutes.
- JWT expires after 24 hours.
- Backend bearer-token parsing supports the frontend `Authorization: Bearer <token>` format.
- Current JWT secret is hardcoded for demo and should move to environment variables.

### 2. University / Registrar Approval

What it does:

- Admins can propose and approve issuer institutions.
- Approved issuers can issue credentials on-chain.

Used technologies:

- Solidity
- Hardhat
- OpenZeppelin AccessControl
- FastAPI institution cache
- JWT-protected backend route dependency

Where it is implemented:

- Smart contract registry: `contracts/contracts/IssuerRegistry.sol`
- Shared access roles: `contracts/contracts/AccessControl.sol`
- Backend institution routes: `backend/app/routes/institutions.py`
- Frontend admin panel: `frontend/app/page.tsx`

Important details:

- The smart contract now enforces the intended 2-of-3 approval flow.
- The proposing admin is counted as the first approval, and a second distinct admin must approve before registration or revocation executes.

### 3. Credential Issuance

What it does:

- Registrar enters or OCR-fills student credential data.
- Frontend computes a SHA-256 credential commitment.
- Registrar signs/anchors the commitment.
- Backend stores the credential record.
- Smart contract can store the commitment and signature.

Used technologies:

- SHA-256 via Web Crypto API on frontend
- Python `hashlib` on backend
- Ethers.js v6
- Solidity smart contracts
- SQLAlchemy database models

Where it is implemented:

- Frontend issuance UI and hash generation: `frontend/app/page.tsx`
- Backend issue endpoint: `backend/app/routes/credentials.py`
- Backend hash service: `backend/app/services/hashing.py`
- Credential model: `backend/app/models/models.py`
- On-chain registry: `contracts/contracts/CredentialRegistry.sol`

Important details:

- Current commitment format: `SHA256(name|roll|university|degree|major|cgpa|year|issuer)`.
- Intended commitment format: `SHA256(CID + non-PII metadata + issuer address + random nonce)`.
- Current implementation stores PII in the database for demo verification. Production should replace this with encrypted off-chain storage plus non-PII indexes only.

### 4. On-Chain Credential Registry

What it does:

- Stores single credential commitments.
- Stores batch Merkle roots.
- Lets verifiers check whether a commitment has been issued.
- Supports Merkle proof verification for batch-issued credentials.

Used technologies:

- Solidity `^0.8.20`
- Hardhat
- OpenZeppelin `MerkleProof`

Where it is implemented:

- Contract: `contracts/contracts/CredentialRegistry.sol`
- Frontend contract wrapper: `frontend/lib/contracts.ts`
- Deployment script: `contracts/scripts/deploy.js`
- Contract tests: `contracts/test/CredentialRegistry.test.js`

Blockchain/network:

- Current local frontend default: Hardhat local network, chain ID `31337`.
- Intended testnet target: Polygon Amoy.
- Environment override: `NEXT_PUBLIC_RPC_URL` and contract address variables in `frontend/lib/contracts.ts`.

### 5. Revocation Registry

What it does:

- Registrar can revoke a credential commitment.
- Revocation is additive: past issuance is not deleted.
- Verifiers can check revoked status and reason.

Used technologies:

- Solidity
- Ethers.js v6
- FastAPI database mirror

Where it is implemented:

- Contract: `contracts/contracts/RevocationRegistry.sol`
- Frontend wrapper: `frontend/lib/contracts.ts`
- Backend revoke endpoint: `backend/app/routes/credentials.py`
- Revocation fields: `backend/app/models/models.py`

Important details:

- On-chain revocation stores `commitment -> revoked bool + reason`.
- Backend also marks credentials as revoked for fast local/demo queries.

### 6. Recruiter / Verifier Portal

What it does:

- Recruiter uploads a resume/certificate.
- OCR/mock parser extracts credential fields.
- Backend recomputes the commitment and checks the database.
- Frontend can also check on-chain issuance and revocation.
- UI shows trust score, verification result, mismatch warnings, and fraud alerts.

Used technologies:

- Next.js App Router
- React state
- TailwindCSS
- Tesseract.js dependency for client-side OCR
- FastAPI OCR mock endpoint
- SQLAlchemy audit logging

Where it is implemented:

- Frontend recruiter portal: `frontend/app/page.tsx`
- API client: `frontend/lib/api.ts`
- OCR/verification endpoints: `backend/app/routes/credentials.py`
- Audit logs model: `backend/app/models/models.py`

Verification results:

- `Verified`
- `Data Mismatch Detected`
- `Revoked Credential`
- `Not Verified`
- `Verification Disabled`
- `Verification Blocked`

### 7. Bulk Verification

What it does:

- Allows multiple credentials/resumes to be verified in one flow.
- Returns per-candidate verification status.
- Records audit logs.

Used technologies:

- FastAPI
- SQLAlchemy
- React frontend simulation

Where it is implemented:

- Backend route: `backend/app/routes/credentials.py`
- Frontend bulk verification UI: `frontend/app/page.tsx`

### 8. Student Wallet / Academic Passport

What it does:

- Student can view issued credentials.
- Student can see notifications.
- Student can manage profile visibility.
- Student can block companies from verification.
- Student can manage consent requests.
- Student can simulate storing semester documents.

Used technologies:

- Next.js
- React
- FastAPI
- SQLAlchemy JSON fields

Where it is implemented:

- Student UI: `frontend/app/page.tsx`
- Student credential endpoint: `backend/app/routes/credentials.py`
- Profile, notification, consent models: `backend/app/models/models.py`

### 9. Consent and Privacy Controls

What it does:

- Recruiters can request consent.
- Students can approve or reject requests.
- Students can set profile visibility to `Public` or `Private`.
- Students can block specific companies.

Used technologies:

- FastAPI
- SQLAlchemy
- React frontend state

Where it is implemented:

- Consent routes: `backend/app/routes/credentials.py`
- Consent UI: `frontend/app/page.tsx`
- Models: `ConsentRequest`, `Notification`, `StudentProfile` in `backend/app/models/models.py`

### 10. Audit Logs and Notifications

What it does:

- Tracks verification attempts.
- Tracks PDF downloads.
- Sends student-facing notifications when credentials are issued, verified, revoked, or requested.

Used technologies:

- SQLAlchemy
- FastAPI
- React dashboard

Where it is implemented:

- Audit/notification endpoints: `backend/app/routes/credentials.py`
- Models: `AuditLog`, `Notification`, `DownloadLog` in `backend/app/models/models.py`
- Admin/audit UI: `frontend/app/page.tsx`

### 11. Watermarked Certificate PDF Download

What it does:

- Generates a verified certificate PDF.
- Adds downloader-specific watermark text.
- Stores PDF metadata and download log.

Used technologies:

- ReportLab
- FastAPI StreamingResponse
- SHA-256 metadata signature

Where it is implemented:

- PDF generation route: `backend/app/routes/credentials.py`
- Download button: `frontend/app/page.tsx`

### 12. OCR / Document Parsing

What it does:

- Allows certificate/resume upload.
- Extracts or mocks fields such as name, enrollment number, university, degree, major, CGPA, year, and issuer address.

Used technologies:

- Tesseract.js in frontend dependencies
- FastAPI upload route
- `python-multipart`

Where it is implemented:

- Upload API: `backend/app/routes/credentials.py`
- Upload UI: `frontend/app/page.tsx`
- Frontend dependency: `frontend/package.json`

### 13. ZK / Server-Attested Proof Mode

What it is intended to do:

- Circom circuit can prove threshold conditions such as CGPA above a threshold.
- Since Circom is unavailable in the current setup, intended fallback is server-attested range proofs signed by the backend.

Used technologies:

- Circom circuit file
- SnarkJS intended
- ECDSA backend signing intended
- FastAPI intended proof endpoint

Where it exists:

- Circuit: `circuits/threshold.circom`
- Architecture docs: `docs/architecture.md`
- Backend route: `backend/app/routes/credentials.py`
- Frontend API client: `frontend/lib/api.ts`

Current status:

- The architecture documents describe `ZK_MODE = "attested"`.
- `/credentials/verify-attested` is implemented as a server-attested fallback route that signs the threshold assertion with an ECDSA backend key.

## Technology Stack by Layer

| Layer | Technology | Used Where |
|---|---|---|
| Blockchain | Local Hardhat network now, Polygon Amoy intended | `contracts/hardhat.config.js`, `frontend/lib/contracts.ts` |
| Smart contracts | Solidity `^0.8.20`, compiled with Hardhat `0.8.24` config | `contracts/contracts/*.sol` |
| Contract libraries | OpenZeppelin Contracts | `CredentialRegistry.sol`, `AccessControl.sol` |
| Contract tooling | Hardhat, Hardhat Toolbox, Mocha/Chai tests | `contracts/package.json`, `contracts/test/` |
| Frontend framework | Next.js 14 App Router | `frontend/app/` |
| Frontend language | TypeScript, React 18 | `frontend/app/page.tsx`, `frontend/lib/` |
| Styling | TailwindCSS | `frontend/tailwind.config.js`, `frontend/app/globals.css` |
| Icons | Lucide React | `frontend/app/page.tsx` |
| Wallet/Web3 | MetaMask, Ethers.js v6 | `frontend/lib/contracts.ts` |
| Backend framework | Python FastAPI | `backend/app/main.py`, `backend/app/routes/` |
| Backend server | Uvicorn | `backend/requirements.txt` |
| Database ORM | SQLAlchemy | `backend/app/database.py`, `backend/app/models/models.py` |
| Migrations | Alembic intended | `backend/requirements.txt` |
| Database | SQLite fallback currently, PostgreSQL intended via `DATABASE_URL` | `backend/app/database.py` |
| Auth | SIWE-style nonce/signature flow plus JWT | `backend/app/routes/auth.py` |
| JWT | `python-jose`, HS256 | `backend/app/routes/auth.py` |
| Signature recovery | `eth-account` | `backend/app/routes/auth.py` |
| Hashing | SHA-256 | `backend/app/services/hashing.py`, `frontend/app/page.tsx` |
| OCR | Tesseract.js intended/client dependency, backend mock upload route | `frontend/package.json`, `backend/app/routes/credentials.py` |
| PDF generation | ReportLab | `backend/app/routes/credentials.py` |
| Decentralized storage | IPFS/web3.storage intended, local mock fallback | `backend/app/services/ipfs.py` |
| Merkle trees | Backend service plus OpenZeppelin proof verification | `backend/app/services/merkle.py`, `CredentialRegistry.sol` |
| ZK proofs | Circom/SnarkJS intended, server-attested fallback intended | `circuits/threshold.circom`, `docs/architecture.md` |

## Main Data Flow

1. Admin approves a university registrar.
2. Registrar connects MetaMask and signs in.
3. Registrar uploads or enters credential details.
4. System computes a credential commitment.
5. Registrar signs and anchors commitment on-chain.
6. Backend stores searchable/demo credential data and signature.
7. Student sees credential in their wallet/passport.
8. Recruiter uploads resume or enters candidate details.
9. System recomputes commitment and checks DB/on-chain status.
10. System checks revocation and student privacy settings.
11. Verification result is shown and logged.
12. Verified certificate can be downloaded as a watermarked PDF.

## Current Gaps to Fix Before Production

| Gap | Why It Matters | Suggested Fix |
|---|---|---|
| PII is stored in DB | Conflicts with project privacy rule | Store encrypted PII off-chain only; keep non-PII metadata and commitments in DB |
| Commitment hashes PII directly | Conflicts with nonce/CID commitment rule | Use `SHA256(CID + non-PII metadata + issuer + random nonce)` |
| No mandatory nonce in credential commitment | Enables linkability/replay-style correlation | Generate per-credential random nonce and store it only in private/off-chain proof package |
| JWT secret is hardcoded | Security risk | Load from env, fail startup if missing in production |
| CORS allows all origins | Security risk | Restrict to deployed frontend origin |
| SQLite fallback is active by default | Good for demo, not final stack | Use PostgreSQL via `DATABASE_URL` in production |
| Frontend `package-lock.json` not refreshed after lint dependency declarations | Local installs may differ until lockfile is regenerated | Run `npm install` in `frontend/` |

## Recommended Next Features

1. Replace PII database columns with encrypted IPFS/local blob storage.
2. Implement nonce-based commitment creation.
3. Add regression tests that fail if PII columns are reintroduced.
4. Add deployment config for Polygon Amoy.
5. Add role-based backend authorization for registrar/admin-only routes.
6. Add production `.env.example` files for frontend, backend, and contracts.
