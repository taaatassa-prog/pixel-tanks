
const http = require('http');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');

const PORT = process.env.PORT || 3000;
const rooms = new Map();
const server = http.createServer((req, res) => {
  const file = path.join(__dirname, 'Pixel_Tanks_v4.html');
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(500); return res.end('Game file missing'); }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(data);
  });
});
const wss = new WebSocket.Server({ server });

function code() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  do { s = Array.from({length:5}, () => chars[Math.floor(Math.random()*chars.length)]).join(''); }
  while (rooms.has(s));
  return s;
}
function send(ws, data) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));
}
function snapshot(room) {
  return [...room.players].map((p, i) => `Игрок ${i+1}`);
}
function broadcast(room, data) {
  for (const p of room.players) send(p, data);
}
wss.on('connection', ws => {
  ws.on('message', raw => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (msg.type === 'create') {
      const id = code();
      const room = { id, players: [ws] };
      rooms.set(id, room); ws.room = id;
      send(ws, { type: 'room', code: id, players: snapshot(room) });
    } else if (msg.type === 'join') {
      const id = String(msg.code || '').toUpperCase();
      const room = rooms.get(id);
      if (!room) return send(ws, { type: 'error', message: 'Комната не найдена.' });
      if (room.players.length >= 3) return send(ws, { type: 'error', message: 'Комната уже заполнена (максимум 3 игрока).' });
      room.players.push(ws); ws.room = id;
      broadcast(room, { type: 'room', code: id, players: snapshot(room) });
    }
  });
  ws.on('close', () => {
    const room = rooms.get(ws.room);
    if (!room) return;
    room.players = room.players.filter(p => p !== ws);
    if (!room.players.length) rooms.delete(room.id);
    else broadcast(room, { type: 'players', players: snapshot(room) });
  });
});
server.listen(PORT, () => console.log(`Pixel Tanks server listening on ${PORT}`));
