// Сервер Кубострела, этап 1: отдаёт игру и пересылает положение игроков.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

// Что можно открыть по ссылке: [файл рядом с сервером, тип]
const FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/manifest.json': ['manifest.json', 'application/manifest+json; charset=utf-8'],
  '/sw.js': ['sw.js', 'text/javascript; charset=utf-8'],
  // Появится после сборки APK: убирает адресную строку в приложении
  '/.well-known/assetlinks.json': ['assetlinks.json', 'application/json']
};
// Значки приложения хранятся прямо здесь, отдельные картинки не нужны
const ICONS = {
  '/icon-192.png': Buffer.from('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', 'base64'),
  '/icon-512.png': Buffer.from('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', 'base64'),
};
const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (Object.hasOwn(ICONS, url)) {
    res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-cache' });
    return res.end(ICONS[url]);
  }
  const file = Object.hasOwn(FILES, url) && FILES[url];
  if (!file) { res.writeHead(404); return res.end(); }
  fs.readFile(path.join(__dirname, file[0]), (err, data) => {
    if (err) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': file[1], 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

const rooms = new Map();           // "карта:режим" -> список комнат
const SIZE = [4, 10, 10];          // мест в комнате для каждого режима
let nextId = 1;
const send = (ws, msg) => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); };

function leave(ws) {
  const room = ws.room;
  if (!room) return;
  ws.room = null;
  room.players.delete(ws);
  for (const p of room.players) send(p, { t: 'left', id: ws.id });
  if (!room.players.size) {
    const list = rooms.get(room.key);
    list.splice(list.indexOf(room), 1);
  }
}

function join(ws, m) {
  leave(ws);
  const map = m.map, mode = m.mode;
  if (![0, 1, 2].includes(map) || ![0, 1, 2].includes(mode)) return;
  const key = map + ':' + mode;
  if (!rooms.has(key)) rooms.set(key, []);
  let room = rooms.get(key).find(r => r.players.size < SIZE[mode]);
  if (!room) { room = { key, players: new Set() }; rooms.get(key).push(room); }
  const team = [...room.players].filter(p => p.team === 0).length <= room.players.size / 2 ? 0 : 1;
  ws.room = room;
  ws.team = team;
  ws.name = String(m.name || 'Игрок').slice(0, 24);
  ws.state = null;
  send(ws, {
    t: 'joined', id: ws.id, team, size: SIZE[mode],
    players: [...room.players].map(p => ({ id: p.id, name: p.name, team: p.team, state: p.state }))
  });
  for (const p of room.players) send(p, { t: 'new', id: ws.id, name: ws.name, team });
  room.players.add(ws);
}

const wss = new WebSocketServer({ server, maxPayload: 1024 });
wss.on('connection', ws => {
  ws.id = nextId++;
  ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});
  ws.on('message', raw => {
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m) return;
    if (m.t === 'join') join(ws, m);
    else if (m.t === 'leave') leave(ws);
    else if (m.t === 'pos' && ws.room && Array.isArray(m.s) && m.s.length === 4 && m.s.every(Number.isFinite)) {
      ws.state = m.s;
      for (const p of ws.room.players) if (p !== ws) send(p, { t: 'pos', id: ws.id, s: m.s });
    }
  });
  ws.on('close', () => leave(ws));
});

setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
}, 15000);

server.listen(process.env.PORT || 3000, () => console.log('Кубострел запущен'));
