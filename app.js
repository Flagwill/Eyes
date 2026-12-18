import { Eyes, EyeSimulation, EMOTIONS, ACTIVITIES, EXPRESSIONS, getPointerGaze } from './eyes.js';
import {attachRive} from './rive-renderer.js';

const $ = (selector) => document.querySelector(selector);
const stage = $('#stage');
const eyes = new Eyes($('#eyes'));
const amethyst = new URLSearchParams(location.search).get('visual') === 'amethyst';
const studyCaptions = {
  creating: {name:'画一道星轨',description:'先在心里绕一圈，再把新点子画出来。'},
  editing: {name:'添上一笔',description:'顺着笔尖走，停一下，退后看看。'},
  running: {name:'追着输出跑',description:'敲几下，等一等，新的几行刚刚跳出来。'},
  saving: {name:'收好这一份',description:'一层一层叠好，轻轻放稳。'},
  skill: {name:'拿手好戏',description:'想起来了，这一招让我来！'},
};
const caption = item => amethyst && studyCaptions[item.id] || item;
stage.classList.toggle('amethyst', amethyst);
if (amethyst) document.querySelector('a[href*="gallery.html"]').search = '?visual=amethyst';
let demo = null;
let temporaryEmotion = null;
let temporaryToken = 0;
let petReturnEmotion = null;
let dusk = false;
let cursorPosition = null;
let petTracker = { x: 0, dir: 0, turns: 0, travel: 0, since: 0, cooldownUntil: 0 };

$('#emotions').innerHTML = EMOTIONS.map((emotion, i) => `<button class="emotion-button" data-emotion="${emotion.id}" aria-pressed="${i === 0}"><span class="emotion-number">0${i + 1}</span><canvas class="mini-face" width="192" height="108" aria-hidden="true"></canvas><span>${emotion.short}</span></button>`).join('');
$('#activities').innerHTML = [...new Set(ACTIVITIES.map(item => item.group))].map(group =>
  `<div class="activity-group"><h3>${group}</h3><div class="activity-buttons">${ACTIVITIES.filter(item => item.group === group).map(item =>
    `<button class="emotion-button activity-button" data-emotion="${item.id}" aria-pressed="false" title="${caption(item).description}"><canvas class="mini-face" width="192" height="108" aria-hidden="true"></canvas><span>${item.short}</span></button>`).join('')}</div></div>`).join('');

document.querySelectorAll('[data-emotion]').forEach((button) => {
  const thumbnail = new EyeSimulation({ reducedMotion: true });
  thumbnail.autonomous = false;
  thumbnail.follow = false;
  thumbnail.energy = 0;
  thumbnail.resize(96, 54, 2, true);
  thumbnail.setEmotion(button.dataset.emotion);
  for (let i = 0; i < 240; i++) thumbnail.update(1 / 60);
  thumbnail.draw(button.querySelector('canvas').getContext('2d'));
  attachRive(thumbnail,button.querySelector('canvas'),()=>thumbnail.draw(
    button.querySelector('canvas').getContext('2d')));
});

// Hidden to shown: the eyes open from closed lids instead of simply fading in.
function revealStage() {
  if (!stage.classList.contains('completion-hidden')) return;
  stage.classList.remove('completion-hidden');
  eyes.wake();
}

