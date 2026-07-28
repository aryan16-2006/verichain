import os
import json
import hashlib
import requests
from typing import Dict, Any

# Root directory for local mock storage fallback
MOCK_IPFS_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "ipfs_mock")

def store_on_ipfs(data: Dict[str, Any]) -> str:
    """
    Stores encrypted JSON data on IPFS.
    If WEB3_STORAGE_TOKEN is set in env, it uploads to web3.storage via HTTP.
    Otherwise, it stores it in the local ipfs_mock folder and returns a mock CID.
    """
    token = os.getenv("WEB3_STORAGE_TOKEN")
    serialized = json.dumps(data, sort_keys=True)
    
    # Calculate unique hash to use as mock CID (or just for naming)
    content_hash = hashlib.sha256(serialized.encode('utf-8')).hexdigest()
    cid = f"bafybeic{content_hash[:40]}" # Simulate a v1 CID prefix

    if token:
        try:
            # Web3.storage HTTP API v1 Upload
            headers = {
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json"
            }
            # Uploading directly to the api.web3.storage/upload endpoint
            response = requests.post(
                "https://api.web3.storage/upload",
                headers=headers,
                data=serialized,
                timeout=10
            )
            if response.status_code == 200:
                res_data = response.json()
                return f"ipfs://{res_data.get('cid', cid)}"
        except Exception as e:
            # Fall back to local mock in case of failure
            pass
            
    # Local mock implementation
    os.makedirs(MOCK_IPFS_DIR, exist_ok=True)
    file_path = os.path.join(MOCK_IPFS_DIR, f"{cid}.json")
    with open(file_path, "w", encoding="utf-8") as f:
        f.write(serialized)
        
    return f"ipfs://{cid}"

def retrieve_from_ipfs(cid_url: str) -> Dict[str, Any]:
    """
    Retrieves data from IPFS using a CID URL.
    Checks local mock storage first, falls back to web3.storage public gateway.
    """
    cid = cid_url.replace("ipfs://", "")
    
    # Check local mock storage first
    file_path = os.path.join(MOCK_IPFS_DIR, f"{cid}.json")
    if os.path.exists(file_path):
        with open(file_path, "r", encoding="utf-8") as f:
            return json.load(f)
            
    # Try public IPFS gateway if it fails locally
    gateway_url = f"https://{cid}.ipfs.w3s.link"
    try:
        response = requests.get(gateway_url, timeout=10)
        if response.status_code == 200:
            return response.json()
    except Exception:
        pass
        
    raise FileNotFoundError(f"Content for CID {cid_url} could not be retrieved locally or remotely.")
