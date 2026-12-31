import * as THREE from "three";
import { approach, steel } from "./stage.js";

const FULL_TURN = Math.PI * 2;
const BAND_RADIUS = 0.875;
const HALF_BAND = 0.125;
const HALF_DEPTH = 0.12;
const SQUARENESS = 3.4;
const PROFILE_POINTS = 56;
const ROUNDED_END = 0.022;
const PALETTE = ["#4A8BE5", "#F7A23A", "#1DB3A6", "#9D68F0", "#EF6B6B", "#F07EB8", "#A3E35B"];
const CHOPPED_ARCS = [52, 31, 24, 46, 28, 61, 22, 57, 39];

const profile = Array.from({ length: PROFILE_POINTS }, (_, index) => {
  const angle = (index / PROFILE_POINTS) * FULL_TURN;
  const squared = value => Math.sign(value) * Math.abs(value) ** (2 / SQUARENESS);
  return [HALF_BAND * squared(Math.cos(angle)), HALF_DEPTH * squared(Math.sin(angle))];
});

const onRing = (angle, [across, depth], scale) => {
  const radius = BAND_RADIUS + across * scale;
  return [Math.cos(angle) * radius, Math.sin(angle) * radius, depth * scale];
};

const stations = (from, to) => {
  const roundSteps = 6;
  const end = Math.min(ROUNDED_END, (to - from) / 4);
  const rounded = Array.from({ length: roundSteps }, (_, step) => {
    const turn = (step / roundSteps) * (Math.PI / 2);
    return { inset: end * (1 - Math.sin(turn)), scale: 1 - 0.14 * (1 - Math.cos(Math.PI / 2 - turn)) };
  });
  const bodySteps = Math.max(2, Math.ceil((to - from) / 0.035));
  const body = Array.from({ length: bodySteps + 1 }, (_, step) => ({ angle: from + end + ((to - from - 2 * end) * step) / bodySteps, scale: 1 }));
  return [
    ...rounded.map(({ inset, scale }) => ({ angle: from + inset, scale })),
    ...body,
    ...rounded.map(({ inset, scale }) => ({ angle: to - inset, scale })).reverse(),
  ];
};

