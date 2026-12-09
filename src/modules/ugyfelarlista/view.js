// Ügyfél árlista képernyője. Itt NINCS SQL és nincs árszámítás: minden az adatrétegből jön
// (api.adat('ugyfelarlista', ...)); az Excel mentés és az import a fő folyamatban fut (api.invoke('modul:arlista-...')).
import { esc, ft, szam, parseSzam, uzenet } from '../../renderer/lib/seged.js';
import { kereso } from '../../renderer/lib/kereso.js';
import { szerkesztoLista, muveletekModulbol } from '../../renderer/lib/lista.js';

const M = 'ugyfelarlista';
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const szamMezo = (v) => (v == null ? '' : szam(v));

export async function render(el, api) {
  const demo = /demó/i.test((await api.info()).version || '');
  let aktFul = 'arlista';
  el.innerHTML = `
    <h1>Ügyfél árlista</h1>
    <p class="muted">Vevőnként és termékenként a számlázási ár: <strong>alapár + árrés + szállítás</strong> (nettó Ft/tonna).
      Szállítás: <strong>hurkás</strong> = km-sáv szerinti fix díj, <strong>km × szorzó</strong> = ömlesztve vagy más fuvarozóval,
      <strong>saját fuvar</strong> = 0. Az árrés soronként megmarad, ha az alapár vagy a szállítási tábla változik.</p>
    <div class="szegmens" id="fulek">
      <button data-ful="arlista" class="aktiv">Árlista</button>
      <button data-ful="alaparak">Alapárak</button>
      <button data-ful="szallitas">Szállítási tábla</button>
      <button data-ful="vevok">Vevők</button>
      ${demo ? '' : '<button data-ful="import">Import Excelből</button>'}
    </div>
    <div id="ful" style="margin-top:14px"></div>`;
  const fulEl = el.querySelector('#ful');
  const valt = (f) => {
    aktFul = f;
    el.querySelectorAll('#fulek button').forEach((b) => b.classList.toggle('aktiv', b.dataset.ful === f));
    ({ arlista, alaparak, szallitas, vevok, import: importFul })[f](fulEl, api, { demo, valt });
  };
  el.querySelector('#fulek').onclick = (e) => { if (e.target.dataset.ful) valt(e.target.dataset.ful); };
  valt(aktFul);
}

// ======================= Árlista =======================

