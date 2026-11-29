import { createTownWorld, updateTownWorld } from "./town-3d.js?v=south-gate-v2";
import {worldPlayerPoint,toTownPoint,fromTownPoint,TOWN_WORLD_OFFSET,CITY_WALL_EXTENSIONS} from './world-layout.js?v=south-gate-v2';
import {townElevation} from './town-layout.js?v=south-gate-v2';
import {townSignalAwake} from './town-journey.js?v=south-gate-v2';
import { createJarWater, updateJarWater, JAR_WATER_LEVEL } from "./jar-water.js?v=south-gate-v2";
import { GATE, gateAngle, gateLeaves } from "./gate-geometry.js?v=south-gate-v2";
import { GATE_REVEAL } from "./gate-reveal.js?v=south-gate-v2";
import * as T from "./vendor/three.module.js";
import { mergeGeometries } from "./vendor/BufferGeometryUtils.js";
import { animateActorGait, settleActorGesture, updateActorMotion } from "./actor-motion.js?v=south-gate-v2";
import { inkSurface } from "./ink-art.js?v=south-gate-v2";
import { modelInkActor } from "./ink-actor.js?v=south-gate-v2";
import { addBankGrass, addInkTree } from "./ink-tree.js?v=south-gate-v2";
import {
  COLLIDERS,
  NPCS,
  RENDER_OBJECTS,
} from "./lessons.js?v=south-gate-v2";

