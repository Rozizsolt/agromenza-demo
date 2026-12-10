// Árlista (telephelyes) – egyetlen táblázat, mint Robi Excelje: minden cella helyben átírható, azonnal mentődik.
// Itt nincs SQL és nincs árszámítás: minden az adatrétegből jön (api.adat('arlista', ...)).
import { esc, parseSzam, uzenet } from '../../renderer/lib/seged.js';

const fmt = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 2 });
const szamTxt = (n) => (n == null ? '' : fmt.format(n));
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const SZABALY_NEV = {
  dijtabla: 'Szállítási díjak táblából (termék + km-sáv)',
  km_szorzo: 'km × alap szorzó',
  fix: 'fix összeg (Ft/t)',
};

export async function render(el, api) {
  let adat = null; // { sorok, telephelyek, termekek, beallitas }
  const szuro = { q: '', telephely: '', termek: '', mod: '', csakJelzett: false };

  el.innerHTML = `
    <h1>Árlista</h1>
    <p class="muted" style="margin-top:-6px">Megrendelőnként és termékenként a végleges számlázási ár. Bármelyik cellába beírhat, Enterre mentődik.
      A <span class="kezi-minta">sárga</span> cella kézi érték (eltér attól, amit a program számolna); ha kitörli, a program számolja.</p>
    <div class="form wrap arlista-eszkozok">
      <input id="q" placeholder="Keresés (település, megrendelő, termék...)" style="flex:1;min-width:200px" />
      <select id="fTelephely"></select>
      <select id="fTermek"></select>
      <select id="fMod"></select>
      <label class="pipa"><input type="checkbox" id="fJelzett" /> csak ⚠ / kézi</label>
      <button class="btn kiemelt" id="ujSor">+ Új sor</button>
      <button class="btn secondary" id="excel">Excel mentés</button>
    </div>
    <div id="szamlalo" class="muted kis"></div>
    <div class="arlista-keret"><table class="arlista"><thead><tr>
      <th></th><th>Település</th><th>Megrendelő</th><th>Kód</th><th>Termék</th><th>Telephely</th>
      <th class="jobb">Km</th><th class="jobb">Alapár<br><span class="muted">Ft/t</span></th><th class="jobb">Árrés<br><span class="muted">Ft/t</span></th>
      <th>Fuvarozás<br>módja</th><th>Fuvarozó</th><th class="jobb">Szorzó</th>
      <th class="jobb">Szállítási<br>kts. Ft/t</th><th class="jobb">Számlázási<br>ár Ft/t</th><th class="jobb">Végleges<br>ár Ft/t</th>
      <th>Megjegyzés</th><th></th></tr></thead>
      <tbody id="sorok"></tbody></table></div>
    <datalist id="telepulesLista"></datalist>

    <details class="kartya" id="szabalyok"><summary><strong>Szállítási szabályok</strong> – hogyan számolja a program a szállítási költséget</summary>
      <div id="szabalyTartalom"></div></details>
    <details class="kartya" id="import"><summary><strong>Betöltés Robi Excel-fájljából</strong></summary>
      <p>Beolvassa a régi árlista táblázatot (Vevő, Termék, Alapár, Árrés, km, szorzó, Szállítási kts., Számlázási ár, Fuvarozás módja).
      A terméknévből leválasztja a gyárat (<strong>TP.</strong> = Tiszapüspöki, <strong>V-SZH.</strong> = Szabadegyháza), az alapárakat a Gyári árak,
      a km-eket a Távolságok, a hurkás díjakat a Szállítási díjak táblába írja. Ahol egy sor ettől eltér, ott a fájl értéke kézi értékként marad,
      így minden végleges ár a fájlbelivel egyezik.</p>
      <p class="muted">Előtte biztonsági másolat készül az adatbázisról (Adatok mappa). A korábban betöltött sorok cserélődnek, a kézzel felvitt sorok megmaradnak.</p>
      <button class="btn secondary" id="impValaszt">Fájl kiválasztása és előnézet</button>
      <div id="impEredmeny"></div></details>
    <details class="kartya"><summary><strong>Hogyan számol a program?</strong></summary>
      <ul>
        <li><strong>Km</strong>: a Távolságok táblából (a telephely települése és a megrendelő települése között). Ha itt átírja, a Távolságok táblába mentődik,
          és minden ugyanoda szállító sorra érvényes. Telephely nélküli sornál, vagy ha a sornak saját (sárga) km-e van, csak arra a sorra.</li>
        <li><strong>Alapár</strong>: a Gyári árak táblából (az adott telephely, az adott termék). Ha átírja, csak erre a sorra érvényes (sárga).</li>
        <li><strong>Szállítási költség</strong>: ha a sorban van <strong>szorzó</strong>, akkor km × szorzó. Ha nincs, a szállítási mód szabálya szerint
          (lásd Szállítási szabályok). Kézzel is átírható (sárga).</li>
        <li><strong>Számlázási ár</strong> = alapár + árrés + szállítási költség. <strong>Végleges ár</strong> = a számlázási ár, vagy amit kézzel beír (sárga).</li>
        <li>Minden ár nettó Ft/tonna. Ha a Gyári árakban vagy a Szállítási díjakban változik egy ár, az árlista magától követi (a sárga cellák kivételével).</li>
      </ul></details>`;

  const tbody = el.querySelector('#sorok');

  // ---------- Rajzolás ----------

  const opciok = (lista, v, ures = '–') => `<option value="">${ures}</option>` +
    lista.map((x) => `<option value="${x.id}" ${String(x.id) === String(v ?? '') ? 'selected' : ''}>${esc(x.nev)}</option>`).join('');

  function modOpciok(v) {
    const nevek = adat.beallitas.modok.map((m) => m.nev);
    if (v && !nevek.includes(v)) nevek.push(v); // ismeretlen (törölt) mód is látszódjon
    return `<option value="">–</option>` + nevek.map((n) => `<option ${n === v ? 'selected' : ''}>${esc(n)}</option>`).join('');
  }

  const szamCella = (mezo, ertek, { kezi = false, cim = '', osztaly = '' } = {}) =>
    `<td><input class="szam ${osztaly} ${kezi ? 'kezi' : ''}" data-m="${mezo}" value="${esc(szamTxt(ertek))}" title="${esc(cim)}" /></td>`;
  const szovegCella = (mezo, ertek, osztaly = '', extra = '') =>
    `<td><input class="szoveg ${osztaly}" data-m="${mezo}" value="${esc(ertek ?? '')}" title="${esc(ertek ?? '')}" ${extra} /></td>`;

  function sorHtml(s, elozo) {
    const ugyanaz = elozo && elozo.telepules === s.telepules && elozo.megrendelo === s.megrendelo;
    const kmCim = s.km_kezi != null ? `Kézi km ennél a sornál${s.kmTabla != null ? ` (táblában: ${szamTxt(s.kmTabla)})` : ''}. Törölje, ha a táblabelit kéri.`
      : s.kmTabla != null ? 'A Távolságok táblából. Ha átírja, a táblába mentődik.' : 'Nincs a Távolságok táblában: írja be.';
    const alapCim = s.alapar_kezi != null ? `Kézi alapár ennél a sornál${s.alaparGyari != null ? ` (gyári ár: ${szamTxt(s.alaparGyari)})` : ''}. Törölje a gyári árhoz.`
      : s.alaparGyari != null ? 'A Gyári árak táblából.' : '';
    const alapCimTerv = alapCim + (s.alaparTerv ? `\nElőre felvitt gyári ár (${s.alaparTerv.tol} naptól): ${szamTxt(s.alaparTerv.ertek)} Ft/t` : '');
    const szallCim = (s.szallitas_kezi != null ? `Kézi érték. A program szerint: ${s.szallitasSzamolt != null ? szamTxt(s.szallitasSzamolt) : 'nem számolható'} (${s.szallitasMagyarazat}). Törölje, ha a számoltat kéri.`
      : s.szallitasMagyarazat) + (s.import?.szallitas != null ? `\nRobi fájljában: ${szamTxt(s.import.szallitas)}` : '');
    const vegCim = s.vegleges_kezi != null ? `Kézi végleges ár. Számolt: ${szamTxt(s.szamlazasi)}. Törölje, ha a számoltat kéri.` : 'Egyezik a számlázási árral.';
    const jelzes = s.figyelmek.length ? `<span class="figy" title="${esc(s.figyelmek.join('\n'))}">⚠</span>` : '';
    return `<tr data-id="${s.id}" class="${ugyanaz ? '' : 'uj-vevo'} ${s.forras === 'minta' ? 'minta' : ''}">
      <td class="jelzes">${jelzes}</td>
      ${szovegCella('telepules', s.telepules, ugyanaz ? 'halvany' : '', 'list="telepulesLista"')}
      ${szovegCella('megrendelo', s.megrendelo, (ugyanaz ? 'halvany ' : '') + 'szeles')}
      ${szovegCella('kod', s.kod, 'rovid')}
      <td><select data-m="termek_id">${opciok(adat.termekek, s.termek_id)}</select></td>
      <td><select data-m="telephely_id">${opciok(adat.telephelyek, s.telephely_id)}</select></td>
      ${szamCella('km', s.km, { kezi: s.km_kezi != null, cim: kmCim, osztaly: 'rovid' })}
      ${szamCella('alapar', s.alapar, { kezi: s.alapar_kezi != null, cim: alapCimTerv, osztaly: s.alaparTerv && s.alapar_kezi == null ? 'tervezett' : '' })}
      ${szamCella('arres', s.arres)}
      <td><select data-m="fuvar_mod">${modOpciok(s.fuvar_mod)}</select></td>
      ${szovegCella('fuvarozo', s.fuvarozo)}
      ${szamCella('szorzo', s.szorzo, { cim: 'Ha kitölti: szállítási költség = km × szorzó. Üresen a szállítási mód szabálya számol.', osztaly: 'rovid' })}
      ${szamCella('szallitas', s.szallitas, { kezi: s.szallitas_kezi != null, cim: szallCim })}
      <td class="jobb szamolt" title="alapár + árrés + szállítás">${szamTxt(s.szamlazasi)}</td>
      ${szamCella('vegleges', s.vegleges, { kezi: s.vegleges_kezi != null, cim: vegCim, osztaly: 'vegleges' })}
      ${szovegCella('megjegyzes', s.megjegyzes, 'szeles')}
      <td class="gombok"><button class="mini masol" title="Új sor ugyanennek a megrendelőnek (alá)">＋</button><button class="mini torol" title="Sor törlése">✕</button></td>
    </tr>`;
  }

  function lathatoSorok() {
    const szavak = norm(szuro.q).split(/\s+/).filter(Boolean);
    return adat.sorok.filter((s) => {
      if (szuro.telephely && String(s.telephely_id ?? '') !== szuro.telephely) return false;
      if (szuro.termek && String(s.termek_id ?? '') !== szuro.termek) return false;
      if (szuro.mod && (s.fuvar_mod ?? '') !== szuro.mod) return false;
      if (szuro.csakJelzett && !(s.figyelmek.length || s.km_kezi != null || s.alapar_kezi != null || s.szallitas_kezi != null || s.vegleges_kezi != null)) return false;
      if (szavak.length) {
        const t = norm([s.telepules, s.megrendelo, s.kod, s.termek, s.telephely, s.fuvar_mod, s.fuvarozo, s.megjegyzes].join(' '));
        if (!szavak.every((w) => t.includes(w))) return false;
      }
      return true;
    });
  }

  function rajzol() {
    const l = lathatoSorok();
    tbody.innerHTML = l.length ? l.map((s, i) => sorHtml(s, l[i - 1])).join('')
      : `<tr><td colspan="17" class="muted">${adat.sorok.length ? 'Nincs a szűrésnek megfelelő sor.' : 'Még nincs sor. Kattintson az „+ Új sor” gombra, vagy töltse be Robi Excel-fájlját (lent).'}</td></tr>`;
    const jelzett = adat.sorok.filter((s) => s.figyelmek.length).length;
    const minta = adat.sorok.filter((s) => s.forras === 'minta').length;
    el.querySelector('#szamlalo').innerHTML = `${adat.sorok.length} sor${l.length !== adat.sorok.length ? `, ebből látható: ${l.length}` : ''}${jelzett ? ` · ⚠ ${jelzett} sornál hiányzik valami` : ''}`
      + (minta ? ` · <span>${minta} kitalált minta sor</span> <button class="btn secondary kicsi" id="mintaTorol">Minta sorok törlése</button>` : '');
  }

  function szurokRajzol() {
    const tartsd = (id, html) => { const s = el.querySelector(id); const v = s.value; s.innerHTML = html; s.value = v; };
    tartsd('#fTelephely', opciok(adat.telephelyek, null, 'Minden telephely'));
    tartsd('#fTermek', opciok(adat.termekek, null, 'Minden termék'));
    tartsd('#fMod', `<option value="">Minden mód</option>` + adat.beallitas.modok.map((m) => `<option>${esc(m.nev)}</option>`).join(''));
    const telepulesek = [...new Set(adat.sorok.map((s) => s.telepules).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'hu'));
    el.querySelector('#telepulesLista').innerHTML = telepulesek.map((t) => `<option value="${esc(t)}">`).join('');
  }

  async function betolt() {
    adat = await api.adat('arlista', 'lista');
    szurokRajzol();
    rajzol();
    szabalyRajzol();
  }

  // Egy sor frissítése a helyén (a többit nem rajzoljuk újra, így a fókusz és a görgetés marad).
  function sorCsere(uj) {
    const i = adat.sorok.findIndex((s) => s.id === uj.id);
    if (i >= 0) adat.sorok[i] = uj;
    const tr = tbody.querySelector(`tr[data-id="${uj.id}"]`);
    if (!tr) return;
    const l = lathatoSorok();
    const j = l.findIndex((s) => s.id === uj.id);
    const tmp = document.createElement('tbody');
    tmp.innerHTML = sorHtml(uj, j > 0 ? l[j - 1] : null);
    const ujTr = tmp.firstElementChild;
    ujTr.classList.add('mentve-sor');
    setTimeout(() => ujTr.classList.remove('mentve-sor'), 900);
    tr.replaceWith(ujTr);
  }

  // ---------- Szerkesztés ----------

  tbody.addEventListener('change', async (e) => {
    const c = e.target;
    const tr = c.closest('tr[data-id]');
    if (!tr || !c.dataset.m) return;
    const id = Number(tr.dataset.id);
    const mezo = c.dataset.m;
    let ertek = c.value;
    if (c.classList.contains('szam')) {
      ertek = parseSzam(c.value.replace(/Ft/gi, ''));
      if (Number.isNaN(ertek)) { uzenet('Ide számot írjon (pl. 22 200), vagy hagyja üresen.', true); sorCsere(adat.sorok.find((s) => s.id === id)); return; }
    }
    try {
      const v = await api.adat('arlista', 'modosit', id, mezo, ertek);
      if (v.tavolsagValtozott) {
        uzenet('A távolság a Távolságok táblába mentve, minden ugyanide szállító sorra érvényes.');
        adat = await api.adat('arlista', 'lista');
        rajzol();
      } else {
        sorCsere(v.sor);
        uzenet('Mentve.');
      }
    } catch (err) {
      uzenet(err.message, true);
      sorCsere(adat.sorok.find((s) => s.id === id));
    }
  });

  // Enter / fel-le nyíl: lépés a következő sor ugyanazon cellájára (mint az Excelben)
  tbody.addEventListener('keydown', (e) => {
    const c = e.target;
    if (c.tagName !== 'INPUT') return;
    const lep = { Enter: 1, ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!lep) return;
    e.preventDefault();
    const tr = c.closest('tr');
    const kov = (lep > 0 ? tr.nextElementSibling : tr.previousElementSibling)?.querySelector(`[data-m="${c.dataset.m}"]`);
    c.blur(); // a change esemény itt fut le
    setTimeout(() => {
      const cel = kov && tbody.querySelector(`tr[data-id="${kov.closest('tr').dataset.id}"] [data-m="${c.dataset.m}"]`);
      if (cel) { cel.focus(); cel.select?.(); }
    }, 60);
  });

  tbody.addEventListener('click', async (e) => {
    const tr = e.target.closest('tr[data-id]');
    if (!tr) return;
    const id = Number(tr.dataset.id);
    if (e.target.classList.contains('torol')) {
      const s = adat.sorok.find((x) => x.id === id);
      if (!confirm(`Biztosan törli ezt a sort?\n${s.telepules || ''} – ${s.megrendelo || ''} – ${s.termek || ''}`)) return;
      try { await api.adat('arlista', 'torol', id); adat.sorok = adat.sorok.filter((x) => x.id !== id); rajzol(); uzenet('Törölve.'); }
      catch (err) { uzenet(err.message, true); }
    } else if (e.target.classList.contains('masol')) {
      try {
        const ujId = await api.adat('arlista', 'masol', id);
        adat = await api.adat('arlista', 'lista');
        rajzol();
        tbody.querySelector(`tr[data-id="${ujId}"] [data-m="termek_id"]`)?.focus();
      } catch (err) { uzenet(err.message, true); }
    }
  });

  el.querySelector('#ujSor').onclick = async () => {
    try {
      const s = await api.adat('arlista', 'hozzaad', {});
      adat.sorok.push(s);
      Object.assign(szuro, { q: '', telephely: '', termek: '', mod: '', csakJelzett: false });
      ['#q', '#fTelephely', '#fTermek', '#fMod'].forEach((id) => (el.querySelector(id).value = ''));
      el.querySelector('#fJelzett').checked = false;
      rajzol();
      const c = tbody.querySelector(`tr[data-id="${s.id}"] [data-m="telepules"]`);
      c?.scrollIntoView({ block: 'center' });
      c?.focus();
    } catch (err) { uzenet(err.message, true); }
  };

  // Szűrők
  el.querySelector('#q').oninput = (e) => { szuro.q = e.target.value; rajzol(); };
  el.querySelector('#fTelephely').onchange = (e) => { szuro.telephely = e.target.value; rajzol(); };
  el.querySelector('#fTermek').onchange = (e) => { szuro.termek = e.target.value; rajzol(); };
  el.querySelector('#fMod').onchange = (e) => { szuro.mod = e.target.value; rajzol(); };
  el.querySelector('#fJelzett').onchange = (e) => { szuro.csakJelzett = e.target.checked; rajzol(); };

  el.querySelector('#szamlalo').addEventListener('click', async (e) => {
    if (e.target.id !== 'mintaTorol') return;
    if (!confirm('Törli a kitalált minta sorokat? (A betöltött és a kézzel felvitt sorok megmaradnak.)')) return;
    const n = await api.adat('arlista', 'mintaTorol');
    uzenet(`${n} minta sor törölve.`);
    await betolt();
  });

  el.querySelector('#excel').onclick = async () => {
    const v = await api.invoke('modul:arlista-excel', { idk: lathatoSorok().map((s) => s.id) });
    if (v.ok) uzenet('Excel elmentve (Agromenza\\Arlistak mappa).');
    else uzenet(v.hiba, true);
  };

  // ---------- Szállítási szabályok ----------

  function szabalyRajzol() {
    const b = adat.beallitas;
    el.querySelector('#szabalyTartalom').innerHTML = `
      <p>Ha a sorban <strong>van szorzó</strong>: szállítási költség = km × szorzó. Ha <strong>nincs</strong>, a sor szállítási módjának szabálya számol:</p>
      <table class="szerk szabaly-tabla"><thead><tr><th>Szállítási mód</th><th>Szabály</th><th>Érték</th><th></th></tr></thead>
      <tbody>${b.modok.map((m, i) => `<tr data-i="${i}" data-regi="${esc(m.nev)}">
        <td><input data-sz="nev" value="${esc(m.nev)}" /></td>
        <td><select data-sz="szabaly">${Object.entries(SZABALY_NEV).map(([k, t]) => `<option value="${k}" ${k === m.szabaly ? 'selected' : ''}>${t}</option>`).join('')}</select></td>
        <td><input data-sz="ertek" value="${esc(szamTxt(m.ertek))}" style="width:110px" ${m.szabaly === 'dijtabla' ? 'disabled placeholder="–"' : ''} /></td>
        <td><button class="mini torol" data-szt="${i}" title="Mód törlése">✕</button></td></tr>`).join('')}</tbody></table>
      <div class="form wrap" style="align-items:center">
        <button class="btn secondary kicsi" id="ujMod">+ Új szállítási mód</button>
        <label style="flex-direction:row;align-items:center;gap:8px">km × szorzó eredménye kerekítve <input id="kerekites" value="${esc(szamTxt(b.kerekites))}" style="width:80px" /> Ft-ra</label>
        <button class="btn" id="szabalyMent">Szabályok mentése</button>
      </div>
      <p class="muted kis">„Szállítási díjak táblából”: a <em>Szállítási díjak</em> menü táblázata, termékenként és km-sávonként (a km egészre kerekítve dönt).
        Egy mód átnevezése a sorokban is átírja a nevet.</p>`;
  }

  const szabalyTart = el.querySelector('#szabalyTartalom');
  const szabalyOlvas = () => [...szabalyTart.querySelectorAll('tbody tr')].map((tr) => ({
    regi: tr.dataset.regi || null,
    nev: tr.querySelector('[data-sz="nev"]').value.trim(),
    szabaly: tr.querySelector('[data-sz="szabaly"]').value,
    ertek: parseSzam(tr.querySelector('[data-sz="ertek"]').value),
  }));
  szabalyTart.addEventListener('change', (e) => {
    if (e.target.dataset.sz !== 'szabaly') return;
    const ertek = e.target.closest('tr').querySelector('[data-sz="ertek"]');
    ertek.disabled = e.target.value === 'dijtabla';
    ertek.placeholder = e.target.value === 'dijtabla' ? '–' : e.target.value === 'fix' ? 'Ft/t' : 'szorzó';
  });
  szabalyTart.addEventListener('click', async (e) => {
    if (e.target.dataset.szt != null) { e.target.closest('tr').remove(); return; }
    if (e.target.id === 'ujMod') {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td><input data-sz="nev" placeholder="pl. Billencs" /></td>
        <td><select data-sz="szabaly">${Object.entries(SZABALY_NEV).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></td>
        <td><input data-sz="ertek" style="width:110px" disabled placeholder="–" /></td><td><button class="mini torol" data-szt="x">✕</button></td>`;
      szabalyTart.querySelector('tbody').appendChild(tr);
      tr.querySelector('input').focus();
      return;
    }
    if (e.target.id !== 'szabalyMent') return;
    const modok = szabalyOlvas();
    if (modok.some((m) => Number.isNaN(m.ertek))) return uzenet('Az „Érték” oszlopba számot írjon.', true);
    const atnevezes = Object.fromEntries(modok.filter((m) => m.regi && m.regi !== m.nev).map((m) => [m.regi, m.nev]));
    try {
      await api.adat('arlista', 'beallitasMent', { kerekites: parseSzam(szabalyTart.querySelector('#kerekites').value), modok, atnevezes });
      uzenet('Szabályok mentve, az árlista újraszámolva.');
      await betolt();
    } catch (err) { uzenet(err.message, true); }
  });

  // ---------- Betöltés Robi Excel-fájljából ----------

  const impEl = el.querySelector('#impEredmeny');
  el.querySelector('#impValaszt').onclick = async () => {
    impEl.innerHTML = '<p class="muted">Beolvasás...</p>';
    const v = await api.invoke('modul:arlista-import-elonezet');
    if (!v.ok) { impEl.innerHTML = v.megszakitva ? '' : `<p class="hiba-szoveg">${esc(v.hiba)}</p>`; return; }
    const o = v.osszesites;
    impEl.innerHTML = `<h3>${esc(v.fajl)}</h3>${osszesitesHtml(o)}
      <p><button class="btn" id="impMent">Betöltés (${o.sorok} sor)</button></p>`;
    impEl.querySelector('#impMent').onclick = async () => {
      if (!confirm('Betölti? Előtte biztonsági másolat készül az adatbázisról. A korábban betöltött sorok cserélődnek.')) return;
      const m = await api.invoke('modul:arlista-import-ment');
      if (!m.ok) { uzenet(m.hiba, true); return; }
      impEl.innerHTML = `<div class="kartya siker">Betöltve: ${m.osszesites.sorok} sor. Mentés az import előtt: ${esc(m.mentes || '–')}</div>`;
      await betolt();
    };
  };

  await betolt();
}

function osszesitesHtml(o) {
  return `<p>${o.sorok} sor, ${o.vevok} megrendelő. Gyári ár: ${o.gyariArak} db, távolság: ${o.tavolsagok} db (ebből ${o.tavolsagFelulir} felülír egy meglévőt),
    szállítási díj: ${o.dijak} db${o.ujSavok.length ? `, új km-sávok: ${o.ujSavok.join(', ')} km-ig` : ''}.</p>
    <p>Kézi érték marad (eltér a táblától): alapár ${o.keziAlapar}, km ${o.keziKm}, szállítás ${o.keziSzallitas}, végleges ár ${o.keziVegleges} sorban.
    Telephely nélkül: ${o.telephelyNelkul} sor. ⚠ figyelmeztetés: ${o.figyelmeztetett} sor.</p>
    ${o.ujTermekek.length ? `<p>Új termékek: ${o.ujTermekek.map(esc).join(', ')}</p>` : ''}
    <table class="belso"><thead><tr><th>Termék</th><th>Telephely</th><th class="jobb">Sor</th><th>Robi fájljában</th></tr></thead><tbody>
    ${o.termekek.map((t) => `<tr><td>${esc(t.termek)}</td><td>${esc(t.telephely || '–')}${t.gyarBiztos === false ? ' <span class="cimke">feltételezés</span>' : ''}</td>
      <td class="jobb">${t.db}</td><td class="muted kis">${t.nyers.map(esc).join(' · ')}</td></tr>`).join('')}</tbody></table>`;
}
