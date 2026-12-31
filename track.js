import * as THREE from 'three';

function createCheckeredTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  const sq = 32;
  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 8; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#111111';
      ctx.fillRect(x * sq, y * sq, sq, sq);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function buildTrackScene(trackDef) {
  const group = new THREE.Group();
  const controlPts = trackDef.points.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(controlPts, true, 'catmullrom', 0.5);

  const segments = 260;
  const halfW = trackDef.roadWidth / 2;
  const samples = curve.getSpacedPoints(segments);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1400, 1400),
    new THREE.MeshStandardMaterial({ color: trackDef.groundColor, roughness: 0.96, metalness: 0 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.05;
  ground.receiveShadow = true;
  group.add(ground);

  const roadPos = [];
  const roadIdx = [];
  const curbPosL = [];
  const curbPosR = [];
  const curbIdx = [];

  const up = new THREE.Vector3(0, 1, 0);
  const tangents = [];
  const rights = [];

  for (let i = 0; i <= segments; i++) {
    const p = samples[i];
    const next = samples[(i + 1) % segments];
    const prev = samples[(i - 1 + segments) % segments];
    const t = new THREE.Vector3().subVectors(next, prev).normalize();
    const r = new THREE.Vector3().crossVectors(t, up).normalize();
    tangents.push(t);
    rights.push(r);

    const pL = p.clone().addScaledVector(r, -halfW);
    const pR = p.clone().addScaledVector(r, halfW);
    roadPos.push(pL.x, 0.02, pL.z, pR.x, 0.02, pR.z);

    const cLOut = p.clone().addScaledVector(r, -(halfW + 1.1));
    const cROut = p.clone().addScaledVector(r, halfW + 1.1);
    curbPosL.push(cLOut.x, 0.04, cLOut.z, pL.x, 0.04, pL.z);
    curbPosR.push(pR.x, 0.04, pR.z, cROut.x, 0.04, cROut.z);

    if (i < segments) {
      const a = i * 2;
      roadIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      curbIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
  roadGeo.setIndex(roadIdx);
  roadGeo.computeVertexNormals();

  const roadMesh = new THREE.Mesh(
    roadGeo,
    new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.88, metalness: 0.06 })
  );
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  const curbMat = new THREE.MeshStandardMaterial({ color: 0xd93838, roughness: 0.75 });
  const makeCurb = (arr) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    geo.setIndex(curbIdx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, curbMat);
    m.receiveShadow = true;
    return m;
  };
  group.add(makeCurb(curbPosL), makeCurb(curbPosR));

  const dashMat = new THREE.MeshBasicMaterial({ color: 0xe6e8ec });
  const dashGeo = new THREE.PlaneGeometry(0.42, 3.6);
  dashGeo.rotateX(-Math.PI / 2);
  for (let i = 0; i < segments; i += 4) {
    const p = samples[i];
    const t = tangents[i];
    const dash = new THREE.Mesh(dashGeo, dashMat);
    dash.position.set(p.x, 0.05, p.z);
    dash.rotation.y = Math.atan2(t.x, t.z);
    group.add(dash);
  }

  const barrierGeo = new THREE.BoxGeometry(0.55, 1.05, 5.2);
  const barrierMat = new THREE.MeshStandardMaterial({ color: 0xc8cfd8, roughness: 0.5, metalness: 0.3 });
  for (let i = 0; i < segments; i += 4) {
    const p = samples[i];
    const t = tangents[i];
    const r = rights[i];
    const angle = Math.atan2(t.x, t.z);

    for (const side of [-1, 1]) {
      const b = new THREE.Mesh(barrierGeo, barrierMat);
      b.position.copy(p).addScaledVector(r, side * (halfW + 1.8));
      b.position.y = 0.52;
      b.rotation.y = angle;
      b.castShadow = true;
      group.add(b);
    }
  }

  const pStart = samples[0];
  const tStart = tangents[0];
  const rStart = rights[0];
  const startAngle = Math.atan2(tStart.x, tStart.z);

  const finishLine = new THREE.Mesh(
    new THREE.PlaneGeometry(trackDef.roadWidth, 4.2),
    new THREE.MeshBasicMaterial({ map: createCheckeredTexture() })
  );
  finishLine.rotation.x = -Math.PI / 2;
  finishLine.rotation.z = -startAngle;
  finishLine.position.set(pStart.x, 0.06, pStart.z);
  group.add(finishLine);

  const gantryMat = new THREE.MeshStandardMaterial({ color: 0x1d232d, metalness: 0.5, roughness: 0.4 });
  const pillarGeo = new THREE.BoxGeometry(0.8, 7.5, 0.8);
  const pL = new THREE.Mesh(pillarGeo, gantryMat);
  pL.position.copy(pStart).addScaledVector(rStart, -(halfW + 1.4));
  pL.position.y = 3.75;
  const pR = pL.clone();
  pR.position.copy(pStart).addScaledVector(rStart, halfW + 1.4);
  pR.position.y = 3.75;
  const crossbar = new THREE.Mesh(new THREE.BoxGeometry(trackDef.roadWidth + 3.8, 1.1, 0.9), gantryMat);
  crossbar.position.set(pStart.x, 7.1, pStart.z);
  crossbar.rotation.y = startAngle;
  group.add(pL, pR, crossbar);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.9 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x26542b, roughness: 0.85 });
  const mountainMat = new THREE.MeshStandardMaterial({ color: 0x67717a, roughness: 0.95 });

  let seed = (trackDef.id + 1) * 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 120; i++) {
    const sample = samples[Math.floor(rand() * segments)];
    const r = rights[Math.floor(rand() * segments)];
    const side = rand() > 0.5 ? 1 : -1;
    const dist = halfW + 10 + rand() * 55;
    const tx = sample.x + r.x * side * dist;
    const tz = sample.z + r.z * side * dist;

    let tooClose = false;
    for (let j = 0; j < segments; j += 4) {
      if (Math.hypot(tx - samples[j].x, tz - samples[j].z) < halfW + 6) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 3.2, 7), trunkMat);
    trunk.position.y = 1.6;
    trunk.castShadow = true;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(2.6 + rand() * 1.1, 6.5 + rand() * 2, 7), foliageMat);
    crown.position.y = 5.4;
    crown.castShadow = true;
    tree.add(trunk, crown);
    tree.position.set(tx, 0, tz);
    group.add(tree);
  }

  if (trackDef.theme === 'mountain' || trackDef.theme === 'circuit') {
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2;
      const dist = 260 + rand() * 90;
      const h = 45 + rand() * 65;
      const peak = new THREE.Mesh(new THREE.ConeGeometry(42 + rand() * 28, h, 6), mountainMat);
      peak.position.set(Math.cos(ang) * dist, h / 2 - 2, -110 + Math.sin(ang) * dist);
      group.add(peak);
    }
  }

  const checkpoints = [];
  for (let i = 0; i < 8; i++) {
    const idx = Math.floor((i / 8) * segments);
    checkpoints.push(samples[idx]);
  }

  return { group, samples, curve, halfW, checkpoints };
}
