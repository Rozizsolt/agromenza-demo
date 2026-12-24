// Rendelések képernyő: hetenként. A rendelések a Biblia „Rendelés” gombjával készülnek.
// Itt adható meg később a pontos szállítási nap és a járatszám (mindkettő kell a véglegeshez), és módosítható a tonna, a hét, a megjegyzés.
import { esc, ft, szam, parseSzam, uzenet } from '../../renderer/lib/seged.js';
import { het, hetfo, eltol, datumbol, datumNappal } from '../../renderer/lib/het.js';

const szamF = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 0 });
const n0 = (x) => (x == null ? '–' : szamF.format(Math.round(x)));
const datumHu = (s) => (s ? s.replace(/-/g, '. ') + '.' : '');

// Az ár állapota a soron: előzetes (a szállítás napja még nincs meg), árváltozás a héten, megváltozott ár (régi → új).
function arJelzes(r) {
  const reszek = [];
  if (r.elozetes) reszek.push('<div class="muted kis">előzetes ár</div>');
  if (r.arValtozasNap) reszek.push(`<div class="kis" style="background:#fff3cd;color:#7a5b00;padding:2px 6px;border-radius:4px;white-space:normal;text-align:left;min-width:170px">⚠ A héten (${esc(datumHu(r.arValtozasNap))}-tól) árváltozás van, a pontos ár a szállítás napjától függ.</div>`);
  if (r.regi_egysegar != null && Math.round(r.regi_egysegar) !== Math.round(r.egysegar)) reszek.push(`<div class="kis" style="color:#b3261e">ár változott: régi ${n0(r.regi_egysegar)} → új ${n0(r.egysegar)} Ft/t</div>`);
  return reszek.join('');
}

let valasztott = eltol(hetfo(new Date()), 7); // alapból a jövő hét

