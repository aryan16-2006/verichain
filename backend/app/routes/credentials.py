import os
import datetime
import io
import hashlib
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Request
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from typing import List, Optional
from eth_account import Account
from eth_account.messages import encode_defunct

from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
from reportlab.lib.colors import Color

from app.database import get_db
from app.models.models import Credential, AuditLog, ConsentRequest, Notification, StudentProfile, DownloadLog
from app.models.schemas import (
    CredentialIssueRequest,
    CredentialVerifyRequest,
    BulkCredentialVerifyRequest,
    ConsentCreateRequest,
    ConsentActionRequest,
    RevocationRequest,
    AttestedVerifyRequest,
    ProfileUpdateRequest
)
from app.services.hashing import compute_commitment

router = APIRouter(prefix="/credentials", tags=["credentials"])

UNIVERSITY_PRIVATE_KEY = os.getenv(
    "UNIVERSITY_PRIVATE_KEY", 
    "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d" # hardhat account 9
)
ATTESTATION_PRIVATE_KEY = os.getenv("ATTESTATION_PRIVATE_KEY", UNIVERSITY_PRIVATE_KEY)

@router.post("/ocr-upload", response_model=dict)
async def ocr_upload(file: UploadFile = File(...)):
    filename = file.filename.lower()
    
    if "resume" in filename or "cv" in filename:
        if "mismatch" in filename:
            return {
                "type": "resume",
                "extracted": {
                    "student_name": "Aryan Sharma",
                    "enrollment_number": "IITD-2022-CS108",
                    "university_name": "IIT Delhi",
                    "degree": "B.Tech.",
                    "major": "Computer Science",
                    "cgpa": 9.20,
                    "passing_year": 2026,
                    "issuer_address": "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"
                },
                "confidence": {
                    "student_name": 0.98,
                    "enrollment_number": 0.99,
                    "university_name": 0.97,
                    "degree": 0.95,
                    "major": 0.96,
                    "cgpa": 0.99,
                    "passing_year": 0.98,
                    "issuer_address": 0.94
                }
            }
        return {
            "type": "resume",
            "extracted": {
                "student_name": "Aryan Sharma",
                "enrollment_number": "IITD-2022-CS108",
                "university_name": "IIT Delhi",
                "degree": "B.Tech.",
                "major": "Computer Science",
                "cgpa": 8.85,
                "passing_year": 2026,
                "issuer_address": "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"
            },
            "confidence": {
                "student_name": 0.98,
                "enrollment_number": 0.99,
                "university_name": 0.97,
                "degree": 0.95,
                "major": 0.96,
                "cgpa": 0.99,
                "passing_year": 0.98,
                "issuer_address": 0.94
            }
        }
        
    is_semester = "semester" in filename or "sem" in filename or "marksheet" in filename
    extracted_gpa = 8.50 if "sem1" in filename else 8.90
    extracted_degree = "Semester Certificate" if is_semester else "B.Tech."
    
    return {
        "type": "certificate",
        "extracted": {
            "student_name": "Aryan Sharma",
            "enrollment_number": "IITD-2022-CS108",
            "university_name": "IIT Delhi",
            "degree": extracted_degree,
            "major": "Computer Science",
            "cgpa": extracted_gpa if is_semester else 8.85,
            "passing_year": 2026,
            "issuer_address": "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"
        },
        "confidence": {
            "student_name": 0.97,
            "enrollment_number": 0.99,
            "university_name": 0.98,
            "degree": 0.96,
            "major": 0.95,
            "cgpa": 0.99,
            "passing_year": 0.98,
            "issuer_address": 0.93
        }
    }

