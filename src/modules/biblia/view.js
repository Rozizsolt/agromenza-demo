// Biblia képernyő. Itt NINCS SQL: minden az adat.js függvényein át (api.adat('biblia', ...)).
import { esc, ft, szam, parseSzam, uzenet, ma } from '../../renderer/lib/seged.js';
import { kereso } from '../../renderer/lib/kereso.js';
import { het, hetfo, eltol, datumbol } from '../../renderer/lib/het.js';

const szamF = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 0 });
const kmF = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 1 });
const n0 = (x) => (x == null ? '' : szamF.format(Math.round(x)));
const datumHu = (s) => (s ? s.replace(/-/g, '. ') + '.' : '');
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// A tonna és a szűrők a program újranyitásáig megmaradnak. A dátum minden megnyitáskor a mai nap,
// és ha nem kézzel választották, éjfél után magától átáll az új napra (ne rögzüljön régi napi áron rendelés, árrés).
const allapot = { datum: ma(), kezi: false, tonna: 25, keres: '', termek: '', csakLegolcsobb: false };
// Rendezés Település vagy Vevő szerint (fejlécre kattintva); a program megjegyzi (beallitasok: rendezes:biblia).
// Egy vevő termékei és egy termék gyár-sorai mindig együtt maradnak.
const abc = new Intl.Collator('hu', { sensitivity: 'base', numeric: true });
const RENDEZES = {
  telepules: (a, b) => abc.compare(a.telepules, b.telepules) || abc.compare(a.nev, b.nev),
  nev: (a, b) => abc.compare(a.nev, b.nev) || abc.compare(a.telepules, b.telepules),
};
let rendezes = null;
// Melyik gyár neve félkövér egy termék gyársorai közül (Zsolt, 12-13: egyelőre a legolcsóbb, később változhat):
// 'legolcsobb' = a legfelső (a sorok számlázási ár szerint növekvők), 'szokasos' = ahonnan Robi árlistájában szerepelt.
const FELKOVER_GYAR = 'legolcsobb';
const felkoverGyar = (g, i) => (FELKOVER_GYAR === 'legolcsobb' ? i === 0 && g.vegar != null : !!g.szokasos);

