import { esc, ft, szam } from '../../renderer/lib/seged.js';

const IDOSZAKOK = [['het', 'Hét', 'A kiválasztott év hetei'], ['honap', 'Hónap', 'A kiválasztott év hónapjai'], ['ev', 'Év', 'Utolsó 3 év']];
const FORRASOK = [['rendelesek', 'Rendelések (szállítás napja szerint)'], ['ajanlatok', 'Mentett ajánlatok (ajánlat kelte szerint)']];
const TOP = 8;

// Kerek felső érték a tengelyhez: 1, 2, 5 × 10^n
function kerek(max) {
  if (max <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(max));
  const f = max / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}

// Egyszerű oszlopdiagram (saját SVG, internet nélkül). Az oszlopra húzva a pontos érték látszik.
function oszlopDiagram(sorozat, mezo, egyseg, szin) {
  const W = 900, H = 270, bal = 56, jobb = 10, fent = 14, lent = 34;
  const max = kerek(Math.max(0, ...sorozat.map((x) => x[mezo])));
  const mw = (W - bal - jobb) / sorozat.length;
  const bw = Math.min(46, mw * 0.68);
  const y = (v) => fent + (H - fent - lent) * (1 - v / max);
  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(egyseg)} idősor" style="width:100%;height:auto;display:block">`;
  for (let i = 0; i <= 4; i++) {
    const v = (max * i) / 4;
    svg += `<line x1="${bal}" x2="${W - jobb}" y1="${y(v)}" y2="${y(v)}" stroke="#e4e6ea"/>` +
      `<text x="${bal - 8}" y="${y(v) + 4}" text-anchor="end" font-size="12" fill="#666">${esc(szam(v))}</text>`;
  }
  const lepes = sorozat.length > 14 ? 2 : 1;
  sorozat.forEach((x, i) => {
    const cx = bal + mw * i + mw / 2;
    const h = (H - fent - lent) * (x[mezo] / max);
    svg += `<g><title>${esc(x.cimke)}: ${esc(szam(x[mezo]))} ${esc(egyseg)}</title>` +
      `<rect x="${cx - bw / 2}" y="${y(x[mezo])}" width="${bw}" height="${Math.max(h, x[mezo] > 0 ? 1 : 0)}" rx="2" fill="${szin}"/></g>`;
    if (i % lepes === 0 || i === sorozat.length - 1)
      svg += `<text x="${cx}" y="${H - lent + 17}" text-anchor="middle" font-size="12" fill="#666">${esc(x.rovid)}</text>`;
  });
  return svg + '</svg>';
}

// Vízszintes sávok: lista { nev, tonna, db }. Tonna a sáv hossza, mellette a rendelésszám.
function savok(lista, szin, tobb = true) {
  if (!lista.length) return '<p class="muted">Nincs adat ebben az időszakban.</p>';
  const mutat = lista.slice(0, TOP);
  const max = Math.max(...mutat.map((x) => x.tonna)) || 1;
  const osszes = lista.reduce((a, x) => a + x.tonna, 0) || 1;
  let h = '<div class="stat-lista">' + mutat.map((x) => `<div class="sor">
      <div class="fej"><span class="nev" title="${esc(x.nev)}">${esc(x.nev)}</span>
        <span class="ertek"><strong>${esc(szam(Math.round(x.tonna * 10) / 10))} t</strong> <span class="muted">· ${esc(szam(Math.round((x.tonna / osszes) * 1000) / 10))}% · ${x.db} db</span></span></div>
      <div class="sav"><div style="width:${Math.max(1.5, (x.tonna / max) * 100)}%;background:${szin}"></div></div></div>`).join('') + '</div>';
  if (tobb && lista.length > TOP) h += `<p class="muted">+ még ${lista.length - TOP} további</p>`;
  return h;
}

