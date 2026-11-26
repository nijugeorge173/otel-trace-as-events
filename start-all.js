const { spawn } = require('child_process');
for (const s of ['inventory', 'orders', 'gateway']) {
  const p = spawn('node', [`${s}/index.js`], { stdio: 'inherit' });
  p.on('exit', (c) => console.log(`${s} exited ${c}`));
  process.on('exit', () => p.kill());
}
