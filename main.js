import * as THREE from 'three';
import { createSportsCar } from './car.js';
import { buildTrackScene } from './track.js';
import { drawMinimap } from './minimap.js';

const socket = io();

const canvas = document.getElementById('game-canvas');
const menuScreen = document.getElementById('menu-screen');
const lobbyScreen = document.getElementById('lobby-screen');
const countdownOverlay = document.getElementById('countdown-overlay');
const countdownText = document.getElementById('countdown-text');
const hud = document.getElementById('hud');
const resultsScreen = document.getElementById('results-screen');

const usernameInput = document.getElementById('username-input');
const trackSelect = document.getElementById('track-select');
const roomCodeInput = document.getElementById('room-code-input');
const menuError = document.getElementById('menu-error');

const lobbyRoomId = document.getElementById('lobby-room-id');
const inviteUrlInput = document.getElementById('invite-url-input');
const lobbyTrackSelect = document.getElementById('lobby-track-select');
const lobbyPlayers = document.getElementById('lobby-players');
const readyBtn = document.getElementById('ready-btn');

const hudPosition = document.getElementById('hud-position');
const hudLap = document.getElementById('hud-lap');
const hudTimer = document.getElementById('hud-timer');
const hudSpeed = document.getElementById('hud-speed');
const hudStandings = document.getElementById('hud-standings');
const minimapCanvas = document.getElementById('minimap-canvas');

const winnerText = document.getElementById('winner-text');
const resultsTable = document.getElementById('results-table');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#6f9ec4');
scene.fog = new THREE.Fog('#a8c2d6', 140, 480);

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.2, 700);
camera.position.set(0, 14, 24);

scene.add(new THREE.HemisphereLight(0xffffff, 0x3b4d36, 0.85));

const sunLight = new THREE.DirectionalLight(0xfff5e0, 1.35);
sunLight.position.set(80, 140, 90);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.left = -220;
sunLight.shadow.camera.right = 220;
sunLight.shadow.camera.top = 220;
sunLight.shadow.camera.bottom = -220;
scene.add(sunLight);

let currentRoom = null;
let currentTrackDef = null;
let trackData = null;
let localReady = false;
let raceState = 'menu';
let raceStartTime = null;
let lastUpdateSent = 0;

const cars = new Map();
const remoteTargets = new Map();
let latestPlayers = [];

const localCarState = {
  x: 0, z: 0, rotation: 0, speed: 0, steer: 0, lap: 1, checkpoint: 0, progress: 0, finished: false
};

const keys = {};
window.addEventListener('keydown', (e) => { keys[e.code] = true; });
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const urlParams = new URLSearchParams(window.location.search);
const invitedRoom = urlParams.get('room');
if (invitedRoom) roomCodeInput.value = invitedRoom.toUpperCase();

