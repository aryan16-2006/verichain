const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const colors = {
  reset: '\x1b[0m',
  hardhat: '\x1b[36m', // Cyan
  deploy: '\x1b[35m',  // Magenta
  backend: '\x1b[32m', // Green
  frontend: '\x1b[34m', // Blue
  system: '\x1b[33m'   // Yellow
};

const processes = [];
let isCleaningUp = false;

function log(service, text, color) {
  const lines = text.toString().split('\n');
  lines.forEach(line => {
    if (line.trim() !== '') {
      console.log(`${color}[${service}]${colors.reset} ${line}`);
    }
  });
}

function runService(name, command, args, cwd, color) {
  log('System', `Starting ${name} with command: ${command} ${args.join(' ')}`, colors.system);
  
  const child = spawn(command, args, {
    cwd: cwd,
    shell: true,
    env: { ...process.env, FORCE_COLOR: 'true' }
  });

  processes.push({ name, process: child });

  child.stdout.on('data', data => log(name, data, color));
  child.stderr.on('data', data => log(name, data, color));

  child.on('close', code => {
    if (!isCleaningUp) {
      log('System', `${name} process exited with code ${code}`, colors.system);
    }
  });

  return child;
}

function cleanup() {
  if (isCleaningUp) return;
  isCleaningUp = true;
  log('System', 'Shutting down all services...', colors.system);
  processes.forEach(p => {
    if (p.process && !p.process.killed) {
      log('System', `Terminating ${p.name} (PID ${p.process.pid})...`, colors.system);
      if (process.platform === 'win32') {
        // Use taskkill to kill the process tree on Windows
        try {
          spawn('taskkill', ['/pid', p.process.pid, '/f', '/t'], { shell: true });
        } catch (e) {
          p.process.kill();
        }
      } else {
        p.process.kill('SIGTERM');
      }
    }
  });
}

// Register cleanup events
process.on('SIGINT', () => {
  cleanup();
  setTimeout(() => process.exit(0), 1000);
});

process.on('SIGTERM', () => {
  cleanup();
  setTimeout(() => process.exit(0), 1000);
});

process.on('exit', () => {
  cleanup();
});

async function main() {
  log('System', 'Starting CertiChain dev orchestrator...', colors.system);

  // 1. Start Hardhat Node
  const hardhatNode = runService(
    'Hardhat',
    'npx',
    ['hardhat', 'node'],
    path.join(__dirname, 'contracts'),
    colors.hardhat
  );

  // 2. Wait for Hardhat Node to start
  log('System', 'Waiting for Hardhat node to boot...', colors.system);
  const deployPromise = new Promise(resolve => {
    const checkOutput = data => {
      const outputStr = data.toString();
      if (outputStr.includes('Started HTTP') || outputStr.includes('127.0.0.1:8545') || outputStr.includes('8545')) {
        hardhatNode.stdout.off('data', checkOutput);
        resolve();
      }
    };
    hardhatNode.stdout.on('data', checkOutput);
    
    // Fallback timer: 4 seconds
    setTimeout(() => {
      hardhatNode.stdout.off('data', checkOutput);
      resolve();
    }, 4000);
  });

  await deployPromise;

  // Run deployment script
  log('System', 'Deploying smart contracts to local network...', colors.system);
  const deploy = spawn('npx', ['hardhat', 'run', 'scripts/deploy.js', '--network', 'localhost'], {
    cwd: path.join(__dirname, 'contracts'),
    shell: true
  });
  
  deploy.stdout.on('data', data => log('Deploy', data, colors.deploy));
  deploy.stderr.on('data', data => log('Deploy', data, colors.deploy));
  
  await new Promise(resolve => {
    deploy.on('close', code => {
      log('System', `Contract deployment completed (code ${code}).`, colors.system);
      resolve();
    });
  });

  // 3. Start Backend
  const backendDir = path.join(__dirname, 'backend');
  let pythonCmd = 'python';
  let uvicornArgs = ['-m', 'uvicorn', 'app.main:app', '--reload', '--port', '8000'];

  if (process.platform === 'win32') {
    const winVenvPy = path.join(backendDir, 'venv', 'Scripts', 'python.exe');
    if (fs.existsSync(winVenvPy)) {
      pythonCmd = winVenvPy;
    }
  } else {
    const unixVenvPy = path.join(backendDir, 'venv', 'bin', 'python');
    if (fs.existsSync(unixVenvPy)) {
      pythonCmd = unixVenvPy;
    }
  }

  runService(
    'Backend',
    pythonCmd,
    uvicornArgs,
    backendDir,
    colors.backend
  );

  // 4. Start Next.js Frontend
  runService(
    'Frontend',
    'npm',
    ['run', 'dev'],
    path.join(__dirname, 'frontend'),
    colors.frontend
  );
}

main().catch(err => {
  console.error('Error starting dev runner:', err);
  cleanup();
});
