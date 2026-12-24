/**
 * Пространственная конфигурация 3D-локации «Неидентифицированная территория».
 * Чистые функции рельефа и коллизий не зависят от Three.js и покрываются тестами.
 * Геометрия условна: это художественная реконструкция, а не каноническая карта.
 */

export interface Pit { id: string; cx: number; cz: number; hw: number; hd: number; depth: number; edge: number; label: string; }
export interface WindmillConfig { id: string; x: number; z: number; scale: number; rotY: number; speed: number; }
export interface AnnexConfig { id: string; x: number; z: number; w: number; d: number; h: number; columns: number; }
export interface PyramidConfig { id: string; x: number; z: number; base: number; height: number; close?: boolean; }
export interface MoundConfig { id: string; x: number; z: number; r: number; h: number; }
export interface ToolConfig { id: string; kind: 'shovel' | 'pickaxe' | 'bucket' | 'stake'; x: number; z: number; rotY: number; tilt?: number; }
export interface WallConfig { id: string; x: number; z: number; hw: number; hd: number; }
export interface ColliderCircle { type: 'circle'; x: number; z: number; r: number; label?: string; }
export interface ColliderBox { type: 'box'; minX: number; maxX: number; minZ: number; maxZ: number; label?: string; }
export type Collider = ColliderCircle | ColliderBox;

export const WORLD = {
  boundaryRadius: 70,
  playerRadius: 0.62,
  eyeHeight: 1.72,
  walkSpeed: 5.4,
  sprintSpeed: 8.4,
  start: { x: 2.5, z: 28.5, yaw: 0.02, pitch: -0.085 },
  terrainSize: 240,
  fogColor: 0xd8967c,
  sunDirection: [-0.48, 0.1, -0.87] as [number, number, number],
};

export const PITS: Pit[] = [
  { id: 'main', cx: -7, cz: 11, hw: 6.2, hd: 4.8, depth: 1.8, edge: 1.9, label: 'Основной раскоп' },
  { id: 'nested', cx: -8, cz: 10.5, hw: 2.8, hd: 2.2, depth: 1.15, edge: 1.3, label: 'Внутренняя терраса' },
  { id: 'east', cx: 12, cz: 12.5, hw: 4.2, hd: 4.0, depth: 1.35, edge: 1.7, label: 'Восточный раскоп' },
  { id: 'north-trench', cx: 4, cz: 3.2, hw: 7.5, hd: 1.5, depth: 1.0, edge: 1.25, label: 'Северная траншея' },
  { id: 'west-trench', cx: -16.5, cz: 16.5, hw: 2.2, hd: 5.0, depth: 1.1, edge: 1.45, label: 'Западная траншея' },
  { id: 'south-pit', cx: 8.5, cz: 23, hw: 3.8, hd: 2.6, depth: 0.85, edge: 1.45, label: 'Южный раскоп' },
];

export const WINDMILLS: WindmillConfig[] = [
  { id: 'mill-right', x: 22, z: -18, scale: 1.0, rotY: -0.32, speed: 0.34 },
  { id: 'mill-left', x: -24, z: -22, scale: 0.92, rotY: 0.3, speed: 0.28 },
  { id: 'mill-far-left', x: -46, z: -44, scale: 0.86, rotY: 0.18, speed: 0.22 },
  { id: 'mill-far-right', x: 44, z: -46, scale: 0.9, rotY: -0.14, speed: 0.25 },
];

export const ANNEXES: AnnexConfig[] = [
  { id: 'annex-right', x: 32, z: -9, w: 11, d: 6, h: 3.7, columns: 4 },
  { id: 'annex-middle', x: -11, z: -19, w: 10, d: 5.6, h: 3.35, columns: 4 },
  { id: 'annex-left', x: -33, z: -9, w: 6.5, d: 4.5, h: 2.85, columns: 2 },
];

