import * as THREE from "three";
import { approach, contactShadow, steel } from "./stage.js";

const CUP_FLOOR = 0.16;
const CUP_BRIM = 1.52;
const innerRadiusAt = height => 0.66 + 0.24 * Math.sqrt(Math.max(0, height) / CUP_BRIM);

const cupBody = () => {
  const outside = Array.from({ length: 24 }, (_, step) => {
    const height = (step / 23) * 1.62;
    return new THREE.Vector2(innerRadiusAt(height) + 0.075, height);
  });
  const lip = [[0.955, 1.655], [0.925, 1.665], [0.9, 1.65]].map(([x, y]) => new THREE.Vector2(x + 0.02, y));
  const inside = Array.from({ length: 24 }, (_, step) => {
    const height = 1.6 - (step / 23) * (1.6 - CUP_FLOOR);
    return new THREE.Vector2(innerRadiusAt(height), height);
  });
  const profile = [new THREE.Vector2(0, 0), new THREE.Vector2(0.68, 0), ...outside.slice(1), ...lip, ...inside, new THREE.Vector2(0, CUP_FLOOR)];
  return new THREE.LatheGeometry(profile, 96);
};

const cupHandle = () => {
  const path = new THREE.CatmullRomCurve3([[0.9, 1.34], [1.22, 1.38], [1.46, 1.12], [1.38, 0.72], [1.08, 0.46], [0.78, 0.42]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
  return new THREE.TubeGeometry(path, 60, 0.085, 20);
};

export class Cup {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(24, 1, 0.1, 100);
  #level = 0;
  #target = 0.6;
  #turn = 0;
  #turnTarget = 0;

  constructor(calm) {
    this.calm = calm;
    this.cup = new THREE.Group();
    const metal = steel({ roughness: 0.24, side: THREE.DoubleSide });
    this.coffee = new THREE.Mesh(new THREE.CircleGeometry(1, 72), new THREE.MeshPhysicalMaterial({ color: 0x2a1206, roughness: 0.12, clearcoat: 1 }));
    this.coffee.rotation.x = -Math.PI / 2;
    this.cup.add(new THREE.Mesh(cupBody(), metal), new THREE.Mesh(cupHandle(), metal), this.coffee);
    const shadow = contactShadow(3.7, 2.7, 0.8);
    shadow.position.set(0.2, 0.002, 0.12);
    this.scene.add(this.cup, shadow);
    this.scene.environmentRotation.set(0.35, 0, Math.PI);
    this.scene.environmentIntensity = 1.15;
    this.camera.position.set(0, 5.4, 6.1);
    this.camera.lookAt(0.12, 0.72, 0);
  }

  resize(width, height) {
    this.camera.aspect = width / height;
    this.camera.fov = width / height < 1.1 ? 30 : 24;
    this.camera.updateProjectionMatrix();
  }

  fill(level) {
    this.#target = level;
  }

  leanToward(x) {
    if (!this.calm) this.#turnTarget = x * 0.5;
  }

  update(now, elapsed) {
    const before = this.#level + this.#turn;
    this.#level = this.calm ? this.#target : approach(this.#level, this.#target, 7, elapsed);
    this.#turn = approach(this.#turn, this.#turnTarget, 5, elapsed);
    const height = CUP_FLOOR + 0.012 + this.#level * (CUP_BRIM - CUP_FLOOR - 0.12);
    this.coffee.position.y = height;
    this.coffee.scale.setScalar(innerRadiusAt(height) - 0.004);
    this.coffee.visible = this.#level > 0.006;
    this.cup.rotation.y = -0.5 + this.#turn;
    return Math.abs(this.#level + this.#turn - before) > 0.00003;
  }
}

const MINUTES_PER_TURN = 100;
const MAJOR_EVERY = 5;

export class MinuteWheel {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(20, 1, 0.1, 100);
  #position = 0;
  #target = -12;

  constructor(calm) {
    this.calm = calm;
    this.drum = new THREE.Group();
    this.drum.add(new THREE.Mesh(new THREE.CylinderGeometry(2.92, 2.92, 2.2, 160, 1, true), steel({ color: 0x4a4a52, roughness: 0.42 })));
    this.drum.add(this.#ribs(false), this.#ribs(true));
    this.scene.add(this.drum);
    const key = new THREE.DirectionalLight(0xffffff, 2);
    key.position.set(-1, 3, 6);
    this.scene.add(key);
  }

  #ribs(major) {
    const minutes = Array.from({ length: MINUTES_PER_TURN }, (_, minute) => minute).filter(minute => (minute % MAJOR_EVERY === 0) === major);
    const shape = new THREE.CapsuleGeometry(major ? 0.034 : 0.026, major ? 0.84 : 0.46, 6, 14);
    const material = major ? new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 }) : steel({ roughness: 0.3 });
    const ribs = new THREE.InstancedMesh(shape, material, minutes.length);
    const place = new THREE.Object3D();
    minutes.forEach((minute, index) => {
      const angle = (minute / MINUTES_PER_TURN) * Math.PI * 2;
      place.position.set(Math.sin(angle) * 2.94, 0, Math.cos(angle) * 2.94);
      place.updateMatrix();
      ribs.setMatrixAt(index, place.matrix);
    });
    return ribs;
  }

  resize(width, height) {
    this.camera.aspect = width / height;
    const halfWidthInView = Math.min(2.86, 0.62 * (width / height));
    const distance = 14;
    this.camera.fov = (360 / Math.PI) * Math.atan(halfWidthInView / this.camera.aspect / distance);
    this.camera.position.set(0, 0.7, distance);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
    this.pixelsPerMinute = (width / 2 / halfWidthInView) * 2.94 * ((Math.PI * 2) / MINUTES_PER_TURN);
  }

  turnTo(minutes) {
    this.#target = minutes;
  }

  update(now, elapsed) {
    const before = this.#position;
    this.#position = this.calm ? this.#target : approach(this.#position, this.#target, 16, elapsed);
    this.drum.rotation.y = (-this.#position / MINUTES_PER_TURN) * Math.PI * 2;
    return Math.abs(this.#position - before) > 0.0005;
  }
}

const WEEKS = 12;
const DAYS = 7;
const GREENS = ["#2a2a2e", "#0f4a2c", "#0b7a3c", "#26a641", "#39d353"];
const DAY_LEVELS = [
  "110021343213", "221133433444", "102133124443", "021121343234", "112033314344", "211223434443", "010112233140",
];

const tileGeometry = size => {
  const half = size / 2;
  const corner = 0.13;
  const shape = new THREE.Shape();
  shape.moveTo(-half + corner, -half);
  shape.lineTo(half - corner, -half);
  shape.quadraticCurveTo(half, -half, half, -half + corner);
  shape.lineTo(half, half - corner);
  shape.quadraticCurveTo(half, half, half - corner, half);
  shape.lineTo(-half + corner, half);
  shape.quadraticCurveTo(-half, half, -half, half - corner);
  shape.lineTo(-half, -half + corner);
  shape.quadraticCurveTo(-half, -half, -half + corner, -half);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 2.4, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 6 });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, -2.43, 0);
  return geometry;
};

