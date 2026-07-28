import datetime
from sqlalchemy import Column, Integer, String, Boolean, DateTime, JSON, Text, Float
from sqlalchemy.orm import declarative_base

Base = declarative_base()

class Institution(Base):
    __tablename__ = "institutions"

    id = Column(Integer, primary_key=True, index=True)
    address = Column(String(42), unique=True, nullable=False, index=True) # lowercase EVM address
    name = Column(String(255), nullable=False)
    status = Column(String(50), default="pending") # pending, approved, revoked
    multisig_approvals = Column(JSON, default=list) # List of admin addresses who voted yes

# ==============================================================================
# Simplified Hash & Signature Schema:
# The database now stores cleartext student details, computed hashes, 
# and associated university signatures to support instant verification.
# ==============================================================================
class Credential(Base):
    __tablename__ = "credentials"

    id = Column(Integer, primary_key=True, index=True)
    commitment = Column(String(66), unique=True, nullable=False, index=True) # 0x + 64 hex characters
    signature = Column(Text, nullable=False) # Hex string of university signature
    type = Column(String(50), default="Degree", nullable=False) # Degree, Internship, Certification, Skill
    student_name = Column(String(255), nullable=False)
    enrollment_number = Column(String(100), nullable=False, index=True)
    university_name = Column(String(255), nullable=False)
    degree = Column(String(100), nullable=False)
    major = Column(String(100), nullable=False)
    cgpa = Column(Float, nullable=False)
    passing_year = Column(Integer, nullable=False)
    issuer_address = Column(String(42), nullable=False, index=True) # university EVM address
    revoked = Column(Boolean, default=False, nullable=False)
    revocation_reason = Column(String(255), nullable=True)

class ConsentRequest(Base):
    __tablename__ = "consent_requests"

    id = Column(Integer, primary_key=True, index=True)
    student_address = Column(String(42), nullable=False, index=True)
    recruiter_name = Column(String(255), nullable=False)
    recruiter_address = Column(String(42), nullable=False)
    requested_at = Column(DateTime, default=datetime.datetime.utcnow)
    expires_at = Column(DateTime, nullable=False)
    status = Column(String(50), default="Pending") # Pending, Approved, Rejected

class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    student_address = Column(String(42), nullable=False, index=True)
    message = Column(Text, nullable=False)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)
    read = Column(Boolean, default=False, nullable=False)

class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)
    verifier_name = Column(String(255), nullable=False)
    student_name = Column(String(255), nullable=False)
    commitment = Column(String(66), nullable=False, index=True)
    result = Column(String(50), nullable=False) # Verified, Mismatch, Revoked, Not Verified

class NonceSession(Base):
    __tablename__ = "nonce_sessions"

    id = Column(Integer, primary_key=True, index=True)
    address = Column(String(42), nullable=False, index=True) # lowercase EVM address
    nonce = Column(String(100), nullable=False, unique=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    expires_at = Column(DateTime, nullable=False)

class StudentProfile(Base):
    __tablename__ = "student_profiles"

    id = Column(Integer, primary_key=True, index=True)
    address = Column(String(42), unique=True, nullable=False, index=True) # lowercase EVM address
    visibility = Column(String(50), default="Public") # Public, Private
    blocked_companies = Column(JSON, default=list) # List of blocked company names


class DownloadLog(Base):
    __tablename__ = "download_logs"

    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)
    commitment = Column(String(66), nullable=False, index=True)
    downloader_name = Column(String(255), nullable=False)
    downloader_address = Column(String(42), nullable=True)
    ip_address = Column(String(45), nullable=False)
    user_agent = Column(Text, nullable=True)
    watermark_text = Column(Text, nullable=False)
    metadata_signature = Column(Text, nullable=False)

