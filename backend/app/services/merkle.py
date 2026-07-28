from typing import List, Tuple
from web3 import Web3

class MerkleTree:
    def __init__(self, leaves_hex: List[str]):
        """
        Initializes the Merkle Tree from a list of leaf commitments (hex strings, 0x prefixed).
        """
        # Convert hex strings to bytes
        self.leaves = [Web3.to_bytes(hexstr=leaf) for leaf in leaves_hex]
        if not self.leaves:
            raise ValueError("Cannot create a Merkle Tree with zero leaves.")
        
        # Build the levels of the tree
        self.levels = [self.leaves]
        self._build_tree()

    def _build_tree(self):
        current_level = self.leaves
        while len(current_level) > 1:
            next_level = []
            for i in range(0, len(current_level), 2):
                if i + 1 < len(current_level):
                    # Sort nodes to match OpenZeppelin's sorting logic
                    left = current_level[i]
                    right = current_level[i+1]
                    parent = Web3.keccak(left + right) if left < right else Web3.keccak(right + left)
                    next_level.append(parent)
                else:
                    # If odd, carry over the last node
                    next_level.append(current_level[i])
            self.levels.append(next_level)
            current_level = next_level

    @property
    def root(self) -> str:
        """Returns the Merkle root as a 0x-prefixed hex string."""
        return Web3.to_hex(self.levels[-1][0])

    def get_proof(self, index: int) -> List[str]:
        """
        Returns the sibling proof path for the leaf at 'index'
        as a list of 0x-prefixed hex strings.
        """
        if index < 0 or index >= len(self.leaves):
            raise IndexError("Leaf index out of bounds.")
        
        proof = []
        idx = index
        for level in self.levels[:-1]:
            # Sibling index
            sibling_idx = idx + 1 if idx % 2 == 0 else idx - 1
            if sibling_idx < len(level):
                proof.append(Web3.to_hex(level[sibling_idx]))
            idx = idx // 2
        return proof

def verify_proof(leaf_hex: str, proof_hex: List[str], root_hex: str) -> bool:
    """
    Python verification function to check Merkle proof correctness,
    mirroring the smart contract check.
    """
    current = Web3.to_bytes(hexstr=leaf_hex)
    root = Web3.to_bytes(hexstr=root_hex)
    
    for element_hex in proof_hex:
        element = Web3.to_bytes(hexstr=element_hex)
        if current < element:
            current = Web3.keccak(current + element)
        else:
            current = Web3.keccak(element + current)
            
    return current == root
