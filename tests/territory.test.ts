import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANNEXES, COLLIDERS, MOUNDS, PITS, PYRAMIDS, TOOLS, WINDMILLS, WORLD,
  baseTerrain, heightAt, isBlocked, pitDepthAt, resolveCollisions,
} from '../src/three/territoryConfig.ts';

test('стартовая точка находится в пределах сцены и не внутри препятствия', () => {
  assert.ok(Math.hypot(WORLD.start.x, WORLD.start.z) < WORLD.boundaryRadius - 5);
  assert.equal(isBlocked(WORLD.start.x, WORLD.start.z), false);
  const r = resolveCollisions(WORLD.start.x, WORLD.start.z);
  assert.ok(Math.hypot(r.x - WORLD.start.x, r.z - WORLD.start.z) < 1e-6);
});

test('рельеф опускается в раскопах, внутренняя терраса глубже основного дна', () => {
  for (const pit of PITS.filter((p) => p.id !== 'nested')) {
    const inside = heightAt(pit.cx, pit.cz);
    const outside = baseTerrain(pit.cx, pit.cz);
    assert.ok(inside < outside - 0.5, `${pit.id}: дно должно быть ниже края`);
    assert.ok(pitDepthAt(pit.cx, pit.cz) >= pit.depth - 1e-6, `${pit.id}: глубина`);
  }
  const mainFloor = baseTerrain(-10.5, 11) - pitDepthAt(-10.5, 11);
  const nestedFloor = heightAt(-8, 10.5);
  assert.ok(nestedFloor < mainFloor - 0.8, 'внутренняя терраса должна быть заметно ниже основного дна');
  // За пределами радиуса раскопов рельеф не проваливается.
  const far = heightAt(30, 30);
  assert.ok(Number.isFinite(far) && far > -1.5 && far < 6);
});

test('игрок не может выйти за границу сцены', () => {
  for (const [x, z] of [[200, 0], [0, -300], [120, 120], [-90, -80]]) {
    const r = resolveCollisions(x, z);
    assert.ok(Math.hypot(r.x, r.z) <= WORLD.boundaryRadius + 1e-6, `точка (${x},${z}) должна быть возвращена в круг`);
  }
});

test('круглые и прямоугольные коллизии выталкивают игрока наружу', () => {
  const mill = WINDMILLS[0];
  const insideMill = resolveCollisions(mill.x + 0.5, mill.z - 0.4);
  assert.ok(Math.hypot(insideMill.x - mill.x, insideMill.z - mill.z) >= 3.55 * mill.scale + 0.35 + WORLD.playerRadius - 1e-4);

  const annex = ANNEXES[0];
  const center = resolveCollisions(annex.x, annex.z);
  const outside = !(center.x > annex.x - annex.w / 2 && center.x < annex.x + annex.w / 2 && center.z > annex.z - annex.d / 2 && center.z < annex.z + annex.d / 2);
  assert.ok(outside, 'точка внутри постройки должна быть вытолкнута за её пределы');

  const nearPyramid = PYRAMIDS.find((p) => p.close)!;
  const pushed = resolveCollisions(nearPyramid.x, nearPyramid.z);
  assert.ok(Math.hypot(pushed.x - nearPyramid.x, pushed.z - nearPyramid.z) > 1, 'ближняя пирамида должна иметь коллизию');
});

test('стартовая позиция и инструменты не совпадают с препятствиями; в сцене достаточно коллизий', () => {
  assert.ok(COLLIDERS.length >= WINDMILLS.length + ANNEXES.length + MOUNDS.length);
  for (const t of TOOLS) {
    assert.ok(!isBlocked(t.x, t.z), `инструмент ${t.id} не должен находиться внутри препятствия`);
  }
  // Все коллайдеры имеют конечные координаты.
  for (const c of COLLIDERS) {
    if (c.type === 'circle') { assert.ok(Number.isFinite(c.x) && Number.isFinite(c.z) && c.r > 0); }
    else { assert.ok(c.minX < c.maxX && c.minZ < c.maxZ); }
  }
});

test('высота земли остаётся конечной и непрерывной на всей доступной территории', () => {
  for (let x = -WORLD.boundaryRadius; x <= WORLD.boundaryRadius; x += 7) {
    for (let z = -WORLD.boundaryRadius; z <= WORLD.boundaryRadius; z += 7) {
      if (Math.hypot(x, z) > WORLD.boundaryRadius) continue;
      const h = heightAt(x, z);
      assert.ok(Number.isFinite(h) && h > -6 && h < 16, `высота в (${x},${z}) = ${h}`);
    }
  }
});