export async function render(el, api) {
  el.innerHTML = `
    <h1>Rendelések</h1>
    <div class="het-valto">
      <button class="btn secondary" id="rElozo">◀ Előző hét</button>
      <span class="het-cim" id="rCim"></span>
      <button class="btn secondary" id="rKov">Következő hét ▶</button>
      <button class="btn secondary kicsi" id="rEz">Ez a hét</button>
      <button class="btn secondary kicsi" id="rJovo">Jövő hét</button>
      <button class="btn secondary" id="rKod" title="Excel a gyáraknak: gyáranként, naponként hány 25 t / 15 t / 12 t fuvarra kérünk kódot (a hurkás 23 t is 25 t), a saját fuvarnál a rendelés valódi tonnája; plusz összefoglaló">Gyári kódigénylés</button>
      <button class="btn" id="rExcel" title="Fuvarozónként, gyáranként, hurkázva / ömlesztve külön Excel fájl, Robi heti táblázatának formájában">Heti táblázat Excelben</button>
    </div>
    <p class="muted kis">Új rendelés a Biblia oldalon, a sor melletti „Rendelés” gombbal készül. A szállítás pontos napja és a járatszám később adható meg; a rendelés csak akkor <strong>végleges</strong>, ha a nap, a járatszám és a szállító (saját fuvarnál a szállító nem kell) is megvan, addig <strong>függőben</strong> van. Az ár a szállítás napján érvényes áron számolódik: amíg a nap nincs meg, <strong>előzetes</strong> (a hét első napján érvényes) ár látszik, a nap megadásakor magától újraszámolódik, a végleges rendelés ára pedig rögzül.</p>
    <div id="rExcelInfo" class="kartya kis" style="display:none"></div>
    <div id="rLista"></div>`;
  const q = (s) => el.querySelector(s);

  async function betolt() {
    const h = het(valasztott);
    q('#rCim').textContent = h.cimke;
    q('#rExcelInfo').style.display = 'none';
    let adat;
    try { adat = await api.adat('rendelesek', 'hetLista', h.tol); } catch (e) { uzenet(e.message, true); return; }
    const napok = Array.from({ length: 7 }, (_, i) => eltol(datumbol(h.tol), i)).map((d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
    const osszT = adat.sorok.reduce((a, r) => a + Number(r.tonna), 0);
    const fuggo = adat.sorok.filter((r) => !r.vegleges).length;
    const hibas = adat.sorok.filter((r) => r.jaratHiba).length;
    const hiany = (r) => [!r.szallitas_napja && 'nap', !String(r.jaratszam || '').trim() && 'járatszám', !r.fuvarozo_id && !/^saj[aá]t/i.test(String(r.fuvar_mod || '')) && 'szállító'].filter(Boolean).join(' és ');
    q('#rLista').innerHTML = !adat.sorok.length
      ? '<div class="kartya muted">Erre a hétre még nincs rendelés.</div>'
      : `<div class="csempek">
          <div class="csempe"><div class="szam">${adat.sorok.length}</div>rendelés</div>
          <div class="csempe"><div class="szam">${szam(osszT)}</div>tonna</div>
          <div class="csempe"><div class="szam">${adat.sorok.length - fuggo}</div>végleges</div>
          <div class="csempe"><div class="szam">${fuggo}</div>függőben (nap vagy járatszám hiányzik${hibas ? `, ${hibas} hibás járatszám vagy pár` : ''})</div></div>
        <table class="rendelesek"><thead><tr>
          <th>Állapot</th><th>Leadva</th><th>Szállítás napja</th><th>Járatszám</th><th>Szállító</th><th>Ügyfél</th><th>Termék</th><th>Gyár</th><th class="jobb">Tonna</th>
          <th class="jobb">Végár Ft/t</th><th class="jobb">Összesen</th><th>Megjegyzés</th><th></th></tr></thead>
          <tbody>${adat.sorok.map((r) => `<tr data-id="${r.id}" class="${r.vegleges ? '' : 'kiosztatlan'}">
            <td>${r.vegleges ? '<span class="allapot vegleges">Végleges</span>' : `<span class="allapot fuggo" title="${esc(hiany(r) ? 'Hiányzik: ' + hiany(r) : r.jaratHiba || '')}">Függőben</span>${hiany(r) ? `<div class="muted kis">hiányzik: ${esc(hiany(r))}</div>` : ''}`}${r.jaratHiba ? `<div class="kis" style="color:#b3261e;white-space:normal;min-width:170px">⚠ ${esc(r.jaratHiba)}</div>` : ''}</td>
            <td>${esc(datumHu(r.leadas_napja))}</td>
            <td><select data-m="szallitas_napja" class="${r.szallitas_napja ? '' : 'hianyzik'}"><option value="">még nem tudni</option>
              ${napok.map((n) => `<option value="${n}" ${r.szallitas_napja === n ? 'selected' : ''}>${esc(datumNappal(n))}</option>`).join('')}</select></td>
            <td><input data-m="jaratszam" class="${String(r.jaratszam || '').trim() && !/többször/.test(r.jaratHiba || '') ? '' : 'hianyzik'}" value="${esc(r.jaratszam || '')}" placeholder="járatszám" style="width:110px" /></td>
            <td><select data-m="fuvarozo_id" class="${r.fuvarozo_id ? '' : 'hianyzik'}"><option value="">válasszon…</option>
              ${r.lehetFuvarozok.map((f) => `<option value="${f.id}" ${r.fuvarozo_id === f.id ? 'selected' : ''}>${esc(f.nev)}</option>`).join('')}</select></td>
            <td>${esc(r.ugyfel)}<div class="muted kis">${esc(r.telepules)}</div></td>
            <td>${esc(r.termek)}</td>
            <td>${esc(r.gyar || '–')}${r.fuvar_mod ? `<div class="muted kis">${esc(r.fuvar_mod)}</div>` : ''}${r.parban ? `<div class="kis" title="Két lerakós fuvar: a másik lerakó rendelése (ugyanerre a hétre, Pótos 12t párban). A két rendelés külön járatszámot kap.">Pár: <select data-m="par_id" class="${r.par_id && r.lehetParok.some((p) => p.id === r.par_id) ? '' : 'hianyzik'}" style="max-width:200px"><option value="">válasszon…</option>${r.lehetParok.map((p) => `<option value="${p.id}" ${r.par_id === p.id ? 'selected' : ''}>${esc(p.nev)}</option>`).join('')}</select></div>` : ''}</td>
            <td class="jobb"><input data-m="tonna" value="${esc(szam(r.tonna))}" style="width:80px;text-align:right" /></td>
            <td class="jobb" title="${esc(`Gyári ár ${n0(r.gyari_ar)} + árrés ${n0(r.arres)} + szállítás ${n0(r.szallitas)} (${r.km ?? '?'} km), ${datumHu(r.ar_datum)} napi áron`)}">${n0(r.egysegar)}${arJelzes(r)}</td>
            <td class="jobb">${r.egysegar == null ? '–' : ft(r.egysegar * r.tonna)}</td>
            <td><input data-m="megjegyzes" value="${esc(r.megjegyzes || '')}" style="width:140px" /></td>
            <td class="gombok"><button class="btn kicsi secondary athelyez" title="Másik hétre">Másik hét</button>
              <button class="btn kicsi secondary torol">Törlés</button></td></tr>`).join('')}</tbody></table>`;
  }

  q('#rElozo').onclick = () => { valasztott = eltol(valasztott, -7); betolt(); };
  q('#rKov').onclick = () => { valasztott = eltol(valasztott, 7); betolt(); };
  q('#rEz').onclick = () => { valasztott = hetfo(new Date()); betolt(); };
  q('#rJovo').onclick = () => { valasztott = eltol(hetfo(new Date()), 7); betolt(); };

  // Gyári kódigénylés: összefoglaló + gyáranként egy Excel (Kimenet\\Gyári kódigénylés). A beérkező kódokat továbbra is itt, a sorokban kell beírni.
  q('#rKod').onclick = async () => {
    const gomb = q('#rKod');
    gomb.disabled = true;
    try {
      const e = await api.invoke('modul:kodigenyles', het(valasztott).tol);
      if (!e.ok) {
        uzenet(e.hiba, true);
        const info = q('#rExcelInfo');
        info.style.display = '';
        info.innerHTML = `<div style="color:#b3261e"><strong>⚠ ${esc(e.hiba)}</strong></div>`;
        return;
      }
      const nyitva = (e.nyitva || []).length;
      const fajl = (e.fajlok.length ? `Gyári kódigénylés: ${e.fajlok.length} fájl elkészült.` : nyitva ? 'Egyik fájl sem frissült.' : 'Erre a hétre nincs rendelés, amire kódot kellene kérni.')
        + (nyitva ? ` ${nyitva} fájl nyitva van az Excelben, ezért NEM frissült: zárja be, és nyomja meg újra a gombot.` : '');
      uzenet(fajl, !e.fajlok.length || !!nyitva);
      const info = q('#rExcelInfo');
      info.style.display = '';
      info.innerHTML = `<strong>${esc(fajl)}</strong>${e.dir ? ` Mappa: ${esc(e.dir)}` : ''}` +
        (e.fajlok.length ? `<ul>${e.fajlok.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : '') +
        (e.megjegyzesek || []).map((m) => `<div style="color:#7a5b00">⚠ ${esc(m)}</div>`).join('');
    } finally { gomb.disabled = false; }
  };

  // Heti táblázat a fuvarozóknak: fuvarozó × gyár × hurkázva/ömlesztve szerint külön Excel fájlok (Kimenet\\Heti táblázatok).
  q('#rExcel').onclick = async () => {
    const gomb = q('#rExcel');
    gomb.disabled = true;
    try {
      const e = await api.invoke('modul:heti-tablazat', het(valasztott).tol);
      if (!e.ok) { uzenet(e.hiba, true); return; }
      const nyitva = (e.nyitva || []).length;
      const fajl = (e.fajlok.length ? `${e.fajlok.length} fájl elkészült.` : nyitva ? 'Egyik fájl sem frissült.' : 'Erre a hétre nincs a táblázatba kerülő rendelés.')
        + (nyitva ? ` ${nyitva} fájl nyitva van az Excelben, ezért NEM frissült: zárja be, és nyomja meg újra a gombot.` : '');
      uzenet(fajl, !e.fajlok.length || !!nyitva);
      const info = q('#rExcelInfo');
      info.style.display = '';
      info.innerHTML = `<strong>Heti táblázat:</strong> ${esc(fajl)}${e.dir ? ` Mappa: ${esc(e.dir)}` : ''}` +
        (e.fajlok.length ? `<ul>${e.fajlok.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : '') +
        (e.megjegyzesek || []).map((m) => `<div style="color:#7a5b00">⚠ ${esc(m)}</div>`).join('');
    } finally { gomb.disabled = false; }
  };

  const lista = q('#rLista');
  lista.addEventListener('change', async (e) => {
    const tr = e.target.closest('tr[data-id]');
    const m = e.target.dataset.m;
    if (!tr || !m) return;
    let v = e.target.value;
    if (m === 'tonna') { v = parseSzam(v); if (!(v > 0)) { uzenet('A tonna legyen pozitív szám.', true); betolt(); return; } }
    try {
      const r = await api.adat('rendelesek', 'modosit', Number(tr.dataset.id), m, v);
      if (r?.figyelmeztetes) uzenet(r.figyelmeztetes, true); else uzenet('Mentve.');
    } catch (err) { uzenet(err.message, true); }
    betolt();
  });
  lista.addEventListener('click', async (e) => {
    const tr = e.target.closest('tr[data-id]');
    if (!tr) return;
    const id = Number(tr.dataset.id);
    if (e.target.classList.contains('torol')) {
      if (!confirm('Biztosan törli ezt a rendelést?')) return;
      try { await api.adat('rendelesek', 'torol', id); uzenet('Törölve.'); } catch (err) { uzenet(err.message, true); }
      betolt();
    } else if (e.target.classList.contains('athelyez')) {
      // Hétválasztó a sorban
      const td = e.target.closest('td');
      const ez = hetfo(new Date());
      td.innerHTML = `<select data-m="szallitasi_het">${Array.from({ length: 14 }, (_, i) => het(eltol(ez, 7 * (i - 2))))
        .map((h) => `<option value="${h.tol}" ${h.tol === het(valasztott).tol ? 'selected' : ''}>${esc(h.cimke)}</option>`).join('')}</select>`;
      td.querySelector('select').focus();
    }
  });

  await betolt();
}
