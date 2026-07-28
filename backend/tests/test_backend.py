import pytest
from sqlalchemy import inspect
from app.models.models import Credential, AuditLog, ConsentRequest, Notification
from app.services.hashing import compute_commitment

def test_credential_schema_simplification():
    """
    Verifies that the Credential SQLAlchemy model includes the cleartext columns
    and signature field for our simplified signature architecture.
    """
    mapper = inspect(Credential)
    columns_in_model = {col.key for col in mapper.attrs}
    
    assert "student_name" in columns_in_model
    assert "enrollment_number" in columns_in_model
    assert "cgpa" in columns_in_model
    assert "signature" in columns_in_model
    assert "commitment" in columns_in_model

def test_commitment_canonical_determinism():
    """
    Tests that the canonical hashing format resolves deterministically.
    """
    name = "Aryan Sharma"
    roll = "IITD-2022-CS108"
    uni = "IIT Delhi"
    deg = "B.Tech."
    major = "Computer Science"
    cgpa = 8.85
    year = 2026
    issuer = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"

    commitment1 = compute_commitment(name, roll, uni, deg, major, cgpa, year, issuer)
    commitment2 = compute_commitment(name, roll, uni, deg, major, cgpa, year, issuer)

    assert commitment1.startswith("0x")
    assert len(commitment1) == 66
    assert commitment1 == commitment2

    # Verify case insensitivity standardizing
    commitment3 = compute_commitment("  ARYAN SHARMA  ", roll, uni, deg, major, cgpa, year, issuer)
    assert commitment1 == commitment3

def test_watermark_download():
    from fastapi.testclient import TestClient
    from app.main import app
    from app.database import SessionLocal, init_db
    from app.models.models import Credential, DownloadLog, AuditLog

    # Initialize DB tables
    init_db()

    client = TestClient(app)
    db = SessionLocal()
    
    # Clean any existing credential to prevent hash collision
    commitment = "0xbc144cdddb6a900fa2b585dd299e03d12fa4293bc9900fa2b585dd299e03d12fa"
    db.query(Credential).filter(Credential.commitment == commitment).delete()
    db.query(DownloadLog).filter(DownloadLog.commitment == commitment).delete()
    db.query(AuditLog).filter(AuditLog.commitment == commitment).delete()
    db.commit()

    # Create a mock credential
    mock_cred = Credential(
        commitment=commitment,
        signature="0xmocksignature",
        type="Degree",
        student_name="Aryan Test",
        enrollment_number="IITD-2022-CS108-TEST",
        university_name="IIT Delhi",
        degree="B.Tech.",
        major="Computer Science",
        cgpa=9.15,
        passing_year=2026,
        issuer_address="0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
        revoked=False
    )
    db.add(mock_cred)
    db.commit()

    # Call the download endpoint
    response = client.get(f"/credentials/download/{commitment}?verifier_name=GooglePvtLtd")
    
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert len(response.content) > 0
    
    # Check that it generated download logs
    download_log = db.query(DownloadLog).filter(DownloadLog.commitment == commitment).first()
    assert download_log is not None
    assert download_log.downloader_name == "GooglePvtLtd"
    assert "CONFIDENTIAL" in download_log.watermark_text
    assert "GOOGLEPVTLTD" in download_log.watermark_text
    assert download_log.metadata_signature is not None
    
    # Check that it generated audit logs
    audit_log = db.query(AuditLog).filter(AuditLog.commitment == commitment, AuditLog.result == "PDF Downloaded").first()
    assert audit_log is not None
    assert audit_log.verifier_name == "GooglePvtLtd"

    # Cleanup
    db.delete(mock_cred)
    db.delete(download_log)
    db.delete(audit_log)
    db.commit()
    db.close()

def test_attested_range_verification():
    from fastapi.testclient import TestClient
    from app.main import app
    from app.database import SessionLocal, init_db
    from app.models.models import Credential

    init_db()
    client = TestClient(app)
    db = SessionLocal()

    commitment = "0xbc144cdddb6a900fa2b585dd299e03d12fa4293bc9900fa2b585dd299e03d12f"
    db.query(Credential).filter(Credential.commitment == commitment).delete()
    db.commit()

    # Create mock credential with 8.85 CGPA
    mock_cred = Credential(
        commitment=commitment,
        signature="0xmocksignature",
        type="Degree",
        student_name="Aryan ZK Test",
        enrollment_number="IITD-2022-CS108-ZK",
        university_name="IIT Delhi",
        degree="B.Tech.",
        major="Computer Science",
        cgpa=8.85,
        passing_year=2026,
        issuer_address="0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
        revoked=False
    )
    db.add(mock_cred)
    db.commit()

    # Test condition met: Threshold 8.00 (CGPA is 8.85 >= 8.00)
    res_met = client.post("/credentials/verify-attested", json={
        "commitment": commitment,
        "threshold": 8.00
    })
    assert res_met.status_code == 200
    data_met = res_met.json()
    assert data_met["verification_mode"] == "Server-Attested (ZK unavailable)"
    assert data_met["condition_met"] is True
    assert "cgpa >= 8.00" in data_met["assertion"]
    assert data_met["signature"] is not None

    # Test condition not met: Threshold 9.00 (CGPA is 8.85 < 9.00)
    res_unmet = client.post("/credentials/verify-attested", json={
        "commitment": commitment,
        "threshold": 9.00
    })
    assert res_unmet.status_code == 200
    data_unmet = res_unmet.json()
    assert data_unmet["condition_met"] is False
    assert "cgpa < 9.00" in data_unmet["assertion"]

    # Cleanup
    db.delete(mock_cred)
    db.commit()
    db.close()


