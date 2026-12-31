import * as THREE from 'three';

function createNameSprite(text, hexColor) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = 'rgba(10, 14, 22, 0.78)';
  ctx.beginPath();
  ctx.roundRect(12, 12, 232, 40, 12);
  ctx.fill();

  ctx.fillStyle = hexColor;
  ctx.beginPath();
  ctx.arc(32, 32, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 48, 33);

  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(4.6, 1.15, 1);
  sprite.position.set(0, 2.5, 0);
  return sprite;
}

export function createSportsCar(hexColor = '#d62828', username = '') {
  const root = new THREE.Group();

  const bodyPaint = new THREE.MeshStandardMaterial({ color: new THREE.Color(hexColor), metalness: 0.72, roughness: 0.24 });
  const darkTrim = new THREE.MeshStandardMaterial({ color: 0x171a20, metalness: 0.4, roughness: 0.6 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x152230, metalness: 0.9, roughness: 0.1, transparent: true, opacity: 0.85 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.92, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xc9d1dc, metalness: 0.88, roughness: 0.22 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.56, 4.5), bodyPaint);
  chassis.position.set(0, 0.58, 0);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  root.add(chassis);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.28, 1.45), bodyPaint);
  hood.position.set(0, 0.86, 1.15);
  hood.rotation.x = 0.08;
  hood.castShadow = true;
  root.add(hood);

  const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.09, 0.45), darkTrim);
  splitter.position.set(0, 0.34, 2.22);
  root.add(splitter);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.58, 1.95), glassMat);
  cabin.position.set(0, 1.14, -0.22);
  cabin.castShadow = true;
  root.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.08, 1.3), bodyPaint);
  roof.position.set(0, 1.44, -0.28);
  root.add(roof);

  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.22, 0.25), darkTrim);
  diffuser.position.set(0, 0.38, -2.2);
  root.add(diffuser);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.07, 0.34), darkTrim);
  wing.position.set(0, 1.24, -2.02);
  wing.castShadow = true;
  root.add(wing);

  const strutGeo = new THREE.BoxGeometry(0.08, 0.36, 0.16);
  const strutL = new THREE.Mesh(strutGeo, darkTrim);
  strutL.position.set(-0.68, 1.04, -1.98);
  const strutR = strutL.clone();
  strutR.position.x = 0.68;
  root.add(strutL, strutR);

  const headlightMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3c4, emissiveIntensity: 1.5 });
  const hlGeo = new THREE.BoxGeometry(0.42, 0.14, 0.08);
  const hlL = new THREE.Mesh(hlGeo, headlightMat);
  hlL.position.set(-0.72, 0.66, 2.26);
  const hlR = hlL.clone();
  hlR.position.x = 0.72;
  root.add(hlL, hlR);

  const tailMat = new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xff1111, emissiveIntensity: 1.4 });
  const tlGeo = new THREE.BoxGeometry(0.55, 0.12, 0.08);
  const tlL = new THREE.Mesh(tlGeo, tailMat);
  tlL.position.set(-0.66, 0.7, -2.26);
  const tlR = tlL.clone();
  tlR.position.x = 0.66;
  root.add(tlL, tlR);

  const wheelGeo = new THREE.CylinderGeometry(0.39, 0.39, 0.3, 20);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.32, 12);
  rimGeo.rotateZ(Math.PI / 2);

  const wheelPositions = [
    [-1.08, 0.39, 1.38, true],
    [1.08, 0.39, 1.38, true],
    [-1.08, 0.39, -1.35, false],
    [1.08, 0.39, -1.35, false]
  ];

  const wheels = [];
  const frontPivots = [];

  for (const [wx, wy, wz, isFront] of wheelPositions) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, wy, wz);
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    pivot.add(tire, rim);
    root.add(pivot);
    wheels.push(tire);
    if (isFront) frontPivots.push(pivot);
  }

  if (username) {
    root.add(createNameSprite(username, hexColor));
  }

  root.userData = { wheels, frontPivots };
  return root;
}
