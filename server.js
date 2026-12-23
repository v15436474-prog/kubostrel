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
  '/icon-192.png': ['icon-192.png', 'image/png'],
  '/icon-512.png': ['icon-512.png', 'image/png'],
  // Появится после сборки APK: убирает адресную строку в приложении
  '/.well-known/assetlinks.json': ['assetlinks.json', 'application/json']
};
const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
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
