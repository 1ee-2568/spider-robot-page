/*
  logs.js: the walk logs on the simulation page (#logs).
  The robot keeps a walk in memory and gives it out as a CSV (walk_log.h: a row every 20 ms with roll, pitch,
  rates, acceleration, the walk, the phase and the 12 servo angles). Two ways in:
  - the files in sim/logs/, listed by sim/logs/index.json (tools/sim/add_logs.py writes it);
  - a file of the reader's own, dropped or chosen: it is read here in the browser and sent nowhere.
  Whichever is open is shown as: what walk it was and how long, the tilt next to the simulation's for the
  same walk, the pitch and roll over time with the lifted foot shaded, and which foot tips it most.
*/
import D from './sim-data.js?v=20261229a';

const zh = () => document.documentElement.dataset.lang !== 'en';
const T = (z, e) => (zh() ? z : e);
const host = document.querySelector('[data-logs]');
const WALK = ['none', 'pid', 'rl', 'new', 'new'];
const WNAME = [['原步態', 'Original'], ['原步態 + PID', 'Original + PID'], ['原步態 + RL', 'Original + RL'], ['穩定步態', 'Stable gait'], ['穩定步態 + PID', 'Stable gait + PID']];
const LIFT = { 2: 'A', 3: 'D', 4: 'B', 5: 'C' };
const LNAME = { A: ['左前', 'front left'], B: ['右前', 'front right'], C: ['左後', 'rear left'], D: ['右後', 'rear right'] };
const LCOL = { A: '#4b95f2', D: '#f39026', B: '#34c785', C: '#b184f5' };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const median = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
const peak = a => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const f1 = v => v.toFixed(1).replace('-', '−');

function parse(text) {
  const lines = text.replace(/^﻿/, '').trim().split(/\r?\n/), head = lines[0].split(',').map(s => s.trim());
  for (const k of ['t_ms', 'roll', 'pitch', 'walk', 'phase']) if (!head.includes(k)) throw new Error(T(`這不是走路紀錄檔（缺少欄位 ${k}）。`, `This is not a walk log (no ${k} column).`));
  const rows = lines.slice(1).map(l => Object.fromEntries(l.split(',').map((v, i) => [head[i], +v])));
  if (rows.length < 50 || rows.some(r => !Number.isFinite(r.t_ms + r.roll + r.pitch))) throw new Error(T('資料太短或有損壞，至少要走 1 秒以上。', 'Too short or damaged: it needs a second of walking at least.'));
  const t0 = rows[0].t_ms;
  for (const r of rows) r.t_ms -= t0;
  return rows;
}

function analyse(rows) {
  const go = rows.filter(r => r.phase >= 2);                         // only the part that walks
  if (go.length < 50) throw new Error(T('這份紀錄沒有足夠的走路資料。', 'There is not enough walking in this log.'));
  const kinds = [...new Set(go.map(r => r.walk))], one = kinds.length === 1 ? kinds[0] : null;
  const roll = go.map(r => r.roll), pitch = go.map(r => r.pitch), gaps = rows.slice(1).map((r, i) => r.t_ms - rows[i].t_ms);
  return {
    rows, go, one, secs: rows.at(-1).t_ms / 1000, gap: mean(gaps), worstGap: peak(gaps),
    tilt: mean(go.map(r => Math.hypot(r.roll, r.pitch))), roll: peak(roll), pitch: peak(pitch), bias: [median(roll), median(pitch)],
    legs: Object.entries(LIFT).map(([p, k]) => [k, go.filter(r => r.phase === +p).map(r => Math.hypot(r.roll, r.pitch))]).filter(l => l[1].length),
  };
}

