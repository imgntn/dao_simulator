const { spawn } = require('child_process');
const path = require('path');

const nextBin = path.join(process.cwd(), 'node_modules', 'next', 'dist', 'bin', 'next');
const args = [nextBin, 'build', '--turbopack'];

console.log(`[build] cmd=${process.execPath} ${args.join(' ')}`);
const child = spawn(process.execPath, args, {
  stdio: 'inherit',
  shell: false,
});

child.on('error', (err) => {
  console.error('[build] spawn failed:', err);
  process.exit(1);
});

child.on('close', (code) => {
  process.exit(code ?? 0);
});
