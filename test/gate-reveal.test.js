import assert from 'node:assert/strict';
import test from 'node:test';
import { MandalingoGame, PLAYER_COLLISION_RADIUS } from '../src/game.js';
import { buildCourtyard, frameConnectedCamera, setGateOpening } from '../src/courtyard-3d.js';
import { isGateWalkable } from '../src/gate-geometry.js';
import { OrthographicCamera, Raycaster, Vector3 } from '../src/vendor/three.module.js';

test('the consequence holds a narrow gap, then fully opens the physical gate before returning control', () => {
  const completed = [];
  const game = Object.assign(Object.create(MandalingoGame.prototype), {
    time: 0, keys: new Set(), mobileVector: { x: 0, y: 0 }, actorCues: {},
    callbacks: { onResolutionComplete: () => completed.push(game.gateOpenProgress) },
  });
  game.start();
  game.beginWaterResolution();
  const advanceTo = seconds => {
    while (game.resolution.elapsed < seconds) game.update(.02);
    return game.gateOpenProgress;
  };
  const slit = advanceTo(8.48);
  assert.ok(slit > .2 && slit < .32, 'the first stage is a narrow opening');
  assert.ok(Math.abs(advanceTo(8.92) - slit) < .035, 'the slit holds long enough to read');
  assert.equal(isGateWalkable(800, 322, PLAYER_COLLISION_RADIUS, slit), false);
  assert.equal(game.inputEnabled, false);
  const widening = advanceTo(9.94);
  assert.ok(widening > slit + .15 && widening < 1);
  assert.deepEqual(completed, []);
  assert.equal(advanceTo(11.7), 1);
  assert.deepEqual(completed, [1]);
});

test('the first reveal sees the lantern through the doors and then expands to show the street', () => {
  const world = buildCourtyard();
  const camera = new OrthographicCamera(-8, 8, 5, -5, .1, 80);
  const focus = { x: 735, y: 405 };
  const lantern = new Vector3(0, 2.18, -5.45);
  const view = (elapsed, gateOpenProgress) => {
    frameConnectedCamera(camera, 1280, 596, focus, { resolutionPhase: 'open', resolution: { elapsed }, gateOpenProgress });
  };
  view(8.65, .27);
  const slitSpan = camera.top;
  const onScreen = lantern.clone().project(camera);
  assert.ok(Math.abs(onScreen.x) < .09 && Math.abs(onScreen.y) < .2, 'the street lantern is the central subject');
  const ray = new Raycaster();
  ray.setFromCamera(new Vector3(.024, 2.18, -5.45).project(camera), camera);
  for (const [opening, blocked] of [[0, true], [.27, false]]) {
    setGateOpening(world.doors, opening);
    world.scene.updateMatrixWorld(true);
    assert.equal(ray.intersectObjects(world.doors, true).length > 0, blocked);
  }
  const edge = world.doors[0].localToWorld(new Vector3(.88, .05, .064));
  assert.ok(-edge.applyMatrix4(camera.matrixWorldInverse).z > camera.near, 'the near plane clears the door face');
  view(10.95, .99);
  assert.ok(camera.top > slitSpan * 2.5, 'the same shot widens enough to reveal the town');
  assert.ok(new Vector3(-3, 0, -7).project(camera).x > -1);
  assert.ok(new Vector3(3, 0, -7).project(camera).x < 1);
});
