const { app, BrowserWindow } = require('electron');
const { mkdtempSync, mkdirSync, writeFileSync } = require('node:fs');
const { dirname, join, resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

const root = resolve(__dirname, '..');
const scratch = join(root, 'dist');
mkdirSync(scratch, { recursive: true });
app.setPath('userData', mkdtempSync(join(scratch, 'art-profile-')));
const page = pathToFileURL(join(root, 'index.html')).href;
const wait = ms => new Promise(resolveWait => setTimeout(resolveWait, ms));

app.whenReady().then(async () => {
  const window = new BrowserWindow({
    width: 1280, height: 800, show: false,
    webPreferences: { sandbox: true, contextIsolation: true, backgroundThrottling: false, offscreen: true },
  });
  const run = source => window.webContents.executeJavaScript(source);
  try {
    await window.loadURL(page + '?replay=town');
    await run("document.getElementById('start-btn').click(); true");
    for (let i = 0; i < 100 && !await run("window.__mandalingo.state.current==='EXPLORING'"); i++) await wait(100);
    const assets = await run(`(${makeArt.toString()})()`);
    for (const [name, dataUri] of assets) {
      const destination = join(root, name);
      mkdirSync(dirname(destination), { recursive: true });
      writeFileSync(destination, Buffer.from(dataUri.split(',')[1], 'base64'));
    }
    app.exit(0);
  } catch (error) {
    writeFileSync(join(scratch, 'render-south-gate-art-error.txt'), error.stack);
    app.exit(1);
  }
});

async function makeArt() {
  const T = await import(new URL('src/vendor/three.module.js', location.href));
  const assetVersion = new URL(document.querySelector('script[type=module]').src).search;
  const { poseActor, createActor } = await import(new URL('src/courtyard-3d.js' + assetVersion, location.href));
  const { game } = window.__mandalingo;
  const { view } = game;
  if (!view?.world?.scene) throw Error('The 3D opening did not load');
  game.location = 'courtyard';
  game.player.x = 792; game.player.y = 526; game.player.lookX = .15; game.player.lookY = -1;
  Object.assign(game.actorPositions.gatekeeper, { x: 872, y: 400 });
  Object.assign(game.actorPositions['thirsty-traveller'], { x: 706, y: 474 });
  game.setInputEnabled(false);
  game.questResolved = true;
  game.gateOpenProgress = 1;
  game.presentationPaused = true;
  game.draw();

  const picture = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  picture.setPixelRatio(1);
  picture.shadowMap.enabled = true;
  picture.shadowMap.type = view.renderer.shadowMap.type;
  picture.toneMapping = view.renderer.toneMapping;
  picture.toneMappingExposure = view.renderer.toneMappingExposure;
  const camera = new T.PerspectiveCamera(41, 16 / 9, .1, 100);
  const output = [];

  function postcard(width, height, position, target) {
    picture.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    camera.position.fromArray(position);
    camera.lookAt(...target);
    picture.render(view.world.scene, camera);
  }

  postcard(1600, 900, [-2.8, 5.7, 7.8], [-1.52, 1.20, -6.1]);
  output.push(['assets/south-gate-title.jpg', picture.domElement.toDataURL('image/jpeg', .92)]);

  const sizes = [
    ['main', 1232, 706, [-1.8, 5.1, 7.1], [-.9, 1.2, -4.9], .13, .76],
    ['header', 920, 430, [-2.6, 4.6, 7.9], [-1.35, 1.19, -5.5], .24, .71],
    ['small', 462, 174, [-1.35, 3.8, 7.1], [-.85, 1.28, -4.8], .44, .92],
    ['vertical', 748, 896, [-.72, 4.1, 8.3], [-.17, 1.04, -4.5], .115, .92],
  ];
  for (const [name, width, height, position, target, titleHeight, titleWidth] of sizes) {
    postcard(width, height, position, target);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const paint = canvas.getContext('2d');
    paint.drawImage(picture.domElement, 0, 0);
    const shade = paint.createLinearGradient(0, 0, 0, height);
    shade.addColorStop(0, '#071523e8');
    shade.addColorStop(titleHeight, name === 'small' ? '#081723d9' : '#0a1a27bb');
    shade.addColorStop(Math.min(.95, titleHeight + .29), '#14263500');
    shade.addColorStop(1, '#0b172541');
    paint.fillStyle = shade;
    paint.fillRect(0, 0, width, height);
    const logo = 'MANDALINGO';
    paint.font = 'bold 100px Georgia';
    const size = width * titleWidth / paint.measureText(logo).width * 100;
    paint.font = `bold ${size}px Georgia`;
    paint.textBaseline = 'middle';
    paint.textAlign = 'center';
    paint.shadowColor = '#071019';
    paint.shadowBlur = 12;
    paint.shadowOffsetY = 3;
    const gold = paint.createLinearGradient(0, titleHeight * height - size / 2, 0, titleHeight * height + size / 2);
    gold.addColorStop(0, '#fff3dc');
    gold.addColorStop(1, '#edb96d');
    paint.fillStyle = gold;
    paint.fillText(logo, width / 2, height * titleHeight);
    output.push([`assets/steam/south-gate-${name}.jpg`, canvas.toDataURL('image/jpeg', .94)]);
  }

  const studio = new T.Scene();
  studio.add(new T.HemisphereLight(0xa2c5d0, 0x253d4a, 1.45));
  const key = new T.DirectionalLight(0xffc783, 1.85);
  key.position.set(-3, 5, 3);
  const rim = new T.DirectionalLight(0x8acade, 1.05);
  rim.position.set(2, 3, -4);
  studio.add(key, rim);
  const width = 640, height = 760;
  const full = new T.OrthographicCamera(-.82, .82, .974, -.974, .1, 15);
  picture.setSize(width, height, false);
  picture.setClearColor(0x172d37, 0);
  const portraits = [
    ['gatekeeper', 0x744d3c, 'gatekeeper', ['idle', 'point-self', 'point-player', 'point-third', 'question', 'confused', 'nod']],
    ['clerk', 0x647386, 'clerk', ['idle', 'point-self', 'point-player', 'point-third', 'question', 'confused', 'nod']],
    ['traveller', 0x9a8063, 'traveller', ['idle', 'point-self', 'hold-empty-bowl', 'hold-water', 'drink-water', 'nod']],
    ['reflection', 0x427e81, 'player', ['idle', 'point-self']],
  ];
  for (const [name, color, role, poses] of portraits) {
    const actor = createActor(color, role);
    studio.add(actor.root);
    for (const pose of poses) {
      const kneeling = name === 'traveller' && ['hold-empty-bowl', 'hold-water', 'drink-water'].includes(pose);
      const aim = kneeling ? .56 : .85;
      full.position.set(.62, aim + .43, 3.1);
      full.lookAt(0, aim, .05);
      poseActor(actor, {
        pose, heading: -.21, time: 0, reducedMotion: true,
        carrying: kneeling, emptyBowl: pose === 'hold-empty-bowl', kneeling: Number(kneeling),
      });
      picture.render(studio, full);
      output.push([`assets/portraits-3d/${name}/${pose}.png`, picture.domElement.toDataURL('image/png')]);
    }
    studio.remove(actor.root);
  }
  picture.dispose();
  return output;
}