// ---------------------------------------------------------------- the tilt over time, the lifted foot shaded
function chart(a, key) {
  const rows = a.rows, narrow = host.clientWidth < 560;
  const [W, H, L, R, TOP, BOT] = narrow ? [400, 250, 38, 394, 10, 224] : [1000, 250, 44, 994, 10, 224];
  const t1 = rows.at(-1).t_ms || 1, top = Math.max(5, Math.ceil(peak(rows.map(r => r[key])) / 5) * 5);
  const x = t => L + t / t1 * (R - L), y = v => (TOP + BOT) / 2 - v / top * (BOT - TOP) / 2;
  let s = '';
  for (let i = 0; i < rows.length;) {
    let j = i; while (j < rows.length && rows[j].phase === rows[i].phase) j++;
    const k = LIFT[rows[i].phase];
    if (k) s += `<rect x="${x(rows[i].t_ms).toFixed(1)}" y="${TOP}" width="${Math.max(.5, x(rows[Math.min(j, rows.length - 1)].t_ms) - x(rows[i].t_ms)).toFixed(1)}" height="${BOT - TOP}" fill="${LCOL[k]}" opacity=".13"/>`;
    i = j;
  }
  const grid = top > 20 ? 10 : 5;
  for (let v = -Math.floor(top / grid) * grid; v <= top; v += grid) s += `<line x1="${L}" x2="${R}" y1="${y(v)}" y2="${y(v)}" class="${v ? '' : 'is-zero'}"/><text x="${L - 8}" y="${y(v)}" text-anchor="end">${String(v).replace('-', '−')}°</text>`;
  const step = [1, 2, 5, 10, 20].find(q => t1 / 1000 / q <= (narrow ? 6 : 12)) || 30;
  for (let t = step; t * 1000 < t1; t += step) s += `<text x="${x(t * 1000)}" y="${H - 6}" text-anchor="middle">${T(`${t} 秒`, `${t} s`)}</text>`;
  s += `<polyline class="lg-line" points="${rows.map(r => x(r.t_ms).toFixed(1) + ',' + y(r[key]).toFixed(1)).join(' ')}"/>`;
  return `<svg viewBox="0 0 ${W} ${H}" class="lg-svg" role="img" aria-label="${key === 'pitch' ? T('前後傾斜曲線', 'Pitch over time') : T('左右傾斜曲線', 'Roll over time')}"><g class="sc-axis">${s}</g></svg>`;
}

// ---------------------------------------------------------------- one log, shown
let open = null, axis = 'pitch';
function show() {
  const out = host.querySelector('[data-log-out]');
  if (!open) { out.hidden = true; return; }
  const { a, name, href } = open, sim = a.one === null ? null : D.walks[WALK[a.one]].nominal;
  const tips = [];
  if (Math.abs(a.bias[0]) > 2 || Math.abs(a.bias[1]) > 2) tips.push(T(`大部分時間偏了 roll ${f1(a.bias[0])}°、pitch ${f1(a.bias[1])}°：可能是水平沒校正好（放平後輸入 z），或地面不平。`, `Most of the time it leans roll ${f1(a.bias[0])}°, pitch ${f1(a.bias[1])}°: the level may not be set (lay it flat, send z), or the floor is not flat.`));
  if (a.worstGap > 60) tips.push(T(`最長有 ${Math.round(a.worstGap)} ms 沒有資料（正常約 20 ms），可能是 MPU6050 短暫斷線或程式停頓。`, `The longest gap is ${Math.round(a.worstGap)} ms (about 20 ms is normal): the MPU6050 may have dropped out, or the program stalled.`));
  if (a.one === null) tips.push(T('這段途中切換過走法，所以不和模擬比較。', 'The walk changed on the way, so it is not set against the simulation.'));
  if (a.one === 4) tips.push(T('模擬沒有算「穩定步態 + PID」，這裡和穩定步態比較。', 'The simulation has no “stable gait + PID”; it is set against the stable gait.'));
  const stat = [['tilt', '平均傾斜', 'Mean tilt'], ['roll', '最大左右傾斜', 'Max roll'], ['pitch', '最大前後傾斜', 'Max pitch']];
  out.hidden = false;
  out.innerHTML = `
    <div class="lg-head">
      <div><p class="lg-name"></p><p class="lg-meta">${a.one === null ? T('多種走法', 'Several walks') : T(...WNAME[a.one])} · ${T(`${a.secs.toFixed(1)} 秒`, `${a.secs.toFixed(1)} s`)} · ${T(`${a.rows.length} 筆`, `${a.rows.length} rows`)} · ${T(`平均每 ${a.gap.toFixed(1)} ms 一筆`, `one every ${a.gap.toFixed(1)} ms`)}</p></div>
      ${href ? `<a class="chip" href="${esc(href)}" download>${T('下載 CSV', 'Download CSV')}</a>` : ''}
    </div>
    <div class="lg-grid">
      <div class="lg-chart">
        <div class="sc-top">
          <ul class="sc-key">${Object.entries(LIFT).map(([, k]) => `<li><i style="background:${LCOL[k]};height:10px;opacity:.6"></i><span>${T(`抬 ${k} ${LNAME[k][0]}`, `${k} up`)}</span></li>`).join('')}</ul>
          <div class="sc-tabs" role="group" aria-label="${T('選擇傾斜方向', 'Which tilt')}">
            <button type="button" class="chip" data-lax="pitch" aria-pressed="${axis === 'pitch'}">${T('前後傾斜', 'Pitch')}</button>
            <button type="button" class="chip" data-lax="roll" aria-pressed="${axis === 'roll'}">${T('左右傾斜', 'Roll')}</button>
          </div>
        </div>
        ${chart(a, axis)}
      </div>
      <div class="lg-side">
        <table class="st"><thead><tr><th></th><th scope="col">${T('實機', 'Robot')}</th>${sim ? `<th scope="col">${T('模擬', 'Simulated')}</th>` : ''}</tr></thead><tbody>
          ${stat.map(([k, z, e]) => `<tr><th scope="row">${T(z, e)}</th><td><b>${a[k].toFixed(1)}</b><small>°</small></td>${sim ? `<td>${sim[k].toFixed(1)}<small>°</small></td>` : ''}</tr>`).join('')}
        </tbody></table>
        <table class="st"><thead><tr><th>${T('抬起的腳', 'Foot up')}</th><th scope="col">${T('平均', 'Mean')}</th><th scope="col">${T('最大', 'Max')}</th></tr></thead><tbody>
          ${a.legs.map(([k, v]) => `<tr><th scope="row"><i class="lg-dot" style="background:${LCOL[k]}"></i>${k} ${T(...LNAME[k])}</th><td>${mean(v).toFixed(1)}<small>°</small></td><td>${peak(v).toFixed(1)}<small>°</small></td></tr>`).join('')}
        </tbody></table>
        <p class="sim-note">${T('實機角度由 MPU6050 估算，走路震動時會有誤差；模擬是標準條件下的真實角度。', 'The robot’s angles are estimated by the MPU6050 and shaken by the walk; the simulation’s are exact, under standard conditions.')}</p>
        ${tips.map(t => `<p class="lg-tip">${t}</p>`).join('')}
      </div>
    </div>`;
  out.querySelector('.lg-name').textContent = name;                 // a file name goes in as text, never as markup
  out.querySelectorAll('[data-lax]').forEach(b => b.addEventListener('click', () => { axis = b.dataset.lax; show(); }));
}