function formatTime(ms) {
  if (ms == null) return '--:--.--';
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const hundredths = Math.floor((ms % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

function showError(msg) {
  menuError.textContent = msg;
  menuError.classList.remove('hidden');
}

function clearTrackAndCars() {
  if (trackData?.group) scene.remove(trackData.group);
  for (const mesh of cars.values()) scene.remove(mesh);
  cars.clear();
  remoteTargets.clear();
  trackData = null;
}

function loadTrackAndPlayers(trackDef, room) {
  clearTrackAndCars();
  currentTrackDef = trackDef;
  scene.background = new THREE.Color(trackDef.skyColor);
  scene.fog = new THREE.Fog(trackDef.fogColor, 140, 480);

  trackData = buildTrackScene(trackDef);
  scene.add(trackData.group);

  for (const p of room.players) {
    const carMesh = createSportsCar(p.colorHex, p.id === socket.id ? '' : p.username);
    carMesh.position.set(p.x, 0, p.z);
    carMesh.rotation.y = p.rotation;
    scene.add(carMesh);
    cars.set(p.id, carMesh);

    if (p.id === socket.id) {
      Object.assign(localCarState, {
        x: p.x, z: p.z, rotation: p.rotation, speed: 0, steer: 0, lap: 1, checkpoint: 0, progress: 0, finished: false
      });
    } else {
      remoteTargets.set(p.id, { x: p.x, z: p.z, rotation: p.rotation, steer: 0, speed: 0 });
    }
  }
}

function renderLobby(room) {
  currentRoom = room;
  lobbyRoomId.textContent = room.id;
  inviteUrlInput.value = `${window.location.origin}/?room=${room.id}`;
  lobbyTrackSelect.value = String(room.trackId);
  lobbyTrackSelect.disabled = room.hostId !== socket.id;

  lobbyPlayers.innerHTML = '';
  for (const p of room.players) {
    const row = document.createElement('div');
    row.className = 'player-row';
    const isHost = p.id === room.hostId;
    const isMe = p.id === socket.id;
    row.innerHTML = `
      <div class="player-left">
        <span class="color-dot" style="background:${p.colorHex}"></span>
        <strong>${p.username}${isMe ? ' (You)' : ''}</strong>
        ${isHost ? '<span class="badge">HOST</span>' : ''}
      </div>
      <span class="status-pill ${p.ready ? 'ready' : ''}">${p.ready ? 'READY' : 'WAITING'}</span>
    `;
    lobbyPlayers.appendChild(row);
  }
}

function renderResults(results) {
  resultsTable.innerHTML = '';
  if (results.length > 0) winnerText.textContent = `Winner: ${results[0].username}`;
  results.forEach((r, idx) => {
    const row = document.createElement('div');
    row.className = `result-row ${idx === 0 ? 'first' : ''}`;
    row.innerHTML = `
      <div class="player-left">
        <strong>${ordinal(idx + 1)}</strong>
        <span class="color-dot" style="background:${r.colorHex}"></span>
        <span>${r.username}</span>
      </div>
      <span class="mono">${formatTime(r.finishTime)}</span>
    `;
    resultsTable.appendChild(row);
  });
}

document.getElementById('create-room-btn').addEventListener('click', () => {
  const username = usernameInput.value.trim();
  if (!username) return showError('Please enter a username first.');
  menuError.classList.add('hidden');

  socket.emit('room:create', { username, trackId: trackSelect.value }, (res) => {
    if (!res.ok) return showError(res.error);
    menuScreen.classList.add('hidden');
    lobbyScreen.classList.remove('hidden');
    raceState = 'lobby';
    localReady = false;
    readyBtn.textContent = 'Ready Up';
    readyBtn.classList.remove('ready-active');
    renderLobby(res.room);
  });
});

document.getElementById('join-room-btn').addEventListener('click', () => {
  const username = usernameInput.value.trim();
  const roomId = roomCodeInput.value.trim().toUpperCase();
  if (!username) return showError('Please enter a username first.');
  if (!roomId) return showError('Please enter a room code.');
  menuError.classList.add('hidden');

  socket.emit('room:join', { roomId, username }, (res) => {
    if (!res.ok) return showError(res.error);
    menuScreen.classList.add('hidden');
    lobbyScreen.classList.remove('hidden');
    raceState = 'lobby';
    localReady = false;
    readyBtn.textContent = 'Ready Up';
    readyBtn.classList.remove('ready-active');
    renderLobby(res.room);
  });
});

document.getElementById('copy-link-btn').addEventListener('click', async () => {
  await navigator.clipboard.writeText(inviteUrlInput.value);
  const btn = document.getElementById('copy-link-btn');
  btn.textContent = 'Copied!';
  setTimeout(() => { btn.textContent = 'Copy Invite URL'; }, 1600);
});

lobbyTrackSelect.addEventListener('change', () => {
  socket.emit('lobby:track', { trackId: Number(lobbyTrackSelect.value) });
});

readyBtn.addEventListener('click', () => {
  localReady = !localReady;
  readyBtn.textContent = localReady ? 'Ready ✓ (Click to Cancel)' : 'Ready Up';
  readyBtn.classList.toggle('ready-active', localReady);
  socket.emit('lobby:ready', { ready: localReady });
});

document.getElementById('leave-btn').addEventListener('click', () => { window.location.href = '/'; });
document.getElementById('play-again-btn').addEventListener('click', () => { socket.emit('race:playAgain'); });
document.getElementById('return-lobby-btn').addEventListener('click', () => { socket.emit('race:returnLobby'); });

socket.on('room:update', (room) => {
  currentRoom = room;
  if (raceState === 'lobby') renderLobby(room);
});

socket.on('race:countdown', ({ count, room, track }) => {
  if (room && track) {
    currentRoom = room;
    loadTrackAndPlayers(track, room);
  }
  raceState = 'countdown';
  lobbyScreen.classList.add('hidden');
  resultsScreen.classList.add('hidden');
  hud.classList.remove('hidden');
  countdownOverlay.classList.remove('hidden');
  countdownText.textContent = String(count);
});

socket.on('race:start', ({ raceStartTime: startTs }) => {
  raceState = 'racing';
  raceStartTime = startTs;
  countdownText.textContent = 'GO!';
  setTimeout(() => { countdownOverlay.classList.add('hidden'); }, 650);
});

socket.on('world:state', ({ players }) => {
  latestPlayers = players;
  for (const p of players) {
    if (p.id !== socket.id && remoteTargets.has(p.id)) {
      remoteTargets.set(p.id, { x: p.x, z: p.z, rotation: p.rotation, steer: p.steer, speed: p.speed });
    }
  }

  const sorted = [...players].sort((a, b) => a.position - b.position);
  hudStandings.innerHTML = sorted
    .map((p) => `<div class="standing-item"><span><strong>${ordinal(p.position)}</strong> ${p.username}</span><span class="color-dot" style="background:${p.colorHex};width:10px;height:10px;"></span></div>`)
    .join('');

  const me = players.find((p) => p.id === socket.id);
  if (me) hudPosition.textContent = ordinal(me.position);
});

socket.on('race:playerFinished', ({ playerId, results }) => {
  if (playerId === socket.id) {
    localCarState.finished = true;
    renderResults(results);
    resultsScreen.classList.remove('hidden');
  }
});

socket.on('race:finished', ({ results }) => {
  raceState = 'finished';
  renderResults(results);
  resultsScreen.classList.remove('hidden');
});

socket.on('race:returnedLobby', (room) => {
  raceState = 'lobby';
  localReady = false;
  readyBtn.textContent = 'Ready Up';
  readyBtn.classList.remove('ready-active');
  hud.classList.add('hidden');
  resultsScreen.classList.add('hidden');
  countdownOverlay.classList.add('hidden');
  lobbyScreen.classList.remove('hidden');
  renderLobby(room);
});

socket.on('player:left', ({ id }) => {
  const car = cars.get(id);
  if (car) { scene.remove(car); cars.delete(id); }
  remoteTargets.delete(id);
});

function updateLocalCar(dt) {
  if (raceState !== 'racing' || !trackData) return;

  const forward = keys['KeyW'] || keys['ArrowUp'];
  const backward = keys['KeyS'] || keys['ArrowDown'];
  const left = keys['KeyA'] || keys['ArrowLeft'];
  const right = keys['KeyD'] || keys['ArrowRight'];
  const handbrake = keys['Space'];

  if (forward) localCarState.speed += 28 * dt;
  else if (backward) localCarState.speed -= (localCarState.speed > 0 ? 38 : 18) * dt;
  else {
    const sign = Math.sign(localCarState.speed);
    localCarState.speed = Math.max(0, Math.abs(localCarState.speed) - 9.5 * dt) * sign;
  }

  if (handbrake) localCarState.speed *= Math.max(0, 1 - 3.2 * dt);
  localCarState.speed = Math.max(-16, Math.min(48, localCarState.speed));

  const steerInput = (left ? 1 : 0) - (right ? 1 : 0);
  localCarState.steer += (steerInput - localCarState.steer) * Math.min(1, 10 * dt);

  const speedFactor = Math.min(1, Math.abs(localCarState.speed) / 8);
  const driftBonus = handbrake ? 1.45 : 1;
  const directionSign = localCarState.speed >= 0 ? 1 : -1;
  localCarState.rotation += localCarState.steer * 2.35 * speedFactor * driftBonus * directionSign * dt;

  localCarState.x += Math.sin(localCarState.rotation) * localCarState.speed * dt;
  localCarState.z += Math.cos(localCarState.rotation) * localCarState.speed * dt;

  let closestDist = Infinity, closestPt = trackData.samples[0], closestIdx = 0;
  for (let i = 0; i < trackData.samples.length; i++) {
    const s = trackData.samples[i];
    const d = Math.hypot(localCarState.x - s.x, localCarState.z - s.z);
    if (d < closestDist) { closestDist = d; closestPt = s; closestIdx = i; }
  }

  const maxOffset = trackData.halfW + 0.4;
  if (closestDist > maxOffset) {
    const nx = (localCarState.x - closestPt.x) / closestDist;
    const nz = (localCarState.z - closestPt.z) / closestDist;
    localCarState.x = closestPt.x + nx * maxOffset;
    localCarState.z = closestPt.z + nz * maxOffset;
    localCarState.speed *= 0.72;
  }

  const totalCheckpoints = trackData.checkpoints.length;
  const nextCp = (localCarState.checkpoint + 1) % totalCheckpoints;
  const cpPt = trackData.checkpoints[nextCp];
  if (Math.hypot(localCarState.x - cpPt.x, localCarState.z - cpPt.z) < trackData.halfW + 8) {
    localCarState.checkpoint = nextCp;
    if (nextCp === 0 && !localCarState.finished) {
      if (localCarState.lap >= 3) {
        localCarState.finished = true;
        socket.emit('player:finish');
      } else {
        localCarState.lap += 1;
      }
    }
  }

  localCarState.progress = (localCarState.lap - 1) + Math.max(0, closestIdx / trackData.samples.length);

  const myCar = cars.get(socket.id);
  if (myCar) {
    myCar.position.set(localCarState.x, 0, localCarState.z);
    myCar.rotation.y = localCarState.rotation;
    myCar.userData.frontPivots.forEach((p) => { p.rotation.y = localCarState.steer * 0.42; });
    myCar.userData.wheels.forEach((w) => { w.rotation.x += localCarState.speed * dt * 0.85; });
  }

  const now = performance.now();
  if (now - lastUpdateSent > 40) {
    lastUpdateSent = now;
    socket.emit('player:update', localCarState);
  }

  hudLap.textContent = `${localCarState.lap} / 3`;
  hudSpeed.textContent = Math.round(Math.abs(localCarState.speed) * 3.8);
  if (raceStartTime) hudTimer.textContent = formatTime(Date.now() - raceStartTime);
}

function updateRemoteCars(dt) {
  for (const [id, target] of remoteTargets.entries()) {
    const mesh = cars.get(id);
    if (!mesh) continue;
    mesh.position.x += (target.x - mesh.position.x) * Math.min(1, 14 * dt);
    mesh.position.z += (target.z - mesh.position.z) * Math.min(1, 14 * dt);
    let diff = target.rotation - mesh.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    mesh.rotation.y += diff * Math.min(1, 14 * dt);
    mesh.userData.frontPivots.forEach((p) => { p.rotation.y = (target.steer || 0) * 0.42; });
    mesh.userData.wheels.forEach((w) => { w.rotation.x += (target.speed || 0) * dt * 0.85; });
  }
}

function updateCamera(dt) {
  if (raceState === 'menu' || raceState === 'lobby') {
    const t = performance.now() * 0.0002;
    camera.position.set(Math.sin(t) * 28, 12, Math.cos(t) * 28);
    camera.lookAt(0, 0, 0);
    return;
  }
  const desiredPos = new THREE.Vector3(
    localCarState.x - Math.sin(localCarState.rotation) * 11.5,
    5.4,
    localCarState.z - Math.cos(localCarState.rotation) * 11.5
  );
  camera.position.lerp(desiredPos, Math.min(1, 8.5 * dt));
  camera.lookAt(new THREE.Vector3(
    localCarState.x + Math.sin(localCarState.rotation) * 6,
    1.4,
    localCarState.z + Math.cos(localCarState.rotation) * 6
  ));
}

const demoCar = createSportsCar('#d62828');
scene.add(demoCar);
const demoFloor = new THREE.Mesh(
  new THREE.CircleGeometry(18, 48),
  new THREE.MeshStandardMaterial({ color: 0x202733, roughness: 0.6, metalness: 0.3 })
);
demoFloor.rotation.x = -Math.PI / 2;
demoFloor.receiveShadow = true;
scene.add(demoFloor);

let lastTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const showDemo = raceState === 'menu' || raceState === 'lobby';
  demoCar.visible = showDemo;
  demoFloor.visible = showDemo;
  updateLocalCar(dt);
  updateRemoteCars(dt);
  updateCamera(dt);
  if (!showDemo && trackData) drawMinimap(minimapCanvas, trackData.samples, latestPlayers, socket.id);
  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
