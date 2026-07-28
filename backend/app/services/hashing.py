import hashlib

def hash_sha256(data: bytes) -> str:
    """Returns the SHA-256 hash of raw data as a hex string (without 0x)."""
    return hashlib.sha256(data).hexdigest()

def compute_commitment(name: str, roll: str, uni: str, deg: str, major: str, cgpa: float, year: int, issuer: str) -> str:
    """
    Computes the canonical credential commitment hash:
    hash = SHA256(name|roll|uni|degree|major|cgpa|year|issuer)
    Returns a '0x'-prefixed 32-byte hex string (64 characters).
    """
    name_clean = name.strip().lower()
    roll_clean = roll.strip().lower()
    uni_clean = uni.strip().lower()
    deg_clean = deg.strip().lower()
    major_clean = major.strip().lower()
    cgpa_clean = f"{cgpa:.2f}"
    year_clean = str(year)
    issuer_clean = issuer.strip().lower()

    payload = f"{name_clean}|{roll_clean}|{uni_clean}|{deg_clean}|{major_clean}|{cgpa_clean}|{year_clean}|{issuer_clean}".encode("utf-8")
    hashed = hash_sha256(payload)
    return f"0x{hashed}"
