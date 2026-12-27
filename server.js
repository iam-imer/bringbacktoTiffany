const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 8787);
const rooms = new Map();
const mime = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.ico': 'image/x-icon'
};

function send(res, status, data, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(data));
}

function cors(req, res) {
  const origin = req.headers.origin;
  if (origin && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function cleanRoom(code) {
  return String(code || '').trim().toUpperCase();
}

function activePeers(room) {
  const cutoff = Date.now() - 30000;
  for (const [id, peer] of room.peers) if (peer.lastSeen < cutoff) room.peers.delete(id);
  return [...room.peers.values()];
}

async function readJson(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 32768) throw new Error('El mensaje es demasiado grande.');
  }
  return raw ? JSON.parse(raw) : {};
}

async function handleApi(req, res, url) {
  cors(req, res);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }
  if (url.pathname === '/api/health' && req.method === 'GET') return send(res, 200, { ok: true, service: 'anni-signaling' });
  if (url.pathname === '/api/ice' && req.method === 'GET') {
    let iceServers = [{ urls: 'stun:stun.l.google.com:19302' }];
    if (process.env.ANNI_ICE_SERVERS_JSON) {
      try { iceServers = JSON.parse(process.env.ANNI_ICE_SERVERS_JSON); } catch { return send(res, 500, { error: 'ANNI_ICE_SERVERS_JSON debe contener una lista JSON válida.' }); }
    }
    return send(res, 200, { iceServers });
  }

  if (url.pathname === '/api/join' && req.method === 'POST') {
    const body = await readJson(req);
    const code = cleanRoom(body.room);
    const peerId = String(body.peerId || '');
    const role = body.role === 'teacher' ? 'teacher' : 'student';
    if (!/^[A-Z0-9]{8,16}$/.test(code) || !/^[a-zA-Z0-9-]{12,64}$/.test(peerId)) {
      return send(res, 400, { error: 'Código de sala o identificador no válido.' });
    }
    let room = rooms.get(code);
    if (!room) {
      room = { peers: new Map(), messages: [], sequence: 0, touchedAt: Date.now() };
      rooms.set(code, room);
    }
    const peers = activePeers(room);
    if (!room.peers.has(peerId) && peers.length >= 2) return send(res, 409, { error: 'Esta sala ya tiene dos participantes.' });
    room.peers.set(peerId, { id: peerId, role, lastSeen: Date.now() });
    room.touchedAt = Date.now();
    return send(res, 200, { peers: activePeers(room).filter((peer) => peer.id !== peerId) });
  }

  if (url.pathname === '/api/signal' && req.method === 'POST') {
    const body = await readJson(req);
    const room = rooms.get(cleanRoom(body.room));
    const allowed = new Set(['offer', 'answer', 'ice']);
    if (!room || !room.peers.has(body.from) || !room.peers.has(body.to) || !allowed.has(body.type)) {
      return send(res, 404, { error: 'La sala o el destinatario ya no están conectados.' });
    }
    const message = { seq: ++room.sequence, from: body.from, type: body.type, payload: body.payload, at: Date.now() };
    room.messages.push({ ...message, to: body.to });
    if (room.messages.length > 200) room.messages.splice(0, room.messages.length - 200);
    room.peers.get(body.from).lastSeen = Date.now();
    room.touchedAt = Date.now();
    return send(res, 202, { ok: true });
  }

  if (url.pathname === '/api/poll' && req.method === 'GET') {
    const code = cleanRoom(url.searchParams.get('room'));
    const peerId = url.searchParams.get('peerId');
    const after = Number(url.searchParams.get('after') || 0);
    const room = rooms.get(code);
    if (!room || !room.peers.has(peerId)) return send(res, 404, { error: 'La sala se cerró. Vuelve a unirte.' });
    room.peers.get(peerId).lastSeen = Date.now();
    room.touchedAt = Date.now();
    const peers = activePeers(room).filter((peer) => peer.id !== peerId);
    const messages = room.messages.filter((message) => message.to === peerId && message.seq > after)
      .map(({ to, ...message }) => message);
    return send(res, 200, { peers, messages });
  }

  if (url.pathname === '/api/leave' && req.method === 'POST') {
    const body = await readJson(req);
    const code = cleanRoom(body.room);
    const room = rooms.get(code);
    if (room) {
      room.peers.delete(body.peerId);
      room.messages = room.messages.filter((message) => message.to !== body.peerId && message.from !== body.peerId);
      if (!room.peers.size) rooms.delete(code);
    }
    return send(res, 200, { ok: true });
  }
  return send(res, 404, { error: 'Ruta no encontrada.' });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Método no permitido.' });
    let pathname = decodeURIComponent(url.pathname);
    if (pathname === '/') pathname = '/index.html';
    const file = path.resolve(ROOT, `.${pathname}`);
    if (!file.startsWith(`${ROOT}${path.sep}`) && file !== path.join(ROOT, 'index.html')) return send(res, 403, { error: 'Acceso denegado.' });
    const info = await fs.promises.stat(file).catch(() => null);
    if (!info?.isFile()) return send(res, 404, { error: 'Archivo no encontrado.' });
    res.writeHead(200, { 'Content-Type': mime[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  } catch (error) {
    send(res, 400, { error: error instanceof SyntaxError ? 'Solicitud JSON no válida.' : 'No se pudo procesar la solicitud.' });
  }
});

setInterval(() => {
  for (const [code, room] of rooms) {
    activePeers(room);
    if (!room.peers.size || Date.now() - room.touchedAt > 10 * 60 * 1000) rooms.delete(code);
  }
}, 60000).unref();

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Dashboard y señalización disponibles en http://localhost:${PORT}`);
});
