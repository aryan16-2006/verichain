import os
import base64
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

def generate_key() -> str:
    """Generates a new random 256-bit AES key encoded in base64."""
    key = AESGCM.generate_key(bit_length=256)
    return base64.b64encode(key).decode('utf-8')

def encrypt_data(plaintext: str, key_b64: str) -> dict:
    """
    Encrypts plaintext string using AES-256-GCM with a base64 key.
    Returns a dict containing 'ciphertext' (base64) and 'iv' (base64).
    The auth tag is automatically appended to the ciphertext by Python's AESGCM.
    """
    key = base64.b64decode(key_b64.encode('utf-8'))
    aesgcm = AESGCM(key)
    iv = os.urandom(12)
    
    ciphertext = aesgcm.encrypt(iv, plaintext.encode('utf-8'), None)
    
    return {
        "ciphertext": base64.b64encode(ciphertext).decode('utf-8'),
        "iv": base64.b64encode(iv).decode('utf-8')
    }

def decrypt_data(ciphertext_b64: str, iv_b64: str, key_b64: str) -> str:
    """
    Decrypts the base64 ciphertext and IV using the base64 key.
    Returns the original plaintext string.
    """
    key = base64.b64decode(key_b64.encode('utf-8'))
    ciphertext = base64.b64decode(ciphertext_b64.encode('utf-8'))
    iv = base64.b64decode(iv_b64.encode('utf-8'))
    
    aesgcm = AESGCM(key)
    decrypted = aesgcm.decrypt(iv, ciphertext, None)
    return decrypted.decode('utf-8')
