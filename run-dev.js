const { spawn, execSync } = require('child_process');
const path = require('path');
const os = require('os');

const isWindows = os.platform() === 'win32';
const backendDir  = path.join(__dirname, 'backend');
const frontendDir = path.join(__dirname, 'frontend');

const pythonExec = isWindows
  ? path.join(backendDir, 'venv', 'Scripts', 'python.exe')
  : path.join(backendDir, 'venv', 'bin', 'python');

// ── Kill any process using a given port (Windows) ─────────────────────────────
function freePort(port) {
  if (!isWindows) return;
  try {
    const out = execSync(`netstat -ano | findstr :${port} | findstr LISTENING`, {
      shell: 'cmd.exe', stdio: ['ignore', 'pipe', 'ignore'],
    }).toString();
    const pids = [...new Set(
      out.trim().split('\n')
         .map(l => l.trim().split(/\s+/).pop())
         .filter(p => p && /^\d+$/.test(p) && p !== '0')
    )];
    pids.forEach(pid => {
      try { execSync(`taskkill /F /T /PID ${pid}`, { stdio: 'ignore' }); } catch (_) {}
    });
    if (pids.length) console.log(`  Freed port ${port} (killed PIDs: ${pids.join(', ')})`);
  } catch (_) { /* nothing was using it */ }
}

// ── Kill a process and its entire tree ───────────────────────────────────────
function killTree(proc, label) {
  if (!proc || proc.killed) return;
  const pid = proc.pid;
  if (!pid) return;
  if (isWindows) {
    try { execSync(`taskkill /F /T /PID ${pid}`, { stdio: 'ignore' }); } catch (_) {}
  } else {
    try { process.kill(-pid, 'SIGKILL'); } catch (_) {
      try { proc.kill('SIGKILL'); } catch (_2) {}
    }
  }
  console.log(`  [${label}] Stopped (pid ${pid})`);
}

// ── Pre-flight: clear stale processes from both ports ────────────────────────
console.log('\n=========================================================');
console.log('  WasteVision AI — Full-Stack Dev Environment');
console.log('=========================================================');
console.log('  Clearing any stale processes...');
freePort(8000);
freePort(3000);
console.log('  Press Ctrl+C to stop ALL processes cleanly.\n');

// ── Start backend ─────────────────────────────────────────────────────────────
console.log('[Backend]  Starting FastAPI on :8000...');
const backendProcess = spawn(pythonExec, ['main.py'], {
  cwd: backendDir,
  stdio: 'inherit',
  shell: false,
});

// ── Start frontend ────────────────────────────────────────────────────────────
console.log('[Frontend] Starting Next.js on :3000...');
const frontendProcess = spawn('npm', ['run', 'dev'], {
  cwd: frontendDir,
  stdio: 'inherit',
  shell: true,
});

// ── Cleanup ───────────────────────────────────────────────────────────────────
let cleaningUp = false;
function cleanup() {
  if (cleaningUp) return;
  cleaningUp = true;
  console.log('\n\nStopping all servers...');
  killTree(backendProcess,  'Backend');
  killTree(frontendProcess, 'Frontend');
  // Final sweep of the ports in case anything survived
  freePort(8000);
  freePort(3000);
  console.log('All stopped. Goodbye.\n');
  process.exit(0);
}

process.on('SIGINT',  cleanup);
process.on('SIGTERM', cleanup);

backendProcess.on('exit', (code) => {
  if (!cleaningUp && code !== 0 && code !== null) {
    console.error(`\n[Backend] Crashed (code ${code}) — stopping all.`);
    cleanup();
  }
});

frontendProcess.on('exit', (code) => {
  if (!cleaningUp && code !== 0 && code !== null) {
    console.error(`\n[Frontend] Crashed (code ${code}) — stopping all.`);
    cleanup();
  }
});