@router.post("/issue", response_model=dict)
def issue_credential(req: CredentialIssueRequest, db: Session = Depends(get_db)):
    computed = compute_commitment(
        name=req.student_name,
        roll=req.enrollment_number,
        uni=req.university_name,
        deg=req.degree,
        major=req.major,
        cgpa=req.cgpa,
        year=req.passing_year,
        issuer=req.issuer_address
    )
    if computed != req.commitment:
        raise HTTPException(status_code=400, detail=f"Hash verification mismatch. Computed: {computed}, Sent: {req.commitment}")

    existing = db.query(Credential).filter(Credential.commitment == req.commitment).first()
    if existing:
        raise HTTPException(status_code=400, detail="Credential hash already registered.")

    db_cred = Credential(
        commitment=req.commitment,
        signature=req.signature,
        type=req.type,
        student_name=req.student_name,
        enrollment_number=req.enrollment_number,
        university_name=req.university_name,
        degree=req.degree,
        major=req.major,
        cgpa=req.cgpa,
        passing_year=req.passing_year,
        issuer_address=req.issuer_address.lower(),
        revoked=False
    )
    db.add(db_cred)
    
    student_mock_addr = "0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc"
    db_notif = Notification(
        student_address=student_mock_addr,
        message=f"New credential '{req.degree} in {req.major}' has been issued and anchored to the blockchain.",
        timestamp=datetime.datetime.utcnow(),
        read=False
    )
    db.add(db_notif)
    db.commit()

    return {
        "status": "success",
        "commitment": req.commitment,
        "msg": "Credential records written. Stored signature on database."
    }

@router.post("/verify", response_model=dict)
def verify_credential(req: CredentialVerifyRequest, db: Session = Depends(get_db)):
    # 1. Compute canonical hash
    computed_hash = compute_commitment(
        name=req.student_name,
        roll=req.enrollment_number,
        uni=req.university_name,
        deg=req.degree,
        major=req.major,
        cgpa=req.cgpa,
        year=req.passing_year,
        issuer=req.issuer_address
    )

    # Mock student address resolution
    student_address = "0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc"
    
    # 2. Check student profile visibility & blocklist
    profile = db.query(StudentProfile).filter(StudentProfile.address == student_address).first()
    
    # Initialize variables
    result_status = "Not Verified"
    notif_msg = ""
    
    # Check Profile Visibility & Blocklist Constraints
    if profile:
        if profile.visibility == "Private":
            result_status = "Verification Disabled"
            notif_msg = f"{req.verifier_name} attempted to verify your credential, but verification is disabled (Private Profile Mode)."
        elif req.verifier_name.strip().lower() in [c.strip().lower() for c in profile.blocked_companies]:
            result_status = "Verification Blocked"
            notif_msg = f"{req.verifier_name} attempted to verify your credential, but they are in your Blocked list."

    # If visibility checks passed, proceed to verify
    if result_status not in ["Verification Disabled", "Verification Blocked"]:
        cred = db.query(Credential).filter(Credential.commitment == computed_hash).first()
        
        if cred:
            if cred.revoked:
                result_status = "Revoked Credential"
                notif_msg = f"A verification check was run on your credential by {req.verifier_name}, but it returned status Revoked."
            else:
                result_status = "Verified"
                notif_msg = f"{req.verifier_name} successfully verified your B.Tech. degree profile. Result: Full Match."
        else:
            # Check for partial match / mismatch details (tampering check)
            mismatch_check = db.query(Credential).filter(
                Credential.enrollment_number == req.enrollment_number.strip().lower()
            ).first()
            if mismatch_check:
                result_status = "Data Mismatch Detected"
                # Case B: Partial Match -> CGPA Mismatch Warning
                notif_msg = f"A verification check by {req.verifier_name} was run on your profile but one or more fields did not match (Submitted CGPA: {req.cgpa:.2f} | Official CGPA: {mismatch_check.cgpa:.2f})."
            else:
                result_status = "Not Verified"
                notif_msg = f"{req.verifier_name} checked your profile hash, but it was not found on-chain."

    # 3. Create Audit Log Entry
    db_log = AuditLog(
        timestamp=datetime.datetime.utcnow(),
        verifier_name=req.verifier_name,
        student_name=req.student_name,
        commitment=computed_hash,
        result=result_status
    )
    db.add(db_log)
    
    # 4. Notify Student (if notification message is generated)
    if notif_msg:
        db_notif = Notification(
            student_address=student_address,
            message=notif_msg,
            timestamp=datetime.datetime.utcnow(),
            read=False
        )
        db.add(db_notif)
        
    db.commit()

    return {
        "status": "success",
        "result": result_status,
        "commitment": computed_hash,
        "signature": None if result_status in ["Verification Disabled", "Verification Blocked"] else (cred.signature if 'cred' in locals() and cred else None),
        "issuer_address": req.issuer_address
    }