export const PYRAMIDS: PyramidConfig[] = [
  { id: 'pyramid-far-left', x: -56, z: -78, base: 36, height: 20 },
  { id: 'pyramid-far-center', x: 4, z: -92, base: 28, height: 16 },
  { id: 'pyramid-far-right', x: 58, z: -82, base: 30, height: 17 },
  { id: 'pyramid-mid-left', x: -66, z: -34, base: 22, height: 12 },
  { id: 'pyramid-near-left', x: -38, z: -56, base: 17, height: 9.5, close: true },
];

export const MOUNDS: MoundConfig[] = [
  { id: 'mound-w', x: -20, z: 8, r: 3.2, h: 1.5 },
  { id: 'mound-e', x: 20, z: 8.5, r: 3.6, h: 1.7 },
  { id: 'mound-sw', x: -10.5, z: 24.5, r: 3.0, h: 1.35 },
  { id: 'mound-se', x: 16, z: 24.5, r: 3.4, h: 1.55 },
  { id: 'mound-far-w', x: -27, z: 21.5, r: 2.7, h: 1.25 },
  { id: 'mound-n', x: 6.5, z: -6.5, r: 2.5, h: 1.15 },
];

export const TOOLS: ToolConfig[] = [
  { id: 'shovel-west', kind: 'shovel', x: -11.6, z: 13.6, rotY: 0.6, tilt: 0.2 },
  { id: 'shovel-main', kind: 'shovel', x: -6.4, z: 11.2, rotY: -0.4, tilt: 0.25 },
  { id: 'shovel-east', kind: 'shovel', x: 9.0, z: 14.6, rotY: 0.9, tilt: 0.18 },
  { id: 'shovel-path', kind: 'shovel', x: 1.7, z: 19.8, rotY: 0.2, tilt: 0.16 },
  { id: 'pick-east', kind: 'pickaxe', x: 13.8, z: 11.4, rotY: 0.8, tilt: 0.22 },
  { id: 'pick-rim', kind: 'pickaxe', x: -15.2, z: 8.3, rotY: -0.5, tilt: 0.2 },
  { id: 'bucket-path', kind: 'bucket', x: 0.7, z: 15.4, rotY: 0.3 },
  { id: 'bucket-east', kind: 'bucket', x: 10.6, z: 16.1, rotY: 1.1 },
  { id: 'bucket-trench', kind: 'bucket', x: -2.4, z: 5.4, rotY: 0.5 },
  { id: 'stake-south', kind: 'stake', x: 0.3, z: 16.2, rotY: 0 },
  { id: 'stake-north', kind: 'stake', x: 0.3, z: 6.0, rotY: 0 },
];

export const WALLS: WallConfig[] = [
  { id: 'wall-main-nw-a', x: -13.2, z: 7.7, hw: 0.2, hd: 1.5 },
  { id: 'wall-main-nw-b', x: -11.8, z: 6.2, hw: 1.4, hd: 0.2 },
  { id: 'wall-main-sw-a', x: -13.2, z: 14.4, hw: 0.2, hd: 1.4 },
  { id: 'wall-main-sw-b', x: -12.0, z: 15.8, hw: 1.2, hd: 0.2 },
  { id: 'wall-east-ne-a', x: 16.2, z: 9.7, hw: 0.2, hd: 1.2 },
  { id: 'wall-east-ne-b', x: 15.0, z: 8.5, hw: 1.2, hd: 0.2 },
  { id: 'wall-east-se-a', x: 16.2, z: 15.3, hw: 0.2, hd: 1.2 },
  { id: 'wall-east-se-b', x: 15.0, z: 16.5, hw: 1.2, hd: 0.2 },
];

