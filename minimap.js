export function drawMinimap(canvas, trackSamples, players, localId) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  if (!trackSamples || trackSamples.length === 0) return;

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of trackSamples) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }

  const pad = 18;
  const scale = Math.min((w - pad * 2) / (maxX - minX || 1), (h - pad * 2) / (maxZ - minZ || 1));
  const ox = (w - (maxX - minX) * scale) / 2;
  const oy = (h - (maxZ - minZ) * scale) / 2;

  const toMap = (x, z) => [ox + (x - minX) * scale, oy + (z - minZ) * scale];

  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 6;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  trackSamples.forEach((p, i) => {
    const [mx, my] = toMap(p.x, p.z);
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.lineTo(mx, my);
  });
  ctx.closePath();
  ctx.stroke();

  const [sx, sy] = toMap(trackSamples[0].x, trackSamples[0].z);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(sx - 4, sy - 4, 8, 8);

  for (const p of players) {
    const [px, py] = toMap(p.x, p.z);
    ctx.beginPath();
    ctx.arc(px, py, p.id === localId ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fillStyle = p.colorHex;
    ctx.fill();
    ctx.lineWidth = p.id === localId ? 2 : 1;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }
}
