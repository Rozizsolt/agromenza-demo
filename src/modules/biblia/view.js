// Biblia képernyő. Itt NINCS SQL: minden az adat.js függvényein át (api.adat('biblia', ...)).
import { esc, ft, szam, parseSzam, uzenet, ma } from '../../renderer/lib/seged.js';
import { racs } from '../../renderer/lib/racs.js';
import { kereso } from '../../renderer/lib/kereso.js';
import { het, hetfo, eltol, datumbol } from '../../renderer/lib/het.js';

const szamF = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 0 });
const kmF = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 1 });
const n0 = (x) => (x == null ? '' : szamF.format(Math.round(x)));
const datumHu = (s) => (s ? s.replace(/-/g, '. ') + '.' : '');
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// A választott dátum és tonna a program újranyitásáig megmarad.
const allapot = { datum: ma(), tonna: 25, keres: '', termek: '' };

export async function render(el, api) {
  el.innerHTML = `
    <h1>Biblia</h1>
    <div class="kartya biblia-fej">
      <label>Árak ezen a napon<input type="date" id="bDatum" value="${esc(allapot.datum)}" /></label>
      <label>Számolás ennyi tonnára<input id="bTonna" value="${esc(szam(allapot.tonna))}" style="width:110px" /></label>
      <label style="flex:1;min-width:220px">Keresés (név, település, kód, termék)<input id="bKeres" value="${esc(allapot.keres)}" placeholder="Kezdjen el gépelni..." /></label>
      <label>Termék<select id="bTermek"><option value="">Mind</option></select></label>
      <div class="biblia-gombok">
        <button class="btn secondary" id="bGyari">Gyári árak</button>
        <button class="btn secondary" id="bUj">+ Új sor</button>
      </div>
    </div>
    <div id="bJelzes"></div>
    <div id="bPanel"></div>
    <div id="bTabla"><p class="muted">Betöltés...</p></div>`;

  const q = (s) => el.querySelector(s);
  let adat = null;          // a lista() eredménye
  let panel = null;         // 'gyari' | 'uj' | null

  async function betolt() {
    try {
      adat = await api.adat('biblia', 'lista', { datum: allapot.datum, tonna: allapot.tonna });
    } catch (e) { uzenet(e.message, true); return; }
    const sel = q('#bTermek');
    sel.innerHTML = '<option value="">Mind</option>' + adat.termekek.map((t) => `<option value="${t.id}">${esc(t.nev)}</option>`).join('');
    sel.value = allapot.termek;
    jelzes();
    tabla();
    if (panel === 'gyari') gyariPanel();
  }

  function jelzes() {
    const ma_ = ma();
    const reszek = [];
    if (adat.ideiglenesSzallitas)
      reszek.push('A <strong>szállítási díj ideiglenes</strong> (km × 50 Ft/t), a valódi szabály (termék, tonna, távolság) később kerül be.');
    if (allapot.datum !== ma_)
      reszek.push(`A <strong>${datumHu(allapot.datum)}</strong> napon érvényes árak látszanak. Az itt beírt árrés és gyári ár ettől a naptól érvényes.`);
    q('#bJelzes').innerHTML = reszek.length ? `<p class="biblia-jelzes">${reszek.join('<br>')}</p>` : '';
  }

  function szurt() {
    const szavak = norm(allapot.keres).split(/\s+/).filter(Boolean);
    return adat.sorok.filter((s) => (!allapot.termek || String(s.termek_id) === allapot.termek)
      && szavak.every((w) => [s.nev, s.telepules, s.kod, s.termek].some((m) => norm(m).includes(w))));
  }

  function gyarCella(s, t) {
    const g = s.gyarak[t.id];
    if (g.gyari == null) return `<td class="gyar nincs"><span class="muted">nincs ár</span></td>`;
    // A km gombként látszik, kattintásra szerkeszthető; ha hiányzik, rögtön beírható mező.
    const kmResz = g.km == null
      ? `<input class="km hianyzik" data-gyar="${t.id}" placeholder="km?" title="Távolság: ${esc(t.telepules)} – ${esc(s.telepules)} (km)" />`
      : `<button class="km-gomb" data-gyar="${t.id}" title="Távolság: ${esc(t.telepules)} – ${esc(s.telepules)}. Kattintson a módosításhoz.">${esc(kmF.format(g.km))} km</button>`;
    const vegar = g.vegar == null ? '<span class="muted kis">írja be a km-t</span>' : n0(g.vegar);
    const cim = [`Gyári ár: ${n0(g.gyari)} Ft/t${g.kitalalt ? ' (BECSÜLT, nem valódi gyári ár)' : ''}${g.gyariTol ? `, ${datumHu(g.gyariTol)}-tól` : ''}`,
      `Árrés: ${n0(s.arres ?? 0)} Ft/t`, `Szállítás: ${g.szallitas == null ? '–' : n0(g.szallitas) + ' Ft/t'} (${g.szallitasMagyarazat})`].join('\n');
    return `<td class="gyar ${s.legolcsobb === t.id ? 'legolcsobb' : ''}" title="${esc(cim)}">
      <div class="vegar">${vegar}</div>
      <div class="bontas">${g.kitalalt ? '<span class="becsult">*</span>' : ''}${n0(g.gyari)} + ${g.szallitas == null ? '?' : n0(g.szallitas)} · ${kmResz}</div></td>`;
  }

  function sorHtml(s, elsoAzUgyfelnel) {
    return `<tr data-id="${s.id}" class="${elsoAzUgyfelnel ? 'uj-ugyfel' : ''}">
      <td class="ugyfel">${elsoAzUgyfelnel ? `<div class="telepules">${esc(s.telepules)}</div>${esc(s.nev)}${s.kod ? `<div class="muted kis">${esc(s.kod)}</div>` : ''}` : ''}</td>
      <td class="termek">${esc(s.termek)}${s.fuvar_mod || s.megjegyzes ? `<div class="muted kis">${esc([s.fuvar_mod, s.megjegyzes].filter(Boolean).join(' · '))}</div>` : ''}</td>
      <td class="arres"><input class="arres" value="${s.arres == null ? '' : esc(n0(s.arres))}" placeholder="–"
        title="${s.arresTol ? `Ez az árrés ${datumHu(s.arresTol)}-tól érvényes.` : 'Még nincs árrés megadva.'} Átírva a fejléc dátumától érvényes." /></td>
      ${adat.telephelyek.map((t) => gyarCella(s, t)).join('')}
      <td class="rendeles"><button class="btn kicsi kiemelt rendel">Rendelés</button></td>
    </tr>`;
  }

  function tabla() {
    if (!adat.sorok.length) {
      q('#bTabla').innerHTML = `<div class="kartya"><strong>A Biblia még üres.</strong>
        <p>Robi árlistájának betöltése után itt lesz minden ügyfél, aki valaha rendelt, a rendelt termékeivel. Új sort a „+ Új sor” gombbal is fel lehet venni.</p></div>`;
      return;
    }
    const sorok = szurt();
    const MAX = 400; // ennyi sor fér kényelmesen egy képernyőre; szűréssel szűkíthető
    let elozo = null;
    const html = sorok.slice(0, MAX).map((s) => { const elso = s.ugyfel_id !== elozo; elozo = s.ugyfel_id; return sorHtml(s, elso); }).join('');
    q('#bTabla').innerHTML = `
      <p class="muted kis" style="margin:4px 0 6px">${sorok.length} sor (${new Set(sorok.map((s) => s.ugyfel_id)).size} ügyfél)${sorok.length > MAX ? ` · az első ${MAX} látszik, szűkítsen a keresővel` : ''}.
        Végár = gyári ár + árrés + szállítás (nettó Ft/t); alatta: gyári ár + szállítás · km. <span class="legolcsobb-minta">zöld</span> = a legolcsóbb gyár. Részletek: vigye az egeret a cellára.</p>
      <div class="biblia-keret"><table class="biblia">
        <thead><tr><th>Település / megrendelő</th><th>Termék</th><th class="jobb">Árrés<div class="kis">Ft/t</div></th>
          ${adat.telephelyek.map((t) => `<th class="jobb">${esc(t.nev)}<div class="kis">végár Ft/t</div></th>`).join('')}<th></th></tr></thead>
        <tbody>${html || `<tr><td colspan="${4 + adat.telephelyek.length}" class="muted">Nincs találat.</td></tr>`}</tbody>
      </table></div>`;
  }

  // Egy sor frissítése mentés után (a többi sor nem változik, kivéve a km-et: az több sort is érinthet).
  async function sorFrissit(id) {
    const uj = await api.adat('biblia', 'sor', id, { datum: allapot.datum, tonna: allapot.tonna });
    const i = adat.sorok.findIndex((s) => s.id === id);
    if (i >= 0) adat.sorok[i] = uj;
    const tr = q(`tr[data-id="${id}"]`);
    if (tr) {
      const tmp = document.createElement('tbody');
      tmp.innerHTML = sorHtml(uj, tr.classList.contains('uj-ugyfel'));
      const ujTr = tmp.firstElementChild;
      // az ügyfél neve/települése az első sorban marad
      ujTr.children[0].innerHTML = tr.children[0].innerHTML;
      tr.replaceWith(ujTr);
      ujTr.classList.add('mentve-sor');
      setTimeout(() => ujTr.classList.remove('mentve-sor'), 1200);
    }
  }

  // ---------- Események ----------

  q('#bDatum').addEventListener('change', (e) => {
    if (!e.target.value) { e.target.value = allapot.datum; return; }
    allapot.datum = e.target.value; betolt();
  });
  q('#bTonna').addEventListener('change', (e) => {
    const t = parseSzam(e.target.value);
    if (!(t > 0)) { uzenet('A tonna legyen pozitív szám.', true); e.target.value = szam(allapot.tonna); return; }
    allapot.tonna = t; betolt();
  });
  let kesleltet = null;
  q('#bKeres').addEventListener('input', (e) => { allapot.keres = e.target.value; clearTimeout(kesleltet); kesleltet = setTimeout(tabla, 150); });
  q('#bTermek').addEventListener('change', (e) => { allapot.termek = e.target.value; tabla(); });
  q('#bGyari').addEventListener('click', () => { panel = panel === 'gyari' ? null : 'gyari'; panel ? gyariPanel() : (q('#bPanel').innerHTML = ''); });
  q('#bUj').addEventListener('click', () => { panel = panel === 'uj' ? null : 'uj'; panel ? ujSorPanel() : (q('#bPanel').innerHTML = ''); });

  const tablaEl = q('#bTabla');
  tablaEl.addEventListener('change', async (e) => {
    const tr = e.target.closest('tr[data-id]');
    if (!tr) return;
    const id = Number(tr.dataset.id);
    const s = adat.sorok.find((x) => x.id === id);
    const v = parseSzam(e.target.value);
    if (Number.isNaN(v)) { uzenet('Számot írjon be.', true); e.target.value = ''; return; }
    try {
      if (e.target.classList.contains('arres')) {
        await api.adat('biblia', 'arresMent', id, allapot.datum, v);
        uzenet(allapot.datum === ma() ? 'Árrés mentve.' : `Árrés mentve, ${datumHu(allapot.datum)}-tól érvényes.`);
        await sorFrissit(id);
      } else if (e.target.classList.contains('km')) {
        await api.adat('biblia', 'kmMent', Number(e.target.dataset.gyar), s.telepules, v);
        uzenet('Távolság mentve.');
        const erintett = adat.sorok.filter((x) => x.telepules === s.telepules).map((x) => x.id);
        for (const x of erintett) await sorFrissit(x);
      }
    } catch (err) { uzenet(err.message, true); }
  });
  tablaEl.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur(); });
  tablaEl.addEventListener('click', (e) => {
    const kmGomb = e.target.closest('.km-gomb');
    if (kmGomb) {
      const inp = document.createElement('input');
      inp.className = 'km';
      inp.dataset.gyar = kmGomb.dataset.gyar;
      inp.value = kmGomb.textContent.replace(' km', '');
      kmGomb.replaceWith(inp);
      inp.focus(); inp.select();
      inp.addEventListener('blur', () => { if (inp.isConnected && inp.value === inp.defaultValue) sorFrissit(Number(inp.closest('tr').dataset.id)); });
      inp.defaultValue = inp.value;
      return;
    }
    if (!e.target.classList.contains('rendel')) return;
    const s = adat.sorok.find((x) => x.id === Number(e.target.closest('tr').dataset.id));
    rendelesAblak(api, s, adat.telephelyek);
  });

  // ---------- Gyári árak panel ----------

  async function gyariPanel() {
    const p = q('#bPanel');
    let g;
    try { g = await api.adat('biblia', 'gyariArak', allapot.datum); } catch (e) { uzenet(e.message, true); return; }
    const ar = new Map(g.arak.map((a) => [`${a.termek_id}|${a.telephely_id}`, a]));
    p.innerHTML = `<div class="kartya ervenyesseg">
      <div style="display:flex;justify-content:space-between;gap:12px;align-items:baseline;flex-wrap:wrap">
        <strong>Gyári árak (nettó Ft/t), ${datumHu(allapot.datum)} napon</strong>
        <button class="btn secondary kicsi" id="gyBezar">Bezárás</button></div>
      <p class="muted kis" style="margin:6px 0 10px">Az itt beírt ár <strong>${datumHu(allapot.datum)}-tól</strong> érvényes, amíg újabb nem jön (a korábbi napok ára nem változik).
        Más naptól érvényes árhoz előbb a fejlécben állítsa át a dátumot. Üres cella = ebből a gyárból nem kapható.
        <span class="becsult">*</span> sárga = becsült ár (még nincs valódi gyári árlista). Excelből kimásolt tartomány beilleszthető.
        ${g.kesobbiValtozasok.length ? `<br>Későbbi, előre felvitt árváltozás: ${g.kesobbiValtozasok.map(datumHu).join(', ')}.` : ''}</p>
      <div id="gyRacs"></div></div>`;
    racs({
      el: p.querySelector('#gyRacs'),
      sorok: g.termekek,
      oszlopok: g.telephelyek,
      sorFejlec: 'Termék',
      ertek: (termekId, telId) => ar.get(`${termekId}|${telId}`)?.ar ?? null,
      osztaly: (termekId, telId) => (ar.get(`${termekId}|${telId}`)?.kitalalt ? 'kitalalt' : ''),
      info: (termekId, telId) => { const a = ar.get(`${termekId}|${telId}`); return a ? `${datumHu(a.tol)}-tól${a.kitalalt ? ', becsült ár' : ''}` : ''; },
      ment: async (valtozasok) => {
        await api.adat('biblia', 'gyariArMent', allapot.datum, valtozasok.map((v) => ({ telephelyId: v.oszlopId, termekId: v.sorId, ertek: v.ertek })));
        adat = await api.adat('biblia', 'lista', { datum: allapot.datum, tonna: allapot.tonna });
        tabla();
      },
    });
    p.querySelector('#gyBezar').onclick = () => { panel = null; p.innerHTML = ''; };
  }

  // ---------- Új sor panel ----------

  async function ujSorPanel() {
    const p = q('#bPanel');
    const ugyfelek = await api.adat('biblia', 'ugyfelek');
    p.innerHTML = `<div class="kartya">
      <div style="display:flex;justify-content:space-between;gap:12px;align-items:baseline"><strong>Új sor a Bibliába</strong>
        <button class="btn secondary kicsi" id="ujBezar">Bezárás</button></div>
      <div class="form wrap" style="align-items:flex-end">
        <label style="min-width:320px">Ügyfél<div id="ujUgyfel"></div></label>
        <label class="pipa"><input type="checkbox" id="ujUgyfelUj" /> új ügyfél</label>
      </div>
      <div class="form wrap" id="ujUgyfelMezok" hidden>
        <input id="ujNev" placeholder="Ügyfél neve *" style="width:260px" />
        <input id="ujTelepules" placeholder="Település *" style="width:200px" />
        <input id="ujKod" placeholder="Kód (nem kötelező)" style="width:160px" />
      </div>
      <div class="form wrap" style="align-items:flex-end">
        <label>Termék<select id="ujTermek"><option value="">– válasszon –</option>
          ${adat.termekek.map((t) => `<option value="${t.id}">${esc(t.nev)}</option>`).join('')}<option value="uj">+ új termék...</option></select></label>
        <label id="ujTermekNevL" hidden>Új termék neve<input id="ujTermekNev" /></label>
        <label>Árrés (Ft/t)<input id="ujArres" style="width:120px" /></label>
        <button class="btn" id="ujMent">Hozzáadás</button>
      </div></div>`;
    kereso({ el: p.querySelector('#ujUgyfel'), elemek: ugyfelek, mezok: ['nev', 'telepules', 'kod'], azonosito: 'ujUgyfelId',
      cimke: (u) => `${u.nev} (${u.telepules})`, alcimke: (u) => u.kod || '' });
    p.querySelector('#ujUgyfelUj').onchange = (e) => {
      p.querySelector('#ujUgyfelMezok').hidden = !e.target.checked;
      p.querySelector('#ujUgyfel').style.opacity = e.target.checked ? 0.4 : 1;
    };
    p.querySelector('#ujTermek').onchange = (e) => { p.querySelector('#ujTermekNevL').hidden = e.target.value !== 'uj'; };
    p.querySelector('#ujBezar').onclick = () => { panel = null; p.innerHTML = ''; };
    p.querySelector('#ujMent').onclick = async () => {
      const ujUgyfel = p.querySelector('#ujUgyfelUj').checked;
      const termek = p.querySelector('#ujTermek').value;
      const arres = parseSzam(p.querySelector('#ujArres').value);
      if (Number.isNaN(arres)) { uzenet('Az árrés legyen szám.', true); return; }
      try {
        const id = await api.adat('biblia', 'sorHozzaad', {
          ugyfel_id: ujUgyfel ? null : Number(p.querySelector('#ujUgyfelId').value) || null,
          ugyfel: ujUgyfel ? { nev: p.querySelector('#ujNev').value, telepules: p.querySelector('#ujTelepules').value, kod: p.querySelector('#ujKod').value } : null,
          termek_id: termek && termek !== 'uj' ? Number(termek) : null,
          termek_nev: termek === 'uj' ? p.querySelector('#ujTermekNev').value : null,
          arres, datum: allapot.datum,
        });
        uzenet('Hozzáadva a Bibliához.');
        panel = null; p.innerHTML = '';
        await betolt();
        q(`tr[data-id="${id}"]`)?.scrollIntoView({ block: 'center' });
      } catch (e) { uzenet(e.message, true); }
    };
  }

  await betolt();
}