const sectorGeometry = (from, to) => {
  const rows = stations(from, to);
  const positions = rows.flatMap(({ angle, scale }) => profile.flatMap(point => onRing(angle, point, scale)));
  const faces = [];
  for (let row = 0; row < rows.length - 1; row++) {
    for (let point = 0; point < PROFILE_POINTS; point++) {
      const next = (point + 1) % PROFILE_POINTS;
      const [a, b, c, d] = [row * PROFILE_POINTS + point, row * PROFILE_POINTS + next, (row + 1) * PROFILE_POINTS + point, (row + 1) * PROFILE_POINTS + next];
      faces.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
};

const cutFaceGeometry = (angle, scale) => {
  const geometry = new THREE.BufferGeometry();
  const rim = profile.map(point => onRing(angle, point, scale));
  const center = onRing(angle, [0, 0], scale);
  const triangles = rim.flatMap((point, index) => [...center, ...point, ...rim[(index + 1) % rim.length]]);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(triangles, 3));
  geometry.computeVertexNormals();
  return geometry;
};

const spread = (seed, salt) => {
  const value = Math.sin(seed * 127.1 + salt * 311.7) * 43758.5453;
  return (value - Math.floor(value)) * 2 - 1;
};

class Piece {
  loose = 0;
  target = 0;
  wait = 0;

  constructor(index, from, to, metal, cutColor) {
    const middle = (from + to) / 2;
    this.home = new THREE.Vector3(Math.cos(middle) * BAND_RADIUS, Math.sin(middle) * BAND_RADIUS, 0);
    this.body = new THREE.Group();
    const paint = new THREE.MeshBasicMaterial({ color: cutColor, side: THREE.DoubleSide, toneMapped: false });
    const proud = 0.0015;
    const parts = [
      new THREE.Mesh(sectorGeometry(from, to), metal),
      new THREE.Mesh(cutFaceGeometry(from, 0.87), new THREE.MeshBasicMaterial({ color: 0x5a5a60, side: THREE.DoubleSide })),
      new THREE.Mesh(cutFaceGeometry(to, 0.87), new THREE.MeshBasicMaterial({ color: 0x5a5a60, side: THREE.DoubleSide })),
      new THREE.Mesh(cutFaceGeometry(from - proud, 0.76), paint),
      new THREE.Mesh(cutFaceGeometry(to + proud, 0.76), paint),
    ];
    for (const part of parts) {
      part.geometry.translate(-this.home.x, -this.home.y, 0);
      this.body.add(part);
    }
    const push = 0.75 + 0.5 * Math.abs(spread(index, 1));
    this.flight = this.home.clone().multiplyScalar(push).add(new THREE.Vector3(0.35 * spread(index, 2), 0.35 * spread(index, 3), 0.9 * spread(index, 4)));
    this.tumble = new THREE.Vector3(1.5 * spread(index, 5), 1.5 * spread(index, 6), 0.9 * spread(index, 7));
    this.phase = index * 1.7;
  }

  update(now, elapsed, drifts) {
    this.wait -= elapsed;
    if (this.wait <= 0) this.loose = approach(this.loose, this.target, this.target === 0 ? 11 : 5, elapsed);
    if (Math.abs(this.loose - this.target) < 0.0004) this.loose = this.target;
    const sway = drifts ? 0.09 * this.loose : 0;
    this.body.position.copy(this.home).addScaledVector(this.flight, this.loose);
    this.body.position.y += sway * Math.sin(now / 1100 + this.phase);
    this.body.position.z += sway * Math.cos(now / 1400 + this.phase);
    this.body.rotation.set(
      this.tumble.x * this.loose + sway * Math.sin(now / 1700 + this.phase),
      this.tumble.y * this.loose + sway * Math.cos(now / 1500 + this.phase),
      this.tumble.z * this.loose,
    );
    return this.loose !== this.target || (drifts && this.loose > 0);
  }

  dispose() {
    this.body.traverse(part => part.geometry?.dispose());
  }
}

const frostedBall = () => {
  const paper = document.createElement("canvas");
  paper.width = paper.height = 256;
  const ink = paper.getContext("2d");
  const silver = ink.createLinearGradient(0, 0, 0, 256);
  silver.addColorStop(0, "#fbf7fa");
  silver.addColorStop(0.4, "#d5c9d2");
  silver.addColorStop(1, "#8d8089");
  ink.fillStyle = silver;
  ink.fillRect(0, 0, 256, 256);
  const color = document.createElement("canvas");
  color.width = color.height = 256;
  const glow = color.getContext("2d");
  const spectrum = glow.createLinearGradient(20, 0, 236, 0);
  [["#4f7df0", 0], ["#a560e6", 0.3], ["#ff66be", 0.52], ["#ff8d74", 0.75], ["#f2b05c", 1]].forEach(([stop, at]) => spectrum.addColorStop(at, stop));
  glow.fillStyle = spectrum;
  glow.fillRect(0, 0, 256, 256);
  glow.globalCompositeOperation = "destination-in";
  const rise = glow.createLinearGradient(0, 96, 0, 190);
  rise.addColorStop(0, "rgba(0,0,0,0)");
  rise.addColorStop(1, "rgba(0,0,0,.94)");
  glow.fillStyle = rise;
  glow.fillRect(0, 0, 256, 256);
  ink.drawImage(color, 0, 0);
  const edge = ink.createRadialGradient(128, 128, 88, 128, 128, 128);
  edge.addColorStop(0, "rgba(20,8,24,0)");
  edge.addColorStop(1, "rgba(20,8,24,.5)");
  ink.fillStyle = edge;
  ink.fillRect(0, 0, 256, 256);
  const matcap = new THREE.CanvasTexture(paper);
  matcap.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.SphereGeometry(0.37, 64, 48), new THREE.MeshMatcapMaterial({ matcap, toneMapped: false }));
};

class RingActor {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(26, 1, 10, 20000);
  ring = new THREE.Group();
  dial = new THREE.Group();
  pieces = [];
  lean = { x: 0, y: 0 };
  leanTarget = { x: 0, y: 0 };

  constructor(calm) {
    this.calm = calm;
    this.ring.add(this.dial);
    this.scene.add(this.ring);
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
    this.camera.aspect = width / height;
    this.camera.position.z = height / 2 / Math.tan((this.camera.fov * Math.PI) / 360);
    this.camera.updateProjectionMatrix();
    this.place();
  }

  leanToward(x, y) {
    if (!this.calm) this.leanTarget = { x: y * 0.38, y: x * 0.5 };
  }

