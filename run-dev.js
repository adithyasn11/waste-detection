const { spawn } = require('child_process');
const path = require('path');
const os = require('os');

const isWindows = os.platform() === 'win32';
const backendDir = path.join(__dirname, 'backend');
const frontendDir = path.join(__dirname, 'frontend');

// Path to venv python
const pythonExec = isWindows 
  ? path.join(backendDir, 'venv', 'Scripts', 'python.exe')
  : path.join(backendDir, 'venv', 'bin', 'python');

console.log('=========================================================');
console.log('🚀 Starting WasteVision AI Full-Stack Environment...');
console.log('=========================================================');
console.log('-> Press Ctrl+C to stop both servers properly.\n');

// 1. Start Backend
console.log('[Backend] Starting FastAPI...');
const backendProcess = spawn(pythonExec, ['main.py'], {
  cwd: backendDir,
  stdio: 'inherit',
  shell: false
});

// 2. Start Frontend
console.log('[Frontend] Starting Next.js...');
const frontendProcess = spawn('npm', ['run', 'dev'], {
  cwd: frontendDir,
  stdio: 'inherit',
  shell: true
});

// Handle termination
function cleanup() {
  console.log('\n\n🛑 Shutting down servers gracefully...');
  backendProcess.kill();
  frontendProcess.kill();
  process.exit();
}

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);

backendProcess.on('exit', (code) => {
  if (code !== 0 && code !== null) {
    console.error(`[Backend] Process exited with code ${code}`);
    cleanup();
  }
});

frontendProcess.on('exit', (code) => {
  if (code !== 0 && code !== null) {
    console.error(`[Frontend] Process exited with code ${code}`);
    cleanup();
  }
});