export const INSPECTABLES = [
  { id: 'inspect-shovel', kind: 'shovel', title: 'Лопата', description: 'Лопата с деревянным черенком и металлическим полотном. Стоит у края или на дне раскопа. Кто и когда ею работал, не установлено.', radius: 3.4 },
  { id: 'inspect-pickaxe', kind: 'pickaxe', title: 'Кирка', description: 'Кирка с изогнутым металлическим остриём на деревянной рукояти. Следы использования не позволяют установить время работ.', radius: 3.4 },
  { id: 'inspect-bucket', kind: 'bucket', title: 'Ведро', description: 'Металлическое ведро с потёртой поверхностью. Содержимое отсутствует; назначение не установлено.', radius: 3.2 },
  { id: 'inspect-stake', kind: 'stake', title: 'Разметочный колышек', description: 'Деревянный колышек с натянутой нитью. Обозначает границу раскопа. Кто и зачем вёл разметку, не обнародовано.', radius: 3.2 },
  { id: 'inspect-pit-main', kind: 'pit', title: 'Основной раскоп', description: 'Прямоугольное углубление с земляными стенками и внутренней террасой. Назначение и обстоятельства работ не установлены.', radius: 8.8, x: -7, z: 11 },
  { id: 'inspect-pit-east', kind: 'pit', title: 'Восточный раскоп', description: 'Прямоугольный раскоп с ровными краями. Рядом лежат инструменты. Сведения о происходивших здесь событиях ограничены.', radius: 6.6, x: 12, z: 12.5 },
  { id: 'inspect-mound', kind: 'mound', title: 'Земляная насыпь', description: 'Насыпь вынутого грунта рядом с раскопом. Происхождение грунта и состав работ не установлены.', radius: 5.0 },
  { id: 'inspect-mill-right', kind: 'mill', title: 'Ветряная мельница', description: 'Каменная башня с деревянным каркасом крыльев. Крылья медленно вращаются. Назначение мельниц в рамках этого пространства не обнародовано.', radius: 8.5, x: 22, z: -18 },
  { id: 'inspect-mill-left', kind: 'mill', title: 'Ветряная мельница', description: 'Вторая мельница территории. По конструкции близка к первой; крылья вращаются. Сведений о её назначении нет.', radius: 8.0, x: -24, z: -22 },
  { id: 'inspect-mill-far-left', kind: 'mill', title: 'Дальняя мельница', description: 'Мельница на дальнем краю территории. Различимы башня, крылья и низкая постройка рядом.', radius: 8.0, x: -46, z: -44 },
  { id: 'inspect-mill-far-right', kind: 'mill', title: 'Дальняя мельница', description: 'Мельница у восточной границы доступной территории. Крылья вращаются; назначение не установлено.', radius: 8.0, x: 44, z: -46 },
  { id: 'inspect-annex-right', kind: 'annex', title: 'Постройка у мельницы', description: 'Невысокое сооружение с плоской кровлей, колоннами и тёмным проёмом. Внутрь попасть нельзя; следов пребывания людей не видно.', radius: 8.0, x: 32, z: -9 },
  { id: 'inspect-annex-middle', kind: 'annex', title: 'Постройка с колоннами', description: 'Прямоугольное сооружение с плоской крышей и рядом колонн. Назначение и владелец не установлены.', radius: 7.6, x: -11, z: -19 },
  { id: 'inspect-annex-left', kind: 'annex', title: 'Малая постройка', description: 'Небольшое строение с двумя колоннами и тёмным проёмом. Визуально пусто.', radius: 6.2, x: -33, z: -9 },
  { id: 'inspect-pyramid', kind: 'pyramid', title: 'Пирамида', description: 'Пирамидальное сооружение на краю территории. Причины появления пирамид и их назначение не установлены.', radius: 13.5, x: -38, z: -56 },
];

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Базовый рельеф без раскопов: почти плоская центральная зона и дюны на периферии. */
export function baseTerrain(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const flat = smoothstep(30, 62, r);
  const roll = 0.1 * Math.sin(x * 0.11 + 0.4) * Math.cos(z * 0.09 - 0.2);
  const dune =
    Math.sin(x * 0.052 + 1.1) * Math.cos(z * 0.046 - 0.3) * 2.4 +
    Math.sin(x * 0.13 + z * 0.09) * 0.8 +
    Math.cos(z * 0.07 - 0.7) * 1.15;
  const rim = smoothstep(66, 112, r) * 5.2;
  return roll * (1 - flat * 0.6) + flat * (dune + 3.2) + rim;
}

