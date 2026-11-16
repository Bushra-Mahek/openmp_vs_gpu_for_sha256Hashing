// Local-only API. All executable paths and arguments are fixed/validated; no shell is used.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execFileAsync = promisify(execFile);
const ROOT = __dirname;
const FRONTEND = path.join(ROOT, 'frontend');
const ALLOWED = new Set([10000, 100000, 1000000, 5000000]);
const PORT = Number(process.env.PORT || 8000);
const CPU_EXE = path.join(ROOT, 'benchmark_cpu.exe');
const CUDA_EXE = path.join(ROOT, 'benchmark_cuda.exe');
let activeChild = null;
let activeId = null;

function send(res, code, body) {
  const data = JSON.stringify(body);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(data), 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
  res.end(data);
}
function run(exe, args, options = {}) {
  return execFileAsync(exe, args, { cwd: ROOT, windowsHide: true, timeout: 120000, maxBuffer: 1024 * 1024, ...options });
}
function runTracked(exe, args, id, options = {}) {
  return new Promise((resolve, reject) => {
    activeChild = execFile(exe, args, { cwd: ROOT, windowsHide: true, timeout: 120000, maxBuffer: 1024 * 1024, ...options }, (error, stdout, stderr) => {
      if (activeId === id) activeChild = null;
      if (error) { error.stderr = stderr; reject(error); } else resolve({ stdout, stderr });
    });
  });
}
async function status() {
  let cpu = { available: fs.existsSync(CPU_EXE), sequential: false, openmp: false, reason: 'CPU benchmark executable is missing.' };
  if (cpu.available) {
    try {
      const { stdout } = await run(CPU_EXE, ['--status'], { timeout: 5000 });
      const line = stdout.split(/\r?\n/).find(s => s.startsWith('STATUS_JSON:'));
      cpu = { available: true, ...JSON.parse(line.slice('STATUS_JSON:'.length)), reason: null };
    } catch (e) { cpu = { ...cpu, reason: e.message }; }
  }
  let gpuInfo = null;
  try {
    const { stdout } = await run('nvidia-smi', ['--query-gpu=name,compute_cap,memory.total', '--format=csv,noheader'], { timeout: 5000 });
    gpuInfo = stdout.trim().split(/\r?\n/)[0] || null;
  } catch (_) { }
  let cuda = { available: false, compiled: fs.existsSync(CUDA_EXE), device: gpuInfo, reason: 'CUDA benchmark executable with a working device was not detected.' };
  if (cuda.compiled) {
    try {
      const { stdout } = await run(CUDA_EXE, ['--status'], { timeout: 8000 });
      const line = stdout.split(/\r?\n/).find(s => s.startsWith('STATUS_JSON:'));
      cuda = { available: true, compiled: true, device: JSON.parse(line.slice('STATUS_JSON:'.length)).device, reason: null };
    } catch (e) { cuda.reason = `CUDA executable could not initialize a device: ${e.message}`; }
  }
  return { sequential: cpu.available && cpu.sequential, openmp: cpu.available && cpu.openmp, cuda: cuda.available, cpu, gpu: cuda, hardware: { detectedGpu: gpuInfo, platform: process.platform, arch: process.arch }, checkedAt: new Date().toISOString() };
}
function staticFile(req, res) {
  const urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const relative = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const target = path.resolve(FRONTEND, relative);
  if (!target.startsWith(FRONTEND + path.sep) && target !== path.join(FRONTEND, 'index.html')) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(target, (err, content) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    const ext = path.extname(target).toLowerCase();
    const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
    res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(content);
  });
}
const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' }); return res.end(); }
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'GET' && url.pathname === '/api/status') return send(res, 200, await status());
  if (req.method === 'GET' && url.pathname === '/api/results') {
    const file = path.join(ROOT, 'results', 'live_results.json');
    let liveResults = [];
    try { if (fs.existsSync(file)) liveResults = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return send(res, 500, { error: 'Could not read saved live results.' }); }
    let recordedCpu = [];
    try {
      const csv = fs.readFileSync(path.join(ROOT, 'results', 'cpu_results.csv'), 'utf8').trim().split(/\r?\n/).slice(1);
      recordedCpu = csv.filter(Boolean).map(line => { const c=line.split(','); return { size:Number(c[0]), sequentialMs:Number(c[2]), openmpMs:c[3]==='NA'?null:Number(c[3]), sequentialCps:Number(c[4]), openmpCps:c[5]==='NA'?null:Number(c[5]), correct:c[6]==='PASS', trials:Number(c[7]), source:'previous CPU run' }; });
    } catch (_) { }
    return send(res, 200, { liveResults, recordedCpu });
  }
  if (req.method === 'POST' && url.pathname === '/api/benchmark/cancel') {
    if (!activeChild) return send(res, 409, { error: 'No benchmark is running.' });
    activeChild.kill('SIGTERM'); return send(res, 200, { cancelled: true, id: activeId });
  }
  if (req.method === 'POST' && url.pathname === '/api/benchmark') {
    if (activeChild) return send(res, 409, { error: 'A benchmark is already running.' });
    let body = ''; req.on('data', chunk => { body += chunk; if (body.length > 4096) req.destroy(); });
    req.on('end', async () => {
      let payload; try { payload = JSON.parse(body || '{}'); } catch (_) { return send(res, 400, { error: 'Request body must be valid JSON.' }); }
      const size = Number(payload.size);
      if (!ALLOWED.has(size)) return send(res, 400, { error: 'Select one of the supported workload sizes.' });
      if (!fs.existsSync(CPU_EXE)) return send(res, 503, { error: 'Sequential CPU executable is not available.' });
      const id = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`; activeId = id;
      try {
        const cpuPromise = new Promise((resolve, reject) => {
          activeChild = require('node:child_process').execFile(CPU_EXE, ['--size', String(size), '--trials', '1', '--no-csv'], { cwd: ROOT, windowsHide: true, timeout: 120000, maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
            activeChild = null;
            if (error) { error.stderr = stderr; return reject(error); }
            const line = stdout.split(/\r?\n/).find(s => s.startsWith('RESULT_JSON:'));
            if (!line) return reject(new Error(`Benchmark returned no structured result. ${stderr}`));
            resolve(JSON.parse(line.slice('RESULT_JSON:'.length)));
          });
        });
        const cpu = await cpuPromise;
        if (activeId !== id) return;
        let gpu = { available: false, status: 'unavailable', error: 'Not available in current environment.' };
        const health = await status();
        if (health.cuda) {
          try {
            const { stdout } = await runTracked(CUDA_EXE, ['--size', String(size)], id, { timeout: 120000 });
            const line = stdout.split(/\r?\n/).find(s => s.startsWith('RESULT_JSON:'));
            if (!line) throw new Error('CUDA executable returned no structured result.');
            gpu = { available: true, status: 'measured', ...JSON.parse(line.slice('RESULT_JSON:'.length)) };
          } catch (e) { if (e.killed || activeId !== id) throw e; gpu = { available: false, status: 'error', error: e.message }; }
        }
        const result = { id, size, createdAt: new Date().toISOString(), sequential: { available: true, status: cpu.correct ? 'passed' : 'failed', timeMs: cpu.sequentialMs, throughput: cpu.sequentialCps, correct: cpu.correct }, openmp: cpu.openmpAvailable ? { available: true, status: 'passed', timeMs: cpu.openmpMs, throughput: cpu.openmpCps, speedup: cpu.sequentialMs / cpu.openmpMs, correct: cpu.correct } : { available: false, status: 'unavailable', error: 'Not available in current environment.' }, gpu: gpu.available ? { ...gpu, throughput: size / (gpu.totalMs / 1000), kernelSpeedup: cpu.sequentialMs / gpu.kernelMs, totalSpeedup: cpu.sequentialMs / gpu.totalMs } : gpu };
        const file = path.join(ROOT, 'results', 'live_results.json'); const prior = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
        prior.unshift(result); fs.writeFileSync(file, JSON.stringify(prior.slice(0, 100), null, 2));
        send(res, 200, result);
      } catch (e) {
        activeChild = null; send(res, e.killed ? 504 : 500, { error: e.killed ? 'Benchmark timed out or was stopped.' : `Benchmark failed: ${e.message}`, stderr: e.stderr || '' });
      } finally { if (activeId === id) { activeId = null; activeChild = null; } }
    });
    return;
  }
  if (req.method === 'GET' && (url.pathname === '/' || url.pathname.startsWith('/'))) return staticFile(req, res);
  send(res, 404, { error: 'Not found' });
});
server.listen(PORT, '127.0.0.1', () => console.log(`SHA-256 Lab running at http://127.0.0.1:${PORT}`));
