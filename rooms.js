const crypto = require('crypto');

const CAR_COLORS = [
  { name: 'Red', hex: '#d62828' },
  { name: 'Blue', hex: '#1d6ce0' },
  { name: 'Yellow', hex: '#f2c12e' },
  { name: 'Green', hex: '#2a9d4e' }
];

const MAX_PLAYERS = 4;

class RoomManager {
  constructor() {
    this.rooms = new Map();
  }

  generateRoomId() {
    let id;
    do {
      id = crypto.randomBytes(3).toString('hex').toUpperCase();
    } while (this.rooms.has(id));
    return id;
  }

  createRoom(hostSocketId, username, trackId = 0) {
    const roomId = this.generateRoomId();
    const room = {
      id: roomId,
      hostId: hostSocketId,
      trackId: Number(trackId) || 0,
      status: 'lobby',
      raceStartTime: null,
      countdownTimer: null,
      players: new Map(),
      results: []
    };

    const player = this._createPlayer(hostSocketId, username, room);
    room.players.set(hostSocketId, player);
    this.rooms.set(roomId, room);
    return { room, player };
  }

  joinRoom(roomId, socketId, username) {
    const room = this.rooms.get(roomId.toUpperCase());
    if (!room) return { error: 'Room not found. Check your invitation link.' };
    if (room.players.size >= MAX_PLAYERS) return { error: 'This room is full (max 4 players).' };
    if (room.status !== 'lobby') return { error: 'Race is already in progress.' };

    const player = this._createPlayer(socketId, username, room);
    room.players.set(socketId, player);
    return { room, player };
  }

  _createPlayer(socketId, username, room) {
    const usedColorIndexes = new Set([...room.players.values()].map(p => p.colorIndex));
    let colorIndex = 0;
    while (usedColorIndexes.has(colorIndex) && colorIndex < CAR_COLORS.length) {
      colorIndex++;
    }

    const color = CAR_COLORS[colorIndex];
    const cleanName = String(username || 'Driver').trim().slice(0, 18) || 'Driver';

    return {
      id: socketId,
      username: cleanName,
      colorIndex,
      colorName: color.name,
      colorHex: color.hex,
      ready: false,
      x: 0,
      y: 0,
      z: 0,
      rotation: 0,
      speed: 0,
      steer: 0,
      lap: 1,
      checkpoint: 0,
      progress: 0,
      finished: false,
      finishTime: null,
      position: room.players.size + 1
    };
  }

  getRoom(roomId) {
    return this.rooms.get(String(roomId || '').toUpperCase());
  }

  removePlayer(roomId, socketId) {
    const room = this.getRoom(roomId);
    if (!room) return null;

    room.players.delete(socketId);

    if (room.players.size === 0) {
      if (room.countdownTimer) clearInterval(room.countdownTimer);
      this.rooms.delete(room.id);
      return { deleted: true };
    }

    if (room.hostId === socketId) {
      room.hostId = room.players.keys().next().value;
    }

    this.recomputePositions(room);
    return { deleted: false, room };
  }

  recomputePositions(room) {
    const players = [...room.players.values()];
    players.sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    players.forEach((p, idx) => {
      p.position = idx + 1;
    });
  }

  resetRoomForLobby(room) {
    room.status = 'lobby';
    room.raceStartTime = null;
    room.results = [];
    if (room.countdownTimer) {
      clearInterval(room.countdownTimer);
      room.countdownTimer = null;
    }
    for (const p of room.players.values()) {
      p.ready = false;
      p.speed = 0;
      p.steer = 0;
      p.lap = 1;
      p.checkpoint = 0;
      p.progress = 0;
      p.finished = false;
      p.finishTime = null;
    }
    this.recomputePositions(room);
  }

  serializeRoom(room) {
    return {
      id: room.id,
      hostId: room.hostId,
      trackId: room.trackId,
      status: room.status,
      raceStartTime: room.raceStartTime,
      results: room.results,
      players: [...room.players.values()]
    };
  }
}

module.exports = { RoomManager, CAR_COLORS, MAX_PLAYERS };
