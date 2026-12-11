'use strict';

const { createServer } = require('node:http');
const { execFile, spawn } = require('node:child_process');
const { timingSafeEqual } = require('node:crypto');
const { isIP } = require('node:net');
const { join } = require('node:path');
const readline = require('node:readline');
const { readFileSync } = require('node:fs');
const token = readFileSync(join(__dirname, 'pairing.txt'), 'utf8').trim();
if (!/^[a-f0-9]{64}$/.test(token)) throw new Error('Invalid local media pairing code');

const host = '127.0.0.1';
const port = 47812;
const endpoint = `${host}:${port}`;
const tokenBytes = Buffer.from(token);
const commands = new Set(['play', 'pause', 'previous', 'next', 'seek', 'open']);
const pending = new Map();
let worker = null;
let nextId = 0;
const pingExecutable = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'PING.EXE');
let currentProbe;

function pingDestination(value) {
  if (typeof value !== 'string' || !value || value.length > 253) return null;
  if (isIP(value)) return value;
  const name = value.replace(/\.$/, '').toLowerCase();
  const validLabel = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
  return name.split('.').every(part => validLabel.test(part)) ? name : null;
}

function probeLatency(host) {
  if (currentProbe?.host === host && Date.now() < currentProbe.expiresAt) return currentProbe.result;
  const result = new Promise(resolve => {
    execFile(pingExecutable, ['-n', '1', '-w', '1200', host], {
      windowsHide: true, timeout: 2500, maxBuffer: 8192
    }, (error, stdout) => {
      const reply = stdout?.match(/[=<]\s*(\d+)\s*ms/i);
      resolve({ milliseconds: !error && reply ? Number(reply[1]) : null });
    });
  });
  currentProbe = { host, expiresAt: Date.now() + 3500, result };
  return result;
}

function resetWorker(active) {
  if (worker !== active) return;
  worker = null;
  for (const request of pending.values()) {
    clearTimeout(request.timer);
    request.resolve({ ok: false, unavailable: true });
  }
  pending.clear();
  if (active.exitCode === null) active.kill();
}

function startWorker() {
  const systemPowerShell = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const active = spawn(systemPowerShell, [
    '-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', join(__dirname, 'windows-media.ps1')
  ], { windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'] });
  worker = active;
  active.on('error', () => resetWorker(active));
  active.on('exit', () => resetWorker(active));
  active.stdin.on('error', () => resetWorker(active));
  readline.createInterface({ input: active.stdout }).on('line', line => {
    let result;
    try { result = JSON.parse(line); }
    catch { return; }
    const request = pending.get(result.id);
    if (!request) return;
    pending.delete(result.id);
    clearTimeout(request.timer);
    delete result.id;
    request.resolve(result);
  });
  return active;
}

function windowsMedia(action, request) {
  if (pending.size >= 4) return Promise.resolve({ ok: false, unavailable: true });
  const active = worker || startWorker();
  return new Promise(resolve => {
    const id = ++nextId;
    const timer = setTimeout(() => resetWorker(active), 3200);
    pending.set(id, { timer, resolve });
    active.stdin.write(`${JSON.stringify({ ...request, action, id })}\n`);
  });
}

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body === undefined ? undefined : JSON.stringify(body));
}

function authorized(value) {
  if (typeof value !== 'string') return false;
  const received = Buffer.from(value);
  return received.length === tokenBytes.length && timingSafeEqual(received, tokenBytes);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size <= 4096) chunks.push(chunk);
      else reject(new Error('Request too large'));
    });
    req.on('error', reject);
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch (error) { reject(error); }
    });
  });
}

function validate(body, action) {
  if (!body || typeof body.title !== 'string' || !body.title.trim() || body.title.length > 512 ||
      typeof body.artist !== 'string' || body.artist.length > 512) return false;
  if (action === 'status') return true;
  return commands.has(body.command) && typeof body.source === 'string' && !!body.source && body.source.length <= 512 &&
    (body.command !== 'seek' || Number.isInteger(body.position) && body.position >= 0 && body.position <= 86_400_000);
}

const server = createServer({ requestTimeout: 6000, headersTimeout: 4000, keepAliveTimeout: 2000, maxHeaderSize: 4096 }, async (req, res) => {
  const origin = req.headers.origin;
  if (req.headers.host !== endpoint || (origin && origin !== 'null' && origin !== `http://${endpoint}`)) {
    return send(res, 403, { ok: false });
  }
  if (origin) res.setHeader('Access-Control-Allow-Origin', origin);
  if (!['/status', '/command', '/health', '/ping'].includes(req.url)) return send(res, 404, { ok: false });
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'POST');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-VSC-Media');
    if (req.headers['access-control-request-private-network'] === 'true') {
      res.setHeader('Access-Control-Allow-Private-Network', 'true');
    }
    return send(res, 204);
  }
  if (req.method !== 'POST' || !authorized(req.headers['x-vsc-media'])) return send(res, 403, { ok: false });
  if (req.url === '/health') return send(res, 200, { ok: true, version: 2 });
  if (req.headers['content-type'] !== 'application/json') return send(res, 415, { ok: false });
  try {
    const action = req.url.slice(1);
    const body = await readJson(req);
    if (action === 'ping') {
      const destination = pingDestination(body?.host);
      return send(res, 200, destination ? await probeLatency(destination) : { invalid: true });
    }
    if (!validate(body, action)) return send(res, 400, { ok: false });
    const request = { title: body.title, artist: body.artist };
    if (action === 'command') Object.assign(request, { command: body.command, source: body.source, position: body.position });
    const result = await windowsMedia(action, request);
    return send(res, result.unavailable ? 503 : 200, result);
  } catch {
    return send(res, 400, { ok: false });
  }
});

server.maxConnections = 12;
server.on('error', error => { console.error(error.message); process.exitCode = 1; });
server.listen(port, host);
process.on('exit', () => { if (worker?.exitCode === null) worker.kill(); });