// Authored x/y collisions map directly to x/z; height belongs to the renderer.
export const worldPoint = (x, y) => [(x - 800) / 100, 0, (y - 450) / 100];
export function setGateOpening(doors, progress) {
  const angle = gateAngle(progress);
  doors[0].rotation.y = -angle;
  doors[1].rotation.y = angle;
}
export function frameCamera(camera, width, height, focus) {
  const portrait = width / height < 1,
    span = portrait ? 7.4 : Math.max(8.1, 14 / (width / height));
  camera.left = (-span * width) / height / 2;
  camera.right = (span * width) / height / 2;
  camera.top = span / 2;
  camera.bottom = -span / 2;
  camera.updateProjectionMatrix();
  const [x, , z] = worldPoint(focus.x, focus.y),
    target = new T.Vector3(
      portrait ? T.MathUtils.clamp(x, -3.5, 3.5) : 0,
      0.35,
      portrait ? z : 0,
    );
  camera.position.copy(target).add(new T.Vector3(0, 10, 11));
  camera.lookAt(target);
  camera.updateMatrixWorld();
}
const P = {
  plaster: 0xbfc0ae,
  stone: 0x718887,
  dark: 0x172d37,
  roof: 0x204c59,
  wood: 0x49332e,
  gold: 0xd7a762,
  skin: 0xd9ad83,
  ivory: 0xeee0be,
  water: 0x3e8292,
};
const materials = new Map();
function material(color, extras = {}) {
  const key = color + JSON.stringify(extras);
  if (!materials.has(key))
    materials.set(
      key,
      new T.MeshStandardMaterial({ color, roughness: 0.85, ...inkSurface(color), ...extras }),
    );
  return materials.get(key);
}
function mesh(parent, geo, color, x = 0, y = 0, z = 0, extras = {}) {
  const m = new T.Mesh(geo, material(color, extras));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
const box = (p, w, h, d, c, x = 0, y = 0, z = 0) =>
  mesh(p, new T.BoxGeometry(w, h, d), c, x, y, z);
const cylinder = (p, t, b, h, c, x = 0, y = 0, z = 0, n = 12) =>
  mesh(p, new T.CylinderGeometry(t, b, h, n), c, x, y, z);
function group(p, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  p.add(g);
  return g;
}

let doorGrain;
function weatheredGateTimber(color) {
  if (typeof document === "undefined") return material(color);
  if (!doorGrain) {
    const canvas = document.createElement("canvas");
    canvas.width = 96;
    canvas.height = 256;
    const paint = canvas.getContext("2d");
    paint.fillStyle = "#d1b39a";
    paint.fillRect(0, 0, 96, 256);
    for (let i = 0; i < 94; i++) {
      const x = (i * 31) % 96;
      const y = (i * 83) % 256;
      const offset = ((i * 7) % 9 - 4) * .7;
      paint.strokeStyle = i % 3 === 0 ? "#3c221e42" : "#fbdbc959";
      paint.lineWidth = i % 4 === 0 ? 1.4 : .55;
      paint.beginPath();
      paint.moveTo(x, y - 72);
      paint.bezierCurveTo(x + offset, y - 34, x - offset, y + 26, x + .5, y + 74);
      paint.stroke();
    }
    for (const [x, y] of [[29, 61], [66, 157], [37, 220]]) {
      for (let ring = 1; ring <= 4; ring++) {
        paint.strokeStyle = "#54332864";
        paint.lineWidth = .65;
        paint.beginPath();
        paint.ellipse(x, y, ring * 1.35, ring * 4.6, .12, 0, 2 * Math.PI);
        paint.stroke();
      }
    }
    const wear = paint.createLinearGradient(0, 0, 0, 256);
    wear.addColorStop(.62, "#28191100");
    wear.addColorStop(1, "#28191180");
    paint.fillStyle = wear;
    paint.fillRect(0, 0, 96, 256);
    doorGrain = new T.CanvasTexture(canvas);
    doorGrain.colorSpace = T.SRGBColorSpace;
    doorGrain.anisotropy = 4;
  }
  const wood = material(color);
  wood.map = doorGrain;
  return wood;
}

function masonryBase(parent, width, depth) {
  box(parent, width, .255, depth - .022, 0x3f4946, 0, .135);
  const palette = [P.stone, 0x65746a, 0x777d6b, 0x879084, 0x5c6b64];
  for (let course = 0; course < 2; course++) {
    let left = -width / 2;
    for (let i = 0; left < width / 2 - .014; i++) {
      const span = Math.min(width / 2 - left,
        i === 0 && course === 1 ? .21 : .34 + ((i * 13 + course * 17) % 9) * .027);
      if (span > .02) {
        const stone = box(parent, span - .013, .113, depth, palette[(i * 7 + course * 3) % palette.length],
          left + span / 2, .076 + course * .125, 0);
        stone.rotation.z = ((i % 3) - 1) * .016;
      }
      left += span;
    }
  }
  box(parent, width, .044, depth + .023, 0x748477, 0, .259);
}
function beam(p, a, b, r, c) {
  const av = new T.Vector3(...a),
    bv = new T.Vector3(...b),
    mid = av.clone().add(bv).multiplyScalar(0.5);
  const m = cylinder(p, r, r, av.distanceTo(bv), c, ...mid.toArray(), 8);
  m.quaternion.setFromUnitVectors(
    new T.Vector3(0, 1, 0),
    bv.sub(av).normalize(),
  );
  return m;
}
function roof(p, w, d, h) {
  for (const s of [-1, 1]) {
    for (let row = 0; row < 5; row++) {
      const f = (row + 0.5) / 5,
        slab = box(
          p,
          w + 0.24 + f * 0.38,
          0.11,
          d / 10 + 0.075,
          P.roof,
          0,
          h + 0.48 * (1 - f),
          (s * f * d) / 2,
        );
      slab.rotation.x = s * 0.25;
      for (let col = 0; col < Math.ceil(w / 0.23); col++) {
        const tile = cylinder(
          p,
          0.023,
          0.023,
          d / 10 + 0.09,
          0x45666a,
          -w / 2 + col * 0.23,
          h + 0.48 * (1 - f) + 0.064,
          (s * f * d) / 2,
          6,
        );
        tile.rotation.x = Math.PI / 2 + s * 0.25;
      }
    }
    beam(
      p,
      [-w / 2 - 0.25, h + 0.05, (s * d) / 2],
      [w / 2 + 0.25, h + 0.05, (s * d) / 2],
      0.065,
      P.dark,
    );
  }
  cylinder(p, 0.085, 0.085, w + 0.35, P.gold, 0, h + 0.52, 0, 8).rotation.z =
    Math.PI / 2;
  for (const s of [-1, 1])
    beam(
      p,
      [(s * w) / 2, h + 0.5, 0],
      [s * (w / 2 + 0.28), h + 0.7, 0],
      0.055,
      P.dark,
    );
}
function bowl(p, x, y, z, water = true) {
  const b = group(p, x, y, z);
  cylinder(b, 0.16, 0.085, 0.12, P.ivory);
  cylinder(b, 0.14, 0.14, 0.014, water ? P.water : P.wood, 0, 0.062);
  return b;
}
export function createActor(color, role = "player") {
  const actor = modelInkActor(color, role);
  actor.bowl = bowl(actor.body, 0, 0.78, 0.37);
  actor.bowl.visible = false;
  return actor;
}

export function poseActor(
  a,
  {
    stride = 0,
    heading,
    moving = false,
    running = false,
    carrying = false,
    emptyBowl = false,
    pose = "idle",
    time = 0,
    reducedMotion = false,
    kneeling = 0,
    pleading = false,
  } = {},
) {
  a.body.rotation.y = a.body.rotation.z = 0;
  a.head.rotation.y = a.head.rotation.z = 0;
  a.leftKnee.rotation.x = a.rightKnee.rotation.x = 0;
  a.leftBoot.rotation.x = a.rightBoot.rotation.x = 0;
  a.bowl.rotation.set(0,0,0); a.bowl.scale.setScalar(1);
  if (a.leftForearm) { a.leftForearm.rotation.x = 0; a.rightForearm.rotation.x = 0; }
  const kneel = Math.max(0, Math.min(1, kneeling));
  a.body.scale.y = 1 - kneel * .2;
  a.body.rotation.x = kneel * .18;
  a.body.position.z = -kneel * .1;
  a.leftLeg.position.y = a.rightLeg.position.y = .45 - kneel * .37;
  const swing = moving && !reducedMotion ? Math.sin(stride) * 0.48 : 0;
  a.leftLeg.rotation.x = swing * (1-kneel) - kneel * Math.PI/2;
  a.rightLeg.rotation.x = -swing * (1-kneel) - kneel * Math.PI/2;
  a.leftArm.rotation.x = -swing * 0.7;
  a.rightArm.rotation.x = swing * 0.7;
  a.leftArm.rotation.z = 0;
  a.rightArm.rotation.z = 0;
  a.body.position.y =
    (moving && !reducedMotion ? Math.abs(Math.sin(stride)) * 0.025 : 0) - kneel * .18;
  a.head.rotation.x =
    kneel * .24 + (pose === "nod" && !reducedMotion ? Math.sin(time * 5) * 0.1 : 0);
  a.bowl.visible = carrying || pose === "drink-water";
  a.bowl.position.set(
    0,
    pose === "drink-water" ? 1.14 : 0.78,
    pose === "drink-water" ? 0.23 : 0.37,
  );
  a.bowl.children[1].material = material(emptyBowl ? P.wood : P.water);
  if (carrying || pose === "drink-water") {
    a.leftArm.rotation.x = a.rightArm.rotation.x = pose === "drink-water" ? -1.8 : -1.05;
    a.leftArm.rotation.z = .16;
    a.rightArm.rotation.z = -.16;
  }
  if (pose === "point-third" || pose === "point-player")
    a.rightArm.rotation.x = -1.4;
  if (pose === "point-self") {
    a.rightArm.rotation.x = -1.05;
    a.rightArm.rotation.z = -0.75;
  }
  if (pose === "question" || pose === "confused") {
    a.leftArm.rotation.x = -0.85;
    a.leftArm.rotation.z = -0.3;
  }
  if (a.root.name === "traveller" && pose === "drink-water") {
    a.leftArm.rotation.x = a.rightArm.rotation.x = -1.1;
    a.leftForearm.rotation.x = a.rightForearm.rotation.x = -1.6;
  }
  if (pleading && emptyBowl && kneel === 1 && !moving && pose !== "drink-water") {
    // Slow effort, a short hold, then tired withdrawal. This never changes world state.
    const cycle = ((time % 5.4) + 5.4) % 5.4;
    const smooth = value => { const t = Math.max(0,Math.min(1,value)); return t*t*(3-2*t); };
    const reach = reducedMotion ? 1 : cycle < 1.6 ? smooth(cycle/1.6) : cycle < 2.6 ? 1 : cycle < 4 ? smooth((4-cycle)/1.4) : 0;
    a.bowl.visible = true; a.bowl.scale.setScalar(1.18);
    a.bowl.position.set(0,.78+reach*.18,.37+reach*.29);
    a.bowl.rotation.x = .12 + reach*.2;
    a.bowl.rotation.z = reducedMotion ? 0 : Math.sin(time*19)*.012*reach;
    a.leftArm.rotation.x = a.rightArm.rotation.x = -.85 - reach*.4;
    a.leftArm.rotation.z = .2; a.rightArm.rotation.z = -.2;
    if (a.leftForearm) a.leftForearm.rotation.x = a.rightForearm.rotation.x = -.25;
    a.head.rotation.x = .34 - reach*.16;
    if (!reducedMotion) {
      a.body.rotation.z = Math.sin(time*1.4)*.025;
      a.body.position.y += Math.sin(time*1.6)*.008;
    }
  }
  if (Number.isFinite(heading)) {
    const motion = updateActorMotion(a, { heading, time, moving, running, reducedMotion });
    if (!reducedMotion) {
      animateActorGait(a, motion, { stride, time, kneel, carrying, pose });
      settleActorGesture(a, motion, [pose, carrying, pleading].join(":"), motion.reset);
    } else if (kneel > 0) {
      a.leftKnee.rotation.x = a.rightKnee.rotation.x = kneel * 1.85;
    }
  }
}

// Bake static meshes by material once. Moving bodies and door pivots stay independent.
function batchScenery(scene, doors) {
  scene.updateMatrixWorld(true);
  const batches = new Map(),
    originals = [];
  scene.traverse((object) => {
    if (!object.isMesh || object.isInstancedMesh) return;
    for (let p = object; p; p = p.parent) if (doors.includes(p)) return;
    const geometry = object.geometry.index
      ? object.geometry.toNonIndexed()
      : object.geometry.clone();
    geometry.applyMatrix4(object.matrixWorld);
    if (!batches.has(object.material)) batches.set(object.material, []);
    batches.get(object.material).push(geometry);
    originals.push(object);
  });
  for (const object of originals) {
    object.removeFromParent();
    object.geometry.dispose();
  }
  for (const [mat, geometries] of batches) {
    const m = new T.Mesh(mergeGeometries(geometries), mat);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    for (const geometry of geometries) geometry.dispose();
  }
}
export function buildCourtyard() {
  const scene = new T.Scene();
  scene.background = new T.Color(0x354f5b);
  scene.fog = new T.Fog(0x354f5b, 19, 44);
  scene.add(new T.HemisphereLight(0xa2c5d0, 0x253d4a, 1.45));
  const sun = new T.DirectionalLight(0xffc783, 1.85);
  sun.position.set(-5, 10, 6);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -27,
    right: 27,
    top: 32,
    bottom: -17,
    near: 0.1,
    far: 85,
  });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.025;
  scene.add(sun);
  sun.position.set(-9,22,10);sun.target.position.set(0,0,-12);scene.add(sun.target);
  box(scene, 200, 0.2, 200, 0x536b70, 0, -0.85);
  box(scene, 11.5, 0.65, 6.5, 0x465d61, 0, -0.45, 0.35);
  box(scene, 11.3, 0.15, 6.3, 0x8d9890, 0, -0.09, 0.35);
  const paving = new T.InstancedMesh(
      new T.BoxGeometry(0.485, 0.045, 0.385),
      material(0x9aa59c),
      330,
    ),
    dummy = new T.Object3D();
  let index = 0;
  for (let row = 0; row < 15; row++)
    for (let col = 0; col < 22; col++) {
      const grain = ((row * 23 + col * 31) % 13) / 12;
      dummy.position.set(-5.25 + col * .5 + (row % 2) * .09, -.016 + grain * .008, -2.4 + row * .4);
      dummy.rotation.y = (grain - .5) * .038;
      dummy.scale.set(.96 + grain * .055, 1, 1 + (grain - .5) * .035);
      dummy.updateMatrix();
      paving.setMatrixAt(index, dummy.matrix);
      paving.setColorAt(
        index++,
        new T.Color().setHSL(
          0.46,
          0.10,
          0.46 + ((row * 17 + col * 13) % 11) * 0.015,
        ),
      );
    }
  paving.receiveShadow = true;
  scene.add(paving);
  for (let i = 0; i < 10; i++) {
    const seam = ((i * 3) % 5 - 2) * .13;
    const z = -1.8 + i * .55;
    box(scene, .97 + seam, .038, .53, 0x829795, -.50 + seam / 2, .013, z);
    box(scene, .97 - seam, .038, .53, 0x9ba89e, .50 + seam / 2, .013, z + .011);
    for (const side of [-1, 1]) box(scene, .12, .044, .48, P.stone, side * 1.09, .013, z);
  }
  for (const s of [-1, 1]) {
    const wall = group(scene, s * 3.25, 0, -1.88);
    box(wall, 4.4, 1.6, 0.32, P.plaster, 0, 0.8);
    masonryBase(wall, 4.45, .4);
    roof(wall, 4.5, 0.67, 1.6);
    for (let i = 0; i < 5; i++)
      box(wall, 0.075, 1.4, 0.35, 0xb6a887, -1.8 + i * 0.9, 0.92, 0.02);
    const side = group(scene, s * 5.32, 0, 0.4);
    box(side, 0.3, 0.8, 4.5, P.plaster, 0, 0.4);
    box(side, 0.42, 0.13, 4.65, P.dark, 0, 0.86);
    box(scene, 3.65, 0.32, 0.35, P.plaster, s * 3.3, 0.16, 2.57);
    box(scene, 3.75, 0.09, 0.44, P.dark, s * 3.3, 0.36, 2.57);
  }
  const gatehouse = group(scene, 0, 0, -1.8);
  for (const s of [-1, 1]) {
    const post = group(gatehouse, s * GATE.postOffset / 100);
    box(post, .25, 2.25, .4, 0x744630, 0, 1.125).material = weatheredGateTimber(0x744630);
    masonryBase(post, .40, .53);
  }
  const gateRoof=group(gatehouse);box(gateRoof,2.7,.27,.5,P.wood,0,2.02);roof(gateRoof,3,1.7,2.28);
  box(gateRoof,.9,.32,.075,P.dark,0,2.06,.3);box(gateRoof,.65,.045,.08,P.gold,0,2.06,.35);
  const seal=mesh(gateRoof,new T.TorusGeometry(.115,.013,4,4),P.gold,0,2.07,.395);
  seal.rotation.z=Math.PI/4;
  mesh(gateRoof,new T.OctahedronGeometry(.036,0),0x91c6b6,0,2.07,.42);
  const roofBatches=new Map();for(const m of [...gateRoof.children]){m.updateMatrix();const geo=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();geo.applyMatrix4(m.matrix);if(!roofBatches.has(m.material))roofBatches.set(m.material,[]);roofBatches.get(m.material).push(geo);gateRoof.remove(m);m.geometry.dispose();}
  for(const [source,geometries] of roofBatches){const m=new T.Mesh(mergeGeometries(geometries),source.clone());m.castShadow=m.receiveShadow=true;gateRoof.add(m);geometries.forEach(g=>g.dispose());}
  const doors = [];
  for (const s of [-1, 1]) {
    const hinge = group(scene, (GATE.centerX-800+s*GATE.halfWidth)/100, 0, (GATE.hingeY-450)/100);
    doors.push(hinge);
    box(hinge, .9, 1.74, .111, 0x35251f, -s * .45, .9);
    const planks = [0x824a32, 0x935736, 0x7d4835, 0x9a603b, 0x875036];
    for (let i = 0; i < planks.length; i++) {
      const color = planks[(i + (s > 0 ? 2 : 0)) % planks.length];
      const plank = box(hinge, .176, 1.734 - (i % 3) * .006, .128,
        color, -s * (.09 + i * .18), .901, 0);
      plank.material = weatheredGateTimber(color);
    }
    for (const y of [.28, 1.46]) {
      box(hinge, .864, .089, .16, 0x323a3d, -s * .45, y);
      for (const x of [.12, .34, .56, .78]) {
        const rivet = cylinder(hinge, .019, .022, .013, 0xb89b66, -s * x, y, .084, 8);
        rivet.rotation.x = Math.PI / 2;
      }
    }
    box(hinge, .095, .21, .026, 0x45474a, -s * .75, .99, .071);
    mesh(hinge, new T.TorusGeometry(.064, .016, 8, 22), P.gold, -s * .75, .94, .107);
  }
  box(scene, 2.1, 0.03, 12, 0xb1b3a0, 0, -0.15, -8);
  for(const [x,y,w,d] of CITY_WALL_EXTENSIONS){const wall=group(scene,...worldPoint(x+w/2,y+d/2));box(wall,w/100,1.6,.32,P.plaster,0,.8);masonryBase(wall,w/100,.4);roof(wall,w/100,.67,1.6);}
  const props = new Map();
  for (const item of RENDER_OBJECTS.filter(
    (o) =>
      o.type !== "structure" &&
      o.type !== "npc" &&
      o.type !== "effect" &&
      o.id !== "gate",
  )) {
    const [x, , z] = worldPoint(item.x, item.y),
      g = group(scene, x, 0, z - 0.15);
    props.set(item.id, g);
    if (item.id === "water-jar") {
      mesh(
        g,
        new T.LatheGeometry(
          [
            new T.Vector2(0.22, 0),
            new T.Vector2(0.35, 0.12),
            new T.Vector2(0.39, 0.4),
            new T.Vector2(0.37, 0.63),
            new T.Vector2(0.36, 0.68),
            new T.Vector2(0.325, 0.67),
            new T.Vector2(0.32, 0.58),
          ],
          24,
        ),
        0x34747b,
      );
      mesh(
        g,
        new T.TorusGeometry(0.35, 0.025, 8, 32),
        P.ivory,
        0,
        0.67,
      ).rotation.x = Math.PI / 2;
      beam(g, [-0.25, 0.74, 0.05], [0.46, 0.8, 0.05], 0.025, P.wood);
      bowl(g, 0.43, 0.78, 0.05);
      cylinder(g, 0.43, 0.46, 0.05, P.stone, 0, 0.025);
    } else if (item.id === "work-table") {
      box(g, 1.6, 0.11, 0.5, P.wood, 0, 0.72);
      for (const a of [-0.67, 0.67])
        for (const b of [-0.17, 0.17])
          box(g, 0.09, 0.7, 0.09, P.wood, a, 0.35, b);
      box(g, 0.53, 0.018, 0.33, P.ivory, -0.25, 0.787);
      box(g, 0.2, 0.08, 0.24, 0x49626b, 0.4, 0.8);
      cylinder(g, 0.065, 0.06, 0.15, P.dark, 0.62, 0.84);
    } else if (item.id === "notice-board") {
      for (const s of [-1, 1]) box(g, 0.09, 1.4, 0.11, P.wood, s * 0.58, 0.7);
      box(g, 1.5, 0.88, 0.12, P.wood, 0, 1.06);
      box(g, 1.28, 0.7, 0.015, P.ivory, 0, 1.06, 0.07);
      roof(g, 1.65, 0.5, 1.53);
    } else if (item.id === "mirror") {
      box(g, 0.5, 0.13, 0.3, P.wood, 0, 0.07);
      box(g, 0.09, 1.06, 0.09, P.wood, 0, 0.53);
      mesh(
        g,
        new T.CylinderGeometry(0.28, 0.28, 0.055, 32),
        0x9bac99,
        0,
        0.97,
        0,
        { metalness: 0.75, roughness: 0.23 },
      ).rotation.x = Math.PI / 2;
      mesh(g, new T.TorusGeometry(0.285, 0.035, 8, 32), P.gold, 0, 0.97, 0.025);
    } else if (item.id.startsWith("lantern")) {
      cylinder(g, 0.13, 0.16, 0.12, P.stone, 0, 0.06);
      box(g, 0.065, 1.55, 0.065, P.wood, 0, 0.8);
      beam(g, [0, 1.58, 0], [0.28, 1.58, 0], 0.035, P.wood);
      mesh(
        g,
        new T.CylinderGeometry(0.15, 0.14, 0.3, 8),
        0xffce7c,
        0.25,
        1.32,
        0,
        { emissive: 0xffa94f, emissiveIntensity: 1.1 },
      );
      for (const y of [1.16, 1.48]) box(g, 0.34, 0.045, 0.32, P.dark, 0.25, y);
    } else if (item.id === "weapon-rack") {
      for (const s of [-1, 1])
        box(g, 0.075, 1.06, 0.08, P.wood, s * 0.38, 0.53);
      box(g, 0.87, 0.08, 0.08, P.wood, 0, 0.74);
      for (let i = 0; i < 3; i++) {
        beam(
          g,
          [-0.27 + i * 0.26, 0.06, 0.12],
          [-0.19 + i * 0.26, 1.45, 0],
          0.024,
          P.wood,
        );
        mesh(
          g,
          new T.ConeGeometry(0.07, 0.23, 4),
          0xc0c8be,
          -0.19 + i * 0.26,
          1.55,
        );
      }
    } else if (item.id === "chair") {
      box(g, 0.42, 0.08, 0.36, P.wood, 0, 0.38);
      box(g, 0.42, 0.52, 0.075, P.wood, 0, 0.66, -0.15);
      for (const s of [-1, 1]) box(g, 0.06, 0.36, 0.32, P.wood, s * 0.16, 0.18);
    } else if (item.id === "crate") {
      box(g, 0.62, 0.48, 0.43, 0x906d48, 0, 0.24);
      for (const y of [0.06, 0.42]) box(g, 0.65, 0.05, 0.45, P.dark, 0, y);
    } else if (item.id === "water-bucket") {
      cylinder(g, 0.2, 0.16, 0.28, 0x816344, 0, 0.14);
      cylinder(g, 0.18, 0.18, 0.015, P.dark, 0, 0.285);
    } else if (item.id === "rock-right")
      mesh(g, new T.DodecahedronGeometry(0.36, 0), P.stone, 0, 0.35).scale.set(
        0.8,
        1.6,
        0.7,
      );
    else if (item.id === "bamboo-left")
      for (let i = 0; i < 5; i++) {
        beam(
          g,
          [i * 0.09 - 0.2, 0, 0],
          [i * 0.13 - 0.2, 1.7 + i * 0.1, 0],
          0.025,
          0x5d7952,
        );
        for (let j = 0; j < 3; j++)
          mesh(
            g,
            new T.SphereGeometry(0.13, 5, 3),
            0x668254,
            i * 0.13 - 0.3,
            j * 0.3 + 1,
            0.03,
          ).scale.set(2, 0.3, 0.6);
      }
  }
  const grass = [];
  for (const [x, z, scale, color] of [
    [-6.2, -1.2, 1, 0xbd8757],
    [6.3, -2, 1.1, 0xa9664e],
    [-6.1, 2.8, 0.8, 0xc4a261],
    [6.4, 3, 0.75, 0x899271],
  ]) {
    const tree = addInkTree(scene, { color, seed: x * 7 + z });
    tree.position.set(x, 0, z);
    tree.scale.setScalar(scale);
    for (let i = 0; i < 7; i++) {
      grass.push([x + Math.cos(i * 2.4) * .62, -.01, z + Math.sin(i * 2.4) * .66]);
    }
  }
  addBankGrass(scene, grass);
  const leaves = new T.InstancedMesh(
    new T.OctahedronGeometry(0.065, 0),
    material(0xbd8742),
    100,
  );
  for (let i = 0; i < 100; i++) {
    dummy.position.set(
      Math.sin(i * 63.7) * 4.9,
      0.04,
      Math.cos(i * 24.3) * 2.05 + 0.4,
    );
    dummy.rotation.set(0, i, 0);
    dummy.scale.set(1, 0.13, 0.5);
    dummy.updateMatrix();
    leaves.setMatrixAt(i, dummy.matrix);
  }
  scene.add(leaves);
  batchScenery(scene, [...doors,gateRoof]);
  // Pools of warm light make the gate and useful courtyard objects readable at dusk.
  for (const [x, z, strength] of [[-3.1, -1.65, 7], [3.1, -1.65, 7], [-1.65, 2.4, 4], [1.65, 2.4, 4]]) {
    const lamp = new T.PointLight(0xffb56e, strength, 4.5, 2);
    lamp.position.set(x, 1.55, z);
    scene.add(lamp);
  }
  const jarWater = createJarWater(props.get("water-jar"));
  const actors = new Map();
  for (const [id, color, role] of [
    ["player", 0x427e81, "player"],
    ["gatekeeper", 0x744d3c, "gatekeeper"],
    ["clerk", 0x647386, "clerk"],
    ["thirsty-traveller", 0x9a8063, "traveller"],
  ]) {
    const actor = createActor(color, role);
    actors.set(id, actor);
    scene.add(actor.root);
  }
  const marker = mesh(
    scene,
    new T.RingGeometry(0.32, 0.36, 48),
    P.gold,
    0,
    0.045,
    0,
    { side: T.DoubleSide, emissive: P.gold, emissiveIntensity: 0.25 },
  );
  marker.rotation.x = -Math.PI / 2;
  marker.castShadow = false;
  const collisionDebug = new T.Group();
  scene.add(collisionDebug);
  for (const item of COLLIDERS) {
    const c = item.collider,
      m = new T.Mesh(
        new T.BoxGeometry(c.width / 100, 0.06, c.height / 100),
        new T.MeshBasicMaterial({ color: 0xff3c88, wireframe: true }),
      );
    m.userData.entity = item;
    collisionDebug.add(m);
  }
  collisionDebug.visible = false;
  return { scene, actors, doors, props, marker, sun, collisionDebug, jarWater,gateRoof };
}
export function connectTownWorld(courtyard,town){
 const root=new T.Group();root.name='wuyin-connected-town';root.position.set(...worldPoint(1600+TOWN_WORLD_OFFSET.x,1600+TOWN_WORLD_OFFSET.y));
 for(const child of [...town.scene.children])if(!child.isLight)root.add(child);
 courtyard.scene.add(root);town.root=root;town.scene=courtyard.scene;town.sharedPlayer=courtyard.actors.get('player');town.actors.get('player').root.visible=false;
 addArrivalLighting(courtyard.scene);
 return root;
}

