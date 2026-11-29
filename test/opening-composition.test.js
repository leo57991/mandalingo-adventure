import assert from 'node:assert/strict';
import test from 'node:test';
import { frameConnectedCamera } from '../src/courtyard-3d.js';
import { OrthographicCamera, Vector3 } from '../src/vendor/three.module.js';

const camera = () => new OrthographicCamera(-8, 8, 5, -5, .1, 80);
const project = (view, x, height, y) =>
  new Vector3((x - 800) / 100, height, (y - 450) / 100).project(view);
const player = { x: 574, y: 550 };

test('the opening dialogue brings the traveller and his bowl into a readable shared frame', () => {
  const walking = camera(), observing = camera();
  frameConnectedCamera(walking, 1024, 516, player);
  frameConnectedCamera(observing, 1024, 516, player, {
    dialogueActor: { id: 'thirsty-traveller', x: 455, y: 505 },
  });
  const head = project(observing, 455, 1.15, 505);
  const bowl = project(observing, 487, .52, 519);
  assert.ok(observing.top < walking.top * .75, 'the focal subject takes up more of the viewport');
  assert.ok(Math.abs(head.x) < .5 && Math.abs(bowl.x) < .5);
  assert.ok(head.y > bowl.y && bowl.y > -.30, 'both clues sit above the dialogue controls');
});

test('the open gate frames the street continuously across the courtyard boundary', () => {
  const open = { gateOpenProgress: 1 };
  const leaving = camera(), arriving = camera(), closed = camera();
  frameConnectedCamera(leaving, 1280, 596, { x: 800, y: 246 }, open);
  frameConnectedCamera(arriving, 1280, 596, { x: 800, y: 244 }, open);
  frameConnectedCamera(closed, 1280, 596, { x: 800, y: 246 });
  assert.ok(leaving.position.z < closed.position.z - 1, 'the open gate reveals the road ahead');
  assert.ok(leaving.position.distanceTo(arriving.position) < .06, 'walking across the threshold keeps the camera continuous');
});