async function arlista(el, api, { demo, valt }) {
  const adat = await api.adat(M, 'kezdoAdatok');
  let { sorok } = adat;
  const { termekek, vevok, modok } = adat;
  const fuvarozok = [...new Set(sorok.map((s) => s.fuvarozo).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'hu'));
  const szuro = { q: '', termek: '', mod: '', fuvarozo: '', csakJelzett: false, csakElavult: false };

  el.innerHTML = `
    ${adat.minta ? `<div class="kartya" style="border-left:4px solid var(--sarga)"><strong>Ezek KITALÁLT minta sorok</strong> a kipróbáláshoz.
      ${demo ? '' : 'A valódi árlista az „Import Excelből” fülön tölthető be (a minta sorok ekkor törlődnek), vagy '}
      ${demo ? '' : '<button class="btn secondary kicsi" id="mintaTorol">Minta sorok törlése most</button>'}</div>` : ''}
    ${adat.beallitas.minta ? '<p class="muted">A hurkás sávok díjai is kitalált minta értékek (Szállítási tábla fül).</p>' : ''}
    <div id="ujraszamol" class="kartya"></div>
    <div class="form wrap" style="align-items:flex-end">
      <label style="flex:1;min-width:240px">Keresés (település, vevő, kód)<input id="q" placeholder="pl. település vagy vevő neve..." /></label>
      <label>Termék<select id="szTermek"><option value="">mind</option>
        ${termekek.map((t) => `<option value="${t.id}">${esc(t.nev)}</option>`).join('')}</select></label>
      <label>Fuvarozás<select id="szMod"><option value="">mind</option>
        ${Object.entries(modok).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
      <label>Fuvarozó<select id="szFuv"><option value="">mind</option>
        ${fuvarozok.map((f) => `<option>${esc(f)}</option>`).join('')}</select></label>
      <label style="flex-direction:row;align-items:center;gap:6px"><input type="checkbox" id="csakJelzett" /> csak figyelmeztetéses</label>
      <label style="flex-direction:row;align-items:center;gap:6px"><input type="checkbox" id="csakElavult" /> csak újraszámolandó</label>
    </div>
    <div class="form" style="align-items:center">
      <span id="darab" class="muted"></span>
      <button class="btn secondary" id="ujSorGomb" style="margin-left:auto">+ Új sor</button>
      ${demo ? '' : '<button class="btn" id="excel">Excel mentés (a látható sorok)</button>'}
    </div>
    <div id="ujSor" class="kartya racs" style="display:none">
      <label style="min-width:300px">Vevő <div id="vevoKereso"></div></label>
      <span class="muted" style="align-self:center">vagy új vevő:</span>
      <label>Település <input id="ujTelepules" style="width:150px" /></label>
      <label>Új vevő neve <input id="ujVevoNev" style="width:200px" /></label>
      <label>Termék <select id="ujTermek">${termekek.filter((t) => t.aktiv).map((t) => `<option value="${t.id}">${esc(t.nev)}</option>`).join('')}</select></label>
      <label>Árrés Ft/t <input id="ujArres" style="width:100px" /></label>
      <label>Fuvarozás <select id="ujMod">${Object.entries(modok).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
      <label>Fuvarozó <input id="ujFuvarozo" list="fuvarozoLista" style="width:130px" /></label>
      <label>Km <input id="ujKm" style="width:80px" /></label>
      <label>Szorzó <input id="ujSzorzo" style="width:70px" value="${adat.beallitas.alapSzorzo ?? ''}" /></label>
      <button class="btn" id="ujFelvesz">Felvétel</button>
    </div>
    <datalist id="fuvarozoLista">${fuvarozok.map((f) => `<option value="${esc(f)}">`).join('')}</datalist>
    <div>
    <table class="szerk arlista"><thead><tr>
      <th>Település</th><th>Vevő</th><th>Termék</th><th class="jobb">Alapár</th><th class="jobb">Árrés</th><th>Fuvarozás</th>
      <th class="jobb">Km</th><th class="jobb">Szorzó</th><th class="jobb">Szállítás</th><th class="jobb">Számlázási ár</th><th></th><th></th>
    </tr></thead><tbody id="lista"></tbody></table></div>`;
  const $ = (s) => el.querySelector(s);

  if ($('#mintaTorol')) $('#mintaTorol').onclick = async () => {
    if (!confirm('Törli a kitalált minta sorokat (és a minta hurkás sávokat)? A kézzel felvitt sorok megmaradnak.')) return;
    await api.adat(M, 'mintaTorol');
    uzenet('A minta sorok törölve.');
    valt('arlista');
  };

  // ---- Újraszámolás ----
  function ujraszamolSav() {
    const n = sorok.filter((s) => s.elavult).length;
    $('#ujraszamol').innerHTML = n
      ? `<div class="form" style="align-items:center;margin:0"><strong>${n} sor ára nem a mostani alapár / szállítási tábla szerint van.</strong>
          <button class="btn kiemelt" id="ujraGomb">Újraszámolás mindenkire</button>
          <span class="muted">Az árrés, a kézzel átírt szállítás és az egyedi alapár megmarad.</span></div>`
      : `<div class="form" style="align-items:center;margin:0"><span>✔ Minden sor a mostani alapár és szállítási tábla szerint van számolva.</span>
          <button class="btn secondary kicsi" id="ujraGomb">Újraszámolás mindenkire</button></div>`;
    $('#ujraGomb').onclick = async () => {
      const e = await api.adat(M, 'ujraszamolElonezet');
      if (!confirm(`Újraszámolás: ${e.valtozik} sor ára változik (összesen ${e.osszes} sor).` +
        (e.hianyos ? `\n${e.hianyos} sornál hiányzik adat (km, szorzó, alapár vagy sáv), ezek számlázási ára üres marad.` : '') + '\nFolytatja?')) return;
      const r = await api.adat(M, 'ujraszamol');
      uzenet(`Újraszámolva: ${r.valtozott} sor változott.`);
      sorok = (await api.adat(M, 'kezdoAdatok')).sorok;
      ujraszamolSav();
      rajzol();
    };
  }

  // ---- Lista ----
  const lathato = () => sorok.filter((s) => {
    if (szuro.q && !szuro.q.split(/\s+/).every((sz) => norm(`${s.telepules} ${s.vevo} ${s.vevo_kod}`).includes(sz))) return false;
    if (szuro.termek && String(s.termek_id) !== szuro.termek) return false;
    if (szuro.mod && s.fuvar_mod !== szuro.mod) return false;
    if (szuro.fuvarozo && s.fuvarozo !== szuro.fuvarozo) return false;
    if (szuro.csakJelzett && !s.figyelmek.length && !s.jelzesek.length) return false;
    if (szuro.csakElavult && !s.elavult) return false;
    return true;
  });

  const sorHtml = (s, elsoAVevonel) => {
    const figy = [...s.figyelmek];
    const jel = s.jelzesek;
    return `<tr data-id="${s.id}" class="${s.elavult ? 'elavult' : ''} ${elsoAVevonel ? 'vevo-elso' : ''}">
      <td>${elsoAVevonel ? esc(s.telepules || '–') : ''}</td>
      <td>${elsoAVevonel ? `${esc(s.vevo)}${s.vevo_kod ? ` <span class="muted">${esc(s.vevo_kod)}</span>` : ''}` : ''}</td>
      <td>${esc(s.termek)}${s.megjegyzes ? `<div class="kis muted">${esc(s.megjegyzes)}</div>` : ''}</td>
      <td class="jobb"><input data-m="alapar" value="${szamMezo(s.alapar)}" class="${s.alapar_egyedi ? 'egyedi' : ''}"
          title="${s.alapar_egyedi ? 'Egyedi alapár ennél a sornál (újraszámoláskor megmarad)' : 'A termék alapára'}" />
        ${s.alapar_egyedi ? '<button class="mini" data-vissza="alapar" title="Vissza a termék alapárára">↺</button>' : ''}</td>
      <td class="jobb"><input data-m="arres" value="${szamMezo(s.arres)}" />
        ${s.arres_megj ? `<div class="kis muted" title="Árrés megjegyzés">${esc(s.arres_megj)}</div>` : ''}</td>
      <td><select data-m="fuvar_mod">${Object.entries({ hurkas: 'Hurkás', km: 'Km × szorzó', sajat: 'Saját fuvar' })
          .map(([k, v]) => `<option value="${k}" ${k === s.fuvar_mod ? 'selected' : ''}>${v}</option>`).join('')}</select>
        <input data-m="fuvarozo" value="${esc(s.fuvarozo || '')}" placeholder="fuvarozó" list="fuvarozoLista" class="fuvarozo"
          title="${esc(s.fuvar_megj || '')}" />${s.fuvar_megj ? `<span class="kis muted"> ${esc(s.fuvar_megj)}</span>` : ''}</td>
      <td class="jobb"><input data-m="km" value="${szamMezo(s.km)}" class="rovid" ${s.fuvar_mod === 'sajat' ? 'disabled' : ''} /></td>
      <td class="jobb"><input data-m="szorzo" value="${szamMezo(s.szorzo)}" class="rovid" ${s.fuvar_mod === 'km' ? '' : 'disabled'} /></td>
      <td class="jobb"><input data-m="szallitas" value="${szamMezo(s.szallitas)}" class="${s.szallitas_kezi ? 'egyedi' : ''}"
          title="${s.szallitas_kezi ? 'Kézzel beírt szállítás (újraszámoláskor megmarad)' : 'A szabály szerint számolva'}" />
        ${s.szallitas_kezi ? '<button class="mini" data-vissza="szallitas" title="Vissza a szabály szerinti szállításra">↺</button>' : ''}</td>
      <td class="jobb"><strong>${s.szamlazasi_ar == null ? '–' : ft(s.szamlazasi_ar)}</strong>
        ${s.elavult ? `<div class="kis" title="Újraszámolás után">→ ${s.uj_szamlazasi_ar == null ? '–' : ft(s.uj_szamlazasi_ar)}</div>` : ''}</td>
      <td>${figy.length || jel.length ? `<span class="figy" title="${esc([...figy, ...jel].join('\n'))}">⚠</span>` : ''}
        ${jel.length ? '<button class="mini" data-rendben="1" title="Az importkori jelzés nyugtázása">✓</button>' : ''}</td>
      <td><button class="mini torol" title="Sor törlése">×</button></td></tr>`;
  };

  function rajzol() {
    const l = lathato();
    const vevoDb = new Set(l.map((s) => s.vevo_id)).size;
    $('#darab').textContent = `${l.length} sor, ${vevoDb} vevő` + (l.length !== sorok.length ? ` (összesen ${sorok.length} sor)` : '');
    let elozo = null;
    $('#lista').innerHTML = l.length
      ? l.map((s) => { const h = sorHtml(s, s.vevo_id !== elozo); elozo = s.vevo_id; return h; }).join('')
      : `<tr><td colspan="12" class="muted">${sorok.length ? 'Nincs a szűrésnek megfelelő sor.' : 'Még nincs árlista sor. Vegyen fel egyet az „+ Új sor” gombbal'
        + (demo ? '.' : ', vagy töltse be a régi Excelt az „Import Excelből” fülön.')}</td></tr>`;
  }

  async function sorFrissit(id, valtozas) {
    try {
      const uj = await api.adat(M, 'sorModosit', id, valtozas);
      const i = sorok.findIndex((s) => s.id === id);
      sorok[i] = uj;
      const tr = $(`#lista tr[data-id="${id}"]`);
      const elso = tr.classList.contains('vevo-elso');
      tr.outerHTML = sorHtml(uj, elso);
      const ujTr = $(`#lista tr[data-id="${id}"]`);
      ujTr.classList.add('mentve-sor');
      setTimeout(() => ujTr.classList.remove('mentve-sor'), 1000);
      ujraszamolSav();
      uzenet('Mentve.');
    } catch (e) { uzenet(e.message, true); rajzol(); }
  }

  $('#lista').addEventListener('change', (e) => {
    const m = e.target.dataset.m;
    const tr = e.target.closest('tr');
    if (!m || !tr) return;
    const id = Number(tr.dataset.id);
    if (['alapar', 'arres', 'km', 'szorzo', 'szallitas'].includes(m)) {
      const v = parseSzam(e.target.value);
      if (Number.isNaN(v)) { uzenet('Számot írjon be (pl. 19 450), vagy hagyja üresen.', true); rajzol(); return; }
      sorFrissit(id, { [m]: v });
    } else sorFrissit(id, { [m]: e.target.value });
  });
  $('#lista').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur();
  });
  $('#lista').addEventListener('click', async (e) => {
    const tr = e.target.closest('tr');
    if (!tr?.dataset.id) return;
    const id = Number(tr.dataset.id);
    if (e.target.dataset.vissza === 'alapar') sorFrissit(id, { alaparVissza: true });
    else if (e.target.dataset.vissza === 'szallitas') sorFrissit(id, { szallitasVissza: true });
    else if (e.target.dataset.rendben) {
      await api.adat(M, 'jelzesTorol', id);
      sorFrissit(id, {});
    } else if (e.target.classList.contains('torol')) {
      if (!confirm('Biztosan törli ezt az árlista sort?')) return;
      await api.adat(M, 'sorTorol', id);
      sorok = sorok.filter((s) => s.id !== id);
      rajzol();
      ujraszamolSav();
    }
  });

  // ---- Szűrők ----
  $('#q').oninput = (e) => { szuro.q = norm(e.target.value.trim()); rajzol(); };
  $('#szTermek').onchange = (e) => { szuro.termek = e.target.value; rajzol(); };
  $('#szMod').onchange = (e) => { szuro.mod = e.target.value; rajzol(); };
  $('#szFuv').onchange = (e) => { szuro.fuvarozo = e.target.value; rajzol(); };
  $('#csakJelzett').onchange = (e) => { szuro.csakJelzett = e.target.checked; rajzol(); };
  $('#csakElavult').onchange = (e) => { szuro.csakElavult = e.target.checked; rajzol(); };

  // ---- Új sor ----
  $('#ujSorGomb').onclick = () => { const u = $('#ujSor'); u.style.display = u.style.display === 'none' ? '' : 'none'; };
  kereso({ el: $('#vevoKereso'), azonosito: 'ujVevo', elemek: vevok, mezok: ['nev', 'telepules', 'kod'],
    cimke: (v) => v.nev, alcimke: (v) => [v.telepules, v.kod].filter(Boolean).join(' · '), placeholder: 'Meglévő vevő keresése...' });
  $('#ujFelvesz').onclick = async () => {
    const szamOk = (id) => { const v = parseSzam($(id).value); if (Number.isNaN(v)) throw new Error('A számmezőkbe számot írjon.'); return v; };
    try {
      const uj = await api.adat(M, 'sorHozzaad', {
        vevoId: Number($('#ujVevo').value) || null,
        telepules: $('#ujTelepules').value, vevoNev: $('#ujVevoNev').value,
        termekId: Number($('#ujTermek').value) || null,
        arres: szamOk('#ujArres'), km: szamOk('#ujKm'), szorzo: szamOk('#ujSzorzo'),
        fuvar_mod: $('#ujMod').value, fuvarozo: $('#ujFuvarozo').value,
      });
      sorok.push(uj);
      sorok = (await api.adat(M, 'kezdoAdatok')).sorok;
      ['#ujArres', '#ujKm', '#ujVevoNev', '#ujTelepules'].forEach((s) => ($(s).value = ''));
      uzenet('Árlista sor felvéve.');
      rajzol();
      ujraszamolSav();
    } catch (e) { uzenet(e.message, true); }
  };

  // ---- Excel ----
  if ($('#excel')) $('#excel').onclick = async () => {
    const l = lathato();
    const v = await api.invoke('modul:arlista-excel', { idk: l.length === sorok.length ? null : l.map((s) => s.id) });
    if (!v.ok) uzenet(v.hiba, true); else uzenet('Mentve: ' + v.file);
  };

  ujraszamolSav();
  rajzol();
}