export class Heatmap {
  scene = new THREE.Scene();
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -50, 100);
  #age = 0;
  #turn = 0;
  #turnTarget = 0;

  constructor(calm) {
    this.calm = calm;
    this.board = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(WEEKS + 0.7, 0.6, DAYS + 0.7), steel({ color: 0x9a9aa2, roughness: 0.38 }));
    base.position.y = -0.3;
    this.blocks = new THREE.InstancedMesh(tileGeometry(0.82), new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.1, clippingPlanes: [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.02)] }), WEEKS * DAYS);
    this.levels = DAY_LEVELS.flatMap(row => [...row].map(Number));
    this.levels.forEach((level, index) => this.blocks.setColorAt(index, new THREE.Color(GREENS[level])));
    this.board.add(base, this.blocks);
    const shadow = contactShadow(17.5, 12.5, 0.75);
    shadow.position.set(-0.2, -0.62, 0.5);
    this.scene.add(this.board, shadow);
    const sun = new THREE.DirectionalLight(0xffffff, 2.6);
    sun.position.set(-6, 9, 5);
    this.scene.add(sun);
    this.camera.position.set(8, 9.5, 12);
    this.camera.lookAt(0, 0.2, 0);
  }

  enter() {
    if (this.#age > 3) return;
    this.#age = this.calm ? 4 : 0;
  }

  resize(width, height) {
    const aspect = width / height;
    const halfHeight = Math.max(5.8, 8.6 / aspect);
    Object.assign(this.camera, { left: -halfHeight * aspect, right: halfHeight * aspect, top: halfHeight, bottom: -halfHeight });
    this.camera.updateProjectionMatrix();
  }

  leanToward(x) {
    if (!this.calm) this.#turnTarget = x * 0.28;
  }

  update(now, elapsed) {
    const growing = this.#age <= 3.2;
    this.#age += elapsed;
    const before = this.#turn;
    this.#turn = approach(this.#turn, this.#turnTarget, 5, elapsed);
    this.board.rotation.y = this.#turn;
    if (growing || !this.settled) this.#raise();
    this.settled = !growing;
    return growing || Math.abs(this.#turn - before) > 0.00003;
  }

  #raise() {
    const place = new THREE.Matrix4();
    this.levels.forEach((level, index) => {
      const week = index % WEEKS;
      const day = Math.floor(index / WEEKS);
      const age = Math.max(0, this.#age - 0.25 - week * 0.08 - day * 0.03);
      const risen = 1 - Math.exp(-5 * age);
      place.setPosition(week - (WEEKS - 1) / 2, 0.08 + level * 0.44 * risen, day - (DAYS - 1) / 2);
      this.blocks.setMatrixAt(index, place);
    });
    this.blocks.instanceMatrix.needsUpdate = true;
  }
}
