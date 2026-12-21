// Fuvarozás képernyő (helyőrző, Zsolt később bővíti). Itt NINCS SQL.
// (A modul azonosítója történeti okból „torzsadatok”: a fuvarozok tábla ennek a migrációja.)
import { esc, parseSzam, uzenet, ma } from '../../renderer/lib/seged.js';
import { szerkesztoLista, muveletekModulbol } from '../../renderer/lib/lista.js';

export async function render(el, api) {
  el.innerHTML = '<h1>Fuvarozás</h1><div id="tTartalom"></div>';
  await fuvar(api, el.querySelector('#tTartalom'));
}

// ---------- Fuvarozás (helyőrző, Zsolt később pontosítja) ----------

async function fuvar(api, el) {
  el.innerHTML = `
    <div class="kartya ervenyesseg">
      <p class="muted kis" style="margin:0">Szállítási módonként megadható az alapértelmezett tonna (rendeléskor ez töltődik be, ott átírható) és hogy mely szállítók jöhetnek szóba.
        A díj csak a szállítási módtól függ, a szállítótól nem. A program a díjtáblák alapján számol (a teljes kamionra, kisebb rakománynál tonnánként elosztva); saját fuvarnál 0 Ft.</p>
    </div>
    <h2>Szállítási módok</h2>
    <div id="tModok"></div>
    <h2>Szállítási díjtáblák</h2>
    <div id="tDijak"></div>
    <h2>Fuvarozó cégek</h2>
    <div id="tFuvarozok"></div>`;
  const modokEl = el.querySelector('#tModok');

  async function modok() {
    const [m, cegek] = await Promise.all([api.adat('torzsadatok', 'fuvarModok'), api.adat('torzsadatok', 'fuvarozoLista')]);
    const aktiv = cegek.filter((c) => c.aktiv);
    modokEl.innerHTML = `<table class="belso" style="width:auto"><thead><tr><th>Mód</th><th>Alap tonna</th><th>Lehetséges szállítók</th></tr></thead><tbody>
      ${m.lista.map((x) => x.nev === m.sajat
        ? `<tr><td>${esc(x.nev)}</td><td class="muted">–</td><td class="muted">saját fuvar, nincs szállító (szállítási díj 0 Ft)</td></tr>`
        : `<tr data-mod="${esc(x.nev)}"><td>${esc(x.nev)}</td>
            <td><input data-tonna value="${x.tonna ?? ''}" style="width:70px;text-align:right" /> t</td>
            <td><div style="display:flex;flex-wrap:wrap;gap:4px 16px">${aktiv.length ? aktiv.map((c) => `<label style="display:inline-flex;align-items:center;gap:6px;white-space:nowrap;margin:0"><input type="checkbox" data-szallito="${c.id}" ${x.szallitok.includes(c.id) ? 'checked' : ''} /> ${esc(c.nev)}</label>`).join('') : '<span class="muted">előbb vegyen fel fuvarozót lent</span>'}</div></td></tr>`).join('')}
    </tbody></table>`;
  }
  modokEl.addEventListener('change', async (e) => {
    const sor = e.target.closest('tr[data-mod]');
    if (!sor) return;
    const mod = sor.dataset.mod;
    try {
      if (e.target.matches('[data-tonna]')) {
        const t = parseSzam(e.target.value);
        if (e.target.value.trim() !== '' && !(t > 0)) { uzenet('A tonna legyen pozitív szám.', true); await modok(); return; }
        await api.adat('torzsadatok', 'fuvarModTonnaMent', mod, e.target.value.trim() === '' ? null : t);
      } else {
        const idk = [...sor.querySelectorAll('[data-szallito]:checked')].map((c) => Number(c.dataset.szallito));
        await api.adat('torzsadatok', 'fuvarModSzallitokMent', mod, idk);
      }
      uzenet('Mentve.');
    } catch (err) { uzenet(err.message || String(err), true); await modok(); }
  });
  await modok();
  await dijak(api, el.querySelector('#tDijak'));

  const mv = muveletekModulbol(api, 'torzsadatok', { elotag: 'fuvarozo' });
  const frissit = (f) => async (...a) => { const r = await f(...a); await modok(); return r; };
  await szerkesztoLista({
    el: el.querySelector('#tFuvarozok'),
    mezok: [
      { nev: 'nev', cim: 'Név', kotelezo: true, szelesseg: '260px' },
      { nev: 'telefon', cim: 'Telefon', szelesseg: '160px' },
      { nev: 'megjegyzes', cim: 'Megjegyzés', szelesseg: '320px' },
      { nev: 'aktiv', cim: 'Aktív', tipus: 'checkbox' },
    ],
    muveletek: { betolt: mv.betolt, hozzaad: frissit(mv.hozzaad), modosit: frissit(mv.modosit), torol: frissit(mv.torol) },
    kereso: false,
    torlesKerdes: 'Biztosan törli ezt a fuvarozót? A szállítási módokból is kikerül.',
  });
}

