import * as THREE from 'three';
import {
  WORLD, PITS, WINDMILLS, ANNEXES, PYRAMIDS, MOUNDS, TOOLS, WALLS, INSPECTABLES,
  heightAt, baseTerrain, pitDepthAt, resolveCollisions,
} from './territoryConfig';
import type { ToolConfig } from './territoryConfig';

export type Quality = 'low' | 'medium' | 'high';

export interface InspectTarget { id: string; title: string; description: string; kind: string; }

export interface EngineCallbacks {
  onReady: () => void;
  onTargetChange: (target: InspectTarget | null) => void;
  onToggleInspect: (target: InspectTarget) => void;
  onEscape: () => void;
  onLockChange: (locked: boolean) => void;
  onLockError: () => void;
  onReset: () => void;
  onFatal: (message: string) => void;
}

interface RuntimeInspect extends InspectTarget { x: number; z: number; ty: number; maxDist: number; }

const TOOL_TITLES: Record<string, string> = { shovel: 'Лопата', pickaxe: 'Кирка', bucket: 'Ведро', stake: 'Разметочный колышек' };
const TOOL_DESC: Record<string, string> = Object.fromEntries(INSPECTABLES.filter((i) => ['shovel', 'pickaxe', 'bucket', 'stake'].includes(i.kind)).map((i) => [i.kind, i.description]));

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
function valueNoise(x: number, y: number): number {
  const xi = Math.floor(x); const yi = Math.floor(y);
  const xf = x - xi; const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf); const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi); const b = hash2(xi + 1, yi); const c = hash2(xi, yi + 1); const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTexture(size: number, draw: (ctx: CanvasRenderingContext2D, s: number) => void, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeTextures() {
  const plaster = canvasTexture(256, (ctx, s) => {
    const rnd = mulberry32(11);
    ctx.fillStyle = '#c79d7d'; ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i++) {
      const x = rnd() * s; const y = rnd() * s; const w = 1 + rnd() * 16; const h = 1 + rnd() * 9;
      const v = rnd();
      ctx.fillStyle = v > 0.5 ? `rgba(255,231,201,${0.03 + rnd() * 0.07})` : `rgba(74,45,32,${0.03 + rnd() * 0.08})`;
      ctx.fillRect(x, y, w, h);
    }
    ctx.strokeStyle = 'rgba(80,48,34,.16)'; ctx.lineWidth = 1;
    for (let i = 0; i < 14; i++) {
      ctx.beginPath(); let x = rnd() * s; let y = rnd() * s; ctx.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += (rnd() - 0.5) * 34; y += 6 + rnd() * 18; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    const g = ctx.createLinearGradient(0, s * 0.6, 0, s); g.addColorStop(0, 'rgba(70,42,30,0)'); g.addColorStop(1, 'rgba(70,42,30,.22)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
  });
  const wood = canvasTexture(128, (ctx, s) => {
    const rnd = mulberry32(23);
    ctx.fillStyle = '#4b3527'; ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 70; i++) {
      const x = rnd() * s; ctx.strokeStyle = rnd() > 0.5 ? `rgba(20,12,8,${0.16 + rnd() * 0.22})` : `rgba(150,108,74,${0.08 + rnd() * 0.15})`;
      ctx.lineWidth = 0.5 + rnd() * 1.6; ctx.beginPath(); ctx.moveTo(x, 0); ctx.bezierCurveTo(x + (rnd() - 0.5) * 10, s * 0.33, x + (rnd() - 0.5) * 12, s * 0.66, x + (rnd() - 0.5) * 7, s); ctx.stroke();
    }
  }, 1, 2);
  const stone = canvasTexture(256, (ctx, s) => {
    const rnd = mulberry32(37);
    ctx.fillStyle = '#8f6e58'; ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = rnd() > 0.5 ? `rgba(220,185,150,${0.04 + rnd() * 0.09})` : `rgba(54,34,24,${0.05 + rnd() * 0.11})`;
      const r = 1 + rnd() * 12; ctx.beginPath(); ctx.ellipse(rnd() * s, rnd() * s, r, r * (0.4 + rnd() * 0.6), rnd() * 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(40,24,17,.24)'; ctx.lineWidth = 1.2;
    for (let i = 0; i < 18; i++) { const y = rnd() * s; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(s, y + (rnd() - 0.5) * 16); ctx.stroke(); }
  }, 2, 1);
  return { plaster, wood, stone };
}

export class TerritoryEngine {
  private canvas: HTMLCanvasElement;
  private cb: EngineCallbacks;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private sun!: THREE.DirectionalLight;
  private hemi!: THREE.HemisphereLight;
  private dust!: THREE.Points;
  private dustBase: Float32Array = new Float32Array(0);
  private dustCount = 700;
  private sails: { group: THREE.Group; speed: number }[] = [];
  private inspectables: RuntimeInspect[] = [];
  private currentTarget: InspectTarget | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private raf = 0;
  private disposed = false;
  private readySent = false;
  private quality: Quality = 'medium';
  private sensitivity = 1;
  private active = false;
  private lookGuardUntil = 0;
  private yaw = WORLD.start.yaw;
  private pitch = WORLD.start.pitch;
  private player = { x: WORLD.start.x, z: WORLD.start.z };
  private vel = new THREE.Vector2();
  private keys = new Set<string>();
  private joystick = { x: 0, y: 0 };
  private bobPhase = 0;
  private elapsed = 0;
  private pointerLocked = false;
  private dragLook: { id: number; x: number; y: number; type: string } | null = null;
  private audio: { ctx: AudioContext; gain: GainNode; source: AudioBufferSourceNode } | null = null;
  private soundOn = false;
  private tmpV1 = new THREE.Vector3();
  private tmpV2 = new THREE.Vector3();
  private tmpDir = new THREE.Vector3();
  private onKeyDownBound = (e: KeyboardEvent) => this.onKeyDown(e);
  private onKeyUpBound = (e: KeyboardEvent) => this.onKeyUp(e);
  private onMouseMoveBound = (e: MouseEvent) => this.onMouseMove(e);
  private onLockChangeBound = () => this.onLockChange();
  private onLockErrorBound = () => this.cb.onLockError();
  private onCanvasPointerDownBound = (e: PointerEvent) => this.onCanvasPointerDown(e);
  private onCanvasPointerMoveBound = (e: PointerEvent) => this.onCanvasPointerMove(e);
  private onCanvasPointerUpBound = (e: PointerEvent) => this.onCanvasPointerUp(e);

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks, quality: Quality = 'medium') {
    this.canvas = canvas;
    this.cb = callbacks;
    this.quality = quality;
    this.init();
  }

  private init() {
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    } catch (error) {
      this.cb.onFatal('Не удалось создать WebGL-контекст.');
      throw error;
    }
    const w = Math.max(320, this.canvas.clientWidth || this.canvas.parentElement?.clientWidth || 960);
    const h = Math.max(240, this.canvas.clientHeight || this.canvas.parentElement?.clientHeight || 540);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality === 'low' ? 1 : this.quality === 'medium' ? 1.35 : 2));
    this.renderer.setSize(w, h, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x2b2028);
    this.scene.fog = new THREE.FogExp2(WORLD.fogColor, 0.0044);
    this.camera = new THREE.PerspectiveCamera(68, w / h, 0.08, 700);
    this.camera.rotation.order = 'YXZ';

    const textures = makeTextures();
    const mats = this.createMaterials(textures);
    this.buildSky();
    this.buildLights();
    this.buildGround(mats);
    this.buildPitLinings(mats);
    this.buildWindmills(mats);
    this.buildAnnexes(mats);
    this.buildPyramids(mats);
    this.buildMoundsAndWalls(mats);
    this.buildTools(mats);
    this.buildDust();
    this.buildInspectables();
    this.applyQuality(this.quality, true);
    this.updateCamera(0);
    this.bindEvents();
    this.loop();
  }

  private createMaterials(tex: { plaster: THREE.CanvasTexture; wood: THREE.CanvasTexture; stone: THREE.CanvasTexture }) {
    return {
      plaster: new THREE.MeshStandardMaterial({ map: tex.plaster, color: 0xe2b999, roughness: 0.94, metalness: 0 }),
      plasterShade: new THREE.MeshStandardMaterial({ map: tex.plaster, color: 0xb88e72, roughness: 0.96 }),
      wood: new THREE.MeshStandardMaterial({ map: tex.wood, color: 0xcdb29d, roughness: 0.9 }),
      woodDark: new THREE.MeshStandardMaterial({ map: tex.wood, color: 0x8a6c58, roughness: 0.92 }),
      woodPale: new THREE.MeshStandardMaterial({ map: tex.wood, color: 0xd7b38c, roughness: 0.86 }),
      stone: new THREE.MeshStandardMaterial({ map: tex.stone, color: 0xc19b82, roughness: 0.98 }),
      sandstone: new THREE.MeshStandardMaterial({ map: tex.plaster, color: 0xd0a17f, roughness: 1, flatShading: true }),
      gold: new THREE.MeshStandardMaterial({ color: 0xd6ad73, roughness: 0.48, metalness: 0.35 }),
      earth: new THREE.MeshStandardMaterial({ color: 0x6f4532, roughness: 1 }),
      earthDark: new THREE.MeshStandardMaterial({ color: 0x4a2d21, roughness: 1 }),
      earthFloor: new THREE.MeshStandardMaterial({ color: 0x593628, roughness: 1 }),
      metal: new THREE.MeshStandardMaterial({ color: 0x9a9c9e, roughness: 0.48, metalness: 0.62 }),
      metalDark: new THREE.MeshStandardMaterial({ color: 0x53565a, roughness: 0.58, metalness: 0.55, side: THREE.DoubleSide }),
      dark: new THREE.MeshStandardMaterial({ color: 0x1a120e, roughness: 1 }),
      rope: new THREE.LineBasicMaterial({ color: 0xe4d2b0, transparent: true, opacity: 0.62 }),
      flag: new THREE.MeshStandardMaterial({ color: 0xd07a4c, roughness: 0.8, side: THREE.DoubleSide }),
    };
  }

  private buildSky() {
    const sunDir = new THREE.Vector3(...WORLD.sunDirection).normalize();
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x2f2b44) }, midColor: { value: new THREE.Color(0x9a6a80) }, horizonColor: { value: new THREE.Color(0xf0a374) },
        lowColor: { value: new THREE.Color(0x8d5147) }, sunColor: { value: new THREE.Color(0xffd29a) }, sunDir: { value: sunDir },
      },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize((modelMatrix * vec4(position, 1.0)).xyz); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        varying vec3 vDir; uniform vec3 topColor; uniform vec3 midColor; uniform vec3 horizonColor; uniform vec3 lowColor; uniform vec3 sunColor; uniform vec3 sunDir;
        void main(){
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.22, h));
          col = mix(col, topColor, smoothstep(0.18, 0.72, h));
          col = mix(col, lowColor, smoothstep(0.0, -0.22, h));
          float s = max(dot(d, normalize(sunDir)), 0.0);
          float disc = smoothstep(0.99935, 0.99972, s);
          float glow = pow(s, 260.0) * 0.65 + pow(s, 28.0) * 0.28 + pow(s, 5.0) * 0.07;
          col += sunColor * (disc * 2.1 + glow);
          vec3 dh = normalize(vec3(d.x, 0.0, d.z)); vec3 sh = normalize(vec3(sunDir.x, 0.0, sunDir.z));
          float toward = pow(max(dot(dh, sh), 0.0), 3.0);
          float band = exp(-abs(h) * 14.0) * (0.28 + 0.72 * toward);
          col = mix(col, vec3(1.0, 0.70, 0.46), band * 0.32);
          // мягкие горизонтальные облачные полосы
          float clouds = sin(d.x * 9.0 + d.z * 4.0 + h * 55.0) * 0.5 + 0.5;
          clouds = smoothstep(0.64, 0.9, clouds) * smoothstep(0.02, 0.12, h) * (1.0 - smoothstep(0.2, 0.42, h));
          col = mix(col, vec3(0.95, 0.68, 0.62), clouds * 0.18);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(480, 40, 24), material);
    sky.renderOrder = -10;
    this.scene.add(sky);
  }

  private buildLights() {
    this.hemi = new THREE.HemisphereLight(0xe6aaa5, 0x563425, 1.12);
    this.scene.add(this.hemi);
    const sunDir = new THREE.Vector3(...WORLD.sunDirection).normalize();
    this.sun = new THREE.DirectionalLight(0xffb27e, 3.1);
    this.sun.position.copy(sunDir).multiplyScalar(130).add(new THREE.Vector3(0, 22, 6));
    this.sun.target.position.set(0, 0, -8);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const cam = this.sun.shadow.camera as THREE.OrthographicCamera;
    cam.left = -62; cam.right = 62; cam.top = 62; cam.bottom = -62; cam.near = 10; cam.far = 320;
    this.sun.shadow.bias = -0.0007;
    this.sun.shadow.normalBias = 0.045;
    this.scene.add(this.sun); this.scene.add(this.sun.target);
    const fill = new THREE.DirectionalLight(0x91a7c7, 0.32);
    fill.position.set(40, 35, 50);
    this.scene.add(fill);
  }

  private buildGround(mats: ReturnType<TerritoryEngine['createMaterials']>) {
    // Дальний фон за пределами детального рельефа.
    const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(900, 900, 1, 1), new THREE.MeshStandardMaterial({ color: 0x3a261f, roughness: 1 }));
    backdrop.rotation.x = -Math.PI / 2; backdrop.position.y = -1.2; backdrop.receiveShadow = false;
    this.scene.add(backdrop);

    const segments = 236;
    const geo = new THREE.PlaneGeometry(WORLD.terrainSize, WORLD.terrainSize, segments, segments);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const cA = new THREE.Color(0x74462f); const cB = new THREE.Color(0xa26a46); const cC = new THREE.Color(0xc48a5c); const cDark = new THREE.Color(0x3e281f); const col = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i); const z = pos.getZ(i);
      const y = heightAt(x, z);
      pos.setY(i, y);
      const depth = pitDepthAt(x, z);
      const n1 = valueNoise(x * 0.055 + 7.3, z * 0.055 - 2.1);
      const n2 = valueNoise(x * 0.23 - 4.1, z * 0.23 + 9.6);
      const n3 = valueNoise(x * 0.9 + 1.7, z * 0.9 + 3.3);
      const r = Math.hypot(x, z);
      col.copy(cA).lerp(cB, THREE.MathUtils.clamp(n1 * 1.15 - 0.08, 0, 1));
      if (y > 2.4) col.lerp(cC, THREE.MathUtils.clamp((y - 2.4) / 7.5, 0, 0.5) * (0.5 + n2 * 0.5));
      col.multiplyScalar(0.86 + n2 * 0.22 + (n3 - 0.5) * 0.08);
      if (r < 36) col.lerp(new THREE.Color(0x8a5538), 0.12);
      if (depth > 0.03) col.lerp(cDark, THREE.MathUtils.clamp(depth * 0.3, 0, 0.66));
      colors[i * 3] = col.r; colors[i * 3 + 1] = col.g; colors[i * 3 + 2] = col.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }));
    ground.receiveShadow = true;
    this.scene.add(ground);
    void mats;
  }

  /** Чёткие земляные стенки и полы раскопов поверх сглаженного рельефа: делают прямоугольные углубления читаемыми. */
  private buildPitLinings(mats: ReturnType<TerritoryEngine['createMaterials']>) {
    const t = 0.26;
    for (const p of PITS) {
      const baseRim = baseTerrain(p.cx, p.cz);
      const topY = p.id === 'nested' ? baseRim - 1.8 : baseRim;
      const floorY = topY - p.depth;
      const h = topY - floorY + 0.16;
      const cy = (topY + floorY) / 2 + 0.02;
      // северная и южная стенки
      this.addMesh(this.scene, new THREE.BoxGeometry(p.hw * 2, h, t), mats.earthDark, p.cx, cy, p.cz - p.hd + t / 2, true, true);
      this.addMesh(this.scene, new THREE.BoxGeometry(p.hw * 2, h, t), mats.earthDark, p.cx, cy, p.cz + p.hd - t / 2, true, true);
      // западная и восточная стенки
      this.addMesh(this.scene, new THREE.BoxGeometry(t, h, p.hd * 2 - t * 2), mats.earthDark, p.cx - p.hw + t / 2, cy, p.cz, true, true);
      this.addMesh(this.scene, new THREE.BoxGeometry(t, h, p.hd * 2 - t * 2), mats.earthDark, p.cx + p.hw - t / 2, cy, p.cz, true, true);
      // пол (у основного раскопа его перекрывает внутренняя терраса, поэтому пол только у остальных)
      if (p.id !== 'main') {
        this.addMesh(this.scene, new THREE.BoxGeometry(p.hw * 2 - t * 2, 0.1, p.hd * 2 - t * 2), mats.earthFloor, p.cx, floorY + 0.05, p.cz, false, true);
      }
      // тёмная бровка по верхнему краю для контраста
      const rimMat = mats.earth;
      this.addMesh(this.scene, new THREE.BoxGeometry(p.hw * 2 + 0.24, 0.12, 0.24), rimMat, p.cx, topY + 0.03, p.cz - p.hd - 0.02);
      this.addMesh(this.scene, new THREE.BoxGeometry(p.hw * 2 + 0.24, 0.12, 0.24), rimMat, p.cx, topY + 0.03, p.cz + p.hd + 0.02);
      this.addMesh(this.scene, new THREE.BoxGeometry(0.24, 0.12, p.hd * 2 + 0.24), rimMat, p.cx - p.hw - 0.02, topY + 0.03, p.cz);
      this.addMesh(this.scene, new THREE.BoxGeometry(0.24, 0.12, p.hd * 2 + 0.24), rimMat, p.cx + p.hw + 0.02, topY + 0.03, p.cz);
    }
  }

  private addMesh(parent: THREE.Object3D, geo: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0, cast = false, receive = false): THREE.Mesh {
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, y, z); mesh.castShadow = cast; mesh.receiveShadow = receive;
    parent.add(mesh);
    return mesh;
  }

  private buildWindmills(mats: ReturnType<TerritoryEngine['createMaterials']>) {
    for (const cfg of WINDMILLS) {
      const g = new THREE.Group();
      const baseY = baseTerrain(cfg.x, cfg.z);
      g.position.set(cfg.x, baseY, cfg.z);
      g.scale.setScalar(cfg.scale);
      g.rotation.y = cfg.rotY;
      this.addMesh(g, new THREE.CylinderGeometry(3.9, 4.35, 0.7, 18), mats.plasterShade, 0, 0.25, 0, true, true);
      this.addMesh(g, new THREE.CylinderGeometry(2.45, 3.4, 9.4, 16), mats.plaster, 0, 5.3, 0, true, true);
      this.addMesh(g, new THREE.CylinderGeometry(2.6, 2.62, 0.36, 16), mats.woodDark, 0, 9.9, 0, true);
      this.addMesh(g, new THREE.ConeGeometry(3.15, 2.9, 16), mats.woodDark, 0, 11.45, 0, true);
      this.addMesh(g, new THREE.ConeGeometry(0.5, 0.8, 8), mats.metalDark, 0, 13.15, 0);
      // дверь и окна на обращённой к зрителю стороне (+z)
      this.addMesh(g, new THREE.BoxGeometry(1.25, 2.1, 0.18), mats.dark, 0, 1.8, 3.16);
      this.addMesh(g, new THREE.BoxGeometry(1.5, 0.18, 0.24), mats.woodDark, 0, 2.94, 3.17);
      this.addMesh(g, new THREE.BoxGeometry(0.55, 0.85, 0.12), mats.dark, 0, 5.7, 2.92);
      this.addMesh(g, new THREE.BoxGeometry(0.55, 0.85, 0.12), mats.dark, 0, 8.0, 2.66);
      // ось и крылья
      const hub = this.addMesh(g, new THREE.CylinderGeometry(0.34, 0.4, 1.3, 10), mats.woodDark, 0, 9.05, 3.45);
      hub.rotation.x = Math.PI / 2;
      const sails = new THREE.Group();
      sails.position.set(0, 9.05, 4.16);
      for (let i = 0; i < 4; i++) {
        const arm = new THREE.Group();
        arm.rotation.z = i * Math.PI / 2;
        this.addMesh(arm, new THREE.BoxGeometry(0.22, 7.5, 0.16), mats.woodDark, 0, 3.95, 0, true);
        this.addMesh(arm, new THREE.BoxGeometry(0.1, 6.7, 0.1), mats.woodDark, -0.9, 4.1, 0.04);
        this.addMesh(arm, new THREE.BoxGeometry(0.1, 6.7, 0.1), mats.woodDark, 0.9, 4.1, 0.04);
        for (let j = 0; j < 10; j++) {
          this.addMesh(arm, new THREE.BoxGeometry(1.82, 0.075, 0.065), mats.wood, 0, 1.05 + j * 0.66, 0.04);
        }
        this.addMesh(arm, new THREE.BoxGeometry(0.12, 0.12, 0.55), mats.woodDark, 0, 0.9, 0);
        sails.add(arm);
      }
      const cap = this.addMesh(sails, new THREE.CylinderGeometry(0.46, 0.46, 0.42, 10), mats.woodDark, 0, 0, 0.06);
      cap.rotation.x = Math.PI / 2;
      g.add(sails);
      this.sails.push({ group: sails, speed: cfg.speed });
      this.scene.add(g);
    }
  }

  private buildAnnexes(mats: ReturnType<TerritoryEngine['createMaterials']>) {
    for (const a of ANNEXES) {
      const g = new THREE.Group();
      g.position.set(a.x, baseTerrain(a.x, a.z), a.z);
      const h = a.h;
      this.addMesh(g, new THREE.BoxGeometry(a.w + 0.8, 0.32, a.d + 0.8), mats.plasterShade, 0, 0.14, 0, false, true);
      this.addMesh(g, new THREE.BoxGeometry(a.w, h, a.d), mats.plaster, 0, 0.28 + h / 2, 0, true, true);
      // плоская кровля с выносом над колоннадой
      this.addMesh(g, new THREE.BoxGeometry(a.w + 0.9, 0.32, a.d + 1.5), mats.stone, 0, 0.28 + h + 0.16, 0.35, true);
      this.addMesh(g, new THREE.BoxGeometry(a.w + 1.1, 0.16, a.d + 1.7), mats.woodDark, 0, 0.28 + h + 0.4, 0.35, true);
      const colCount = a.columns;
      for (let i = 0; i < colCount; i++) {
        const x = colCount === 1 ? 0 : -a.w * 0.4 + (i / (colCount - 1)) * a.w * 0.8;
        this.addMesh(g, new THREE.CylinderGeometry(0.25, 0.3, h, 10), mats.plasterShade, x, 0.28 + h / 2, a.d / 2 + 0.72, true, true);
        this.addMesh(g, new THREE.BoxGeometry(0.7, 0.2, 0.7), mats.stone, x, 0.38, a.d / 2 + 0.72);
        this.addMesh(g, new THREE.BoxGeometry(0.74, 0.22, 0.74), mats.stone, x, 0.28 + h - 0.12, a.d / 2 + 0.72);
      }
      // тёмный проём и окна
      this.addMesh(g, new THREE.BoxGeometry(1.45, h * 0.74, 0.12), mats.dark, 0, 0.28 + h * 0.37, a.d / 2 + 0.02);
      this.addMesh(g, new THREE.BoxGeometry(0.72, 0.78, 0.1), mats.dark, -a.w * 0.32, 0.28 + h * 0.6, a.d / 2 + 0.02);
      this.addMesh(g, new THREE.BoxGeometry(0.72, 0.78, 0.1), mats.dark, a.w * 0.32, 0.28 + h * 0.6, a.d / 2 + 0.02);
      // ступени
      this.addMesh(g, new THREE.BoxGeometry(2.2, 0.16, 0.85), mats.stone, 0, 0.1, a.d / 2 + 0.65);
      this.addMesh(g, new THREE.BoxGeometry(1.8, 0.16, 0.5), mats.stone, 0, 0.26, a.d / 2 + 0.45);
      // тёплый фонарь у входа
      const lamp = this.addMesh(g, new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffc27d }), -a.w * 0.2, 0.28 + h * 0.72, a.d / 2 + 0.2);
      lamp.castShadow = false;
      if (a.id !== 'annex-left') {
        const pt = new THREE.PointLight(0xffb06a, 5.5, 11, 2);
        pt.position.set(-a.w * 0.2, 0.28 + h * 0.68, a.d / 2 + 0.9);
        g.add(pt);
      }
      // боковая пристройка-навес для правой постройки
      if (a.id === 'annex-right') {
        this.addMesh(g, new THREE.BoxGeometry(3.2, h * 0.72, a.d * 0.75), mats.plasterShade, -a.w / 2 - 1.45, 0.28 + h * 0.36, 0.2, true, true);
        this.addMesh(g, new THREE.BoxGeometry(3.8, 0.24, a.d * 0.9), mats.woodDark, -a.w / 2 - 1.45, 0.28 + h * 0.72 + 0.12, 0.2, true);
      }
      this.scene.add(g);
    }
  }

  private buildPyramids(mats: ReturnType<TerritoryEngine['createMaterials']>) {
    for (const p of PYRAMIDS) {
      const g = new THREE.Group();
      const baseY = baseTerrain(p.x, p.z);
      g.position.set(p.x, baseY - 0.5, p.z);
      const r = p.base / Math.SQRT2;
      const body = this.addMesh(g, new THREE.ConeGeometry(r, p.height, 4, 1), mats.sandstone, 0, p.height / 2, 0, !!p.close, false);
      body.rotation.y = Math.PI / 4;
      const cap = this.addMesh(g, new THREE.ConeGeometry(r * 0.13, p.height * 0.11, 4, 1), mats.gold, 0, p.height + p.height * 0.045, 0, false, false);
      cap.rotation.y = Math.PI / 4;
      // вторая ступень у ближней пирамиды
      if (p.close) {
        this.addMesh(g, new THREE.ConeGeometry(r * 0.55, p.height * 0.42, 4, 1), mats.plasterShade, r * 0.38, p.height * 0.21, r * 0.26, true).rotation.y = Math.PI / 4;
      }
      this.scene.add(g);
    }
  }

  private buildMoundsAndWalls(mats: ReturnType<TerritoryEngine['createMaterials']>) {
    for (const m of MOUNDS) {
      const geo = new THREE.SphereGeometry(m.r, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2);
      const mesh = this.addMesh(this.scene, geo, mats.earth, m.x, baseTerrain(m.x, m.z) - 0.14, m.z, true, true);
      mesh.scale.set(1, m.h / m.r, 0.82 + hash2(m.x, m.z) * 0.3);
      mesh.rotation.y = hash2(m.z, m.x) * Math.PI;
    }
    for (const w of WALLS) {
      const y = baseTerrain(w.x, w.z);
      const mesh = this.addMesh(this.scene, new THREE.BoxGeometry(w.hw * 2, 0.64, w.hd * 2), mats.stone, w.x, y + 0.22, w.z, true, true);
      mesh.rotation.y = (hash2(w.x, w.z) - 0.5) * 0.05;
      this.addMesh(this.scene, new THREE.BoxGeometry(w.hw * 2 + 0.18, 0.1, w.hd * 2 + 0.18), mats.woodDark, w.x, y + 0.58, w.z);
    }
    // Разметочная нить между двумя колышками к востоку от основного раскопа.
    const a = TOOLS.find((t) => t.id === 'stake-south')!; const b = TOOLS.find((t) => t.id === 'stake-north')!;
    const points: THREE.Vector3[] = [];
    const yA = heightAt(a.x, a.z) + 1.2; const yB = heightAt(b.x, b.z) + 1.2;
    for (let i = 0; i <= 16; i++) {
      const t = i / 16; const x = a.x + (b.x - a.x) * t; const z = a.z + (b.z - a.z) * t;
      const sag = Math.sin(Math.PI * t) * 0.42;
      points.push(new THREE.Vector3(x, yA + (yB - yA) * t - sag, z));
    }
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), mats.rope);
    this.scene.add(line);
  }

  private buildTools(mats: ReturnType<TerritoryEngine['createMaterials']>) {
    for (const t of TOOLS) {
      const g = new THREE.Group();
      g.position.set(t.x, heightAt(t.x, t.z), t.z);
      g.rotation.y = t.rotY;
      if (t.kind === 'shovel') {
        g.rotation.x = t.tilt ?? 0.18; g.rotation.z = (hash2(t.x, t.z) - 0.5) * 0.14;
        this.addMesh(g, new THREE.CylinderGeometry(0.048, 0.058, 1.95, 7), mats.woodPale, 0, 1.42, 0, true);
        this.addMesh(g, new THREE.BoxGeometry(0.34, 0.075, 0.08), mats.woodDark, 0, 2.4, 0, true);
        this.addMesh(g, new THREE.BoxGeometry(0.44, 0.64, 0.05), mats.metal, 0, 0.3, 0.03, true);
        this.addMesh(g, new THREE.CylinderGeometry(0.09, 0.05, 0.24, 6), mats.metal, 0, 0.63, 0.03, true);
      } else if (t.kind === 'pickaxe') {
        g.rotation.x = t.tilt ?? 0.2; g.rotation.z = (hash2(t.x, t.z) - 0.5) * 0.2;
        this.addMesh(g, new THREE.CylinderGeometry(0.052, 0.064, 1.95, 7), mats.woodPale, 0, 0.96, 0, true);
        const head = this.addMesh(g, new THREE.TorusGeometry(0.64, 0.062, 6, 18, Math.PI), mats.metal, 0, 1.86, 0.02, true);
        head.rotation.z = Math.PI;
        this.addMesh(g, new THREE.BoxGeometry(0.24, 0.2, 0.2), mats.metalDark, 0, 1.86, 0.02, true);
      } else if (t.kind === 'bucket') {
        const body = this.addMesh(g, new THREE.CylinderGeometry(0.31, 0.24, 0.46, 16, 1, true), mats.metalDark, 0, 0.24, 0, true);
        void body;
        const bottom = this.addMesh(g, new THREE.CircleGeometry(0.24, 16), mats.metalDark, 0, 0.015, 0, false);
        bottom.rotation.x = -Math.PI / 2;
        const rim = this.addMesh(g, new THREE.TorusGeometry(0.31, 0.028, 6, 18), mats.metal, 0, 0.47, 0, true);
        rim.rotation.x = Math.PI / 2;
        const handle = this.addMesh(g, new THREE.TorusGeometry(0.3, 0.02, 5, 16, Math.PI), mats.metal, 0, 0.47, 0, false);
        handle.rotation.z = 0.25;
      } else if (t.kind === 'stake') {
        const y = 0;
        this.addMesh(g, new THREE.CylinderGeometry(0.045, 0.055, 1.3, 7), mats.woodPale, 0, 0.65 + y, 0, true);
        this.addMesh(g, new THREE.CylinderGeometry(0.062, 0.062, 0.18, 8), mats.flag, 0, 1.14, 0, false);
        this.addMesh(g, new THREE.ConeGeometry(0.07, 0.14, 7), mats.woodDark, 0, 1.37, 0);
      }
      this.scene.add(g);
    }
  }

  private buildDust() {
    const count = 700;
    const positions = new Float32Array(count * 3);
    const rnd = mulberry32(101);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rnd() - 0.5) * 100;
      positions[i * 3 + 1] = 0.3 + rnd() * 11;
      positions[i * 3 + 2] = -55 + rnd() * 95;
    }
    this.dustBase = positions.slice();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    // Мягкая круглая частица пыли (процедурный спрайт), чтобы близкие точки не выглядели квадратами.
    const spriteCanvas = document.createElement('canvas');
    spriteCanvas.width = 32; spriteCanvas.height = 32;
    const sctx = spriteCanvas.getContext('2d')!;
    const grad = sctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255,232,206,0.95)');
    grad.addColorStop(0.35, 'rgba(255,214,176,0.55)');
    grad.addColorStop(1, 'rgba(255,200,160,0)');
    sctx.fillStyle = grad; sctx.fillRect(0, 0, 32, 32);
    const spriteTex = new THREE.CanvasTexture(spriteCanvas);
    spriteTex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.PointsMaterial({ color: 0xffd0a6, map: spriteTex, alphaMap: spriteTex, size: 0.095, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, alphaTest: 0.02 });
    this.dust = new THREE.Points(geo, mat);
    this.dust.frustumCulled = false;
    this.scene.add(this.dust);
  }

  private buildInspectables() {
    const defByKind = Object.fromEntries(INSPECTABLES.map((i) => [i.kind, i]));
    const items: RuntimeInspect[] = [];
    for (const t of TOOLS) {
      const def = defByKind[t.kind];
      if (!def) continue;
      items.push({ id: `tool-${t.id}`, kind: t.kind, title: TOOL_TITLES[t.kind], description: TOOL_DESC[t.kind], x: t.x, z: t.z, ty: 0.95, maxDist: def.radius + 4.2 });
    }
    for (const p of PITS) {
      if (p.id === 'main') { const d = defByKind.pit; items.push({ id: 'pit-main', kind: 'pit', title: 'Основной раскоп', description: 'Прямоугольное углубление с земляными стенками и внутренней террасой. Назначение и обстоятельства работ не установлены.', x: p.cx, z: p.cz, ty: 0.4, maxDist: 15 }); void d; }
      if (p.id === 'east') { items.push({ id: 'pit-east', kind: 'pit', title: 'Восточный раскоп', description: 'Прямоугольный раскоп с ровными краями. Рядом лежат инструменты. Сведения о происходивших здесь событиях ограничены.', x: p.cx, z: p.cz, ty: 0.4, maxDist: 12 }); }
    }
    for (const m of MOUNDS) items.push({ id: `mound-${m.id}`, kind: 'mound', title: 'Земляная насыпь', description: 'Насыпь вынутого грунта рядом с раскопом. Происхождение грунта и состав работ не установлены.', x: m.x, z: m.z, ty: m.h * 0.7, maxDist: 8.8 });
    for (const w of WINDMILLS) items.push({ id: `mill-${w.id}`, kind: 'mill', title: 'Ветряная мельница', description: 'Каменная башня с деревянным каркасом крыльев. Крылья медленно вращаются. Назначение мельниц в рамках этого пространства не обнародовано.', x: w.x, z: w.z, ty: 6.2 * w.scale, maxDist: 12.8 });
    for (const a of ANNEXES) items.push({ id: `annex-${a.id}`, kind: 'annex', title: a.id === 'annex-middle' ? 'Постройка с колоннами' : a.id === 'annex-left' ? 'Малая постройка' : 'Постройка у мельницы', description: 'Невысокое сооружение с плоской кровлей и колоннами. Внутрь попасть нельзя; следов пребывания людей не видно.', x: a.x, z: a.z, ty: a.h * 0.55, maxDist: 11.8 });
    const nearPyr = PYRAMIDS.find((p) => p.close);
    if (nearPyr) items.push({ id: 'pyramid-near-left', kind: 'pyramid', title: 'Пирамида', description: 'Пирамидальное сооружение на краю территории. Причины появления пирамид и их назначение не установлены.', x: nearPyr.x, z: nearPyr.z, ty: nearPyr.height * 0.45, maxDist: 16 });
    this.inspectables = items;
  }

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    document.addEventListener('mousemove', this.onMouseMoveBound);
    document.addEventListener('pointerlockchange', this.onLockChangeBound);
    document.addEventListener('pointerlockerror', this.onLockErrorBound);
    this.canvas.addEventListener('pointerdown', this.onCanvasPointerDownBound);
    this.canvas.addEventListener('pointermove', this.onCanvasPointerMoveBound);
    this.canvas.addEventListener('pointerup', this.onCanvasPointerUpBound);
    this.canvas.addEventListener('pointercancel', this.onCanvasPointerUpBound);
    this.canvas.addEventListener('webglcontextlost', this.onContextLostBound = (e) => { e.preventDefault(); this.cb.onFatal('WebGL-контекст был потерян. Перезагрузите страницу или попробуйте другое устройство.'); });
    this.resizeObserver = new ResizeObserver(() => this.resize());
    if (this.canvas.parentElement) this.resizeObserver.observe(this.canvas.parentElement);
  }
  private onContextLostBound: ((e: Event) => void) | null = null;

  private onKeyDown(e: KeyboardEvent) {
    if (!this.active) return;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].includes(e.code)) {
      e.preventDefault(); this.keys.add(e.code); return;
    }
    if (e.repeat) return;
    if (e.code === 'KeyE') {
      if (this.currentTarget) this.cb.onToggleInspect(this.currentTarget);
    } else if (e.code === 'KeyR') {
      this.reset();
    } else if (e.code === 'Escape') {
      this.cb.onEscape();
    }
  }
  private onKeyUp(e: KeyboardEvent) { this.keys.delete(e.code); }

  private onMouseMove(e: MouseEvent) {
    if (!this.active || performance.now() < this.lookGuardUntil) return;
    if (document.pointerLockElement === this.canvas) {
      this.yaw -= e.movementX * 0.0022 * this.sensitivity;
      this.pitch -= e.movementY * 0.0022 * this.sensitivity;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -1.15, 1.05);
    }
  }

  private onCanvasPointerDown(e: PointerEvent) {
    if (!this.active || performance.now() < this.lookGuardUntil) return;
    if (document.pointerLockElement === this.canvas) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    this.dragLook = { id: e.pointerId, x: e.clientX, y: e.clientY, type: e.pointerType };
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* noop */ }
  }
  private onCanvasPointerMove(e: PointerEvent) {
    if (!this.dragLook || this.dragLook.id !== e.pointerId || !this.active || performance.now() < this.lookGuardUntil) return;
    const dx = e.clientX - this.dragLook.x; const dy = e.clientY - this.dragLook.y;
    this.dragLook.x = e.clientX; this.dragLook.y = e.clientY;
    const k = e.pointerType === 'touch' ? 0.0042 : 0.0032;
    this.yaw -= dx * k * this.sensitivity;
    this.pitch -= dy * k * this.sensitivity;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -1.15, 1.05);
  }
  private onCanvasPointerUp(e: PointerEvent) {
    if (this.dragLook?.id === e.pointerId) {
      try { this.canvas.releasePointerCapture(e.pointerId); } catch { /* noop */ }
      this.dragLook = null;
    }
  }

  private onLockChange() {
    const locked = document.pointerLockElement === this.canvas;
    this.pointerLocked = locked;
    this.cb.onLockChange(locked);
  }

  private resize() {
    const parent = this.canvas.parentElement;
    const w = Math.max(280, parent?.clientWidth || this.canvas.clientWidth || 960);
    const h = Math.max(260, parent?.clientHeight || this.canvas.clientHeight || 540);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private updateCamera(dt: number) {
    const y = heightAt(this.player.x, this.player.z) + WORLD.eyeHeight;
    const bob = Math.abs(this.vel.length()) > 0.4 && this.active ? Math.sin(this.bobPhase) * 0.042 : 0;
    this.camera.position.set(this.player.x, Math.max(y + bob, heightAt(this.player.x, this.player.z) + 1.15), this.player.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    void dt;
  }

  private updateMovement(dt: number) {
    if (!this.active) { this.vel.multiplyScalar(Math.max(0, 1 - dt * 8)); return; }
    const k = this.keys;
    const joyMag = Math.hypot(this.joystick.x, this.joystick.y);
    const forward = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (joyMag > 0.08 ? this.joystick.y : 0);
    const strafe = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + (joyMag > 0.08 ? this.joystick.x : 0);
    const len = Math.hypot(forward, strafe);
    const nf = len > 1 ? forward / len : forward; const ns = len > 1 ? strafe / len : strafe;
    const sprint = k.has('ShiftLeft') || k.has('ShiftRight');
    const speed = sprint ? WORLD.sprintSpeed : WORLD.walkSpeed;
    const fx = -Math.sin(this.yaw); const fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw); const rz = -Math.sin(this.yaw);
    const desiredX = (fx * nf + rx * ns) * speed;
    const desiredZ = (fz * nf + rz * ns) * speed;
    const accel = Math.min(1, dt * 11);
    this.vel.x += (desiredX - this.vel.x) * accel;
    this.vel.y += (desiredZ - this.vel.y) * accel;
    if (Math.abs(this.vel.x) < 0.01) this.vel.x = 0;
    if (Math.abs(this.vel.y) < 0.01) this.vel.y = 0;
    const next = resolveCollisions(this.player.x + this.vel.x * dt, this.player.z + this.vel.y * dt, WORLD.playerRadius);
    this.player.x = next.x; this.player.z = next.z;
    const moving = Math.abs(nf) + Math.abs(ns);
    if (moving > 0.05) this.bobPhase += dt * (sprint ? 12.5 : 9.5);
  }

  private updateTarget() {
    if (!this.active) {
      if (this.currentTarget) { this.currentTarget = null; this.cb.onTargetChange(null); }
      return;
    }
    const origin = this.camera.position;
    this.camera.getWorldDirection(this.tmpDir);
    let best: RuntimeInspect | null = null; let bestScore = -Infinity;
    for (const item of this.inspectables) {
      const gy = heightAt(item.x, item.z) + item.ty;
      this.tmpV1.set(item.x, gy, item.z).sub(origin);
      const dist = this.tmpV1.length();
      if (dist > item.maxDist + 4 || dist < 0.1) continue;
      this.tmpV1.normalize();
      const dot = this.tmpV1.dot(this.tmpDir);
      if (dot < 0.52) continue;
      const score = dot * 2.4 - dist / (item.maxDist + 4);
      if (score > bestScore) { bestScore = score; best = item; }
    }
    const next = best ? { id: best.id, title: best.title, description: best.description, kind: best.kind } : null;
    if ((next?.id ?? null) !== (this.currentTarget?.id ?? null)) {
      this.currentTarget = next;
      this.cb.onTargetChange(next);
    }
  }

  private updateAmbient(dt: number) {
    this.elapsed += dt;
    for (const s of this.sails) s.group.rotation.z += s.speed * dt;
    if (this.dust.visible) {
      const arr = (this.dust.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array;
      const n = this.dust.geometry.drawRange.count === Infinity ? this.dustCount : this.dust.geometry.drawRange.count;
      for (let i = 0; i < n; i++) {
        const bx = this.dustBase[i * 3]; const by = this.dustBase[i * 3 + 1]; const bz = this.dustBase[i * 3 + 2];
        arr[i * 3] = bx + Math.sin(this.elapsed * 0.18 + i * 0.37) * 1.8 + ((this.elapsed * 0.42 + i * 0.13) % 20) - 10;
        arr[i * 3 + 1] = by + Math.sin(this.elapsed * 0.6 + i) * 0.55;
        arr[i * 3 + 2] = bz + Math.cos(this.elapsed * 0.12 + i * 0.21) * 1.5;
      }
      (this.dust.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, this.clock.getDelta());
    this.updateMovement(dt);
    this.updateCamera(dt);
    this.updateAmbient(dt);
    this.updateTarget();
    this.renderer.render(this.scene, this.camera);
    if (!this.readySent) { this.readySent = true; this.cb.onReady(); }
  };

  // ================= Публичный API =================
  setActive(active: boolean) {
    if (active && !this.active) this.lookGuardUntil = performance.now() + 450;
    this.active = active;
    if (!active) {
      this.keys.clear(); this.vel.set(0, 0); this.dragLook = null;
      if (this.currentTarget) { this.currentTarget = null; this.cb.onTargetChange(null); }
    }
  }
  setJoystick(x: number, y: number) {
    const len = Math.hypot(x, y);
    if (len > 1) { this.joystick.x = x / len; this.joystick.y = y / len; }
    else { this.joystick.x = x; this.joystick.y = y; }
  }
  addLook(dx: number, dy: number, touch = true) {
    if (!this.active || performance.now() < this.lookGuardUntil) return;
    const k = touch ? 0.0042 : 0.0028;
    this.yaw -= dx * k * this.sensitivity;
    this.pitch -= dy * k * this.sensitivity;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -1.15, 1.05);
  }
  requestPointerLock() {
    if (document.pointerLockElement === this.canvas) return;
    try {
      const result = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      if (result && typeof result.catch === 'function') result.catch(() => this.cb.onLockError());
    } catch { this.cb.onLockError(); }
  }
  exitPointerLock() {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }
  reset() {
    this.player.x = WORLD.start.x; this.player.z = WORLD.start.z;
    this.yaw = WORLD.start.yaw; this.pitch = WORLD.start.pitch;
    this.vel.set(0, 0); this.keys.clear(); this.joystick.x = 0; this.joystick.y = 0; this.bobPhase = 0;
    this.updateCamera(0);
    this.cb.onReset();
  }
  setSensitivity(v: number) { this.sensitivity = Math.min(2, Math.max(0.3, v)); }
  setQuality(q: Quality) { this.quality = q; this.applyQuality(q, false); }
  private applyQuality(q: Quality, initial: boolean) {
    const dpr = Math.min(window.devicePixelRatio || 1, q === 'low' ? 1 : q === 'medium' ? 1.35 : 2);
    this.renderer.setPixelRatio(dpr);
    this.resize();
    const shadows = q !== 'low';
    this.renderer.shadowMap.enabled = shadows;
    this.sun.castShadow = shadows;
    const shadowSize = q === 'high' ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== shadowSize) {
      this.sun.shadow.mapSize.set(shadowSize, shadowSize);
      if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); (this.sun.shadow as unknown as { map: null }).map = null; }
    }
    this.dustCount = q === 'low' ? 0 : q === 'medium' ? 260 : 700;
    this.dust.visible = q !== 'low';
    if (this.dust.geometry) {
      (this.dust.geometry as THREE.BufferGeometry).setDrawRange(0, Math.max(1, this.dustCount));
    }
    if (!initial) { this.scene.traverse((obj) => { const m = obj as THREE.Mesh; if (m.isMesh && m.material) { const mats = Array.isArray(m.material) ? m.material : [m.material]; mats.forEach((mat) => { mat.needsUpdate = true; }); } }); }
  }
  setSound(on: boolean) {
    this.soundOn = on;
    try {
      if (!this.audio) {
        if (!on) return;
        const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        const ctx = new Ctor();
        const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        let last = 0;
        for (let i = 0; i < data.length; i++) { const white = Math.random() * 2 - 1; last = (last + 0.02 * white) / 1.02; data[i] = last * 3.2; }
        const source = ctx.createBufferSource(); source.buffer = buffer; source.loop = true;
        const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 440; filter.Q.value = 0.6;
        const gain = ctx.createGain(); gain.gain.value = 0;
        const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09; const lfoGain = ctx.createGain(); lfoGain.gain.value = 150;
        lfo.connect(lfoGain).connect(filter.frequency); lfo.start();
        source.connect(filter).connect(gain).connect(ctx.destination); source.start();
        this.audio = { ctx, gain, source };
      }
      if (on) { this.audio.ctx.resume().catch(() => undefined); this.audio.gain.gain.cancelScheduledValues(this.audio.ctx.currentTime); this.audio.gain.gain.setTargetAtTime(0.055, this.audio.ctx.currentTime, 0.5); }
      else { this.audio.gain.gain.cancelScheduledValues(this.audio.ctx.currentTime); this.audio.gain.gain.setTargetAtTime(0.0, this.audio.ctx.currentTime, 0.25); }
    } catch { /* звук не критичен */ }
  }
  isSoundOn() { return this.soundOn; }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    document.removeEventListener('mousemove', this.onMouseMoveBound);
    document.removeEventListener('pointerlockchange', this.onLockChangeBound);
    document.removeEventListener('pointerlockerror', this.onLockErrorBound);
    this.canvas.removeEventListener('pointerdown', this.onCanvasPointerDownBound);
    this.canvas.removeEventListener('pointermove', this.onCanvasPointerMoveBound);
    this.canvas.removeEventListener('pointerup', this.onCanvasPointerUpBound);
    this.canvas.removeEventListener('pointercancel', this.onCanvasPointerUpBound);
    if (this.onContextLostBound) this.canvas.removeEventListener('webglcontextlost', this.onContextLostBound);
    this.resizeObserver?.disconnect();
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    try { this.audio?.source.stop(); this.audio?.ctx.close(); } catch { /* noop */ }
    this.scene?.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      if (mesh.material) { const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]; mats.forEach((m) => { const anyM = m as THREE.MeshStandardMaterial; anyM.map?.dispose(); m.dispose(); }); }
    });
    this.renderer?.dispose();
  }
}
