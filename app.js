// (c) 2026 DevOra Game Studio. All rights reserved. See LICENSE.txt.
// Language switch, and the choice between the 3D scene (computers) and the light picture version (phones, tablets, slow PCs).
import { EMBLEM, WORDMARK } from './logo.js';
const $ = id => document.getElementById(id), root = document.documentElement;
const keep = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
{ const l = document.createElement('link'); l.rel = 'icon'; l.href = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-20 -69 599 599"><path fill="#8b35e0" fill-rule="evenodd" d="${EMBLEM}"/></svg>`); document.head.append(l); }
$('wm').innerHTML = `<path fill-rule="evenodd" d="${WORDMARK}"/>`;

/* ---------- languages: English is in index.html ---------- */
const AZ = {
  nGames: 'Oyunlar', nTeam: 'Komanda', see: 'Oyunlara bax', demo: 'Demonu yüklə', get: 'itch.io-dan yüklə', hint: 'Hər dünyanı tutub fırlada bilərsən.', open: 'itch.io səhifəmizi aç',
  hero: 'Biz Azərbaycandan üç nəfərik və birlikdə oyun hazırlayırıq. Hələlik dörd oyunumuz var, onlardan üçü game jam üçün yaradılıb.',
  soccer: 'Futbol paketlərini aç, albomu doldur, dağınıq masanı əsl kluba çevir. Oyun hələ hazırlanır, Windows üçün demosu var.',
  pm: 'Yağışlı gecədə bir evin içində keçən macəra oyunu.', pmP: 'GamePons Jam-də 10-cu yer',
  gamble: 'Strateji kart oyunu. İki oyunçu bir masaya oturur və nə vaxt hücum, nə vaxt müdafiə edəcəyini seçir.', gambleP: 'Game Jam Plus-da 6-cı yer',
  ghost: 'Tələlərlə dolu qaranlıq qalada qalmısan. Ruha çevrilib divarlardan keçə bilərsən, amma cəmi bir anlığa.', ghostP: 'OU Game Jam 2026-da 5-ci yer',
  teamH: 'Üç nəfər, bir pişik', amin: 'Art direktor', tahir: 'Oyun dizayneri', okan: 'Proqramçı', endH: 'Oyunlarımızı oyna', rights: '© 2026 DevOra Game Studio. Bütün hüquqlar qorunur.'
}, EN = {}, words = [...document.querySelectorAll('[data-t]')];
for (const n of words) EN[n.dataset.t] = n.textContent;
function speak(l, save) { root.lang = l; for (const n of words) n.textContent = (l === 'az' ? AZ : EN)[n.dataset.t]; for (const k of ['en', 'az']) $('lang-' + k).setAttribute('aria-pressed', k === l); if (save) keep.set('devora-lang', l); }
if ((keep.get('devora-lang') || navigator.language || '').startsWith('az')) speak('az');
for (const k of ['en', 'az']) $('lang-' + k).addEventListener('click', () => speak(k, true));

/* ---------- header: takes the colours of the section under it, steps aside while scrolling down ---------- */
const bar = document.querySelector('header'), parts = [...document.querySelectorAll('section')]; let was = scrollY;
function dress() {
  const r = parts.map(p => p.getBoundingClientRect()); let i = 0; while (i < parts.length - 1 && (r[i].bottom + r[i + 1].top) / 2 < 40) i++;
  const c = getComputedStyle(parts[i]); bar.style.setProperty('--hf', c.getPropertyValue('--fg')); bar.style.setProperty('--hb', c.getPropertyValue('--bg'));
  if (Math.abs(scrollY - was) > 6) { bar.classList.toggle('away', scrollY > was && scrollY > 160); was = scrollY; }
}
addEventListener('scroll', dress, { passive: true }); addEventListener('resize', dress); bar.addEventListener('focusin', () => bar.classList.remove('away'));

/* ---------- which version ---------- */
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const iPad = /Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1;
const computer = matchMedia('(hover:hover) and (pointer:fine)').matches && !iPad;
const webgl = () => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } };
const can = computer && webgl(); let scene = null, turnNo = 0;
root.classList.toggle('can', can);
async function show3D() {
  const n = ++turnNo; root.classList.remove('lite'); root.classList.add('deep'); $('mode').setAttribute('aria-pressed', true);
  try {
    const { start } = await import('./scene.js'); if (n !== turnNo) return;
    const old = $('scene'), fresh = old.cloneNode(); old.replaceWith(fresh); // a stopped canvas cannot be reused
    const s = await start(fresh, { calm, onSlow: () => showLite() }); if (n !== turnNo) return s.stop(); scene = s; root.classList.add('ready');
  } catch (e) { console.error(e); showLite(); }
}
function showLite() { turnNo++; scene?.stop(); scene = null; root.classList.remove('deep', 'ready'); root.classList.add('lite'); $('mode').setAttribute('aria-pressed', false); light(); }
$('mode').addEventListener('click', () => { const on = !scene; keep.set('devora-3d', on ? 'on' : 'off'); on ? show3D() : showLite(); });

