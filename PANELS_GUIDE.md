# CertiChain - Panels Guide

This guide explains how each panel in the simplified CertiChain user interface works and how they interact with the blockchain and backend.

---

## 1. Verify Portal (`Verify (Verifier)`)
**Role:** For third-party verifiers (e.g., employers, background check agencies) to authenticate credentials instantly without contacting the university.

* **Credential Commitment Hash (SHA256):** Enter the cryptographic hash representing the certificate. You can click **"Use Demo Hash"** to pre-fill a mock credential.
* **Verification Engine Mode:** Shows the active cryptographic engine (currently in **Server-Attested Proof** fallback mode).
* **Required CGPA Threshold:** Input the minimum score requirement (e.g., `8.00`).
* **Claimed CGPA:** Input the student's claimed CGPA to simulate the verification range check.
* **Verification Audit Report:**
  * **On-Chain Registry:** Checks if the certificate's commitment hash exists on-chain.
  * **Revocation Status:** Confirms the certificate hasn't been revoked by the university.
  * **Range Attestation:** Cryptographically verifies if the student's CGPA meets the required threshold without exposing their actual CGPA.

---

## 2. Submit Panel (`Submit (Registrar)`)
**Role:** For approved universities/registrars to issue new credentials and revoke compromised ones.

* **Transcript PDF OCR Auto-Import:**
  * Allows you to upload a mock PDF transcript. The client-side OCR simulation will automatically read and pre-fill the student fields to speed up submission.
* **Single Credential Issuance:**
  * Fill out the student's PII (Name, Roll Number, Date of Birth) and academic stats (CGPA, Degree, Major, Graduation Year).
  * Clicking **"Issue Secure Credential (Submit)"** will encrypt the PII client-side, upload the encrypted payload to IPFS, and publish the commitment hash to the blockchain ledger.
* **Revoke Credential Commitments:**
  * If a certificate needs to be cancelled (due to reprint or fraud), enter the commitment hash and reason to flag it as permanently revoked on-chain.

---

## 3. Student Wallet (`Student Wallet`)
**Role:** For students/alumni to manage their personal credentials and share them securely.

* **Your Academic Certificates:** Displays all certificates issued to the student's connected wallet address.
* **Copy Share ID:** Clicking this copies the cryptographic commitment hash of the certificate to the clipboard. The student can give this hash to any verifier, allowing them to verify academic status without revealing the student's name, date of birth, or exact GPA.

---

## 4. Auditor Console (`Auditor`)
**Role:** For governance and system administration.

* **Propose Registrar University:** Add a university name and their wallet address to propose them as an authorized issuer.
* **Pending Registration Proposals:** Displays proposals awaiting signatures. Since it is a 2-of-3 multisig registry, two administrators must endorse a university proposal before it is authorized to issue valid certificates.