function pitMask(x: number, z: number, cx: number, cz: number, hw: number, hd: number, edge: number): number {
  const ix = 1 - smoothstep(hw - edge, hw, Math.abs(x - cx));
  const iz = 1 - smoothstep(hd - edge, hd, Math.abs(z - cz));
  return ix * iz;
}

/** Итоговая высота земли в точке: рельеф минус суммарная глубина раскопов. */
export function heightAt(x: number, z: number): number {
  let y = baseTerrain(x, z);
  for (const p of PITS) y -= p.depth * pitMask(x, z, p.cx, p.cz, p.hw, p.hd, p.edge);
  return y;
}

export function pitDepthAt(x: number, z: number): number {
  let d = 0;
  for (const p of PITS) d += p.depth * pitMask(x, z, p.cx, p.cz, p.hw, p.hd, p.edge);
  return d;
}

export const COLLIDERS: Collider[] = [
  ...WINDMILLS.map((w) => ({ type: 'circle' as const, x: w.x, z: w.z, r: 3.55 * w.scale + 0.35, label: w.id })),
  ...ANNEXES.map((a) => ({ type: 'box' as const, minX: a.x - a.w / 2 - 0.3, maxX: a.x + a.w / 2 + 0.3, minZ: a.z - a.d / 2 - 0.3, maxZ: a.z + a.d / 2 + 0.3, label: a.id })),
  ...MOUNDS.map((m) => ({ type: 'circle' as const, x: m.x, z: m.z, r: m.r * 0.68, label: m.id })),
  ...WALLS.map((w) => ({ type: 'box' as const, minX: w.x - w.hw - 0.14, maxX: w.x + w.hw + 0.14, minZ: w.z - w.hd - 0.14, maxZ: w.z + w.hd + 0.14, label: w.id })),
  ...PYRAMIDS.filter((p) => p.close).map((p) => ({ type: 'box' as const, minX: p.x - p.base * 0.46, maxX: p.x + p.base * 0.46, minZ: p.z - p.base * 0.46, maxZ: p.z + p.base * 0.46, label: p.id })),
];

/** Разрешение коллизий: выталкивает игрока из кругов и прямоугольников и не пускает за границу сцены. */
export function resolveCollisions(x: number, z: number, radius = WORLD.playerRadius): { x: number; z: number } {
  let px = x;
  let pz = z;
  for (let pass = 0; pass < 2; pass++) {
    for (const c of COLLIDERS) {
      if (c.type === 'circle') {
        const dx = px - c.x;
        const dz = pz - c.z;
        const dist = Math.hypot(dx, dz);
        const min = c.r + radius;
        if (dist < min) {
          if (dist < 1e-5) { px = c.x + min; }
          else { px = c.x + (dx / dist) * min; pz = c.z + (dz / dist) * min; }
        }
      } else {
        const minX = c.minX - radius;
        const maxX = c.maxX + radius;
        const minZ = c.minZ - radius;
        const maxZ = c.maxZ + radius;
        if (px > minX && px < maxX && pz > minZ && pz < maxZ) {
          const dl = px - minX;
          const dr = maxX - px;
          const dt = pz - minZ;
          const db = maxZ - pz;
          const m = Math.min(dl, dr, dt, db);
          if (m === dl) px = minX;
          else if (m === dr) px = maxX;
          else if (m === dt) pz = minZ;
          else pz = maxZ;
        }
      }
    }
    const r = Math.hypot(px, pz);
    if (r > WORLD.boundaryRadius) {
      px = (px / r) * WORLD.boundaryRadius;
      pz = (pz / r) * WORLD.boundaryRadius;
    }
  }
  return { x: px, z: pz };
}

/** Проверка: не находится ли точка внутри препятствия (для тестов и отладки). */
export function isBlocked(x: number, z: number, radius = WORLD.playerRadius): boolean {
  const resolved = resolveCollisions(x, z, radius);
  return Math.hypot(resolved.x - x, resolved.z - z) > 1e-4;
}
