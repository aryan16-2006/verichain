@echo off
echo ===================================================
echo CertiChain Academic ^& Career Trust Platform Launcher
echo ===================================================

echo [1/4] Starting Hardhat Local Blockchain Node in a new window...
start cmd /k "cd contracts && npx hardhat node"

echo Waiting 6 seconds for blockchain node to boot...
timeout /t 6 /nobreak >nul

echo [2/4] Deploying registries smart contracts to local network...
cd contracts
call npx hardhat run scripts/deploy.js --network localhost
cd ..

echo [3/4] Starting FastAPI Python Backend in a new window...
if exist backend\certichain.db (
    echo Cleaning previous SQLite database file to refresh schemas...
    del /q backend\certichain.db
)
start cmd /k "cd backend && venv\Scripts\activate && uvicorn app.main:app --reload"

echo [4/4] Starting Next.js Frontend Developer server in a new window...
start cmd /k "cd frontend && npm run dev"

echo ===================================================
echo CertiChain is running!
echo  - Blockchain Node: http://127.0.0.1:8545
echo  - Python Backend API: http://127.0.0.1:8000
echo  - Next.js Web Client: http://localhost:3000
echo ===================================================
pause