export async function render(el, api) {
  allapot.datum = ma();
  allapot.kezi = false;
  el.innerHTML = `
    <h1>Biblia</h1>
    <div class="kartya biblia-fej">
      <label>Árak ezen a napon<input type="date" id="bDatum" value="${esc(allapot.datum)}" /></label>
      <label>Számolás ennyi tonnára<input id="bTonna" value="${esc(szam(allapot.tonna))}" style="width:110px" /></label>
      <label style="flex:1;min-width:220px">Keresés (vevő, település, termék, megjegyzés)<input id="bKeres" value="${esc(allapot.keres)}" placeholder="Kezdjen el gépelni..." /></label>
      <label>Termék<select id="bTermek"><option value="">Mind</option></select></label>
      <label class="pipa"><input type="checkbox" id="bLegolcsobb" ${allapot.csakLegolcsobb ? 'checked' : ''} /> csak a legolcsóbb gyár</label>
      <div class="biblia-gombok">
        <button class="btn secondary" id="bExcel" title="A képernyőn látszó sorok Excelben, Robi eredeti árlistájának formájában (fekvő, minden oldalon fejléc)">Exportálás Excelbe</button>
        <button class="btn secondary" id="bGyari">Gyári árak</button>
        <button class="btn secondary" id="bUj">+ Új sor</button>
      </div>
    </div>
    <div id="bJelzes"></div>
    <div id="bPanel"></div>
    <div id="bTabla"><p class="muted">Betöltés...</p></div>`;

  const q = (s) => el.querySelector(s);
  let adat = null;          // a lista() eredménye
  let panel = null;         // 'uj' | null

  async function betolt() {
    try {
      adat = await api.adat('biblia', 'lista', { datum: allapot.datum, tonna: allapot.tonna });
    } catch (e) { uzenet(e.message, true); return; }
    const sel = q('#bTermek');
    sel.innerHTML = '<option value="">Mind</option>' + adat.termekek.map((t) => `<option value="${t.id}">${esc(t.nev)}</option>`).join('');
    sel.value = allapot.termek;
    jelzes();
    tabla();
  }

  function jelzes() {
    const ma_ = ma();
    const reszek = [];
    if (allapot.datum !== ma_)
      reszek.push(`A <strong>${datumHu(allapot.datum)}</strong> napon érvényes árak látszanak. Az itt beírt árrés ettől a naptól érvényes.`);
    q('#bJelzes').innerHTML = reszek.length ? `<p class="biblia-jelzes">${reszek.join('<br>')}</p>` : '';
  }

  function szurt() {
    const szavak = norm(allapot.keres).split(/\s+/).filter(Boolean);
    const elojel = rendezes.irany === 'le' ? -1 : 1;
    const f = RENDEZES[rendezes.kulcs] || RENDEZES.telepules;
    // termékre szűrve a termék nélküli (üres) vevők nem látszanak
    return [...adat.sorok, ...(allapot.termek ? [] : adat.uresUgyfelek || [])].filter((s) => (!allapot.termek || String(s.termek_id) === allapot.termek)
      && szavak.every((w) => [s.nev, s.telepules, s.kod, s.termek, s.ugyfelMegjegyzes].some((m) => norm(m).includes(w))))
      .sort((a, b) => elojel * f(a, b) || a.ugyfel_id - b.ugyfel_id || abc.compare(a.termek, b.termek));
  }

  // Egy ügyfél-termék sor gyárai, amelyekből a termék kapható (van gyári ára), a legolcsóbb elöl.
  function gyarSorai(s) {
    const l = adat.telephelyek.map((t) => ({ t, g: s.gyarak[t.id] })).filter((x) => x.g.gyari != null);
    l.sort((x, y) => (x.g.vegar ?? Infinity) - (y.g.vegar ?? Infinity));
    return allapot.csakLegolcsobb ? l.slice(0, 1) : l;
  }

  // A fuvarozás módja vevő + termék szerint egy: minden gyár sorában ugyanaz, bármelyikben átírva mindegyikben változik.
  function modValaszto(s) {
    const alap = s.termekAlapMod || '–';
    // Az első sor maga a termék alapmódja, ezért a listában még egyszer nem szerepel (különben kétszer látszana).
    const modok = adat.fuvarModok.filter((m) => m !== s.termekAlapMod);
    if (s.fuvarModSoron && s.fuvarModSoron !== s.termekAlapMod && !modok.includes(s.fuvarModSoron)) modok.push(s.fuvarModSoron);
    return `<select class="mod ${s.fuvarModSoron ? 'sajat' : ''}" title="Ennél a vevőnél erre a termékre minden gyárnál ugyanaz. Első sor = a termék alapértelmezett módja (${esc(alap)}, Termékek oldal). Saját fuvarnál a szállítás 0 Ft.">
      <option value="">${esc(alap)}</option>
      ${modok.map((m) => `<option value="${esc(m)}" ${s.fuvarModSoron === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select>`;
  }

  // Árrés cella. Közvetítő nélkül egy szám. Közvetítővel „4000 + 1000 Kapás S.” (Zsolt, 12-20): a mi részünk + a jutalék(ok); az ár alapja az összeg.
  // Ha a közvetítő nem a teljes jutalékot kapja, a neve mellett szürkén a kifizetendő rész (pl. 500) látszik; a nálunk maradó összeg a súgóban.
  function arresCella(s, arresCim) {
    if (!s.kozvetitok?.length)
      return `<input class="arres" value="${s.arres == null ? '' : esc(n0(s.arres))}" placeholder="–" title="${esc(arresCim)}" />`;
    const nalunk = s.nalunkMarad != null && s.nalunkMarad !== s.sajatArres
      ? `\nÖsszes árrés: ${n0(s.arres)} Ft/t. Nálunk marad: ${n0(s.nalunkMarad)} Ft/t (a közvetítők jutalékából csak a kifizetendő részt kapják meg).` : s.arres != null ? `\nÖsszes árrés: ${n0(s.arres)} Ft/t.` : '';
    const reszek = s.kozvetitok.map((x) => {
      const reszleges = x.szazalek < 100 && x.jutalek > 0;
      const cim = `${x.teljesNev}: jutalék ${n0(x.jutalek)} Ft/t, kifizetési arány ${n0(x.szazalek)}%${x.jutalek > 0 ? `, ebből kifizetendő ${n0(x.kifizetendo)} Ft/t` : ''}`;
      return `<span class="plusz">+</span><input class="jutalek" data-kozv="${x.id}" value="${x.jutalek ? esc(n0(x.jutalek)) : ''}" placeholder="0" title="${esc(cim)}" />
        <span class="kozv-nev" title="${esc(cim)}">${esc(x.nev)}${reszleges ? ` <span class="kozv-kifiz">(kifiz. ${n0(x.kifizetendo)})</span>` : ''}</span>`;
    }).join('');
    return `<input class="arres arres-sajat" value="${s.sajatArres == null ? '' : esc(n0(s.sajatArres))}" placeholder="–" title="${esc('Mi árrésünk (Ft/t).' + (s.arresTol ? ` Érvényes ${datumHu(s.arresTol)}-tól.` : '') + nalunk)}" />${reszek}`;
  }

  // Egy ügyfél-termék csoport: <tbody>, soronként egy gyár.
  function csoportHtml(s, elsoAzUgyfelnel) {
    const gyarak = s.ures ? [] : gyarSorai(s);
    const fej = (i) => `
      <td class="telepules">${elsoAzUgyfelnel && i === 0 ? esc(s.telepules) : ''}</td>
      <td class="nev">${elsoAzUgyfelnel && i === 0 ? esc(s.nev) : ''}</td>
      <td class="jegyzet">${elsoAzUgyfelnel && i === 0 ? esc(s.kod || '') : ''}</td>
      <td class="ugyfel-megj">${elsoAzUgyfelnel && i === 0 ? `<input class="ugyfel-megj" value="${esc(s.ugyfelMegjegyzes)}" placeholder="megjegyzés..." title="Rövid megjegyzés a vevőhöz" />` : ''}</td>
      <td class="termek">${i === 0 ? esc(s.termek) + (s.fuvarozo || s.megjegyzes ? `<div class="muted kis">${esc([s.fuvarozo, s.megjegyzes].filter(Boolean).join(' · '))}</div>` : '') : ''}</td>`;
    if (s.ures)
      return `<tbody data-ugyfel="${s.ugyfel_id}" class="uj-ugyfel ures-ugyfel"><tr>${fej(0).replace('<td class="termek"></td>', '')}
        <td class="termek"><button class="btn secondary kicsi uj-termek" title="Termék hozzáadása ennek a vevőnek">+ Termék</button></td>
        <td colspan="8" class="muted kis">Még nincs terméke a Bibliában.</td></tr></tbody>`;
    if (!gyarak.length)
      return `<tbody data-sor="${s.id}" class="${elsoAzUgyfelnel ? 'uj-ugyfel' : ''}"><tr>${fej(0)}
        <td colspan="8" class="muted">Ehhez a termékhez egy gyárból sincs ár ezen a napon (Termékek oldal).</td></tr></tbody>`;
    const sajat = s.fuvar_mod === adat.sajatFuvar; // saját fuvarnál nem kell km (a szállítás 0 Ft)
    const arresCim = `${s.arresTol ? `Ez az árrés ${datumHu(s.arresTol)}-tól érvényes.` : 'Még nincs árrés megadva.'} Átírva a fejléc dátumától érvényes, a termék minden gyáránál.`;
    return `<tbody data-sor="${s.id}" class="${elsoAzUgyfelnel ? 'uj-ugyfel' : ''}">${gyarak.map(({ t, g }, i) => `
      <tr data-gyar="${t.id}" class="${s.legolcsobb === t.id ? 'legolcsobb' : ''} ${i ? '' : 'elso'}">
        ${fej(i)}
        <td class="telephely ${felkoverGyar(g, i) ? 'szokasos' : ''}" title="${esc(t.telepules || '')}${g.szokasos ? ' – Robi árlistájában erről a gyárról szerepelt' : ''}">${esc(t.nev)}${t.telepules ? `<div class="muted kis gyar-telepules">(${esc(t.telepules)})</div>` : ''}</td>
        <td class="jobb ${g.kitalalt ? 'becsult-ar' : ''}" title="${esc(`${g.gyariTol ? datumHu(g.gyariTol) + '-tól' : ''}${g.kitalalt ? ', BECSÜLT ár (nincs még valódi gyári ár)' : ''}`)}">${n0(g.gyari)}${g.kitalalt ? '<span class="becsult">*</span>' : ''}</td>
        <td class="jobb arres-cella">${arresCella(s, arresCim)}</td>
        <td class="jobb"><input class="km ${g.km == null && !sajat ? 'hianyzik' : ''}" value="${g.km == null ? '' : esc(kmF.format(g.km))}" placeholder="${sajat ? '' : 'km?'}"
          title="Távolság: ${esc(t.telepules)} – ${esc(s.telepules)}. Átírva minden ugyanilyen sornál érvényes." /></td>
        <td class="jobb" title="${esc(g.szallitasMagyarazat)}">${g.szallitas == null ? '<span class="muted">–</span>' : n0(g.szallitas)}</td>
        <td class="jobb szamlazasi">${g.vegar == null ? '<span class="muted kis">km kell</span>' : n0(g.vegar)}</td>
        <td>${modValaszto(s)}</td>
        <td class="rendeles"><button class="btn kicsi kiemelt rendel">Rendelés</button></td>
      </tr>`).join('')}</tbody>`;
  }

  const fejRendez = (kulcs, cim) => {
    const aktiv = rendezes.kulcs === kulcs;
    return `<th class="rendezheto ${aktiv ? 'aktiv' : ''}" data-rendez="${kulcs}" title="Rendezés e szerint">${cim}<span class="nyil">${aktiv ? (rendezes.irany === 'le' ? ' ▼' : ' ▲') : ''}</span></th>`;
  };

  const OSZLOPOK = 13;
  function tabla() {
    if (!adat.sorok.length && !(adat.uresUgyfelek || []).length) {
      q('#bTabla').innerHTML = `<div class="kartya"><strong>A Biblia még üres.</strong>
        <p>Robi árlistájának betöltése után itt lesz minden ügyfél, aki valaha rendelt, a rendelt termékeivel. Új sort a „+ Új sor” gombbal is fel lehet venni.</p></div>`;
      return;
    }
    const sorok = szurt();
    let elozo = null; // minden sor látszik (Zsolt, 12-13), nincs felső korlát
    const html = sorok.map((s) => { const elso = s.ugyfel_id !== elozo; elozo = s.ugyfel_id; return csoportHtml(s, elso); }).join('');
    q('#bTabla').innerHTML = `
      <p class="muted kis" style="margin:4px 0 6px">${new Set(sorok.map((s) => s.ugyfel_id)).size} ügyfél, ${sorok.filter((s) => !s.ures).length} termék.
        Számlázási ár = alapár + árrés + szállítás (nettó Ft/t). Termékenként minden gyár külön sorban, a <span class="legolcsobb-minta">legolcsóbb</span> elöl;
        <strong>félkövér</strong> gyár = ${FELKOVER_GYAR === 'legolcsobb' ? 'a legolcsóbb (legfelső)' : 'Robi árlistájában innen'}; <span class="becsult">*</span> = becsült alapár.</p>
      <div class="biblia-keret"><table class="biblia">
        <thead><tr>${fejRendez('telepules', 'Település')}${fejRendez('nev', 'Vevő')}<th>Jegyzet</th><th>Megjegyzés</th><th>Termék</th><th>Gyár</th><th class="jobb">Alapár</th><th class="jobb">Árrés</th>
          <th class="jobb">Km</th><th class="jobb">Szállítási<br>ktg.</th><th class="jobb">Számlázási<br>ár</th><th>Fuvarozás<br>módja</th><th></th></tr></thead>
        ${html || `<tbody><tr><td colspan="${OSZLOPOK}" class="muted">Nincs találat.</td></tr></tbody>`}
      </table></div>`;
  }

  // Egy ügyfél-termék csoport frissítése mentés után.
  async function sorFrissit(id) {
    const uj = await api.adat('biblia', 'sor', id, { datum: allapot.datum, tonna: allapot.tonna });
    const i = adat.sorok.findIndex((s) => s.id === id);
    if (i >= 0) adat.sorok[i] = uj;
    const tb = q(`tbody[data-sor="${id}"]`);
    if (!tb) return;
    const tmp = document.createElement('table');
    tmp.innerHTML = csoportHtml(uj, tb.classList.contains('uj-ugyfel'));
    const ujTb = tmp.querySelector('tbody');
    tb.replaceWith(ujTb);
    ujTb.classList.add('mentve-sor');
    setTimeout(() => ujTb.classList.remove('mentve-sor'), 1200);
  }

  // ---------- Események ----------

  q('#bDatum').addEventListener('change', (e) => {
    if (!e.target.value) { e.target.value = allapot.datum; return; }
    allapot.datum = e.target.value;
    allapot.kezi = e.target.value !== ma();
    betolt();
  });
  // Napváltás figyelése, amíg ez az oldal látszik (félpercenként és amikor az ablak újra előtérbe kerül).
  const napValtas = () => {
    if (!el.isConnected) { clearInterval(napIdozito); window.removeEventListener('focus', napValtas); return; }
    if (allapot.kezi || allapot.datum === ma()) return;
    allapot.datum = ma();
    q('#bDatum').value = allapot.datum;
    if (!document.querySelector('.ablak-hatter')) betolt(); // nyitott rendelésablak alatt nem rajzolunk újra
    uzenet('Új nap kezdődött: a Biblia mostantól a mai árakkal számol.');
  };
  const napIdozito = setInterval(napValtas, 30 * 1000);
  window.addEventListener('focus', napValtas);
  q('#bTonna').addEventListener('change', (e) => {
    const t = parseSzam(e.target.value);
    if (!(t > 0)) { uzenet('A tonna legyen pozitív szám.', true); e.target.value = szam(allapot.tonna); return; }
    allapot.tonna = t; betolt();
  });
  let kesleltet = null;
  q('#bKeres').addEventListener('input', (e) => { allapot.keres = e.target.value; clearTimeout(kesleltet); kesleltet = setTimeout(tabla, 150); });
  q('#bTermek').addEventListener('change', (e) => { allapot.termek = e.target.value; tabla(); });
  q('#bLegolcsobb').addEventListener('change', (e) => { allapot.csakLegolcsobb = e.target.checked; tabla(); });
  // A gyári árak a Törzsadatok oldalon szerkeszthetők.
  q('#bGyari').addEventListener('click', () => document.dispatchEvent(new CustomEvent('agromenza:megnyit', { detail: 'termekek' })));
  q('#bUj').addEventListener('click', () => { panel = panel === 'uj' ? null : 'uj'; panel ? ujSorPanel() : (q('#bPanel').innerHTML = ''); });

  // Excel: a képernyőn látszó (szűrt, rendezett) sorok, Robi eredeti árlistájának formájában (excel.js).
  q('#bExcel').addEventListener('click', async () => {
    if (!adat) return;
    const sorok = szurt().filter((s) => !s.ures).flatMap((s) => gyarSorai(s).filter(({ g }) => g.vegar != null).map(({ t, g }) => ({
      ugyfel_id: s.ugyfel_id, telepules: s.telepules, nev: s.nev, kod: s.kod, termek: s.termek, gyar: t.nev, becenev: t.becenev || null,
      alapar: g.gyari, arres: s.arres, sajatArres: s.sajatArres, jutalek: (s.kozvetitok || []).reduce((x, y) => x + y.jutalek, 0), kozvetitok: s.kozvetitok, km: g.km, szallitas: g.szallitas, vegar: g.vegar, mod: s.fuvar_mod || s.termekAlapMod || '',
    })));
    const gomb = q('#bExcel');
    gomb.disabled = true;
    try {
      const e = await api.invoke('modul:biblia-excel', sorok, allapot.datum);
      if (!e.ok) { uzenet(e.hiba, true); return; }
      uzenet(`Excel elkészült: ${e.tetelek} tétel, ${e.oldalak} oldal.`);
    } finally { gomb.disabled = false; }
  });

  const tablaEl = q('#bTabla');
  tablaEl.addEventListener('change', async (e) => {
    // Termék nélküli vevő üres sora: csak a megjegyzése írható.
    const ures = e.target.closest('tbody[data-ugyfel]');
    if (ures && e.target.classList.contains('ugyfel-megj')) {
      const ugyfelId = Number(ures.dataset.ugyfel);
      try {
        await api.adat('biblia', 'ugyfelMegjegyzesMent', ugyfelId, e.target.value);
        const u = (adat.uresUgyfelek || []).find((x) => x.ugyfel_id === ugyfelId);
        if (u) u.ugyfelMegjegyzes = e.target.value.trim();
        uzenet('Megjegyzés mentve.');
      } catch (err) { uzenet(err.message, true); }
      return;
    }
    const tb = e.target.closest('tbody[data-sor]');
    if (!tb) return;
    const id = Number(tb.dataset.sor);
    const s = adat.sorok.find((x) => x.id === id);
    // A vevő megjegyzése akkor is mentődik, ha az első sorának egy gyárból sincs ára (nincs gyár-sor).
    if (e.target.classList.contains('ugyfel-megj')) {
      try {
        await api.adat('biblia', 'ugyfelMegjegyzesMent', s.ugyfel_id, e.target.value);
        for (const x of adat.sorok) if (x.ugyfel_id === s.ugyfel_id) x.ugyfelMegjegyzes = e.target.value.trim();
        uzenet('Megjegyzés mentve.');
      } catch (err) { uzenet(err.message, true); }
      return;
    }
    const tr = e.target.closest('tr[data-gyar]');
    if (!tr) return;
    const gyar = Number(tr.dataset.gyar);
    try {
      if (e.target.classList.contains('mod')) {
        await api.adat('biblia', 'fuvarModMent', id, e.target.value);
        uzenet('Fuvarozás módja mentve.');
        await sorFrissit(id);
        return;
      }
      const v = parseSzam(e.target.value);
      if (Number.isNaN(v)) { uzenet('Számot írjon be.', true); await sorFrissit(id); return; }
      if (e.target.classList.contains('arres-sajat') || e.target.classList.contains('jutalek')) {
        // Közvetítős sor: a mi részünk és a jutalékok együtt mentődnek, az összeg az árrés.
        const jutalekok = {};
        for (const inp of tr.querySelectorAll('input.jutalek')) {
          const n = parseSzam(inp.value);
          if (Number.isNaN(n)) { uzenet('Számot írjon be.', true); await sorFrissit(id); return; }
          jutalekok[inp.dataset.kozv] = n;
        }
        await api.adat('biblia', 'arresBontasMent', id, allapot.datum, { sajat: parseSzam(tr.querySelector('input.arres-sajat').value), jutalekok });
        uzenet(allapot.datum === ma() ? 'Árrés mentve.' : `Árrés mentve, ${datumHu(allapot.datum)}-tól érvényes.`);
        await sorFrissit(id);
      } else if (e.target.classList.contains('arres')) {
        await api.adat('biblia', 'arresMent', id, allapot.datum, v);
        uzenet(allapot.datum === ma() ? 'Árrés mentve.' : `Árrés mentve, ${datumHu(allapot.datum)}-tól érvényes.`);
        await sorFrissit(id);
      } else if (e.target.classList.contains('km')) {
        await api.adat('biblia', 'kmMent', gyar, s.telepules, v);
        uzenet('Távolság mentve.');
        for (const x of adat.sorok.filter((x) => x.telepules === s.telepules)) await sorFrissit(x.id);
      }
    } catch (err) { uzenet(err.message, true); }
  });
  tablaEl.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur(); });
  tablaEl.addEventListener('click', (e) => {
    // üres vevő sorából: az Új sor panel a vevővel előre kitöltve
    if (e.target.classList.contains('uj-termek')) {
      panel = 'uj';
      ujSorPanel(Number(e.target.closest('tbody').dataset.ugyfel));
      return;
    }
    if (!e.target.classList.contains('rendel')) return;
    const s = adat.sorok.find((x) => x.id === Number(e.target.closest('tbody').dataset.sor));
    rendelesAblak(api, s, adat.telephelyek, Number(e.target.closest('tr').dataset.gyar));
  });

  // ---------- Új sor panel ----------

  // ugyfelId: előre kiválasztott vevő (a termék nélküli vevő „+ Termék” gombjából).
  async function ujSorPanel(ugyfelId = null) {
    const p = q('#bPanel');
    const ugyfelek = await api.adat('biblia', 'ugyfelek');
    p.innerHTML = `<div class="kartya">
      <div style="display:flex;justify-content:space-between;gap:12px;align-items:baseline"><strong>Új sor a Bibliába</strong>
        <button class="btn secondary kicsi" id="ujBezar">Bezárás</button></div>
      <div class="form wrap" style="align-items:flex-end">
        <label style="min-width:320px">Ügyfél<div id="ujUgyfel"></div></label>
        <label class="pipa"><input type="checkbox" id="ujUgyfelUj" /> új ügyfél</label>
      </div>
      <div class="form wrap" id="ujUgyfelMezok" hidden style="display:none">
        <input id="ujNev" placeholder="Ügyfél neve *" style="width:260px" />
        <input id="ujTelepules" placeholder="Település *" style="width:200px" />
      </div>
      <div class="form wrap" style="align-items:flex-end">
        <label>Termék<select id="ujTermek"><option value="">– válasszon –</option>
          ${adat.termekek.map((t) => `<option value="${t.id}">${esc(t.nev)}</option>`).join('')}</select></label>
        <label>Árrés (Ft/t)<input id="ujArres" style="width:120px" /></label>
        <button class="btn" id="ujMent">Hozzáadás</button>
      </div></div>`;
    kereso({ el: p.querySelector('#ujUgyfel'), elemek: ugyfelek, mezok: ['nev', 'telepules', 'kod'], azonosito: 'ujUgyfelId', kezdo: ugyfelId,
      cimke: (u) => `${u.nev} (${u.telepules})` });
    if (ugyfelId) { p.scrollIntoView({ block: 'start', behavior: 'smooth' }); p.querySelector('#ujTermek').focus(); }
    p.querySelector('#ujUgyfelUj').onchange = (e) => {
      const uj = e.target.checked;
      const mezok = p.querySelector('#ujUgyfelMezok');
      mezok.hidden = !uj; mezok.style.display = uj ? '' : 'none'; // a .form display:flex felülírná a hidden-t
      const k = p.querySelector('#ujUgyfel');
      if (uj) k.querySelector('.kereso-torles').click(); // új ügyfélnél nincs kiválasztott meglévő
      k.querySelector('.kereso-mezo').disabled = uj; k.querySelector('.kereso-torles').disabled = uj;
      k.style.opacity = uj ? 0.4 : 1;
      if (uj) p.querySelector('#ujNev').focus();
    };
    p.querySelector('#ujBezar').onclick = () => { panel = null; p.innerHTML = ''; };
    p.querySelector('#ujMent').onclick = async () => {
      const ujUgyfel = p.querySelector('#ujUgyfelUj').checked;
      const termek = p.querySelector('#ujTermek').value;
      const arres = parseSzam(p.querySelector('#ujArres').value);
      if (Number.isNaN(arres)) { uzenet('Az árrés legyen szám.', true); return; }
      const gomb = p.querySelector('#ujMent');
      if (gomb.disabled) return;
      gomb.disabled = true; // dupla kattintásra se jöjjön létre két sor / két vevő
      try {
        const id = await api.adat('biblia', 'sorHozzaad', {
          ugyfel_id: ujUgyfel ? null : Number(p.querySelector('#ujUgyfelId').value) || null,
          ugyfel: ujUgyfel ? { nev: p.querySelector('#ujNev').value, telepules: p.querySelector('#ujTelepules').value } : null,
          termek_id: Number(termek) || null,
          arres, datum: allapot.datum,
        });
        uzenet('Hozzáadva a Bibliához.');
        panel = null; p.innerHTML = '';
        await betolt();
        q(`tr[data-id="${id}"]`)?.scrollIntoView({ block: 'center' });
      } catch (e) { uzenet(e.message, true); gomb.disabled = false; }
    };
  }

  q('#bTabla').addEventListener('click', (e) => {
    const th = e.target.closest('th[data-rendez]');
    if (!th) return;
    const kulcs = th.dataset.rendez;
    rendezes = rendezes.kulcs === kulcs ? { kulcs, irany: rendezes.irany === 'le' ? 'fel' : 'le' } : { kulcs, irany: 'fel' };
    tabla();
    api.adat('beallitasok', 'ment', 'rendezes:biblia', rendezes).catch(() => {});
  });
  if (!rendezes) {
    rendezes = { kulcs: 'telepules', irany: 'fel' };
    try { const m = await api.adat('beallitasok', 'olvas', 'rendezes:biblia'); if (m && RENDEZES[m.kulcs]) rendezes = m; } catch { /* marad az alap */ }
  }
  await betolt();
}

// ---------- Rendelés ablak (a képernyőn belül, nem új ablak) ----------

function rendelesAblak(api, s, telephelyek, gyarId) {
  const ma_ = ma();
  const ez = hetfo(new Date());
  const hetek = Array.from({ length: 12 }, (_, i) => het(eltol(ez, 7 * i)));
  // Az ár a szállítás napján érvényes áron számolódik; amíg a nap nem ismert, a szállítási hét első napján (de legkorábban ma) érvényes az előzetes ár.
  const arNapHet = (hetTol) => (hetTol > ma_ ? hetTol : ma_);
  const all = { tonna: s.modTonna ?? allapot.tonna, telephelyId: s.gyarak[gyarId]?.vegar != null ? gyarId : s.legolcsobb, arDatum: arNapHet(hetek[1].tol), sor: s };
  const napValtott = all.arDatum !== allapot.datum; // az ablak árai más napra szólnak, mint a Biblia képernyő

  const hatter = document.createElement('div');
  hatter.className = 'ablak-hatter';
  hatter.innerHTML = `<div class="ablak" role="dialog" aria-label="Új rendelés">
    <h2 style="margin-top:0">Új rendelés</h2>
    <p style="margin:0 0 12px"><strong>${esc(s.nev)}</strong> · ${esc(s.telepules)}<br>Termék: <strong>${esc(s.termek)}</strong></p>
    <div class="form wrap">
      <label>Mennyiség (tonna)<input id="rTonna" value="${esc(szam(all.tonna))}" style="width:120px" /></label>
      <label>Megrendelés leadásának napja<input type="date" id="rLeadas" value="${ma_}" /></label>
      <label>Szállítás hete<select id="rHet">${hetek.map((h, i) => `<option value="${h.tol}" ${i === 1 ? 'selected' : ''}>${esc(h.cimke)}${i === 0 ? ' – ez a hét' : i === 1 ? ' – jövő hét' : ''}</option>`).join('')}</select></label>
    </div>
    <p class="muted kis" style="margin:0 0 6px">A pontos szállítási nap később, a Rendelések oldalon adható meg. <strong id="rArNap">Előzetes ár: a ${datumHu(all.arDatum)} napon érvényes áron.</strong> A szállítás napjának megadásakor a program újraszámolja, a végleges rendelés ára rögzül.</p>
    <table class="belso gyar-valaszto"><thead><tr><th></th><th>Gyár</th><th class="jobb">Alapár</th><th class="jobb">Árrés</th><th class="jobb">Szállítás</th><th class="jobb">km</th><th>Fuvarozás</th><th class="jobb">Számlázási ár</th><th class="jobb">Összesen</th></tr></thead>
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
        <td>${esc(g?.fuvar_mod || '–')}</td>
        <td class="jobb"><strong>${lehet ? n0(g.vegar) : '–'}</strong></td>
        <td class="jobb">${lehet ? ft(g.vegar * all.tonna) : '–'}</td></tr>`;
    }).join('');
  }

  async function ujraszamol() {
    try {
      all.sor = await api.adat('biblia', 'sor', s.id, { datum: all.arDatum, tonna: all.tonna, rendeles: true });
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
  q('#rHet').addEventListener('change', (e) => {
    all.arDatum = arNapHet(e.target.value);
    q('#rArNap').textContent = `Előzetes ár: a ${datumHu(all.arDatum)} napon érvényes áron.`;
    ujraszamol();
  });
  q('#rTonna').addEventListener('change', (e) => {
    const t = parseSzam(e.target.value);
    if (!(t > 0)) { uzenet('A tonna legyen pozitív szám.', true); e.target.value = szam(all.tonna); return; }
    all.tonna = t; ujraszamol();
  });
  let mentesFolyik = false; // dupla kattintásra se legyen két rendelés
  q('#rMent').onclick = async () => {
    if (mentesFolyik) return;
    mentesFolyik = true;
    q('#rMent').disabled = true;
    try {
      await api.adat('rendelesek', 'letrehoz', {
        sorId: s.id, telephelyId: all.telephelyId, tonna: all.tonna,
        leadas_napja: q('#rLeadas').value, szallitasi_het: q('#rHet').value, megjegyzes: q('#rMegj').value,
      });
      const h = het(datumbol(q('#rHet').value));
      uzenet(`Rendelés rögzítve: ${h.ev}. ${h.szam}. hét.`);
      bezar();
    } catch (e) {
      uzenet(e.message, true);
      mentesFolyik = false;
      q('#rMent').disabled = false;
    }
  };
  gyarak();
  if (napValtott) ujraszamol();
  q('#rTonna').focus();
}