function addArrivalLighting(scene) {
  const spill = new T.CircleGeometry(1, 32);
  const colors = [1, .58, .19, .27];
  for (let i = 1; i < spill.attributes.position.count; i++) colors.push(1, .58, .19, 0);
  spill.setAttribute("color", new T.Float32BufferAttribute(colors, 4));
  const material = new T.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  });
  for (const [x, z, radius] of [[0, -5.45, 1.85], [3.18, -5.45, 1.7], [-1.7, -2.95, 1.2], [1.77, -2.95, 1.2]]) {
    const pool = new T.Mesh(spill, material);
    pool.position.set(x, .075, z);
    pool.rotation.x = -Math.PI / 2;
    pool.scale.setScalar(radius);
    scene.add(pool);
  }
}
export function frameConnectedCamera(camera, width, height, focus, game = {}, motion) {
  const aspect = width / height;
  const [x, , z] = worldPoint(focus.x, focus.y);
  const shot = {
    x: T.MathUtils.clamp(x, -12, 13),
    y: .3,
    z: T.MathUtils.clamp(z, -26, .55),
    span: Math.max(10.3, 16 / aspect),
    rise: 11,
    side: 0,
    depth: 12,
  };
  const actor = game.dialogueActor;
  const observation = actor?.id === "thirsty-traveller" || actor?.id === "water-jar";
  if (observation || game.resolutionPhase === "drink") {
    const [subjectX, , subjectZ] = observation ? worldPoint(actor.x, actor.y) : [x, 0, z];
    const jar = actor?.id === "water-jar";
    Object.assign(shot, {
      x: subjectX + (jar ? -.28 : .33),
      y: jar ? .52 : .6,
      z: subjectZ + (jar ? -.15 : .12),
      span: Math.max(jar ? 4.7 : 5.2, 4.1 / aspect),
      rise: jar ? 8.5 : 7.4,
      side: jar ? 1.4 : 3.1,
    });
  } else if (game.resolutionPhase === "open" && !game.reducedMotion) {
    const spread = T.MathUtils.smoothstep(game.resolution.elapsed,
      GATE_REVEAL.streetBegins, GATE_REVEAL.fullyOpen);
    Object.assign(shot, {
      x: 0,
      y: T.MathUtils.lerp(2.18, .62, spread),
      z: T.MathUtils.lerp(-5.45, -7.15, spread),
      span: Math.max(T.MathUtils.lerp(1.94, 8.5, spread), T.MathUtils.lerp(1.9, 9.2, spread) / aspect),
      rise: T.MathUtils.lerp(-.61, 5.2, spread),
      depth: T.MathUtils.lerp(4.79, 11.8, spread),
    });
  } else {
    // This is a single shot in world coordinates, on both sides of the threshold.
    const approach = T.MathUtils.smoothstep(focus.y, -580, 20)
      * (1 - T.MathUtils.smoothstep(focus.y, 310, 485))
      * (1 - T.MathUtils.smoothstep(Math.abs(focus.x - 800), 90, 270));
    const reveal = (game.gateOpenProgress ?? 0) * approach;
    shot.x = T.MathUtils.lerp(shot.x, shot.x * .72, reveal);
    shot.z -= 2.65 * reveal;
    shot.y += .22 * reveal;
    shot.rise -= 3.15 * reveal;
  }
  const dt = game.time - (motion?.time ?? game.time);
  if (motion?.shot && dt >= 0 && dt < 1 && !game.reducedMotion) {
    const blend = -Math.expm1(-11 * dt);
    for (const key of Object.keys(shot)) shot[key] = T.MathUtils.lerp(motion.shot[key], shot[key], blend);
  }
  if (motion) Object.assign(motion, { time: game.time, shot });
  camera.right = shot.span * aspect / 2;
  camera.left = -camera.right;
  camera.top = shot.span / 2;
  camera.bottom = -camera.top;
  camera.updateProjectionMatrix();
  const target = new T.Vector3(shot.x, shot.y, shot.z);
  camera.position.copy(target).add(new T.Vector3(shot.side, shot.rise, shot.depth));
  camera.lookAt(target);
  camera.updateMatrixWorld();
}