// A díjtáblák kinyitott/bezárt állapota megmarad (helyben, gépenként); amit még nem állítottak, ott az első nyitva.
const DIJ_KULCS = 'agromenza:dijtabla-nyitott';
const dijNyitott = () => { try { return JSON.parse(localStorage.getItem(DIJ_KULCS) || '{}') || {}; } catch { return {}; } };
const nyitottDij = (t, tablak) => { const v = dijNyitott()[`${t.tipus}|${t.ervenyes_tol}`]; return v === undefined ? t === tablak[0] : v; };

// A díjtáblák: típusonként (Hurkás) és érvényességi naponként; a díjak helyben átírhatók, új napra másolható.
async function dijak(api, el) {
  const tablak = await api.adat('torzsadatok', 'dijTablak');
  const maiNap = ma();
  const ft = (n) => Number(n).toLocaleString('hu-HU');
  el.innerHTML = tablak.map((t) => `<details class="kartya" data-kulcs="${esc(t.tipus)}|${esc(t.ervenyes_tol)}" ${nyitottDij(t, tablak) ? 'open' : ''}><summary><strong>${esc(t.tipus)}</strong> – érvényes ${esc(t.ervenyes_tol)} naptól · a teljes ${t.kamion_t} t-os kamionra${t.ervenyes_tol > maiNap ? ` <button class="btn kicsi secondary" data-torol-tabla="${esc(t.tipus)}|${esc(t.ervenyes_tol)}">Törlés</button> <span class="muted kis">(még nem érvényes)</span>` : ''}</summary>
      <table class="belso" style="width:auto"><thead><tr><th>Km-től</th><th>Km-ig</th><th>Díj</th><th>Egység</th></tr></thead><tbody>
      ${t.sorok.map((s) => `<tr><td class="jobb">${s.km_tol}</td><td class="jobb">${s.km_ig >= 100000 ? '∞' : s.km_ig}</td><td><input data-dij="${s.id}" value="${ft(s.dij)}" style="width:90px;text-align:right" /></td><td class="muted">${esc(s.egyseg)}</td></tr>`).join('')}
      </tbody></table></details>`).join('') + `
    <div class="form"><label>Új díjtábla érvényes ettől<input type="date" id="dUjNap" /></label>
      <label>Típus<select id="dUjTipus">${[...new Set(tablak.map((t) => t.tipus))].map((x) => `<option>${esc(x)}</option>`).join('')}</select></label>
      <button class="btn" id="dUj">Új díjtábla (a legutóbbi másolata)</button></div>`;
  el.querySelectorAll('details[data-kulcs]').forEach((d) => d.addEventListener('toggle', () => {
    const m = dijNyitott();
    m[d.dataset.kulcs] = d.open;
    try { localStorage.setItem(DIJ_KULCS, JSON.stringify(m)); } catch { /* nem fontos */ }
  }));
  el.onchange = async (e) => {
    if (!e.target.dataset.dij) return;
    const d = parseSzam(e.target.value);
    if (d == null || Number.isNaN(d)) { uzenet('A díj szám legyen.', true); return dijak(api, el); }
    try { await api.adat('torzsadatok', 'dijModosit', Number(e.target.dataset.dij), d); e.target.value = ft(d); uzenet('Mentve.'); }
    catch (err) { uzenet(err.message || String(err), true); }
  };
  el.onclick = async (e) => {
    const k = e.target.dataset?.torolTabla;
    if (!k) return;
    e.preventDefault();
    const [tipus, nap] = k.split('|');
    if (!confirm(`Biztosan törli a(z) ${nap} naptól érvényes „${tipus}” díjtáblát?`)) return;
    try { await api.adat('torzsadatok', 'dijTablaTorol', tipus, nap); uzenet('Törölve.'); await dijak(api, el); }
    catch (err) { uzenet(err.message || String(err), true); }
  };
  el.querySelector('#dUj').onclick = async () => {
    try { await api.adat('torzsadatok', 'dijUjTabla', el.querySelector('#dUjTipus').value, el.querySelector('#dUjNap').value); await dijak(api, el); }
    catch (err) { uzenet(err.message || String(err), true); }
  };
}