// ======================= Alapárak =======================

async function alaparak(el, api, { valt }) {
  const termekek = await api.adat(M, 'termekek');
  el.innerHTML = `
    <p>A termékek <strong>alapára</strong> (nettó Ft/t). Ha itt átírja, a <strong>„Újraszámolás mindenkire”</strong> gombbal
      (Árlista fül) frissül az összes vevő ára; az árrés megmarad. A sorokban egyedileg beírt alapár nem változik.</p>
    <p class="muted">Tipp: ha ugyanaz a termék két néven szerepel (elírás), az „Összevonás” a sorait a másik termékhez teszi.</p>
    <div class="kartya"><div class="form wrap" style="margin:0">
      <input id="ujNev" placeholder="Új termék neve *" style="width:280px" />
      <input id="ujAlapar" placeholder="Alapár Ft/t" style="width:140px" />
      <button class="btn" id="ujTermek">Hozzáadás</button></div></div>
    <table class="szerk"><thead><tr><th>Termék</th><th class="jobb">Alapár Ft/t</th><th>Frissítve</th><th class="jobb">Sorok</th><th>Aktív</th><th>Összevonás ezzel</th><th></th></tr></thead>
    <tbody>${termekek.map((t) => `<tr data-id="${t.id}">
      <td><input data-m="nev" value="${esc(t.nev)}" style="width:280px" /></td>
      <td class="jobb"><input data-m="alapar" value="${szamMezo(t.alapar)}" style="width:120px;text-align:right" placeholder="nincs megadva" /></td>
      <td>${esc(t.frissitve || '')}</td><td class="jobb">${t.sorok}</td>
      <td><input type="checkbox" data-m="aktiv" ${t.aktiv ? 'checked' : ''} /></td>
      <td><select data-osszevon><option value="">–</option>${termekek.filter((x) => x.id !== t.id)
        .map((x) => `<option value="${x.id}">${esc(x.nev)}</option>`).join('')}</select></td>
      <td><button class="btn kicsi secondary" data-torol>Törlés</button></td></tr>`).join('')
      || '<tr><td colspan="7" class="muted">Még nincs termék.</td></tr>'}</tbody></table>`;
  const ujra = () => alaparak(el, api, { valt });

  el.querySelector('#ujTermek').onclick = async () => {
    const a = parseSzam(el.querySelector('#ujAlapar').value);
    try {
      if (Number.isNaN(a)) throw new Error('Az alapár szám legyen.');
      await api.adat(M, 'termekHozzaad', { nev: el.querySelector('#ujNev').value, alapar: a });
      uzenet('Termék hozzáadva.');
      ujra();
    } catch (e) { uzenet(e.message, true); }
  };
  el.querySelector('tbody').addEventListener('change', async (e) => {
    const tr = e.target.closest('tr');
    if (!tr?.dataset.id) return;
    const id = Number(tr.dataset.id);
    try {
      if (e.target.dataset.osszevon !== undefined) {
        const cel = Number(e.target.value);
        if (!cel) return;
        const nev = e.target.selectedOptions[0].textContent;
        if (!confirm(`A termék sorai a(z) „${nev}” termékhez kerülnek, ez a termék törlődik. Folytatja?`)) { e.target.value = ''; return; }
        await api.adat(M, 'termekOsszevon', id, cel);
        uzenet('Összevonva.');
        return ujra();
      }
      const m = e.target.dataset.m;
      let v = e.target.type === 'checkbox' ? (e.target.checked ? 1 : 0) : e.target.value;
      if (m === 'alapar') { v = parseSzam(v); if (Number.isNaN(v)) throw new Error('Az alapár szám legyen.'); }
      await api.adat(M, 'termekModosit', id, { [m]: v });
      uzenet(m === 'alapar' ? 'Alapár mentve. Az árlistában az „Újraszámolás mindenkire” gombbal frissítheti a vevők árát.' : 'Mentve.');
      if (m === 'alapar') ujra();
    } catch (err) { uzenet(err.message, true); ujra(); }
  });
  el.querySelector('tbody').addEventListener('click', async (e) => {
    if (e.target.dataset.torol === undefined) return;
    if (!confirm('Biztosan törli ezt a terméket?')) return;
    try { await api.adat(M, 'termekTorol', Number(e.target.closest('tr').dataset.id)); ujra(); } catch (err) { uzenet(err.message, true); }
  });
}