// ---------- Rendelés ablak (a képernyőn belül, nem új ablak) ----------

function rendelesAblak(api, s, telephelyek) {
  const ma_ = ma();
  const ez = hetfo(new Date());
  const hetek = Array.from({ length: 12 }, (_, i) => het(eltol(ez, 7 * i)));
  const all = { tonna: allapot.tonna, telephelyId: s.legolcsobb, arDatum: allapot.datum, sor: s };

  const hatter = document.createElement('div');
  hatter.className = 'ablak-hatter';
  hatter.innerHTML = `<div class="ablak" role="dialog" aria-label="Új rendelés">
    <h2 style="margin-top:0">Új rendelés</h2>
    <p style="margin:0 0 12px"><strong>${esc(s.nev)}</strong> · ${esc(s.telepules)}${s.kod ? ` · ${esc(s.kod)}` : ''}<br>Termék: <strong>${esc(s.termek)}</strong></p>
    <div class="form wrap">
      <label>Mennyiség (tonna)<input id="rTonna" value="${esc(szam(all.tonna))}" style="width:120px" /></label>
      <label>Megrendelés leadásának napja<input type="date" id="rLeadas" value="${ma_}" /></label>
      <label>Szállítás hete<select id="rHet">${hetek.map((h, i) => `<option value="${h.tol}" ${i === 1 ? 'selected' : ''}>${esc(h.cimke)}${i === 0 ? ' – ez a hét' : i === 1 ? ' – jövő hét' : ''}</option>`).join('')}</select></label>
    </div>
    <p class="muted kis" style="margin:0 0 6px">A pontos szállítási nap később, a Rendelések oldalon adható meg. Az árak a ${datumHu(all.arDatum)} napon érvényes áron rögzülnek.</p>
    <table class="belso gyar-valaszto"><thead><tr><th></th><th>Gyár</th><th class="jobb">Gyári ár</th><th class="jobb">Árrés</th><th class="jobb">Szállítás</th><th class="jobb">km</th><th class="jobb">Végár Ft/t</th><th class="jobb">Összesen</th></tr></thead>
      <tbody id="rGyarak"></tbody></table>
    <label style="margin-top:12px">Megjegyzés<input id="rMegj" placeholder="nem kötelező" /></label>
    <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:16px">
      <button class="btn secondary" id="rMegse">Mégse</button>
      <button class="btn" id="rMent">Rendelés rögzítése</button>
    </div></div>`;
  document.body.appendChild(hatter);
  const q = (x) => hatter.querySelector(x);

  function gyarak() {
    const s2 = all.sor;
    q('#rGyarak').innerHTML = telephelyek.map((t) => {
      const g = s2.gyarak[t.id];
      const lehet = g && g.vegar != null;
      return `<tr class="${lehet ? '' : 'szurke-sor'} ${all.telephelyId === t.id ? 'valasztott' : ''}">
        <td><input type="radio" name="rGyar" value="${t.id}" ${lehet ? '' : 'disabled'} ${all.telephelyId === t.id ? 'checked' : ''} /></td>
        <td>${esc(t.nev)}${s2.legolcsobb === t.id ? ' <span class="cimke">legolcsóbb</span>' : ''}</td>
        <td class="jobb">${g?.gyari == null ? '<span class="muted">nincs ár</span>' : n0(g.gyari) + (g.kitalalt ? '*' : '')}</td>
        <td class="jobb">${n0(s2.arres ?? 0)}</td>
        <td class="jobb">${g?.szallitas == null ? '–' : n0(g.szallitas)}</td>
        <td class="jobb">${g?.km == null ? '<span class="muted">?</span>' : kmF.format(g.km)}</td>
        <td class="jobb"><strong>${lehet ? n0(g.vegar) : '–'}</strong></td>
        <td class="jobb">${lehet ? ft(g.vegar * all.tonna) : '–'}</td></tr>`;
    }).join('');
  }

  async function ujraszamol() {
    try {
      all.sor = await api.adat('biblia', 'sor', s.id, { datum: all.arDatum, tonna: all.tonna });
      if (!all.sor.gyarak[all.telephelyId]?.vegar) all.telephelyId = all.sor.legolcsobb;
      gyarak();
    } catch (e) { uzenet(e.message, true); }
  }

  const bezar = () => { hatter.remove(); document.removeEventListener('keydown', esc_); };
  const esc_ = (e) => { if (e.key === 'Escape') bezar(); };
  document.addEventListener('keydown', esc_);
  q('#rMegse').onclick = bezar;
  hatter.addEventListener('mousedown', (e) => { if (e.target === hatter) bezar(); });
  q('#rGyarak').addEventListener('change', (e) => { if (e.target.name === 'rGyar') { all.telephelyId = Number(e.target.value); gyarak(); } });
  q('#rTonna').addEventListener('change', (e) => {
    const t = parseSzam(e.target.value);
    if (!(t > 0)) { uzenet('A tonna legyen pozitív szám.', true); e.target.value = szam(all.tonna); return; }
    all.tonna = t; ujraszamol();
  });
  q('#rMent').onclick = async () => {
    try {
      await api.adat('rendelesek', 'letrehoz', {
        sorId: s.id, telephelyId: all.telephelyId, tonna: all.tonna,
        leadas_napja: q('#rLeadas').value, szallitasi_het: q('#rHet').value, ar_datum: all.arDatum, megjegyzes: q('#rMegj').value,
      });
      const h = het(datumbol(q('#rHet').value));
      uzenet(`Rendelés rögzítve: ${h.ev}. ${h.szam}. hét.`);
      bezar();
    } catch (e) { uzenet(e.message, true); }
  };
  gyarak();
  q('#rTonna').focus();
}
