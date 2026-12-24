// Statisztika képernyő (a sandboxból átvéve, letisztítva: csak rendelések). Saját SVG diagram, internet nélkül.
import { esc, ft, szam } from '../../renderer/lib/seged.js';

const IDOSZAKOK = [['het', 'Hét', 'A kiválasztott év hetei'], ['honap', 'Hónap', 'A kiválasztott év hónapjai'], ['ev', 'Év', 'Utolsó 3 év']];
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

// Közvetítők forgalma és jutalka a kiválasztott időszakra (a szűrőkhöz igazodik). Jutalék = rögzített Ft/t × tonna; kifizetendő = a kifizetési arány szerinti rész.
function kozvetitoKartya(a) {
  const k = a.kozvetitok;
  const tart = a.kozvResz ? `${a.kozvResz.tol} – ${a.kozvResz.ig}` : `${a.tol} – ${a.ig}`;
  const valaszto = `<label>Időszak <select id="fKozvResz"><option value="">A teljes megjelenített tartomány</option>${a.kozvReszek.map((x) => `<option value="${esc(x.kulcs)}"${a.kozvResz && a.kozvResz.kulcs === x.kulcs ? ' selected' : ''}>${esc(x.cimke)}</option>`).join('')}</select></label>`;
  if (!k.length) return `<div class="kartya"><h2 style="margin-top:0">Közvetítők</h2>${valaszto}<p class="muted">${esc(tart)}: nincs közvetítős rendelés ebben az időszakban${a.szuro.kozvetito_id ? ' ezzel a közvetítővel' : ''}.</p></div>`;
  const sor = (x) => `<tr><td>${esc(x.nev)}</td><td style="text-align:right">${esc(szam(Math.round(x.tonna * 10) / 10))} t</td><td style="text-align:right">${x.db}</td><td style="text-align:right">${esc(ft(x.osszeg))}</td><td style="text-align:right">${esc(ft(Math.round(x.jutalek)))}</td><td style="text-align:right"><strong>${esc(ft(Math.round(x.kifizetendo)))}</strong></td></tr>`;
  const o = a.kozvetitoOsszes;
  return `<div class="kartya"><h2 style="margin-top:0">Közvetítők: forgalom és jutalék</h2>${valaszto} <span class="muted">${esc(tart)}</span>
    <table class="szerk"><thead><tr><th>Közvetítő</th><th>Forgalom (tonna)</th><th>Rendelés</th><th>Nettó érték</th><th>Jutalék</th><th>Kifizetendő</th></tr></thead>
    <tbody>${k.map(sor).join('')}</tbody>
    ${k.length > 1 ? `<tfoot><tr><td><strong>Összesen</strong></td><td></td><td></td><td></td><td style="text-align:right"><strong>${esc(ft(Math.round(o.jutalek)))}</strong></td><td style="text-align:right"><strong>${esc(ft(Math.round(o.kifizetendo)))}</strong></td></tr></tfoot>` : ''}</table>
    <p class="muted">A forgalom a közvetítő rendeléseinek összes tonnája. Egy rendelésnek több közvetítője is lehet, ilyenkor mindegyiknél megjelenik. Jutalék = a rendeléskor rögzített Ft/t × tonna, kifizetendő = a közvetítő kifizetési aránya szerinti rész. Itt a szállítás napja számít (ha az még nincs meg, a hét hétfője); a Közvetítők oldal Elszámolása a szállítási hét szerint számol, ezért hónap- vagy évhatáron átnyúló hétnél a kettő eltérhet.</p></div>`;
}