// Fixed-size presentation pool: clues never own inventory, guesses or quest state.
export class EvidenceVFX {
  constructor(scene) {
    this.slots = Array.from({length:4},()=>{
      const root=new T.Group(); scene.add(root);
      const material=new T.MeshBasicMaterial({color:0x72e4ed,transparent:true,opacity:.8,depthWrite:false});
      const rings=Array.from({length:3},()=>{const m=new T.Mesh(new T.TorusGeometry(1,.025,6,48),material);m.rotation.x=-Math.PI/2;root.add(m);return m;});
      const beads=Array.from({length:16},()=>{const m=new T.Mesh(new T.SphereGeometry(.035,6,4),material);root.add(m);return m;});
      return {root,material,rings,beads};
    });
    this.a=new T.Vector3();this.b=new T.Vector3();
  }
  anchor(id,world,bowl=false) {
    const a=world.actors.get(id);
    if(a){ if(bowl) return a.bowl.getWorldPosition(new T.Vector3()); return a.root.position.clone().add(new T.Vector3(0,1,0)); }
    if(id==='water-jar') return new T.Vector3(4.15,JAR_WATER_LEVEL+.022,.5);
    if(id==='gate') return new T.Vector3(0,1.15,-1.61);
    return null;
  }
  render(game,world) {
    world.scene.updateMatrixWorld(true);
    this.slots.forEach((slot,index)=>{
      const effect=game.evidence?.active[index];
      slot.root.visible=!!effect && (effect.kind !== "gate-release" || game.gateOpenProgress > .65);
      if(!slot.root.visible)return;
      const water=['water-surface','water-fill','drink'].includes(effect.kind);
      slot.material.color.setHex(water?0x72e4ed:0xffd58a);
      const p=Math.min(1,(game.evidence.time-effect.startedAt)/effect.duration);
      slot.material.opacity=Math.sin(Math.PI*p)*.85;
      const bowl=['empty-bowl','water-fill','drink'].includes(effect.kind);
      const a=this.anchor(effect.sourceId,world,effect.kind==='drink'||effect.kind==='empty-bowl');
      const b=this.anchor(effect.targetId,world,bowl);if(!a||!b){slot.root.visible=false;return;}
      const flow=['reference','water-fill','drink'].includes(effect.kind);
      if(effect.kind==='drink')b.y+=.35;
      slot.rings.forEach((ring,i)=>{
        ring.visible=i===0||(!game.reducedMotion&&effect.kind==='water-surface');
        ring.position.copy(b);const radius=effect.kind==='empty-bowl'?.19:effect.kind==='water-surface'?.15+.16*((p*2+i/3)%1):.32+.18*p;
        ring.scale.setScalar(radius);ring.rotation.x=effect.kind==='gate-release'?0:-Math.PI/2;
      });
      slot.beads.forEach((bead,i)=>{
        bead.visible=!game.reducedMotion&&effect.kind!=='empty-bowl';
        const t=(p*2+i/16)%1;
        if(flow){bead.position.lerpVectors(a,b,t);bead.position.y+=Math.sin(t*Math.PI)*.3;}
        else{const angle=i*Math.PI*2/16+p*2;bead.position.copy(b);bead.position.x+=Math.cos(angle)*.3;bead.position.z+=Math.sin(angle)*.3;bead.position.y+=t*.48;}
      });
    });
  }
}

