const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');
const { RoomManager } = require('./rooms');
const { TRACKS, getTrackList } = require('./tracks');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

const rooms = new RoomManager();
const socketToRoom = new Map();

app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/api/tracks', (req, res) => {
  res.json(getTrackList());
});

app.get('/api/tracks/:id', (req, res) => {
  const track = TRACKS[req.params.id];
  if (!track) return res.status(404).json({ error: 'Track not found' });
  res.json(track);
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

function assignStartingGrid(room) {
  const track = TRACKS[room.trackId];
  const p0 = track.points[0];
  const p1 = track.points[1];
  const dx = p1[0] - p0[0];
  const dz = p1[1] - p0[1];
  const len = Math.hypot(dx, dz) || 1;
  const fx = dx / len;
  const fz = dz / len;
  const rx = -fz;
  const rz = fx;
  const heading = Math.atan2(fx, fz);

  const players = [...room.players.values()];
  players.forEach((p, idx) => {
    const row = Math.floor(idx / 2);
    const col = idx % 2 === 0 ? -1 : 1;
    const backOffset = 6 + row * 7.5;
    const sideOffset = col * 3.6;

    p.x = p0[0] - fx * backOffset + rx * sideOffset;
    p.z = p0[1] - fz * backOffset + rz * sideOffset;
    p.y = 0;
    p.rotation = heading;
    p.speed = 0;
    p.steer = 0;
    p.lap = 1;
    p.checkpoint = 0;
    p.progress = -0.01 * (idx + 1);
    p.finished = false;
    p.finishTime = null;
    p.position = idx + 1;
  });
}

function startCountdown(room) {
  if (room.status !== 'lobby') return;
  room.status = 'countdown';
  room.results = [];
  assignStartingGrid(room);

  let count = 3;
  io.to(room.id).emit('race:countdown', {
    count,
    room: rooms.serializeRoom(room),
    track: TRACKS[room.trackId]
  });

  room.countdownTimer = setInterval(() => {
    count -= 1;
    if (count > 0) {
      io.to(room.id).emit('race:countdown', { count });
    } else {
      clearInterval(room.countdownTimer);
      room.countdownTimer = null;
      room.status = 'racing';
      room.raceStartTime = Date.now();
      io.to(room.id).emit('race:start', {
        raceStartTime: room.raceStartTime,
        room: rooms.serializeRoom(room)
      });
    }
  }, 1000);
}

io.on('connection', (socket) => {
  socket.on('room:create', ({ username, trackId }, cb) => {
    const { room, player } = rooms.createRoom(socket.id, username, trackId);
    socket.join(room.id);
    socketToRoom.set(socket.id, room.id);

    cb?.({ ok: true, roomId: room.id, player, room: rooms.serializeRoom(room) });
    io.to(room.id).emit('room:update', rooms.serializeRoom(room));
  });

  socket.on('room:join', ({ roomId, username }, cb) => {
    const result = rooms.joinRoom(roomId, socket.id, username);
    if (result.error) {
      return cb?.({ ok: false, error: result.error });
    }
    const { room, player } = result;
    socket.join(room.id);
    socketToRoom.set(socket.id, room.id);

    cb?.({ ok: true, roomId: room.id, player, room: rooms.serializeRoom(room) });
    io.to(room.id).emit('room:update', rooms.serializeRoom(room));
  });

  socket.on('lobby:track', ({ trackId }) => {
    const roomId = socketToRoom.get(socket.id);
    const room = rooms.getRoom(roomId);
    if (!room || room.hostId !== socket.id || room.status !== 'lobby') return;
    if (!TRACKS[trackId]) return;

    room.trackId = Number(trackId);
    io.to(room.id).emit('room:update', rooms.serializeRoom(room));
  });

  socket.on('lobby:ready', ({ ready }) => {
    const roomId = socketToRoom.get(socket.id);
    const room = rooms.getRoom(roomId);
    if (!room || room.status !== 'lobby') return;

    const player = room.players.get(socket.id);
    if (!player) return;
    player.ready = Boolean(ready);

    io.to(room.id).emit('room:update', rooms.serializeRoom(room));

    const allReady = room.players.size >= 1 && [...room.players.values()].every(p => p.ready);
    if (allReady) {
      startCountdown(room);
    }
  });

  socket.on('player:update', (state) => {
    const roomId = socketToRoom.get(socket.id);
    const room = rooms.getRoom(roomId);
    if (!room || (room.status !== 'racing' && room.status !== 'finished')) return;

    const player = room.players.get(socket.id);
    if (!player) return;

    player.x = Number(state.x) || 0;
    player.y = Number(state.y) || 0;
    player.z = Number(state.z) || 0;
    player.rotation = Number(state.rotation) || 0;
    player.speed = Number(state.speed) || 0;
    player.steer = Number(state.steer) || 0;
    player.lap = Math.min(3, Math.max(1, Number(state.lap) || 1));
    player.checkpoint = Number(state.checkpoint) || 0;
    player.progress = Number(state.progress) || 0;

    rooms.recomputePositions(room);
  });

  socket.on('player:finish', () => {
    const roomId = socketToRoom.get(socket.id);
    const room = rooms.getRoom(roomId);
    if (!room || room.status !== 'racing') return;

    const player = room.players.get(socket.id);
    if (!player || player.finished) return;

    player.finished = true;
    player.lap = 3;
    player.finishTime = Date.now() - room.raceStartTime;
    rooms.recomputePositions(room);

    room.results.push({
      id: player.id,
      username: player.username,
      colorName: player.colorName,
      colorHex: player.colorHex,
      finishTime: player.finishTime
    });
    room.results.sort((a, b) => a.finishTime - b.finishTime);

    io.to(room.id).emit('race:playerFinished', {
      playerId: player.id,
      results: room.results
    });

    const everyoneFinished = [...room.players.values()].every(p => p.finished);
    if (everyoneFinished) {
      room.status = 'finished';
      io.to(room.id).emit('race:finished', {
        results: room.results,
        room: rooms.serializeRoom(room)
      });
    }
  });

  socket.on('race:playAgain', () => {
    const roomId = socketToRoom.get(socket.id);
    const room = rooms.getRoom(roomId);
    if (!room) return;
    if (room.status !== 'finished') return;

    rooms.resetRoomForLobby(room);
    startCountdown(room);
  });

  socket.on('race:returnLobby', () => {
    const roomId = socketToRoom.get(socket.id);
    const room = rooms.getRoom(roomId);
    if (!room) return;

    rooms.resetRoomForLobby(room);
    io.to(room.id).emit('room:update', rooms.serializeRoom(room));
    io.to(room.id).emit('race:returnedLobby', rooms.serializeRoom(room));
  });

  socket.on('disconnect', () => {
    const roomId = socketToRoom.get(socket.id);
    if (!roomId) return;
    socketToRoom.delete(socket.id);

    const res = rooms.removePlayer(roomId, socket.id);
    if (res && !res.deleted) {
      io.to(roomId).emit('room:update', rooms.serializeRoom(res.room));
      io.to(roomId).emit('player:left', { id: socket.id });
    }
  });
});

setInterval(() => {
  for (const room of rooms.rooms.values()) {
    if (room.status === 'racing' || room.status === 'countdown') {
      io.to(room.id).emit('world:state', {
        players: [...room.players.values()],
        serverTime: Date.now()
      });
    }
  }
}, 40);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Apex Racing server running on http://localhost:${PORT}`);
});
