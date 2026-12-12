import { esc, szam, uzenet } from '../../renderer/lib/seged.js';
import { het, jovoHet, eltol, datumbol, datumNappal } from '../../renderer/lib/het.js';
import { szerkesztoLista, muveletekModulbol } from '../../renderer/lib/lista.js';

// Péntekenként: a jövő heti rendelések kiosztása a fuvarozóknak, majd Excel.
const CSOMAG = { hurkazva: 'hurkázva', omlesztve: 'ömlesztve' };

export async function render(el, api) {
  let aktHet = jovoHet();
  const leiras = await api.adat('rendelesek', 'szabalyLeiras');

  el.innerHTML = `
    <h1>Heti fuvartervezés</h1>
    <div class="het-valto">
      <button class="btn secondary" id="elozo">◀ Előző hét</button>
      <div><div id="hetCim" class="het-cim"></div><div id="hetJel" class="muted"></div></div>
      <button class="btn secondary" id="kovetkezo">Következő hét ▶</button>
      <button class="btn secondary kicsi" id="jovoHetre">Ugrás a jövő hétre</button>
    </div>
    <div id="osszesito" class="csempek"></div>
    <div class="form wrap" style="align-items:center">
      <button class="btn kiemelt" id="auto">Automatikus kiosztás (csak a még ki nem osztottak)</button>
      <button class="btn secondary" id="autoMind">Mindet újraosztja</button>
      <button class="btn secondary" id="torles">Kiosztás törlése</button>
      <button class="btn" id="excel">Excel a fuvarozóknak</button>
    </div>
    <p id="kodFigyelmeztetes"></p>
    <p class="muted">${esc(leiras)} A fuvarozót soronként kézzel is át lehet állítani.</p>
    <table><thead><tr><th>Szállítás napja</th><th>Ügyfél</th><th>Település</th><th>Termék</th><th>Tonna, csomagolás</th><th>Telephely</th><th>Fuvarozó</th><th>Gyári kód (járatszám)</th></tr></thead>
    <tbody id="lista"></tbody></table>
    <h2>Fuvarozók</h2>
    <div id="fuvarozok"></div>`;
  const $ = (s) => el.querySelector(s);
  let fuvarozok = [];

  async function frissit() {
    $('#hetCim').textContent = aktHet.cimke;
    const jv = jovoHet();
    $('#hetJel').innerHTML = aktHet.tol === jv.tol ? '<span class="cimke">jövő hét – ezt kell pénteken megtervezni</span>' : '';
    fuvarozok = await api.adat('rendelesek', 'aktivFuvarozok');
    const sorok = await api.adat('rendelesek', 'lista', { tol: aktHet.tol, ig: aktHet.ig });

    const csempe = (cim, lista) => `<div class="csempe"><div class="szam">${lista.length}</div>${esc(cim)}<br>
      <span class="muted">${szam(lista.reduce((s, r) => s + Number(r.tonna), 0))} t</span></div>`;
    $('#osszesito').innerHTML = csempe('rendelés összesen', sorok)
      + fuvarozok.map((f) => csempe(f.nev, sorok.filter((r) => r.fuvarozo_id === f.id))).join('')
      + (sorok.some((r) => !r.fuvarozo_id) ? csempe('nincs kiosztva', sorok.filter((r) => !r.fuvarozo_id)) : '');

    // Aznapi, még kódot nem kapott gyári kódok a kézi párosításhoz
    const kodok = (await api.adat('gyarikodok', 'lista', { tol: aktHet.tol, ig: aktHet.ig }));
    const szabadKodok = kodok.filter((k) => !k.rendeles_id);
    // A hét összes szabad kódja; az aznapiak és az azonos gyárból valók elöl. A választást a program ellenőrzi.
    const kodOpcio = (r) => {
      const sajat = (k) => String(k.gyar).toLowerCase() === String(r.telephely_nev || '').toLowerCase();
      const pont = (k) => (k.nap === r.szallitas_datum ? 0 : 2) + (sajat(k) ? 0 : 1);
      return [...szabadKodok].sort((a, b) => pont(a) - pont(b))
        .map((k) => `<option value="${k.id}">${k.nap === r.szallitas_datum ? '' : '(' + esc(k.nap) + ') '}${esc(k.kod)} – ${szam(k.mennyiseg_kg / 1000)} t – ${esc(k.gyar)}${k.termek_kod ? ' ' + esc(k.termek_kod) : ''}</option>`).join('');
    };
    const kodSor = Object.fromEntries(kodok.map((k) => [k.id, k]));
    const kodNelkul = sorok.filter((r) => !r.jarat_szam).length;
    $('#kodFigyelmeztetes').innerHTML = (kodNelkul || szabadKodok.length)
      ? `<span style="color:var(--piros)">Gyári kód: ${kodNelkul} fuvarnak még nincs kódja, ${szabadKodok.length} kód nincs fuvarhoz rendelve.</span> A kódokat a „Gyári kódok” menüben lehet beilleszteni.` : '';
    $('#lista').innerHTML = sorok.length ? sorok.map((r) => `<tr class="${r.fuvarozo_id ? '' : 'kiosztatlan'} ${r.jarat_szam ? '' : 'piros'}">
        <td>${esc(datumNappal(r.szallitas_datum))}</td><td>${esc(r.ugyfel || '–')}</td><td>${esc(r.cel_telepules)}</td>
        <td>${esc(r.termek_nev)}</td><td>${szam(r.tonna)} t<br><span class="muted">${esc(CSOMAG[r.csomagolas] || 'csomagolás nincs megadva')}</span></td><td>${esc(r.telephely_nev || '–')}</td>
        <td><select data-id="${r.id}"><option value="">– nincs kiosztva –</option>
          ${fuvarozok.map((f) => `<option value="${f.id}" ${f.id === r.fuvarozo_id ? 'selected' : ''}>${esc(f.nev)}</option>`).join('')}
        </select></td>
        <td>${r.jarat_szam ? `<strong>${esc(r.jarat_szam)}</strong> <button class="btn kicsi secondary" data-lev="${r.kod_id}">Leválaszt</button>
            ${(kodSor[r.kod_id]?.elteresek || []).length ? `<div class="figyelmeztetes">⚠ ${kodSor[r.kod_id].elteresek.map(esc).join('<br>⚠ ')}</div>` : ''}`
          : `<select data-kod="${r.id}"><option value="">– válasszon kódot –</option>${kodOpcio(r)}</select>`}</td></tr>`).join('')
      : '<tr><td colspan="8" class="muted">Erre a hétre nincs rendelés. A „Rendelések” menüben lehet felvenni.</td></tr>';
  }

  $('#lista').addEventListener('click', async (e) => {
    if (!e.target.dataset.lev) return;
    await api.adat('gyarikodok', 'parosit', Number(e.target.dataset.lev), null);
    frissit();
  });
  $('#lista').addEventListener('change', async (e) => {
    if (e.target.dataset.kod) {
      if (!e.target.value) return;
      const kodId = Number(e.target.value), rendId = Number(e.target.dataset.kod);
      try {
        const el_ = await api.adat('gyarikodok', 'ellenorzes', kodId, rendId);
        if (!el_.length || confirm('Figyelem, eltérés van:\n\n• ' + el_.join('\n• ') + '\n\nMégis hozzárendeli?'))
          await api.adat('gyarikodok', 'parosit', kodId, rendId);
      } catch (x) { uzenet(x.message, true); }
      return frissit();
    }
    if (!e.target.dataset.id) return;
    await api.adat('rendelesek', 'fuvarozoBeallit', Number(e.target.dataset.id), Number(e.target.value) || null);
    frissit();
  });
  const lep = (nap) => { aktHet = het(eltol(datumbol(aktHet.tol), nap)); frissit(); };
  $('#elozo').onclick = () => lep(-7);
  $('#kovetkezo').onclick = () => lep(7);
  $('#jovoHetre').onclick = () => { aktHet = jovoHet(); frissit(); };
  const auto = async (csakUres) => {
    try {
      const n = await api.adat('rendelesek', 'automatikusKiosztas', aktHet.tol, aktHet.ig, csakUres);
      uzenet(n ? `${n} rendelés kiosztva.` : 'Nem volt kiosztandó rendelés.');
      frissit();
    } catch (e) { uzenet(e.message, true); }
  };
  $('#auto').onclick = () => auto(true);
  $('#autoMind').onclick = () => confirm('A kézi kiosztásokat is felülírja. Folytatja?') && auto(false);
  $('#torles').onclick = async () => {
    if (!confirm('Törli a hét összes fuvarozó-kiosztását?')) return;
    await api.adat('rendelesek', 'kiosztasTorlese', aktHet.tol, aktHet.ig);
    frissit();
  };
  $('#excel').onclick = async () => {
    const v = await api.invoke('modul:fuvarterv-excel', { tol: aktHet.tol, ig: aktHet.ig, cim: `${aktHet.ev}-${aktHet.szam}. het` });
    if (!v.ok) uzenet(v.hiba, true); else uzenet('Mentve: ' + v.file);
  };

  await szerkesztoLista({
    el: $('#fuvarozok'),
    kereso: false,
    muveletek: (() => { const m = muveletekModulbol(api, 'rendelesek', { elotag: 'fuvarozo' });
      const ut = (fn) => async (...a) => { const r = await fn(...a); frissit(); return r; };
      return { ...m, hozzaad: ut(m.hozzaad), modosit: ut(m.modosit), torol: ut(m.torol) }; })(),
    torlesKerdes: 'Biztosan törli ezt a fuvarozót?',
    mezok: [
      { nev: 'nev', cim: 'Név', kotelezo: true, szelesseg: '260px' },
      { nev: 'megjegyzes', cim: 'Megjegyzés', szelesseg: '300px' },
      { nev: 'aktiv', cim: 'Aktív', tipus: 'checkbox' },
    ],
  });
  frissit();
}