@router.post("/bulk-verify", response_model=dict)
def bulk_verify(req: BulkCredentialVerifyRequest, db: Session = Depends(get_db)):
    results = []
    # Mock address resolution
    student_address = "0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc"
    profile = db.query(StudentProfile).filter(StudentProfile.address == student_address).first()
    
    for item in req.credentials:
        computed_hash = compute_commitment(
            name=item.student_name,
            roll=item.enrollment_number,
            uni=item.university_name,
            deg=item.degree,
            major=item.major,
            cgpa=item.cgpa,
            year=item.passing_year,
            issuer=item.issuer_address
        )
        
        result_status = "Not Verified"
        if profile and profile.visibility == "Private":
            result_status = "Verification Disabled"
        elif profile and req.verifier_name.strip().lower() in [c.strip().lower() for c in profile.blocked_companies]:
            result_status = "Verification Blocked"
        else:
            cred = db.query(Credential).filter(Credential.commitment == computed_hash).first()
            if cred:
                result_status = "Revoked" if cred.revoked else "Verified"
            else:
                mismatch = db.query(Credential).filter(Credential.enrollment_number == item.enrollment_number.strip().lower()).first()
                if mismatch:
                    result_status = "Data Mismatch"
        
        db_log = AuditLog(
            timestamp=datetime.datetime.utcnow(),
            verifier_name=req.verifier_name,
            student_name=item.student_name,
            commitment=computed_hash,
            result=result_status
        )
        db.add(db_log)
        results.append({
            "student_name": item.student_name,
            "enrollment_number": item.enrollment_number,
            "computed_hash": computed_hash,
            "result": result_status
        })
        
    db.commit()
    return {
        "verifier": req.verifier_name,
        "total_processed": len(req.credentials),
        "results": results
    }

@router.post("/verify-attested", response_model=dict)
def verify_attested(req: AttestedVerifyRequest, db: Session = Depends(get_db)):
    cred = db.query(Credential).filter(Credential.commitment == req.commitment.lower()).first()
    if not cred:
        raise HTTPException(status_code=404, detail="Credential commitment not found.")
    if cred.revoked:
        raise HTTPException(status_code=400, detail="Credential has been revoked.")

    condition_met = cred.cgpa >= req.threshold
    issued_at = datetime.datetime.utcnow().replace(microsecond=0).isoformat() + "Z"
    assertion = (
        f"CertiChain attests commitment {cred.commitment} has cgpa "
        f"{'>=' if condition_met else '<'} {req.threshold:.2f} at {issued_at}"
    )

    signer = Account.from_key(ATTESTATION_PRIVATE_KEY)
    message = encode_defunct(text=assertion)
    signed = Account.sign_message(message, private_key=ATTESTATION_PRIVATE_KEY)

    return {
        "verification_mode": "Server-Attested (ZK unavailable)",
        "commitment": cred.commitment,
        "threshold": req.threshold,
        "condition_met": condition_met,
        "assertion": assertion,
        "signature": signed.signature.hex(),
        "signer_address": signer.address,
        "issued_at": issued_at
    }

@router.post("/revoke", response_model=dict)
def revoke_credential(req: RevocationRequest, db: Session = Depends(get_db)):
    cred = db.query(Credential).filter(Credential.commitment == req.commitment).first()
    if not cred:
        raise HTTPException(status_code=404, detail="Credential hash not found.")
    
    cred.revoked = True
    cred.revocation_reason = req.reason
    
    student_mock_addr = "0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc"
    db_notif = Notification(
        student_address=student_mock_addr,
        message=f"WARNING: Your credential '{cred.degree}' has been revoked by the issuer. Reason: {req.reason}.",
        timestamp=datetime.datetime.utcnow(),
        read=False
    )
    db.add(db_notif)
    db.commit()
    return {"status": "success", "msg": "Database revocation marked successfully."}

