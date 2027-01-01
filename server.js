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
  do {
    s = Array.from({ length: 5 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  } while (rooms.has(s));
  return s;
}

function send(ws, data) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));
}

function snapshot(room) {
  return room.players.map((p, i) => `РРіСЂРѕРє ${i + 1}`);
}

function sendRoomState(room) {
  room.players.forEach((p) => send(p, {
    type: 'room',
    code: room.id,
    players: snapshot(room),
    isHost: p === room.host
  }));
}

function broadcast(room, data) {
  room.players.forEach((p) => send(p, data));
}

wss.on('connection', ws => {
  ws.on('message', raw => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }

    if (msg.type === 'create') {
      if (ws.room) return;
      const id = code();
      const room = { id, players: [ws], host: ws, started: false };
      rooms.set(id, room);
      ws.room = id;
      sendRoomState(room);
      return;
    }

    if (msg.type === 'join') {
      if (ws.room) return;
      const id = String(msg.code || '').toUpperCase();
      const room = rooms.get(id);
      if (!room) return send(ws, { type: 'error', message: 'РљРѕРјРЅР°С‚Р° РЅРµ РЅР°Р№РґРµРЅР°.' });
      if (room.started) return send(ws, { type: 'error', message: 'РњР°С‚С‡ СѓР¶Рµ РЅР°С‡Р°Р»СЃСЏ.' });
      if (room.players.length >= 3) return send(ws, { type: 'error', message: 'РљРѕРјРЅР°С‚Р° СѓР¶Рµ Р·Р°РїРѕР»РЅРµРЅР° (РјР°РєСЃРёРјСѓРј 3 РёРіСЂРѕРєР°).' });
      room.players.push(ws);
      ws.room = id;
      sendRoomState(room);
      return;
    }

    if (msg.type === 'start') {
      const room = rooms.get(ws.room);
      if (!room || room.host !== ws || room.started) return;
      room.started = true;
      broadcast(room, { type: 'start' });
    }
  });

  ws.on('close', () => {
    const room = rooms.get(ws.room);
    if (!room) return;
    room.players = room.players.filter(p => p !== ws);
    if (!room.players.length) {
      rooms.delete(room.id);
      return;
    }
    if (room.host === ws) room.host = room.players[0];
    if (!room.started) sendRoomState(room);
    else broadcast(room, { type: 'players', players: snapshot(room) });
  });
});

server.listen(PORT, () => console.log(`Pixel Tanks server listening on ${PORT}`));