  settleLean(elapsed) {
    const before = this.lean.x + this.lean.y;
    this.lean.x = approach(this.lean.x, this.leanTarget.x, 6, elapsed);
    this.lean.y = approach(this.lean.y, this.leanTarget.y, 6, elapsed);
    return Math.abs(this.lean.x + this.lean.y - before) > 0.00004;
  }

  cut(arcs) {
    this.pieces.forEach(piece => {
      this.dial.remove(piece.body);
      piece.dispose();
    });
    let from = Math.PI / 2;
    this.pieces = arcs.map(({ share, metal, color }, index) => {
      const to = from - share * FULL_TURN;
      const piece = new Piece(index, to, from, metal, color);
      from = to;
      this.dial.add(piece.body);
      return piece;
    });
  }
}

export class HeroRing extends RingActor {
  #press = 0;
  #pressTarget = 0;
  #second = 0;
  #turn = 0;

  constructor(letter, ball, clock, calm) {
    super(calm);
    this.letter = letter;
    this.button = ball;
    this.clock = clock;
    const metal = steel();
    const degrees = CHOPPED_ARCS.reduce((sum, arc) => sum + arc, 0);
    this.cut(CHOPPED_ARCS.map((arc, index) => ({ share: arc / degrees, metal, color: PALETTE[index % PALETTE.length] })));
    this.ballMesh = frostedBall();
    this.ring.add(this.ballMesh);
    this.pieces.forEach(piece => {
      piece.loose = calm ? HeroRing.CHOPPED : 2.6;
      piece.target = HeroRing.CHOPPED;
    });
  }

  static CHOPPED = 0.3;

  lock(locked) {
    this.pieces.forEach((piece, index) => {
      piece.target = locked ? 0 : HeroRing.CHOPPED;
      piece.wait = this.calm ? 0 : index * 0.045;
      if (this.calm) piece.loose = piece.target;
    });
  }

  press(down) {
    this.#pressTarget = down ? 1 : 0;
  }

  place() {
    const frame = this.letter.offsetParent.getBoundingClientRect();
    const box = this.letter.getBoundingClientRect();
    const size = parseFloat(getComputedStyle(this.letter).fontSize);
    const radius = size * 0.375;
    const x = box.left - frame.left + box.width / 2;
    const y = box.bottom - frame.top - size * 0.345;
    this.ring.position.set(x - this.width / 2, this.height / 2 - y, 0);
    this.ring.scale.setScalar(radius);
    const reach = Math.max(56, radius * 0.95);
    Object.assign(this.button.style, { left: `${x}px`, top: `${y}px`, width: `${reach}px`, height: `${reach}px` });
  }

  update(now, elapsed) {
    const drifting = this.pieces.map(piece => piece.update(now, elapsed, !this.calm)).some(Boolean);
    const leaning = this.settleLean(elapsed);
    this.#press = approach(this.#press, this.#pressTarget, 24, elapsed);
    if (!this.calm) {
      this.#second = Math.floor(this.clock.total);
      this.#turn = approach(this.#turn, (-this.#second * FULL_TURN) / 60, 16, elapsed);
      this.dial.rotation.z = this.#turn;
    }
    this.ballMesh.position.z = -0.24 * this.#press;
    this.ring.rotation.set(0.1 + this.lean.x, -0.12 + this.lean.y, 0);
    return drifting || leaning || this.#press > 0.001 || this.clock.running;
  }
}

export class VisitRing extends RingActor {
  constructor(calm) {
    super(calm);
    this.ballMesh = frostedBall();
    this.ring.add(this.ballMesh);
    this.show([]);
  }

  show(shares) {
    const arcs = shares.length ? shares : [{ share: 1, color: "#d9d9de" }];
    this.cut(arcs.map(({ share, color }) => ({ share, color, metal: steel({ color, roughness: 0.3 }) })));
    this.pieces.forEach((piece, index) => {
      piece.loose = this.calm || !shares.length ? 0 : 0.8;
      piece.target = shares.length > 1 ? 0.045 : 0;
      piece.wait = index * 0.07;
      if (this.calm) piece.loose = piece.target;
    });
  }

  place() {
    this.ring.scale.setScalar(Math.min(this.width, this.height) * 0.4);
  }

  update(now, elapsed) {
    const moving = this.pieces.map(piece => piece.update(now, elapsed, false)).some(Boolean);
    const leaning = this.settleLean(elapsed);
    this.ring.rotation.set(-0.5 + this.lean.x, 0.38 + this.lean.y, 0);
    return moving || leaning;
  }
}