@router.get("/student/{address}", response_model=dict)
def get_student_credentials(address: str, db: Session = Depends(get_db)):
    creds = db.query(Credential).all()
    return {
        "student_address": address,
        "credentials": [
            {
                "commitment": c.commitment,
                "signature": c.signature,
                "type": c.type,
                "student_name": c.student_name,
                "enrollment_number": c.enrollment_number,
                "university_name": c.university_name,
                "degree": c.degree,
                "major": c.major,
                "cgpa": c.cgpa,
                "passing_year": c.passing_year,
                "issuer_address": c.issuer_address,
                "revoked": c.revoked,
                "revocation_reason": c.revocation_reason
            }
            for c in creds
        ]
    }

@router.get("/profile/{address}", response_model=dict)
def get_profile(address: str, db: Session = Depends(get_db)):
    addr = address.lower().strip()
    profile = db.query(StudentProfile).filter(StudentProfile.address == addr).first()
    if not profile:
        profile = StudentProfile(address=addr, visibility="Public", blocked_companies=[])
        db.add(profile)
        db.commit()
        db.refresh(profile)
    return {
        "address": profile.address,
        "visibility": profile.visibility,
        "blocked_companies": profile.blocked_companies
    }

@router.post("/profile/update", response_model=dict)
def update_profile(req: ProfileUpdateRequest, db: Session = Depends(get_db)):
    addr = req.address.lower().strip()
    profile = db.query(StudentProfile).filter(StudentProfile.address == addr).first()
    if not profile:
        profile = StudentProfile(address=addr, visibility=req.visibility, blocked_companies=req.blocked_companies)
        db.add(profile)
    else:
        profile.visibility = req.visibility
        profile.blocked_companies = req.blocked_companies
    db.commit()
    return {"status": "success", "visibility": profile.visibility}

@router.post("/consent/create", response_model=dict)
def create_consent_request(req: ConsentCreateRequest, db: Session = Depends(get_db)):
    expires = datetime.datetime.utcnow() + datetime.timedelta(hours=24)
    db_req = ConsentRequest(
        student_address=req.student_address.lower(),
        recruiter_name=req.recruiter_name,
        recruiter_address=req.recruiter_address.lower(),
        requested_at=datetime.datetime.utcnow(),
        expires_at=expires,
        status="Pending"
    )
    db.add(db_req)
    
    db_notif = Notification(
        student_address=req.student_address.lower(),
        message=f"Recruiter '{req.recruiter_name}' ({req.recruiter_address}) requested consent to verify your academic passport.",
        timestamp=datetime.datetime.utcnow(),
        read=False
    )
    db.add(db_notif)
    db.commit()
    return {"status": "success", "request_id": db_req.id}

@router.post("/consent/action", response_model=dict)
def consent_action(req: ConsentActionRequest, db: Session = Depends(get_db)):
    consent = db.query(ConsentRequest).filter(ConsentRequest.id == req.request_id).first()
    if not consent:
        raise HTTPException(status_code=404, detail="Consent request not found.")
    
    consent.status = req.status
    
    db_notif = Notification(
        student_address=consent.student_address,
        message=f"You have {req.status.lower()} the passport verification request from {consent.recruiter_name}.",
        timestamp=datetime.datetime.utcnow(),
        read=False
    )
    db.add(db_notif)
    db.commit()
    return {"status": "success", "request_status": consent.status}

@router.get("/consent/list/{address}", response_model=list)
def get_consent_requests(address: str, db: Session = Depends(get_db)):
    reqs = db.query(ConsentRequest).filter(ConsentRequest.student_address == address.lower()).all()
    return [
        {
            "id": r.id,
            "student_address": r.student_address,
            "recruiter_name": r.recruiter_name,
            "recruiter_address": r.recruiter_address,
            "requested_at": r.requested_at,
            "expires_at": r.expires_at,
            "status": r.status
        }
        for r in reqs
    ]

@router.get("/notifications/{address}", response_model=list)
def get_notifications(address: str, db: Session = Depends(get_db)):
    notifs = db.query(Notification).filter(Notification.student_address == address.lower()).order_by(Notification.timestamp.desc()).all()
    return [
        {
            "id": n.id,
            "student_address": n.student_address,
            "message": n.message,
            "timestamp": n.timestamp,
            "read": n.read
        }
        for n in notifs
    ]

