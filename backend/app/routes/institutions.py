from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field
from typing import List, Dict, Any

from app.database import get_db
from app.models.models import Institution
from app.routes.auth import get_current_user

router = APIRouter(prefix="/institutions", tags=["institutions"])

class ProposeInstitutionRequest(BaseModel):
    address: str = Field(..., pattern="^0x[a-fA-F0-9]{40}$")
    name: str

class ApproveInstitutionRequest(BaseModel):
    address: str = Field(..., pattern="^0x[a-fA-F0-9]{40}$")

@router.post("/propose", response_model=dict)
def propose_institution(
    req: ProposeInstitutionRequest, 
    db: Session = Depends(get_db),
    current_user: str = Depends(get_current_user)
):
    addr_lower = req.address.lower()
    existing = db.query(Institution).filter(Institution.address == addr_lower).first()
    if existing:
        raise HTTPException(status_code=400, detail="Institution address already proposed or registered.")

    new_inst = Institution(
        address=addr_lower,
        name=req.name,
        status="pending",
        multisig_approvals=[current_user.lower()]
    )
    db.add(new_inst)
    db.commit()

    return {
        "status": "success",
        "address": addr_lower,
        "msg": "Institution proposal created. Requires 2-of-3 admin approvals on-chain."
    }

@router.post("/approve", response_model=dict)
def approve_institution(
    req: ApproveInstitutionRequest, 
    db: Session = Depends(get_db),
    current_user: str = Depends(get_current_user)
):
    addr_lower = req.address.lower()
    inst = db.query(Institution).filter(Institution.address == addr_lower).first()
    if not inst:
        raise HTTPException(status_code=404, detail="Institution not found.")
    
    if inst.status == "approved":
        raise HTTPException(status_code=400, detail="Institution already approved.")

    approvals = list(inst.multisig_approvals)
    if current_user.lower() in approvals:
        raise HTTPException(status_code=400, detail="Current admin has already approved this institution.")

    approvals.append(current_user.lower())
    inst.multisig_approvals = approvals

    # If we have 2 or more approvals, mark it as approved in DB cache
    if len(approvals) >= 2:
        inst.status = "approved"

    db.commit()

    return {
        "status": "success",
        "address": addr_lower,
        "approvals_count": len(approvals),
        "db_status": inst.status
    }

@router.get("/list", response_model=List[dict])
def list_institutions(db: Session = Depends(get_db)):
    institutions = db.query(Institution).all()
    return [
        {
            "address": inst.address,
            "name": inst.name,
            "status": inst.status,
            "approvals": inst.multisig_approvals
        } for inst in institutions
    ]
