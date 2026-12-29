import * as THREE from "three";

const MAX_PIXEL_RATIO = 2;

const softbox = (color, strength, [width, height], position) => {
  const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide });
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  panel.position.set(...position);
  panel.lookAt(0, 0, 0);
  return panel;
};

const studio = () => {
  const room = new THREE.Scene();
  room.background = new THREE.Color(0x08080a);
  room.add(
    softbox("#ffffff", 9, [7, 3], [0, 6, 3]),
    softbox("#ffffff", 2.4, [5, 5], [1.5, 2, 9]),
    softbox("#4a7dff", 5, [3, 6], [-7, 0.5, 2]),
    softbox("#ffb35c", 5, [3, 6], [7, -0.5, 2]),
    softbox("#ff6fc0", 5, [6, 2.4], [0, -6, 3]),
    softbox("#ffffff", 14, [0.5, 6], [-4.2, 4, 5]),
    softbox("#ffffff", 10, [0.4, 5], [4.6, 3.4, 5]),
  );
  return room;
};

export class Stage {
  #views = [];
  #renderer;
  #width = 0;
  #height = 0;

  constructor() {
    this.#renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
    this.#renderer.toneMapping = THREE.NeutralToneMapping;
    this.#renderer.setClearColor(0, 0);
    this.#renderer.setPixelRatio(1);
    this.#renderer.setScissorTest(true);
    this.#renderer.localClippingEnabled = true;
    this.environment = new THREE.PMREMGenerator(this.#renderer).fromScene(studio(), 0.015).texture;
    this.#watchVisibility();
  }

  #watchVisibility() {
    this.visibility = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const view = this.#views.find(candidate => candidate.canvas === entry.target);
        view.visible = entry.isIntersecting;
        if (view.visible) view.actor.enter?.();
        view.stale = true;
      }
    }, { rootMargin: "80px" });
  }

  add(canvas, actor) {
    actor.scene.environment = this.environment;
    this.#views.push({ canvas, actor, paper: canvas.getContext("2d"), visible: false, stale: true });
    this.visibility.observe(canvas);
  }

  draw(now, elapsed) {
    for (const view of this.#views) {
      if (!view.visible) continue;
      const resized = this.#fit(view);
      const moved = view.actor.update(now, elapsed);
      if (resized || moved || view.stale) this.#paint(view);
      view.stale = false;
    }
  }

  #fit({ canvas, actor }) {
    const ratio = Math.min(MAX_PIXEL_RATIO, devicePixelRatio);
    const width = Math.round(canvas.clientWidth * ratio);
    const height = Math.round(canvas.clientHeight * ratio);
    if (canvas.width === width && canvas.height === height) return false;
    canvas.width = width;
    canvas.height = height;
    actor.resize(canvas.clientWidth, canvas.clientHeight);
    return true;
  }

  #paint({ canvas, actor, paper }) {
    const { width, height } = canvas;
    if (!width || !height) return;
    if (width > this.#width || height > this.#height) {
      this.#width = Math.max(width, this.#width);
      this.#height = Math.max(height, this.#height);
      this.#renderer.setSize(this.#width, this.#height, false);
    }
    this.#renderer.setViewport(0, 0, width, height);
    this.#renderer.setScissor(0, 0, width, height);
    this.#renderer.render(actor.scene, actor.camera);
    paper.clearRect(0, 0, width, height);
    paper.drawImage(this.#renderer.domElement, 0, this.#height - height, width, height, 0, 0, width, height);
  }
}

export const contactShadow = (width, depth, strength) => {
  const paper = document.createElement("canvas");
  paper.width = paper.height = 256;
  const ink = paper.getContext("2d");
  const fade = ink.createRadialGradient(128, 128, 0, 128, 128, 128);
  fade.addColorStop(0, `rgba(0,0,0,${strength})`);
  fade.addColorStop(0.45, `rgba(0,0,0,${strength * 0.55})`);
  fade.addColorStop(1, "rgba(0,0,0,0)");
  ink.fillStyle = fade;
  ink.fillRect(0, 0, 256, 256);
  const material = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(paper), transparent: true, depthWrite: false, toneMapped: false });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
  shadow.rotation.x = -Math.PI / 2;
  return shadow;
};

export const approach = (value, target, rate, elapsed) => target + (value - target) * Math.exp(-rate * elapsed);

export const steel = (options = {}) => new THREE.MeshPhysicalMaterial({ color: 0xd9d9de, metalness: 1, roughness: 0.27, ...options });
