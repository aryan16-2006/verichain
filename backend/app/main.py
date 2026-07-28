from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.database import init_db
from app.routes import auth, credentials, institutions

app = FastAPI(
    title="CertiChain Backend API", 
    description="Decentralized Academic Credential Verification System Backend",
    version="1.0.0"
)

# Enable CORS for frontend integration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # In production, restrict to frontend domain
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
def startup_event():
    # Automatically initialize SQLite database tables for zero-setup local dev
    init_db()

@app.get("/")
def read_root():
    return {
        "app": "CertiChain API", 
        "status": "active", 
        "version": "1.0.0"
    }

app.include_router(auth.router)
app.include_router(credentials.router)
app.include_router(institutions.router)
