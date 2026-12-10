// Ártörténet: az előre felvitt (még nem érvényes) árváltozások és az összes eddigi árváltozás, szűrhetően.
// Ha egy termék ki van választva, grafikon mutatja a gyári ár alakulását telephelyenként.
import { esc, uzenet } from '../../renderer/lib/seged.js';
import { datumHu } from '../../renderer/lib/ervenyesseg.js';

const fmt = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 2 });
const szamTxt = (n) => (n == null ? '–' : fmt.format(n));
const FAJTA = { gyari_ar: 'Gyári ár', szallitasi_dij: 'Szállítási díj', arlista: 'Árlista' };
// Kategóriás színek rögzített sorrendben; a szín a telephelyhez tartozik (nem a sorrendhez a grafikonon).
const SZINEK = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];

function valtozasTxt(regi, uj) {
  if (regi == null || uj == null) return '';
  const d = uj - regi;
  if (Math.abs(d) < 0.005) return '';
  const sz = regi ? ` (${d > 0 ? '+' : ''}${fmt.format(Math.round((d / regi) * 1000) / 10)}%)` : '';
  return `<span class="${d > 0 ? 'no' : 'csokken'}">${d > 0 ? '▲ +' : '▼ '}${fmt.format(d)}${sz}</span>`;
}

export async function render(el, api) {
  const szuro = { fajta: '', termekId: '', telephelyId: '', tol: '', ig: '', q: '' };
  let telephelySzin = new Map();

  el.innerHTML = `
    <h1>Ártörténet</h1>
    <p class="muted" style="margin-top:-6px">Minden árváltozás itt marad: mikor, mennyiről mennyire, és miért (ha megadta).
      Egy ár attól a naptól érvényes, amíg újabb ár életbe nem lép. Előre felvinni a <strong>Gyári árak</strong> és a
      <strong>Szállítási díjak</strong> képernyőn lehet („ettől a naptól”).</p>
    <div class="form wrap">
      <select id="fFajta"><option value="">Minden ár</option>${Object.entries(FAJTA).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
      <select id="fTermek"></select>
      <select id="fTelephely"></select>
      <label class="pipa">ettől <input type="date" id="fTol" /></label>
      <label class="pipa">eddig <input type="date" id="fIg" /></label>
      <input id="fQ" placeholder="Keresés (pl. megrendelő, megjegyzés)" style="flex:1;min-width:200px" />
    </div>
    <div id="grafikon"></div>
    <h2>Előre felvitt árváltozások</h2>
    <div id="tervek"></div>
    <h2>Változások</h2>
    <div id="valtozasok"></div>`;

  async function frissit() {
    const v = await api.adat('artortenet', 'lista', szuro);
    telephelySzin = new Map([...v.telephelyek].sort((a, b) => a.id - b.id).map((t, i) => [t.id, SZINEK[i % SZINEK.length]]));
    const tartsd = (id, html) => { const s = el.querySelector(id); const x = s.value; s.innerHTML = html; s.value = x; };
    tartsd('#fTermek', `<option value="">Minden termék</option>` + v.termekek.map((t) => `<option value="${t.id}">${esc(t.nev)}</option>`).join(''));
    tartsd('#fTelephely', `<option value="">Minden telephely</option>` + v.telephelyek.map((t) => `<option value="${t.id}">${esc(t.nev)}</option>`).join(''));

    el.querySelector('#grafikon').innerHTML = v.grafikon && v.grafikon.sorozatok.some((s) => s.pontok.length)
      ? grafikonHtml(v.grafikon, telephelySzin)
      : '<p class="muted kis">Válasszon ki egy terméket: grafikon mutatja a gyári ára alakulását telephelyenként.</p>';

    el.querySelector('#tervek').innerHTML = v.tervezett.length ? `<table class="belso"><thead><tr>
        <th>Érvényes ettől</th><th>Mi</th><th>Fajta</th><th class="jobb">Most</th><th class="jobb">Új</th><th>Változás</th><th>Megjegyzés</th><th></th></tr></thead><tbody>
      ${v.tervezett.map((t) => `<tr><td>${datumHu(t.ervenyes_tol)}</td><td>${esc(t.mire)}</td><td>${FAJTA[t.fajta]}</td>
        <td class="jobb">${szamTxt(t.most)}</td><td class="jobb"><strong>${t.ertek == null ? 'nem kapható' : szamTxt(t.ertek)}</strong></td>
        <td>${valtozasTxt(t.most, t.ertek)}</td><td>${esc(t.megjegyzes || '')}</td>
        <td><button class="btn secondary kicsi" data-torol="${t.id}">Törlés</button></td></tr>`).join('')}</tbody></table>`
      : '<p class="muted">Nincs előre felvitt árváltozás.</p>';

    el.querySelector('#valtozasok').innerHTML = v.valtozasok.length ? `
      ${v.osszesen > v.valtozasok.length ? `<p class="muted kis">${v.osszesen} változásból az utolsó ${v.valtozasok.length} látszik. Szűkítse a szűrővel.</p>` : ''}
      <table class="belso"><thead><tr><th>Érvényes ettől</th><th>Mi</th><th>Fajta</th><th class="jobb">Régi</th><th class="jobb">Új</th><th>Változás</th><th>Megjegyzés</th><th>Rögzítve</th></tr></thead><tbody>
      ${v.valtozasok.map((x) => `<tr><td>${datumHu(x.ervenyes_tol)}</td><td>${esc(x.mire)}</td><td>${FAJTA[x.fajta] || ''}</td>
        <td class="jobb">${szamTxt(x.regi)}</td><td class="jobb"><strong>${x.uj == null ? 'törölve' : szamTxt(x.uj)}</strong></td>
        <td>${valtozasTxt(x.regi, x.uj)}</td><td>${esc(x.megjegyzes || '')}</td><td class="muted kis">${esc(x.rogzitve)}</td></tr>`).join('')}
      </tbody></table>` : '<p class="muted">Nincs a szűrésnek megfelelő változás.</p>';
  }

  const kot = (id, mezo, esemeny = 'change') => el.querySelector(id).addEventListener(esemeny, (e) => { szuro[mezo] = e.target.value; frissit(); });
  kot('#fFajta', 'fajta'); kot('#fTermek', 'termekId'); kot('#fTelephely', 'telephelyId');
  kot('#fTol', 'tol'); kot('#fIg', 'ig'); kot('#fQ', 'q', 'input');

  el.querySelector('#tervek').addEventListener('click', async (e) => {
    const id = e.target.dataset.torol;
    if (!id || !confirm('Törli ezt az előre felvitt árváltozást? (A mostani ár marad.)')) return;
    try { await api.adat('artortenet', 'tervTorol', Number(id)); uzenet('Törölve.'); frissit(); }
    catch (err) { uzenet(err.message, true); }
  });

  await frissit();
}