/* ---------- light version ---------- */
const EYES = [[35.54, 44.91, 9.69, 28.66, 2.9], [56.59, 46.53, 9.66, 28.66, 2.8]]; // left, top, width, height (percent), tilt (degrees)
let lit = false;
function light() {
  if (lit) return; lit = true; $('night').src = 'img/lite/night.webp';
  // the cat is a picture without eyes; the eyes are two ovals on top of it, so they can still look around and blink
  const style = document.createElement('style');
  style.textContent = `.cat{position:relative;display:block}.cat img{display:block;width:100%;height:auto}.cat i{position:absolute;border-radius:50%;background:#cf9dff;transition:translate .35s ease-out;animation:blink 5.2s infinite}@keyframes blink{0%,95%,100%{scale:1 1}97.5%{scale:1 .07}}`;
  document.head.append(style); const eyes = [];
  for (const box of document.querySelectorAll('[data-cat]')) {
    const c = document.createElement('div'); c.className = 'cat'; const im = new Image(942, 613); im.src = 'img/lite/cat.webp'; im.alt = ''; c.append(im);
    for (const [x, y, w, h, r] of EYES) { const e = document.createElement('i'); e.style.cssText = `left:${x}%;top:${y}%;width:${w}%;height:${h}%;rotate:${r}deg`; c.append(e); eyes.push(e); }
    c.addEventListener('click', () => c.animate([{ scale: '1 1' }, { scale: '1.05 .92' }, { scale: '.98 1.03' }, { scale: '1 1' }], calm ? 0 : 420)); box.append(c);
  }
  const gaze = (px, py) => eyes.forEach(e => { const b = e.parentNode.getBoundingClientRect(), k = v => Math.max(-1, Math.min(1, v)), x = k((px - b.left - b.width / 2) / innerWidth * 2), y = k((py - b.top - b.height / 2) / innerHeight * 2); e.style.translate = `${x * 26}% ${y * 13}%`; });
  for (const ev of ['pointerdown', 'pointermove']) addEventListener(ev, e => gaze(e.clientX, e.clientY), { passive: true });
  // each world is sixteen ready-made views; scrolling or swiping turns it
  const turns = [...document.querySelectorAll('[data-turn]')].map(el => ({ el, by: 0, x: null })), near = new IntersectionObserver(l => l.forEach(i => { if (i.isIntersecting) { const n = i.target.dataset.turn, w = i.target.firstElementChild; w.style.backgroundImage = `url(img/lite/${n}.webp)`; w.insertAdjacentHTML('beforebegin', `<img class="peek" alt="" src="img/lite/cat_${n}.webp">`); if (n === 'pm') w.insertAdjacentHTML('afterend', '<img class="beam" alt="" src="img/lite/beam.webp">'); near.unobserve(i.target); } }), { rootMargin: '900px' });
  const draw = () => turns.forEach(t => { const b = t.el.getBoundingClientRect(); if (b.bottom < -50 || b.top > innerHeight + 50) return; const go = calm ? .5 : 1 - (b.top + b.height) / (innerHeight + b.height), f = Math.round(Math.max(0, Math.min(1, go + t.by)) * 15); t.el.querySelector('.world').style.backgroundPosition = `${(f % 4) / 3 * 100}% ${Math.floor(f / 4) / 3 * 100}%`; });
  let queued = 0; const ask = () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; draw(); }); };
  addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask);
  for (const t of turns) { near.observe(t.el);
    t.el.addEventListener('pointerdown', e => { t.x = e.clientX; try { t.el.setPointerCapture(e.pointerId); } catch {} });
    t.el.addEventListener('pointermove', e => { if (t.x == null) return; t.by = Math.max(-1, Math.min(1, t.by + (e.clientX - t.x) / t.el.clientWidth)); t.x = e.clientX; ask(); });
    for (const ev of ['pointerup', 'pointercancel']) t.el.addEventListener(ev, () => { t.x = null; }); }
  draw();
}

can && keep.get('devora-3d') !== 'off' ? show3D() : showLite();

// no save menu on the artwork
addEventListener('contextmenu', e => { if (e.target.closest?.('canvas, .shot')) e.preventDefault(); });
addEventListener('dragstart', e => { if (e.target.tagName === 'IMG') e.preventDefault(); });