// ======================= Szállítási tábla =======================

async function szallitas(el, api) {
  const b = await api.adat(M, 'beallitas');
  let savok = b.hurkasSavok.map((s) => ({ ...s }));
  const eredetiSavok = JSON.stringify(savok);

  el.innerHTML = `
    ${b.minta ? '<div class="kartya" style="border-left:4px solid var(--sarga)"><strong>A sávok díjai KITALÁLT minta értékek.</strong> Írja át a valódiakra, vagy töltse be őket az importtal.</div>' : ''}
    <div class="stat-racs">
      <div class="kartya">
        <h2 style="margin-top:0">Hurkás szállítás: km-sávok</h2>
        <p class="muted">Egy sávot a felső határa ad meg. A sáv kiválasztásához a km egészre kerekítve számít
          (pl. 150,4 km → 150 → a 126–150 km sáv), ha az alábbi pipa be van kapcsolva. Üres díj = arra a sávra nincs ár (a sor jelzést kap).</p>
        <table class="szerk"><thead><tr><th>Sáv</th><th class="jobb">Felső határ (km)</th><th class="jobb">Díj Ft/t</th><th></th></tr></thead>
          <tbody id="savok"></tbody></table>
        <div class="form"><button class="btn secondary kicsi" id="savUj">+ Sáv hozzáadása</button></div>
        <label style="flex-direction:row;align-items:center;gap:6px"><input type="checkbox" id="kmKerekites" ${b.kmKerekitesSavhoz ? 'checked' : ''} />
          a km egészre kerekítve dönti el a sávot</label>
      </div>
      <div class="kartya">
        <h2 style="margin-top:0">Ömlesztve / más fuvarozó: km × szorzó</h2>
        <p class="muted">Szállítás Ft/t = km × szorzó (Ft/km/t). A szorzó soronként az Árlista fülön írható át.</p>
        <label>Az eredmény kerekítése
          <select id="kerekites" style="width:160px">${[1, 5, 10, 50, 100].map((k) => `<option value="${k}" ${k === b.kerekites ? 'selected' : ''}>${k} Ft-ra</option>`).join('')}</select></label>
        <label style="margin-top:12px">Új sornál felajánlott szorzó <input id="alapSzorzo" value="${b.alapSzorzo ?? ''}" style="width:100px" placeholder="pl. 31" /></label>
        <h2>Saját fuvar</h2><p class="muted">Szállítás = 0 Ft/t.</p>
      </div>
    </div>
    <div class="form"><button class="btn" id="ment">Mentés</button>
      <span class="muted">Mentés után az Árlista fülön az „Újraszámolás mindenkire” gomb frissíti az árakat.</span></div>`;
  const $ = (s) => el.querySelector(s);

  function rajzol() {
    let elozo = 0;
    $('#savok').innerHTML = savok.map((s, i) => {
      const tol = i === 0 ? 0 : elozo + 1; elozo = Number(s.igKm) || elozo;
      return `<tr data-i="${i}"><td>${tol}–${esc(s.igKm ?? '')} km</td>
        <td class="jobb"><input data-m="igKm" value="${s.igKm ?? ''}" style="width:90px;text-align:right" /></td>
        <td class="jobb"><input data-m="dij" value="${szamMezo(s.dij)}" style="width:110px;text-align:right" placeholder="nincs ár" /></td>
        <td><button class="mini" data-torol title="Sáv törlése">×</button></td></tr>`;
    }).join('') || '<tr><td colspan="4" class="muted">Még nincs sáv megadva.</td></tr>';
  }
  $('#savok').addEventListener('change', (e) => {
    const i = Number(e.target.closest('tr').dataset.i);
    const v = parseSzam(e.target.value);
    if (Number.isNaN(v)) { uzenet('Számot írjon be.', true); rajzol(); return; }
    savok[i][e.target.dataset.m] = v;
    if (e.target.dataset.m === 'igKm') savok.sort((a, c) => (a.igKm ?? 1e9) - (c.igKm ?? 1e9));
    rajzol();
  });
  $('#savok').addEventListener('click', (e) => {
    if (e.target.dataset.torol === undefined) return;
    savok.splice(Number(e.target.closest('tr').dataset.i), 1);
    rajzol();
  });
  $('#savUj').onclick = () => {
    const utolso = savok.length ? Number(savok[savok.length - 1].igKm) || 0 : 0;
    savok.push({ igKm: utolso + 25, dij: null });
    rajzol();
  };
  $('#ment').onclick = async () => {
    const sz = parseSzam($('#alapSzorzo').value);
    try {
      if (Number.isNaN(sz)) throw new Error('A szorzó szám legyen.');
      const savValtozott = JSON.stringify(savok) !== eredetiSavok;
      await api.adat(M, 'beallitasMent', { hurkasSavok: savok, kmKerekitesSavhoz: $('#kmKerekites').checked,
        kerekites: Number($('#kerekites').value), alapSzorzo: sz, minta: b.minta && !savValtozott });
      uzenet('Mentve. Az árlistában az „Újraszámolás mindenkire” gombbal frissítheti az árakat.');
      szallitas(el, api);
    } catch (e) { uzenet(e.message, true); }
  };
  rajzol();
}

