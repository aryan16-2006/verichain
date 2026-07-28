import secrets
import datetime
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session
from eth_account import Account
from eth_account.messages import encode_defunct
from jose import jwt

from app.database import get_db
from app.models.models import NonceSession
from app.models.schemas import NonceRequest, NonceResponse, SIWEVerifyRequest, TokenResponse

router = APIRouter(prefix="/auth", tags=["auth"])
bearer_scheme = HTTPBearer(auto_error=False)

JWT_SECRET = "certichain-secret-key-that-must-be-replaced-in-production-12345!"
JWT_ALGORITHM = "HS256"
NONCE_EXPIRY_MINUTES = 5

def create_jwt(address: str) -> str:
    expire = datetime.datetime.utcnow() + datetime.timedelta(hours=24)
    payload = {
        "sub": address.lower(),
        "exp": expire
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db)
) -> str:
    """Dependency to verify JWT token and return the lowercase address."""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if not credentials or credentials.scheme.lower() != "bearer":
        raise credentials_exception

    try:
        payload = jwt.decode(credentials.credentials, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        address: str = payload.get("sub")
        if address is None:
            raise credentials_exception
        return address.lower()
    except Exception:
        raise credentials_exception

@router.post("/nonce", response_model=NonceResponse)
def get_nonce(req: NonceRequest, db: Session = Depends(get_db)):
    # Generate random 16-character alphanumeric nonce
    nonce = secrets.token_hex(8)
    address = req.address.lower()

    # Clear prior nonces for this address to avoid clutter
    db.query(NonceSession).filter(NonceSession.address == address).delete()

    db_nonce = NonceSession(
        address=address,
        nonce=nonce,
        expires_at=datetime.datetime.utcnow() + datetime.timedelta(minutes=NONCE_EXPIRY_MINUTES)
    )
    db.add(db_nonce)
    db.commit()

    return {"nonce": nonce}

@router.post("/verify", response_model=TokenResponse)
def verify_siwe(req: SIWEVerifyRequest, db: Session = Depends(get_db)):
    address = req.address.lower()
    
    # 1. Fetch active nonce session
    session = db.query(NonceSession).filter(
        NonceSession.address == address,
        NonceSession.expires_at > datetime.datetime.utcnow()
    ).first()
    
    if not session:
        raise HTTPException(status_code=400, detail="Challenge nonce expired or not found. Request a new nonce.")

    # 2. Verify nonce is present in the SIWE message text
    if session.nonce not in req.message:
        raise HTTPException(status_code=400, detail="Invalid SIWE message: Nonce mismatch.")

    # 3. Recover address from signature
    try:
        message_hash = encode_defunct(text=req.message)
        recovered_address = Account.recover_message(message_hash, signature=req.signature).lower()
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to recover signer address: {str(e)}")

    if recovered_address != address:
        raise HTTPException(status_code=400, detail="Signature verification failed. Signer address mismatch.")

    # 4. Invalidate the nonce session to prevent replay attacks
    db.delete(session)
    db.commit()

    # 5. Issue session JWT
    token = create_jwt(address)
    return {"access_token": token, "token_type": "bearer"}