export async function render(el, api) {
  let idoszak = 'het', ev = null;
  const szuro = { telephely_id: 0, kozvetito_id: 0, termek_id: 0 };
  let kozvResz = '', keres = 0;

  el.innerHTML = `
    <h1>Statisztika</h1>
    <div class="form wrap" style="align-items:flex-end">
      <div><div class="muted" style="font-size:14px;font-weight:600;margin-bottom:4px">Időszak</div>
        <div class="szegmens" id="idoszak">${IDOSZAKOK.map(([k, c, t]) => `<button type="button" data-k="${k}" title="${esc(t)}">${esc(c)}</button>`).join('')}</div></div>
      <label id="evBlokk">Év <select id="ev"></select></label>
      <label>Gyár <select id="fGyar"></select></label>
      <label>Termék <select id="fTermek"></select></label>
      <label>Közvetítő <select id="fKozv"></select></label>
      <button type="button" id="fTorol" class="masodlagos">Szűrők törlése</button>
      <span class="muted" id="tartomany" style="padding-bottom:10px"></span>
    </div>
    <div id="tartalom"></div>`;
  const $ = (s) => el.querySelector(s);

  async function frissit() {
    el.querySelectorAll('#idoszak button').forEach((b) => b.classList.toggle('aktiv', b.dataset.k === idoszak));
    const sorsz = ++keres;
    const a = await api.adat('statisztika', 'osszesito', { idoszak, ev, szuro, kozvReszKulcs: kozvResz });
    if (sorsz !== keres) return; // közben újabb kérés indult: a régi választ eldobjuk
    ev = a.ev;
    if (!a.kozvResz) kozvResz = '';
    const opt = (lista, v, mind) => `<option value="0">${mind}</option>` + lista.map((x) => `<option value="${x.id}"${x.id === v ? ' selected' : ''}>${esc(x.nev)}</option>`).join('');
    $('#fGyar').innerHTML = opt(a.opciok.telephelyek, szuro.telephely_id, 'Minden gyár');
    $('#fTermek').innerHTML = opt(a.opciok.termekek, szuro.termek_id, 'Minden termék');
    $('#fKozv').innerHTML = opt(a.opciok.kozvetitok, szuro.kozvetito_id, 'Mindenki / nincs szűrés');
    $('#ev').innerHTML = a.evek.map((e) => `<option value="${e}"${e === ev ? ' selected' : ''}>${e}</option>`).join('');
    $('#evBlokk').style.display = idoszak === 'ev' ? 'none' : '';
    const egyseg = 'rendelés';
    $('#tartomany').textContent = `${a.tol} – ${a.ig}`;
    $('#tartalom').innerHTML = `
      <div class="csempek">
        <div class="csempe"><div class="szam">${esc(szam(Math.round(a.osszes.tonna)))}</div>tonna összesen</div>
        <div class="csempe"><div class="szam">${a.osszes.db}</div>${egyseg}</div>
        <div class="csempe"><div class="szam">${esc(szam(Math.round(a.osszes.atlagTonna * 10) / 10))}</div>tonna / ${egyseg}</div>
        <div class="csempe"><div class="szam" style="font-size:30px">${esc(ft(a.osszes.osszeg))}</div>nettó érték</div>
      </div>
      ${kozvetitoKartya(a)}
      <div class="kartya"><h2 style="margin-top:0">Tonna ${esc(a.idoszak === 'het' ? 'hetente' : a.idoszak === 'honap' ? 'havonta' : 'évente')}</h2>${oszlopDiagram(a.sorozat, 'tonna', 't', '#3d825d')}</div>
      <div class="kartya"><h2 style="margin-top:0">Rendelésszám ${esc(a.idoszak === 'het' ? 'hetente' : a.idoszak === 'honap' ? 'havonta' : 'évente')}</h2>${oszlopDiagram(a.sorozat, 'db', 'db', '#c9a925')}</div>
      <div class="kartya"><h2 style="margin-top:0">Termékek szerint</h2>${savok(a.termekek, '#3d825d', true)}</div>
      <div class="stat-racs">
        <div class="kartya"><h2 style="margin-top:0">Gyárak</h2>${savok(a.telephelyek, '#3d825d')}</div>
        <div class="kartya"><h2 style="margin-top:0">Fuvarozás módja</h2>${savok(a.fuvarok, '#c9a925')}</div>
        <div class="kartya"><h2 style="margin-top:0">Top ügyfelek</h2>${savok(a.ugyfelek, '#2f6a4a')}</div>
      </div>
      <p class="muted">A listák tonna szerint csökkenők; a sáv hossza a legnagyobbhoz viszonyított. A rendelés a szállítás napja szerint számol, ha az még nincs meg, a szállítás hetének hétfője szerint. A tervezett (jövőbeli) rendelések is benne vannak.</p>`;
  }

  for (const [id, kulcs] of [['#fGyar', 'telephely_id'], ['#fTermek', 'termek_id'], ['#fKozv', 'kozvetito_id']])
    $(id).onchange = (e) => { szuro[kulcs] = Number(e.target.value); frissit(); };
  $('#fTorol').onclick = () => { szuro.telephely_id = szuro.termek_id = szuro.kozvetito_id = 0; frissit(); };
  $('#tartalom').addEventListener('change', (e) => { if (e.target.id === 'fKozvResz') { kozvResz = e.target.value; frissit(); } });
  $('#ev').onchange = (e) => { ev = Number(e.target.value); kozvResz = ''; frissit(); };
  $('#idoszak').onclick = (e) => { const k = e.target.dataset?.k; if (k) { idoszak = k; kozvResz = ''; frissit(); } };
  frissit();
}