// Lépcsős vonal telephelyenként: az ár a változás napjától a következő változásig érvényes.
// A mai nap utáni (előre felvitt) rész szaggatott. A pontra húzva látszik a dátum és az ár.
function grafikonHtml(g, telephelySzin) {
  const W = 900, H = 260, bal = 70, jobb = 190, fent = 14, lent = 30;
  const nap = (s) => Date.parse(s + 'T00:00:00');
  const sorozatok = g.sorozatok.filter((s) => s.pontok.length);
  const datumok = sorozatok.flatMap((s) => s.pontok.map((p) => nap(p.datum))).concat(nap(g.ma));
  let x0 = Math.min(...datumok), x1 = Math.max(...datumok);
  if (x1 - x0 < 30 * 864e5) x0 = x1 - 30 * 864e5;
  x1 += (x1 - x0) * 0.06; // hely az utolsó (érvényben lévő) árnak
  const ertekek = sorozatok.flatMap((s) => s.pontok.map((p) => p.ertek)).filter((v) => v != null);
  let y0 = Math.min(...ertekek), y1 = Math.max(...ertekek);
  // „kerek” beosztás (pl. 500 / 1000 / 2000 Ft lépés)
  const nyers = Math.max(y1 - y0, y1 * 0.05, 1) / 4;
  const hatvany = 10 ** Math.floor(Math.log10(nyers));
  const lepes = [1, 2, 2.5, 5, 10].map((m) => m * hatvany).find((l) => l >= nyers);
  y0 = Math.max(0, Math.floor((y0 - nyers * 0.3) / lepes) * lepes);
  y1 = Math.ceil((y1 + nyers * 0.3) / lepes) * lepes;
  const X = (t) => bal + ((t - x0) / (x1 - x0)) * (W - bal - jobb);
  const Y = (v) => fent + (1 - (v - y0) / (y1 - y0)) * (H - fent - lent);
  const maX = X(nap(g.ma));

  // Rácsvonalak (4 osztás) és tengelyfeliratok
  const racs = [];
  for (let v = y0; v <= y1 + 0.001; v += lepes) {
    racs.push(`<line x1="${bal}" x2="${W - jobb}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e4e6ea" stroke-width="1"/>
      <text x="${bal - 8}" y="${Y(v) + 4}" text-anchor="end" font-size="12" fill="#666">${fmt.format(Math.round(v))}</text>`);
  }
  const honap = (t) => { const d = new Date(t); return `${d.getFullYear()}. ${String(d.getMonth() + 1).padStart(2, '0')}.`; };
  const xFelirat = [0, 0.5, 1].map((r) => x0 + (x1 - x0) * r)
    .map((t, i) => `<text x="${X(t)}" y="${H - 8}" font-size="12" fill="#666" text-anchor="${['start', 'middle', 'end'][i]}">${honap(t)}</text>`);

  const vonalak = sorozatok.map((s) => {
    const szin = telephelySzin.get(s.telephelyId) || SZINEK[0];
    const p = s.pontok.filter((q) => q.ertek != null);
    if (!p.length) return '';
    const veg = x1;
    let multEl = '', jovoEl = '';
    p.forEach((q, i) => {
      const xa = X(nap(q.datum)), xb = X(i + 1 < p.length ? nap(p[i + 1].datum) : veg);
      const darab = `M${xa},${Y(q.ertek)} H${xb}` + (i + 1 < p.length ? ` V${Y(p[i + 1].ertek)}` : '');
      if (q.terv) jovoEl += darab + ' '; else multEl += darab + ' ';
    });
    const pontok = p.map((q) => `<circle cx="${X(nap(q.datum))}" cy="${Y(q.ertek)}" r="4" fill="${szin}" stroke="#fff" stroke-width="2">
      <title>${esc(s.nev)}: ${datumHu(q.datum)} naptól ${fmt.format(q.ertek)} Ft/t${q.terv ? ' (előre felvitt)' : ''}</title></circle>`).join('');
    const utolso = p[p.length - 1];
    return `<path d="${multEl}" fill="none" stroke="${szin}" stroke-width="2" stroke-linejoin="round"/>
      ${jovoEl ? `<path d="${jovoEl}" fill="none" stroke="${szin}" stroke-width="2" stroke-dasharray="5 4"/>` : ''}
      ${pontok}
      <text x="${X(veg) + 8}" y="${Y(utolso.ertek) + 4}" font-size="12" fill="#333">${esc(s.nev)} ${fmt.format(utolso.ertek)}</text>`;
  }).join('');

  return `<div class="artortenet-grafikon">
    <strong>${esc(g.termek || '')} – gyári ár alakulása (Ft/t)</strong>
    <div class="jelmagyarazat">${sorozatok.map((s) => `<span style="--szin:${telephelySzin.get(s.telephelyId) || SZINEK[0]}">${esc(s.nev)}</span>`).join('')}
      <span class="muted" style="--szin:#bbb">szaggatott: előre felvitt ár</span></div>
    <svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(g.termek || '')} gyári árának alakulása">
      ${racs.join('')}${xFelirat.join('')}
      <line x1="${maX}" x2="${maX}" y1="${fent}" y2="${H - lent}" stroke="#c7cbd1" stroke-width="1"/>
      <text x="${maX}" y="${fent - 2}" font-size="11" fill="#666" text-anchor="middle">ma</text>
      ${vonalak}
    </svg></div>`;
}