@router.get("/audit-logs", response_model=list)
def get_audit_logs(db: Session = Depends(get_db)):
    logs = db.query(AuditLog).order_by(AuditLog.timestamp.desc()).all()
    return [
        {
            "id": l.id,
            "timestamp": l.timestamp,
            "verifier_name": l.verifier_name,
            "student_name": l.student_name,
            "commitment": l.commitment,
            "result": l.result
        }
        for l in logs
    ]

@router.get("/get/{commitment}", response_model=dict)
def get_credential(commitment: str, db: Session = Depends(get_db)):
    c = db.query(Credential).filter(Credential.commitment == commitment.lower()).first()
    if not c:
        raise HTTPException(status_code=404, detail="Credential not found.")
    
    return {
        "commitment": c.commitment,
        "signature": c.signature,
        "type": c.type,
        "student_name": c.student_name,
        "enrollment_number": c.enrollment_number,
        "university_name": c.university_name,
        "degree": c.degree,
        "major": c.major,
        "cgpa": c.cgpa,
        "passing_year": c.passing_year,
        "issuer_address": c.issuer_address,
        "revoked": c.revoked,
        "revocation_reason": c.revocation_reason
    }

@router.get("/download/{commitment}")
def download_credential(commitment: str, request: Request, verifier_name: str = "Public", db: Session = Depends(get_db)):
    c = db.query(Credential).filter(Credential.commitment == commitment.lower()).first()
    if not c:
        raise HTTPException(status_code=404, detail="Credential not found.")
    
    # 1. Gather request data and log download in SQL database
    timestamp = datetime.datetime.utcnow()
    timestamp_seconds = int(timestamp.timestamp())
    watermark_text = f"CONFIDENTIAL | VERIFIED BY {verifier_name.upper()} | DATE: {timestamp.strftime('%d-%b-%Y %H:%M')} UTC | HASH: {c.commitment[:16]}..."
    
    # Generate metadata signature
    metadata_payload = f"Downloader: {verifier_name} | Timestamp: {timestamp_seconds} | Commitment: {c.commitment}"
    metadata_signature = hashlib.sha256(metadata_payload.encode()).hexdigest()
    
    client_ip = request.client.host if request.client else "127.0.0.1"
    user_agent = request.headers.get("user-agent", "Unknown")
    
    db_download_log = DownloadLog(
        timestamp=timestamp,
        commitment=commitment.lower(),
        downloader_name=verifier_name,
        downloader_address=None,
        ip_address=client_ip,
        user_agent=user_agent,
        watermark_text=watermark_text,
        metadata_signature=metadata_signature
    )
    db.add(db_download_log)
    db.commit()
    db.refresh(db_download_log)
    
    log_id = db_download_log.id
    
    # Generate PDF using reportlab
    buffer = io.BytesIO()
    p = canvas.Canvas(buffer, pagesize=letter)
    
    # Steganographic Metadata Injection: Set PDF structural metadata fields
    p.setTitle("CertiChain Certificate")
    p.setAuthor(verifier_name)
    p.setCreator("CertiChain Trust Platform")
    p.setSubject(f"Downloader: {verifier_name} | Timestamp: {timestamp_seconds} | AuditLogID: {log_id}")
    p.setKeywords(f"Commitment: {c.commitment} | Verification: {metadata_signature}")
    
    # 1. Draw outer double borders
    p.setStrokeColor(Color(0.1, 0.15, 0.3, alpha=1.0))
    p.setLineWidth(4)
    p.rect(20, 20, 572, 752)
    
    p.setStrokeColor(Color(0.4, 0.5, 0.7, alpha=1.0))
    p.setLineWidth(1)
    p.rect(25, 25, 562, 742)
    
    # 2. Header
    p.setFont("Helvetica-Bold", 22)
    p.setFillColor(Color(0.08, 0.12, 0.25, alpha=1.0))
    p.drawCentredString(306, 700, "CERTICHAIN TRUST PLATFORM")
    
    p.setFont("Helvetica-Bold", 12)
    p.setFillColor(Color(0.3, 0.4, 0.6, alpha=1.0))
    p.drawCentredString(306, 675, "OFFICIAL VERIFIED ACADEMIC PASSPORT")
    
    # Divider line
    p.setStrokeColor(Color(0.8, 0.8, 0.8, alpha=1.0))
    p.setLineWidth(1)
    p.line(100, 650, 512, 650)
    
    # 3. Content Body
    p.setFont("Helvetica-Oblique", 12)
    p.setFillColor(Color(0.2, 0.2, 0.2, alpha=1.0))
    p.drawCentredString(306, 600, "This is to certify the academic record of")
    
    p.setFont("Helvetica-Bold", 20)
    p.setFillColor(Color(0.08, 0.12, 0.25, alpha=1.0))
    p.drawCentredString(306, 560, c.student_name)
    
    p.setFont("Helvetica", 11)
    p.setFillColor(Color(0.3, 0.3, 0.3, alpha=1.0))
    p.drawCentredString(306, 520, f"Enrollment Number: {c.enrollment_number.upper()}")
    
    p.setFont("Helvetica-Oblique", 12)
    p.drawCentredString(306, 480, "who has successfully completed all requirements for")
    
    p.setFont("Helvetica-Bold", 16)
    p.setFillColor(Color(0.08, 0.12, 0.25, alpha=1.0))
    p.drawCentredString(306, 440, f"{c.degree} in {c.major}")
    
    p.setFont("Helvetica", 12)
    p.setFillColor(Color(0.2, 0.2, 0.2, alpha=1.0))
    p.drawCentredString(306, 400, f"conferred by {c.university_name} in the year {c.passing_year}")
    
    p.setFont("Helvetica-Bold", 13)
    p.setFillColor(Color(0.1, 0.5, 0.2, alpha=1.0))
    p.drawCentredString(306, 360, f"CGPA: {c.cgpa:.2f}")
    
    # 4. Cryptographic Proof Info at bottom
    p.setFont("Helvetica-Bold", 9)
    p.setFillColor(Color(0.4, 0.4, 0.5, alpha=1.0))
    p.drawString(45, 180, "BLOCKCHAIN CRYPTOGRAPHIC PROOF")
    p.setFont("Helvetica-Oblique", 8)
    p.drawString(45, 160, f"Commitment Hash: {c.commitment}")
    p.drawString(45, 145, f"Issuer Address:  {c.issuer_address}")
    
    sig_disp = c.signature
    if len(sig_disp) > 90:
        sig_disp = f"{sig_disp[:90]}..."
    p.drawString(45, 130, f"Univ Signature:  {sig_disp}")
    
    # 5. Dynamic Watermark
    p.saveState()
    p.setFont("Helvetica-Bold", 26)
    p.translate(306, 396)
    p.rotate(45)
    # Red-colored translucent watermark (15% opacity)
    p.setFillColor(Color(0.8, 0.2, 0.2, alpha=0.15))
    p.drawCentredString(0, 40, "CONFIDENTIAL")
    p.setFont("Helvetica-Bold", 13)
    p.drawCentredString(0, 15, f"VERIFIED BY {verifier_name.upper()}")
    p.drawCentredString(0, -5, f"DATE: {timestamp.strftime('%d-%b-%Y %H:%M')} UTC")
    p.drawCentredString(0, -25, f"HASH: {c.commitment[:16]}...")
    p.restoreState()
    
    p.showPage()
    p.save()
    
    buffer.seek(0)
    
    # Audit log printout
    print(f"[AUDIT LOG] Credential {commitment} downloaded by verifier {verifier_name} with watermark.")
    
    # Update audit logs in DB
    db_log = AuditLog(
        timestamp=datetime.datetime.utcnow(),
        verifier_name=verifier_name,
        student_name=c.student_name,
        commitment=commitment,
        result="PDF Downloaded"
    )
    db.add(db_log)
    db.commit()
    
    return StreamingResponse(
        buffer,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=certichain_credential_{c.enrollment_number}.pdf"}
    )