// ======================= Vevők =======================

async function vevok(el, api) {
  await szerkesztoLista({
    el,
    api,
    mentesKulcs: 'ugyfelarlista-vevok',
    extraHtml: '<p class="muted">Az árlista vevői. A vevő törlésével az összes árlista-sora is törlődik.</p>',
    muveletek: muveletekModulbol(api, M, { elotag: 'vevo' }),
    torlesKerdes: 'A vevő összes árlista-sora is törlődik. Biztosan törli?',
    mezok: [
      { nev: 'telepules', cim: 'Település', szelesseg: '170px' },
      { nev: 'nev', cim: 'Vevő neve', kotelezo: true, szelesseg: '280px' },
      { nev: 'kod', cim: 'Kód', szelesseg: '120px' },
      { nev: 'megjegyzes', cim: 'Megjegyzés', szelesseg: '260px' },
    ],
  });
}

// ======================= Import (csak az asztali programban) =======================

async function importFul(el, api, { valt }) {
  el.innerHTML = `
    <div class="kartya">
      <p><strong>Egyszeri betöltés a régi „Árváltozáskori táblázat” Excelből.</strong> Három lépés: 1) a fájl beolvasása,
        2) a név-változatok egységesítése (javaslatot ad, átírható), 3) mentés.</p>
      <p class="muted">Semmit nem talál ki: a hiányzó km-et, árat, szorzót üresen hagyja és megjelöli (⚠), a szöveges cellákat megjegyzésként megtartja.
        A mentés a korábban importált és a minta sorokat lecseréli, a kézzel felvitt sorok megmaradnak. Mentés előtt biztonsági másolat
        készül az adatbázisról az Adatok mappába. Az import megismételhető; a beállított egységesítést a program megjegyzi.</p>
      <button class="btn" id="beolvas">1. Excel fájl kiválasztása és beolvasása…</button>
    </div>
    <div id="elonezet"></div>`;
  const $ = (s) => el.querySelector(s);
  $('#beolvas').onclick = async () => {
    $('#beolvas').disabled = true;
    const v = await api.invoke('modul:arlista-import-beolvas');
    $('#beolvas').disabled = false;
    if (v.megszakitva) return;
    if (!v.ok) { uzenet(v.hiba, true); return; }
    elonezet($('#elonezet'), api, v, valt);
  };
}