export class Courtyard3D {
  constructor(canvas) {
    try {
      this.renderer = new T.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      this.showFailure(canvas);
      return;
    }
    this.world = buildCourtyard();
    this.townWorld=createTownWorld(createActor,batchScenery);connectTownWorld(this.world,this.townWorld);
    this.gateDebug = new T.Group();
    this.world.scene.add(this.gateDebug);
    for (const side of [-1,1]) {
      const leaf = new T.Mesh(new T.BoxGeometry(GATE.halfWidth/100,.035,GATE.thickness/100),new T.MeshBasicMaterial({color:0xffc34b,wireframe:true}));
      this.gateDebug.add(leaf);
      const post = new T.Mesh(new T.BoxGeometry(GATE.postWidth/100,.035,GATE.postDepth/100),leaf.material);
      post.position.set(...worldPoint(GATE.centerX+side*GATE.postOffset,GATE.postY));post.position.y=.06;this.gateDebug.add(post);
    }
    this.evidenceVFX = new EvidenceVFX(this.world.scene);
    canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      this.showFailure(canvas);
    });
    this.renderer.setPixelRatio(
      Math.min(globalThis.devicePixelRatio || 1, 1.75),
    );
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.camera = new T.OrthographicCamera(-8, 8, 5, -5, 0.1, 80);
    this.cameraMotion = {};
    this.width = 0;
    this.height = 0;
    this.label = document.createElement("div");
    this.label.className = "scene-speech-3d";
    this.label.hidden = true;
    this.label.lang = "zh-Hant";
    canvas.parentElement.append(this.label);
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 192;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#efdfb9";
    ctx.fillRect(0, 0, 256, 192);
    ctx.fillStyle = "#34413b";
    ctx.font = "100px serif";
    ctx.textAlign = "center";
    ctx.fillText("水", 128, 126);
    const texture = new T.CanvasTexture(c);
    texture.colorSpace = T.SRGBColorSpace;
    const sign = new T.Mesh(
      new T.PlaneGeometry(1.22, 0.66),
      new T.MeshBasicMaterial({ map: texture }),
    );
    sign.position.set(0, 1.06, 0.083);
    this.world.props.get("notice-board").add(sign);
  }
  showFailure(canvas) {
    if (this.failed) return;
    this.failed = true;
    const panel = document.createElement("section");
    panel.className = "render-failure";
    panel.setAttribute("role", "alert");
    const heading = document.createElement("h1");
    heading.textContent = "The 3D courtyard could not start";
    const detail = document.createElement("p");
    detail.textContent =
      "This scene needs WebGL 2. Enable graphics acceleration or try another browser. Your saved journey is still on this device.";
    const retry = document.createElement("button");
    retry.textContent = "Reload the courtyard";
    retry.onclick = () => location.reload();
    panel.append(heading, detail, retry);
    canvas.parentElement.append(panel);
    retry.focus();
  }
  render(game) {
    if (this.failed) {
      game.setInputEnabled(false);
      return;
    }
    const { renderer, camera, world } = this,
      w = Math.max(1, game.viewWidth),
      h = Math.max(1, game.viewHeight);
    if (this.width !== w || this.height !== h) {
      renderer.setSize(w, h, false);
      this.width = w;
      this.height = h;
    }
    const focus =
      game.resolution && !game.resolutionCompleted
        ? game.actorPositions["thirsty-traveller"]
        : worldPlayerPoint(game);
    frameConnectedCamera(camera, w, h, focus, game, this.cameraMotion);
    const townPlayer=game.location==='town'?game.player:toTownPoint(game.player);updateTownWorld(this.townWorld,{...game,player:townPlayer},poseActor);
    const cutaway=game.resolutionPhase!=="open"&&Math.abs(worldPlayerPoint(game).x-800)<210&&worldPlayerPoint(game).y<480&&worldPlayerPoint(game).y>0;
    world.gateRoof.traverse(m=>{if(m.isMesh){m.material.transparent=true;m.material.opacity=cutaway?.2:1;m.material.depthWrite=!cutaway;}});
    for (const [id, a] of world.actors) {
      const player = id === "player",
        npc = NPCS.find((n) => n.id === id),
        position = player ? worldPlayerPoint(game) : game.actorPositions[id] || npc,
        cue = game.actorCues[id] || {};
      a.root.position.set(...worldPoint(position.x, position.y));
      a.root.visible=!(id==='thirsty-traveller'&&townSignalAwake(game.townJourney));
      if(player&&game.location==='town')a.root.position.y=townElevation(game.player.x,game.player.y);
      let heading = player ? Math.atan2(game.player.lookX, game.player.lookY) : 0;
      if (id === "thirsty-traveller") {
        heading = game.resolutionPhase === "walk" ? 1.91 : game.questResolved ? 0 : 1.2;
      }
      if (
        !player &&
        (cue.gestureTarget === "player" || cue.gestureTarget === "gatekeeper")
      ) {
        const target =
          cue.gestureTarget === "player"
            ? worldPlayerPoint(game)
            : game.actorPositions.gatekeeper;
        heading = Math.atan2(
          target.x - position.x,
          target.y - position.y,
        );
      }
      const pleading = id === "thirsty-traveller" && game.travellerKneeling === 1 && cue.prop === "empty-bowl" && !game.resolution;
      const playerPosition = worldPlayerPoint(game);
      if (pleading && Math.hypot(playerPosition.x-position.x,playerPosition.y-position.y) < 220) {
        heading = Math.atan2(playerPosition.x-position.x,playerPosition.y-position.y);
      }
      poseActor(a, {
        heading,
        running: player && game.keys?.has("shift"),
        pleading,
        stride: player ? game.stride : game.time * 6,
        moving: player
          ? game.moving
          : id === "thirsty-traveller" && game.resolutionPhase === "walk" && game.travellerKneeling === 0,
        kneeling: id === "thirsty-traveller" ? game.travellerKneeling : 0,
        carrying: player ? game.carryingWater && !game.resolution : !!cue.prop,
        emptyBowl: cue.prop === "empty-bowl",
        pose: cue.pose,
        time: game.time,
        reducedMotion: game.reducedMotion,
      });
    }
    setGateOpening(world.doors, game.gateOpenProgress);
    world.marker.visible = !!game.nearby && game.inputEnabled;
    if (game.nearby) {
      const nearby=game.location==='town'?fromTownPoint(game.nearby):game.nearby,[x,,z]=worldPoint(nearby.x,nearby.y);
      world.marker.position.set(x, 0.045, z);
    }
    this.gateDebug.visible = game.debugCollisions;
    gateLeaves(game.gateOpenProgress).forEach((leaf,i)=>{
      const m=this.gateDebug.children[i*2];
      m.position.set(...worldPoint((leaf.x+leaf.endX)/2,(leaf.y+leaf.endY)/2));m.position.y=.06;
      m.rotation.y=-Math.atan2(leaf.endY-leaf.y,leaf.endX-leaf.x);
    });
    world.collisionDebug.visible = game.debugCollisions;
    if (game.debugCollisions)
      for (const m of world.collisionDebug.children) {
        const e = game.worldEntity(m.userData.entity),
          c = e.collider;
        m.position.set(
          ...worldPoint(e.x + c.x + c.width / 2, e.y + c.y + c.height / 2),
        );
        m.position.y = 0.06;
        m.visible = e.id !== "gate";
      }
    const speaker = game.resolutionPhase === "plead" ? game.actorPositions["thirsty-traveller"] : null;
    this.label.hidden = !speaker;
    if (speaker) {
      const p = new T.Vector3(...worldPoint(speaker.x, speaker.y));
      p.y = 1.65;
      p.project(camera);
      this.label.textContent = "我……水……";
      this.label.style.left = `${(p.x * 0.5 + 0.5) * w}px`;
      this.label.style.top = `${(-p.y * 0.5 + 0.5) * h + game.canvas.offsetTop}px`;
    }
    updateJarWater(world.jarWater, game.time, game.reducedMotion);
    this.evidenceVFX.render(game, world);
    renderer.render(world.scene, camera);
    if (!this.acknowledged) {
      this.acknowledged = true;
      window.mandalingoDesktop?.rendered();
    }
  }
}
