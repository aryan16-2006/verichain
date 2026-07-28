from pydantic import BaseModel, Field
from typing import List, Dict, Any, Optional

class NonceRequest(BaseModel):
    address: str = Field(..., pattern="^0x[a-fA-F0-9]{40}$")

class NonceResponse(BaseModel):
    nonce: str

class SIWEVerifyRequest(BaseModel):
    address: str = Field(..., pattern="^0x[a-fA-F0-9]{40}$")
    message: str
    signature: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str

class CredentialIssueRequest(BaseModel):
    commitment: str = Field(..., pattern="^0x[a-fA-F0-9]{64}$")
    signature: str
    type: str = "Degree" # Degree, Internship, Certification, Skill
    student_name: str
    enrollment_number: str
    university_name: str
    degree: str
    major: str
    cgpa: float
    passing_year: int
    issuer_address: str = Field(..., pattern="^0x[a-fA-F0-9]{40}$")

class CredentialVerifyRequest(BaseModel):
    student_name: str
    enrollment_number: str
    university_name: str
    degree: str
    major: str
    cgpa: float
    passing_year: int
    issuer_address: str = Field(..., pattern="^0x[a-fA-F0-9]{40}$")
    verifier_name: str

class BulkCredentialVerifyRequest(BaseModel):
    verifier_name: str
    credentials: List[CredentialVerifyRequest]

class ConsentCreateRequest(BaseModel):
    student_address: str = Field(..., pattern="^0x[a-fA-F0-9]{40}$")
    recruiter_name: str
    recruiter_address: str = Field(..., pattern="^0x[a-fA-F0-9]{40}$")

class ConsentActionRequest(BaseModel):
    request_id: int
    status: str # Approved, Rejected

class RevocationRequest(BaseModel):
    commitment: str = Field(..., pattern="^0x[a-fA-F0-9]{64}$")
    reason: str

class AttestedVerifyRequest(BaseModel):
    commitment: str = Field(..., pattern="^0x[a-fA-F0-9]{64}$")
    threshold: float

class ProfileUpdateRequest(BaseModel):
    address: str = Field(..., pattern="^0x[a-fA-F0-9]{40}$")
    visibility: str # Public, Private
    blocked_companies: List[str]