function msg(text, bad) {
  const m = host.querySelector('[data-log-msg]');
  m.textContent = text || ''; m.classList.toggle('is-bad', !!bad);
}
function load(text, name, href) {
  try { open = { a: analyse(parse(text)), name, href }; msg(''); show(); host.querySelector('[data-log-out]').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  catch (e) { msg(e.message, true); }
}

// ---------------------------------------------------------------- the files kept on the site
let list = [];
function library() {
  const ul = host.querySelector('[data-log-list]'), empty = host.querySelector('[data-log-empty]');
  empty.hidden = list.length > 0; ul.hidden = !list.length;
  ul.innerHTML = list.map((f, i) => `<li><button type="button" class="lg-item" data-i="${i}">
      <span class="lg-item__name"></span>
      <span class="lg-item__meta">${f.walk != null ? T(...WNAME[f.walk] || ['?', '?']) : ''}${f.secs ? ' · ' + T(`${f.secs.toFixed(1)} 秒`, `${f.secs.toFixed(1)} s`) : ''}${f.date ? ' · ' + esc(f.date) : ''}</span>
      ${f.note ? '<span class="lg-item__note"></span>' : ''}
    </button></li>`).join('');
  ul.querySelectorAll('.lg-item').forEach(b => {
    const f = list[+b.dataset.i];
    b.querySelector('.lg-item__name').textContent = f.title || f.file;
    if (f.note) b.querySelector('.lg-item__note').textContent = f.note;
    b.addEventListener('click', async () => {
      msg(T('讀取中…', 'Loading…'));
      try { const r = await fetch('logs/' + encodeURIComponent(f.file)); if (!r.ok) throw 0; load(await r.text(), f.title || f.file, 'logs/' + f.file); }
      catch { msg(T('讀不到這個檔案。', 'This file could not be read.'), true); }
    });
  });
}

if (host) {
  // the reader's own file: chosen or dropped, read here only
  const input = host.querySelector('[data-log-file]'), drop = host.querySelector('[data-log-drop]');
  const read = async f => { if (f) load(await f.text(), f.name, null); };
  input.addEventListener('change', e => { read(e.target.files[0]); e.target.value = ''; });
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('is-over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('is-over'); }));
  drop.addEventListener('drop', e => read(e.dataTransfer.files[0]));
  fetch('logs/index.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : [])).catch(() => []).then(j => { list = Array.isArray(j) ? j : []; library(); });
  document.addEventListener('i18n:changed', () => { library(); show(); if (host.querySelector('[data-log-msg]').classList.contains('is-bad')) msg(''); });
  let narrow = host.clientWidth < 560;
  new ResizeObserver(() => { const n = host.clientWidth < 560; if (n !== narrow) { narrow = n; show(); } }).observe(host);
}