function selectEmotion(id, { interrupt = true, description } = {}) {
  const emotion = EXPRESSIONS.find((item) => item.id === id);
  if (!emotion) throw new RangeError(`Unknown expression: ${id}`);
  if (interrupt) stopDemo();
  clearTimeout(temporaryEmotion);
  temporaryToken++;
  petReturnEmotion = null;
  eyes.setEmotion(id);
  revealStage();
  $('#emotion-name').textContent = caption(emotion).name;
  $('#emotion-description').textContent = description || caption(emotion).description;
  eyes.canvas.setAttribute('aria-label', caption(emotion).name+'的紫色双眼');
  document.querySelectorAll('[data-emotion]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.emotion === id)));
  if (id === 'complete') temporaryEmotion = setTimeout(() => stage.classList.add('completion-hidden'), 4500);
}

$('#emotions').addEventListener('click', (event) => {
  const button = event.target.closest('[data-emotion]');
  if (button) selectEmotion(button.dataset.emotion);
});
$('#activities').addEventListener('click', event => {
  const button = event.target.closest('[data-emotion]');
  if (button) selectEmotion(button.dataset.emotion);
});

$('#blink').addEventListener('click', () => eyes.blink());
$('#wake').addEventListener('click', () => {
  stage.classList.remove('completion-hidden');
  eyes.wake();
});
document.querySelectorAll('[data-look]').forEach((button) => button.addEventListener('click', () => eyes.look(...button.dataset.look.split(',').map(Number))));

function toggleAutonomy(value = !eyes.autonomous) {
  eyes.autonomous = value;
  $('#autonomy').setAttribute('aria-pressed', String(value));
}
$('#autonomy').addEventListener('click', () => toggleAutonomy());

function toggleFollow(value = !eyes.follow) {
  eyes.follow = value;
  $('#follow').setAttribute('aria-pressed', String(value));
  $('#follow').classList.toggle('selected', value);
  if (value) updatePointer();
}
$('#follow').addEventListener('click', () => toggleFollow());

function updatePointer() {
  if (!cursorPosition) return;
  eyes.pointer = { ...getPointerGaze(cursorPosition.x, cursorPosition.y, stage.getBoundingClientRect(), document.body.classList.contains('immersive')), active: true, until: 0 };
}

function triggerPetJoy(durationMs, description) {
  const previous = petReturnEmotion || eyes.emotion;
  selectEmotion('happy', description ? { description } : undefined);
  petReturnEmotion = previous;
  const token = temporaryToken;
  temporaryEmotion = setTimeout(() => { if (token === temporaryToken) selectEmotion(previous); }, durationMs);
}

document.addEventListener('pointermove', (event) => {
  if (event.pointerType === 'touch') return;
  cursorPosition = { x: event.clientX, y: event.clientY };
  if (eyes.follow) eyes.gaze.until = 0;
  updatePointer();
  const rect = stage.getBoundingClientRect();
  const now = performance.now();
  const distance = Math.hypot((event.clientX - rect.left - eyes.layout.centerX) / eyes.scale, (event.clientY - rect.top - eyes.layout.centerY) / eyes.scale);
  if (distance > 190 || stage.classList.contains('completion-hidden') || now < petTracker.cooldownUntil) {
    if (distance > 220) petTracker.turns = 0;
    return;
  }
  const dx = event.clientX - petTracker.x;
  petTracker.x = event.clientX;
  if (now - petTracker.since > 1100) {
    petTracker.since = now;
    petTracker.turns = 0;
    petTracker.travel = 0;
    petTracker.dir = 0;
  }
  if (Math.abs(dx) < 4) return;
  const dir = Math.sign(dx);
  petTracker.travel += Math.abs(dx) / Math.max(0.5, eyes.scale);
  if (petTracker.dir && dir !== petTracker.dir) petTracker.turns++;
  petTracker.dir = dir;
  if (petTracker.turns >= 3 && petTracker.travel >= 40) {
    petTracker.turns = 0;
    petTracker.travel = 0;
    petTracker.cooldownUntil = now + 2800;
    triggerPetJoy(2400, '好舒服～谢谢你的摸摸！');
  }
});

function releasePointer() {
  if (!cursorPosition && !eyes.pointer.active) return;
  cursorPosition = null;
  eyes.pointer.active = false;
  eyes.pointer.until = eyes.elapsed + 0.65;
}
document.addEventListener('pointerout', (event) => { if (!event.relatedTarget) releasePointer(); });
window.addEventListener('blur', releasePointer);
window.addEventListener('resize', () => requestAnimationFrame(updatePointer));
window.addEventListener('scroll', updatePointer, { passive: true });

$('#eyes').addEventListener('click', (event) => {
  const rect = stage.getBoundingClientRect();
  const distance = Math.hypot((event.clientX - rect.left - eyes.layout.centerX) / eyes.scale, (event.clientY - rect.top - eyes.layout.centerY) / eyes.scale);
  if (distance > 220) {
    eyes.look((event.clientX - rect.left - rect.width / 2) / (rect.width / 2), (event.clientY - rect.top - rect.height / 2) / (rect.height / 2));
    return;
  }
  triggerPetJoy(1900);
});

// The preview and both lenses share one frosted image. Bake it only when
// the preset or frost slider changes, never on the animation clock.
function renderWallpaper(dark, frost) {
  const source = document.createElement('canvas');
  source.width = 1200;
  source.height = 800;
  const paint = source.getContext('2d');
  const gradient = (y, end, colors) => {
    const g = paint.createLinearGradient(0,y,180,end);
    colors.forEach(([at,c]) => g.addColorStop(at,c));
    return g;
  };
  paint.fillStyle = gradient(0,800,dark
    ? [[0,'#0c1230'],[.44,'#433877'],[.7,'#a05c83'],[1,'#421d50']]
    : [[0,'#97baf2'],[.56,'#fff4ea'],[1,'#f6d4de']]);
  paint.fillRect(0,0,1200,800);
  function wave(points, colors) {
    paint.beginPath();
    paint.moveTo(0,points[0]);
    paint.bezierCurveTo(...points.slice(1));
    paint.lineTo(1200,800);
    paint.lineTo(0,800);
    paint.fillStyle = gradient(210,690,colors);
    paint.fill();
  }
  wave([530,480,575,630,32,1200,142],dark
    ? [[0,'#967da6'],[.33,'#503885'],[.72,'#19224f'],[1,'#131839']]
    : [[0,'#fff7f1'],[.34,'#dfd8ff'],[.68,'#99b4ed'],[1,'#acbfee']]);
  // A narrow sunlit ridge makes the change of magnification legible
  // where the horizon continues behind the upper part of each lens.
  wave([425,420,510,725,68,1200,175],dark
    ? [[0,'#ad89be'],[.3,'#d18799'],[.57,'#77466f'],[1,'#272551']]
    : [[0,'#f7fcff'],[.43,'#fff3e2'],[1,'#d6cbee']]);
  wave([474,440,530,749,100,1200,205],dark
    ? [[0,'#512f77'],[.58,'#292051'],[1,'#191838']]
    : [[0,'#728ddc'],[.43,'#608bd6'],[1,'#b6c0ea']]);
  wave([392,400,188,720,718,1200,390],dark
    ? [[0,'#283972'],[.42,'#263465'],[.71,'#11122d'],[1,'#121028']]
    : [[0,'#97c7fa'],[.38,'#aacbfa'],[.74,'#c2c2ee'],[1,'#e1d3ef']]);
  wave([810,660,693,850,374,1200,360],dark
    ? [[0,'#834885'],[.76,'#492e68'],[1,'#1a1837']]
    : [[0,'#fbd4e6'],[.8,'#f8e1ef'],[1,'#ccc2ed']]);

  const pane = document.createElement('canvas');
  pane.width = 960;
  pane.height = 600;
  const ctx = pane.getContext('2d');
  ctx.filter = `blur(${frost * .38}px)`;
  ctx.drawImage(source,-120,-100);
  $('.wallpaper').replaceChildren(pane);
  eyes.engine.wallpaper = pane;
  eyes.engine.backdropLuma = dark ? .16 : .84;
}

function updateRange(input) {
  const value = Number(input.value);
  $(`#${input.id}-value`).textContent = `${value}%`;
  input.style.background = `linear-gradient(to right,#b094db ${value}%,#e7e1ef ${value}%)`;
  if (input.id === 'energy') eyes.energy = value / 100;
  else {
    const glass = $('#glass');
    if (amethyst) {
      renderWallpaper(dusk, value);
      return;
    }
    glass.style.backdropFilter = `blur(${value * 0.65}px)`;
    glass.style.webkitBackdropFilter = `blur(${value * 0.65}px)`;
    glass.style.background = dusk ? `rgba(40,32,60,${value * 0.007})` : `rgba(246,244,252,${value * 0.008})`;
  }
}
for (const input of document.querySelectorAll('input[type=range]')) {
  input.addEventListener('input', () => updateRange(input));
  updateRange(input);
}

$('#backdrop').addEventListener('click', () => {
  dusk = !dusk;
  stage.classList.toggle('dusk', dusk);
  $('#scene-label').textContent = dusk ? '暮色桌面' : '磨砂桌面';
  updateRange($('#frost'));
});

function immersive(value) {
  document.body.classList.toggle('immersive', value);
  eyes.resize();
  updatePointer();
  (value ? $('#exit-immersive') : $('#immersive')).focus({ preventScroll: true });
}
$('#immersive').addEventListener('click', () => immersive(true));
$('#exit-immersive').addEventListener('click', () => immersive(false));

const CYCLE = ACTIVITIES.map(item => {
  const {id} = item;
  const activity = caption(item);
  return {emotion:id,duration:id === 'complete' ? 5100 : 3400,
    label:activity.name,description:activity.description};
});
const totalDuration = CYCLE.reduce((sum, step) => sum + step.duration, 0);

function stopDemo() {
  if (demo) cancelAnimationFrame(demo.frame);
  demo = null;
  $('#demo').classList.remove('running');
  $('#demo').setAttribute('aria-pressed', 'false');
  $('#demo span').textContent = '演示工作周期';
  $('#demo use').setAttribute('href', '#i-play');
  $('#demo-progress').style.width = '0%';
  $('#presence-text').textContent = 'Eyes 在线';
}

function startDemo() {
  stopDemo();
  clearTimeout(temporaryEmotion);
  temporaryToken++;
  demo = { start: performance.now(), index: -1, frame: 0 };
  $('#demo').classList.add('running');
  $('#demo').setAttribute('aria-pressed', 'true');
  $('#demo span').textContent = '停止演示';
  $('#demo use').setAttribute('href', '#i-pause');
  const advance = (now) => {
    if (!demo) return;
    const elapsed = now - demo.start;
    if (elapsed >= totalDuration) {
      stopDemo();
      selectEmotion('idle', { interrupt: false, description: '任务已完成，我会在这里等你。' });
      stage.classList.add('completion-hidden');
      return;
    }
    let end = 0;
    const index = CYCLE.findIndex((step) => { end += step.duration; return elapsed < end; });
    if (index !== demo.index) {
      demo.index = index;
      const step = CYCLE[index];
      selectEmotion(step.emotion, { interrupt: false, description: step.description });
      $('#presence-text').textContent = step.label;
    }
    $('#demo-progress').style.width = `${elapsed / totalDuration * 100}%`;
    demo.frame = requestAnimationFrame(advance);
  };
  demo.frame = requestAnimationFrame(advance);
}
$('#demo').addEventListener('click', () => {
  if (demo) { stopDemo(); selectEmotion('idle'); }
  else startDemo();
});

$('#reset').addEventListener('click', () => {
  selectEmotion('idle');
  toggleAutonomy(true);
  toggleFollow(true);
  eyes.look(0, 0, 0);
  eyes.pointer.active = false;
  dusk = false;
  stage.classList.remove('dusk');
  $('#scene-label').textContent = '磨砂桌面';
  $('#energy').value = '65';
  $('#frost').value = '56';
  updateRange($('#energy'));
  updateRange($('#frost'));
});

document.addEventListener('keydown', (event) => {
  if (event.target.matches('input, textarea, select, [contenteditable]') || event.altKey || event.metaKey || event.ctrlKey || event.repeat) return;
  if (event.key === 'Escape') { immersive(false); return; }
  if (event.key.toLowerCase() === 'f') { immersive(!document.body.classList.contains('immersive')); return; }
  // Preserve normal keyboard activation when a button is focused.
  if (event.target.closest('button') && [' ', 'Enter'].includes(event.key)) return;
  if (/^[1-8]$/.test(event.key)) selectEmotion(EMOTIONS[Number(event.key) - 1].id);
  if (event.key.toLowerCase() === 'w') { stage.classList.remove('completion-hidden'); eyes.wake(); }
  if (event.code === 'Space') { event.preventDefault(); eyes.blink(event.shiftKey); }
  const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (directions[event.key]) { event.preventDefault(); eyes.look(...directions[event.key]); }
});

// Host integration boundary. The host may call these methods as its agent lifecycle changes.
// No synthetic lifecycle events are treated as real work in this standalone preview.
window.eyes = Object.freeze({
  setEmotion: (id) => selectEmotion(id),
  setActivity: (id) => {
    globalThis.EyesCore.getActivity(id);
    selectEmotion(id);
  },
  activities: Object.freeze(ACTIVITIES.map(item => Object.freeze({...item}))),
  blink: (double = false) => eyes.blink(double),
  look: (x, y) => eyes.look(x, y),
  start: () => selectEmotion('curious'),
  thinking: () => selectEmotion('thinking'),
  working: () => selectEmotion('focused'),
  waiting: () => selectEmotion('waiting'),
  complete: () => selectEmotion('complete'),
  idle: () => { selectEmotion('idle'); stage.classList.add('completion-hidden'); },
  hide: () => {
    stopDemo();
    clearTimeout(temporaryEmotion);
    temporaryToken++;
    stage.classList.add('completion-hidden');
  },
  show: revealStage,
});
