# CertiChain System Architecture

CertiChain uses a hybrid architecture combining off-chain encrypted storage, off-chain SQL search indices, on-chain cryptographic registries, and cryptographically signed range proof assertions (Server-Attested).

---

## Component Diagram

```mermaid
graph TD
    subgraph ClientBrowser["Client Web Browser (Next.js & React)"]
        UI["Unified Portal (UI)"]
        MM["MetaMask Wallet (Ethers.js v6)"]
        OCR["Tesseract.js OCR Service"]
        AES["Client-side AES-256-GCM"]
    end

    subgraph BackendServices["FastAPI Python Backend"]
        API["FastAPI Routing Engine"]
        HashSvc["Hashing & Merkle Services"]
        AttestSvc["ECDSA Attestation Signer"]
    end

    subgraph RelationalDB["PostgreSQL Database"]
        DB[("Credentials Table<br>(No PII)<br>Nonce sessions<br>Institutions cache")]
    end

    subgraph DecentralizedStorage["IPFS Storage"]
        IPFS["web3.storage / Local Mock<br>(Encrypted PII Blobs)"]
    end

    subgraph BlockchainNetwork["Polygon EVM Testnet"]
        IR["IssuerRegistry.sol<br>(2-of-3 Multisig)"]
        CR["CredentialRegistry.sol<br>(Merkle roots)"]
        RR["RevocationRegistry.sol<br>(Additive)"]
    end

    %% Client Interactions
    UI --> MM
    UI --> OCR
    UI --> AES
    UI -->|JSON requests| API
    MM -->|JSON-RPC calls| BlockchainNetwork

    %% Backend Interactions
    API --> HashSvc
    API --> AttestSvc
    API --> DB
    API -->|Fallback Local mock| IPFS

    %% Cryptographic links
    AES -->|Upload encrypted PII| IPFS
    HashSvc -->|Compute commitment| CR
```

---

## Verification Sequence Diagram

This sequence diagram illustrates the zero-knowledge range verification flow in **Server-Attested** fallback mode (where `ZK_MODE = "attested"` is set due to the lack of a local `circom` compiler).

```mermaid
sequenceDiagram
    autonumber
    actor Verifier as Verifier (Web Portal)
    participant Front as Frontend UI
    participant Back as FastAPI Backend
    participant DB as PostgreSQL DB
    participant BC as Smart Contracts (RPC)

    Verifier->>Front: Input commitment hash, threshold, and claimed CGPA
    Front->>Back: POST /credentials/verify-attested (commitment, threshold, cgpa)
    
    activate Back
    Back->>DB: Query credential by commitment
    DB-->>Back: Return credential metadata (degree, year, revoked_bool)
    
    alt Credential does not exist or is marked revoked
        Back-->>Front: Return 404/400 Error (Failed validation)
    else Credential is active
        Back->>Back: Evaluate condition (cgpa >= threshold)
        Back->>Back: Create assertion message and sign with Backend Private Key
        Back-->>Front: Return signed assertion (condition_met, signature, signer_address)
    end
    deactivate Back

    activate Front
    Front->>BC: Call isIssued(commitment) on CredentialRegistry
    BC-->>Front: Return bool (Is commitment registered?)
    
    Front->>BC: Call isRevoked(commitment) on RevocationRegistry
    BC-->>Front: Return (bool, reason) (Is commitment valid?)
    
    Front->>Front: Verify backend signature matches signer_address
    
    alt All checks pass
        Front-->>Verifier: Display SUCCESS (Valid, Unrevoked, Threshold proof verified)
    else Any check fails
        Front-->>Verifier: Display FAILURE (Fraud alert or invalid status)
    end
    deactivate Front
```