export async function render(el, api) {
  let forras = 'rendelesek', idoszak = 'het', ev = null;

  el.innerHTML = `
    <h1>Statisztika</h1>
    <div class="form wrap" style="align-items:flex-end">
      <label>Adatforrás <select id="forras">${FORRASOK.map(([k, c]) => `<option value="${k}">${esc(c)}</option>`).join('')}</select></label>
      <div><div class="muted" style="font-size:14px;font-weight:600;margin-bottom:4px">Időszak</div>
        <div class="szegmens" id="idoszak">${IDOSZAKOK.map(([k, c, t]) => `<button type="button" data-k="${k}" title="${esc(t)}">${esc(c)}</button>`).join('')}</div></div>
      <label id="evBlokk">Év <select id="ev"></select></label>
      <span class="muted" id="tartomany" style="padding-bottom:10px"></span>
    </div>
    <div id="tartalom"></div>`;
  const $ = (s) => el.querySelector(s);

  async function frissit() {
    el.querySelectorAll('#idoszak button').forEach((b) => b.classList.toggle('aktiv', b.dataset.k === idoszak));
    const a = await api.adat('statisztika', 'osszesito', { forras, idoszak, ev });
    ev = a.ev;
    $('#ev').innerHTML = a.evek.map((e) => `<option value="${e}"${e === ev ? ' selected' : ''}>${e}</option>`).join('');
    $('#evBlokk').style.display = idoszak === 'ev' ? 'none' : '';
    const rend = a.forras === 'rendelesek';
    const egyseg = rend ? 'rendelés' : 'ajánlat';
    $('#tartomany').textContent = `${a.tol} – ${a.ig}`;
    $('#tartalom').innerHTML = `
      <div class="csempek">
        <div class="csempe"><div class="szam">${esc(szam(Math.round(a.osszes.tonna)))}</div>tonna összesen</div>
        <div class="csempe"><div class="szam">${a.osszes.db}</div>${egyseg}</div>
        <div class="csempe"><div class="szam">${esc(szam(Math.round(a.osszes.atlagTonna * 10) / 10))}</div>tonna / ${egyseg}</div>
        <div class="csempe"><div class="szam" style="font-size:30px">${esc(ft(a.osszes.osszeg))}</div>nettó érték</div>
      </div>
      <div class="kartya"><h2 style="margin-top:0">Tonna ${esc(a.idoszak === 'het' ? 'hetente' : a.idoszak === 'honap' ? 'havonta' : 'évente')}</h2>${oszlopDiagram(a.sorozat, 'tonna', 't', '#3d825d')}</div>
      <div class="kartya"><h2 style="margin-top:0">${rend ? 'Rendelésszám' : 'Ajánlatok száma'} ${esc(a.idoszak === 'het' ? 'hetente' : a.idoszak === 'honap' ? 'havonta' : 'évente')}</h2>${oszlopDiagram(a.sorozat, 'db', 'db', '#c9a925')}</div>
      <div class="kartya"><h2 style="margin-top:0">Termékek szerint</h2>${savok(a.termekek, '#3d825d', true)}</div>
      <div class="stat-racs">
        <div class="kartya"><h2 style="margin-top:0">Telephelyek</h2>${savok(a.telephelyek, '#3d825d')}</div>
        ${rend ? `<div class="kartya"><h2 style="margin-top:0">Fuvarozók</h2>${savok(a.fuvarozok, '#c9a925')}</div>` : ''}
        <div class="kartya"><h2 style="margin-top:0">Top ügyfelek</h2>${savok(a.ugyfelek, '#2f6a4a')}</div>
      </div>
      <p class="muted">A telephelyek, fuvarozók és ügyfelek listája tonna szerint csökkenő; a sáv hossza a legnagyobbhoz viszonyított. ${rend ? 'A rendelések a szállítás napja szerint számolnak, a mai napig (a jövőbeli, még nem teljesült szállítások nélkül).' : ''}</p>`;
  }

  $('#forras').onchange = (e) => { forras = e.target.value; frissit(); };
  $('#ev').onchange = (e) => { ev = Number(e.target.value); frissit(); };
  $('#idoszak').onclick = (e) => { const k = e.target.dataset?.k; if (k) { idoszak = k; frissit(); } };
  frissit();
}