function elonezet(el, api, { fajl, elonezet: e }, valt) {
  const termekNevek = () => [...new Set([...el.querySelectorAll('[data-tnyers]')].map((i) => i.value.trim()).filter(Boolean))];
  const modOpt = (m) => Object.entries({ hurkas: 'Hurkás (km-sáv)', km: 'Km × szorzó', sajat: 'Saját fuvar' })
    .map(([k, v]) => `<option value="${k}" ${k === m ? 'selected' : ''}>${v}</option>`).join('');
  const nincsSav = !e.meglevoSavok.length || e.savokMinta; // nincs még valódi sáv: alapból a fájlból javasolt sávok

  el.innerHTML = `
    <h2>2. Ellenőrzés és egységesítés – ${esc(fajl)}</h2>
    <div class="csempek">
      <div class="csempe"><div class="szam">${e.tetelek}</div>tétel (sor)</div>
      <div class="csempe"><div class="szam">${e.vevok}</div>vevő</div>
      <div class="csempe"><div class="szam">${e.termekValtozatok.length} → <span id="termekDb"></span></div>termék-névváltozat → termék</div>
      <div class="csempe"><div class="szam">${e.fuvarValtozatok.length}</div>fuvarozás-változat</div>
    </div>
    ${e.furcsa.length ? `<div class="kartya"><strong>Nem értelmezhető sorok az Excelben (${e.furcsa.length}):</strong>
      <ul>${e.furcsa.map((f) => `<li>${f.sor}. sor: ${esc(f.ok)}</li>`).join('')}</ul></div>` : ''}

    <h2>Termékek</h2>
    <p class="muted">Az „Egységes név” oszlopban az azonos nevűek egy termék lesznek. Írja át, ha két változat ugyanaz a termék
      (a listából is választhat). A termék alapára a leggyakoribb alapár lesz; az ettől eltérő sorok „egyedi alapárat” kapnak.</p>
    <table class="szerk"><thead><tr><th>Eredeti név az Excelben</th><th class="jobb">Sorok</th><th>Alapár(ak) a fájlban</th><th>Egységes név</th></tr></thead>
      <tbody>${e.termekValtozatok.map((t) => `<tr><td>${esc(t.nyers)}</td><td class="jobb">${t.db}</td>
        <td>${t.alaparak.map((a) => szam(a)).join(', ') || '<span class="hiba-szoveg">nincs</span>'}</td>
        <td><input data-tnyers="${esc(t.nyers)}" value="${esc(t.javaslat)}" list="termekNevLista" style="width:320px;border-color:#c7cbd1;background:#fff" /></td></tr>`).join('')}</tbody></table>
    <datalist id="termekNevLista"></datalist>

    <h2>Fuvarozás módja</h2>
    <p class="muted">Hurkás = km-sáv szerinti díj; Km × szorzó = ömlesztve vagy más fuvarozóval; Saját fuvar = 0. A fuvarozó neve és a megjegyzés (pl. „12 t nyergessel”) külön mezőbe kerül.</p>
    <table class="szerk"><thead><tr><th>Eredeti szöveg</th><th class="jobb">Sorok</th><th>Mód</th><th>Fuvarozó</th><th>Megjegyzés</th></tr></thead>
      <tbody>${e.fuvarValtozatok.map((f, i) => `<tr data-fi="${i}"><td>${esc(f.nyers) || '<span class="hiba-szoveg">(üres)</span>'}</td><td class="jobb">${f.db}</td>
        <td><select data-f="mod">${modOpt(f.javaslat.mod)}</select></td>
        <td><input data-f="fuvarozo" value="${esc(f.javaslat.fuvarozo || '')}" style="width:150px;border-color:#c7cbd1;background:#fff" /></td>
        <td><input data-f="megj" value="${esc(f.javaslat.megj || '')}" style="width:180px;border-color:#c7cbd1;background:#fff" /></td></tr>`).join('')}</tbody></table>

    <h2>Hurkás sávok</h2>
    <label style="flex-direction:row;align-items:center;gap:6px;font-size:16px">
      <input type="checkbox" id="savokMentese" ${nincsSav ? 'checked' : ''} />
      a fájl adataiból javasolt hurkás sávok mentése (25 km-es sávok, sávonként a leggyakoribb díj) ${e.meglevoSavok.length ? '– a jelenlegi sávok helyett' : ''}</label>
    <div id="savJavaslat"></div>

    <h2>3. Összesítés és mentés</h2>
    <div id="osszesites" class="kartya">Számolás…</div>
    <div class="form"><button class="btn nagy" id="ment">Import mentése</button></div>`;
  const $ = (s) => el.querySelector(s);

  const megfeleltetes = () => ({
    termek: Object.fromEntries([...el.querySelectorAll('[data-tnyers]')].map((i) => [i.dataset.tnyers, i.value.trim() || i.dataset.tnyers])),
    fuvar: Object.fromEntries(e.fuvarValtozatok.map((f, i) => {
      const tr = el.querySelector(`tr[data-fi="${i}"]`);
      return [f.nyers, { mod: tr.querySelector('[data-f=mod]').value, fuvarozo: tr.querySelector('[data-f=fuvarozo]').value.trim(), megj: tr.querySelector('[data-f=megj]').value.trim() }];
    })),
  });

  let idozito = null;
  async function proba() {
    const nevek = termekNevek();
    $('#termekDb').textContent = nevek.length;
    $('#termekNevLista').innerHTML = nevek.map((n) => `<option value="${esc(n)}">`).join('');
    const v = await api.invoke('modul:arlista-import-proba', megfeleltetes(), { savokMentese: $('#savokMentese').checked });
    if (!v.ok) { $('#osszesites').innerHTML = `<span class="hiba-szoveg">${esc(v.hiba)}</span>`; return; }
    const o = v.osszesites;
    let elozo = 0;
    $('#savJavaslat').innerHTML = $('#savokMentese').checked ? `<table class="szerk" style="max-width:640px"><thead><tr><th>Sáv</th><th class="jobb">Díj Ft/t</th><th class="jobb">Sorok</th><th>Eltérő díjú sorok</th></tr></thead><tbody>
      ${v.javasoltSavok.map((s) => { const tol = elozo === 0 ? 0 : elozo + 1; elozo = s.igKm; return `<tr><td>${tol}–${s.igKm} km</td>
        <td class="jobb">${s.dij == null ? '<span class="hiba-szoveg">nincs adat</span>' : szam(s.dij)}</td><td class="jobb">${s.db}</td>
        <td>${(s.masok || []).map((m) => `${szam(m.dij)} (${m.db})`).join(', ')}</td></tr>`; }).join('')}</tbody></table>
      <p class="muted">Az eltérő díjú sorok kézi szállítással, jelölve kerülnek be (az áruk nem változik). A sávok utána a Szállítási tábla fülön szerkeszthetők.</p>` : '';
    const sor = (n, szoveg) => (n ? `<li><strong>${n}</strong> ${szoveg}</li>` : '');
    $('#osszesites').innerHTML = `<p><strong>${o.sorok}</strong> sor, <strong>${o.vevok}</strong> vevő, <strong>${o.termekek}</strong> termék kerül be.
      <strong>${o.jelzett}</strong> sor kap figyelmeztetést (⚠, utána az Árlistán „csak figyelmeztetéses” szűrővel nézhetők át):</p><ul>
      ${sor(o.hianyzoKm, 'sorban hiányzik a km')}${sor(o.hianyzoSzorzo, 'sorban hiányzik a szorzó (km × szorzó módnál)')}
      ${sor(o.hianyzoAlapar, 'sorban hiányzik az alapár')}${sor(o.hianyzoSzallitas, 'sorban hiányzik a szállítási költség')}
      ${sor(o.nincsSav, 'sorhoz nincs hurkás sáv')}${sor(o.szovegesArres, 'sorban szöveges az árrés')}
      ${sor(o.elteroAlapar, 'sorban eltér az alapár a termék szokásos alapárától (egyedi alapár)')}
      ${sor(o.elteroSzallitas, 'sorban a fájlbeli szállítás eltér a szabálytól (kézi értékként marad)')}
      ${sor(o.elteroSzamlazasi, 'sorban a fájlbeli számlázási ár nem egyezett az összeggel')}
      ${sor(o.ellenorizendoVevo, 'sornál a vevő azonosítása ellenőrzendő')}</ul>
      <p class="muted">Összesen ${o.kezi} sor szállítása kézi értékként marad meg (újraszámoláskor sem változik).</p>`;
  }
  const kesleltet = () => { clearTimeout(idozito); idozito = setTimeout(proba, 300); };
  el.addEventListener('input', kesleltet);
  el.addEventListener('change', kesleltet);

  $('#ment').onclick = async () => {
    if (!confirm('Menti az importot? A korábban importált és a minta sorok lecserélődnek (a kézzel felvitt sorok megmaradnak). Előtte biztonsági másolat készül.')) return;
    $('#ment').disabled = true;
    const v = await api.invoke('modul:arlista-import-ment', megfeleltetes(), { savokMentese: $('#savokMentese').checked });
    $('#ment').disabled = false;
    if (!v.ok) { uzenet(v.hiba, true); return; }
    uzenet(`Import kész: ${v.osszesites.sorok} sor, ${v.osszesites.vevok} vevő.` + (v.mentes ? ` Biztonsági másolat: ${v.mentes}` : ''));
    valt('arlista');
  };
  proba();
}
