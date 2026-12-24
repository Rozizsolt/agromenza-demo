// Közvetítők képernyő: törzsadat (teljes név, megjelenítési név, kifizetési arány), hozzárendelés ügyfélhez és termékhez,
// kezdő átemelés a régi jelölésekből, elszámolás. Itt NINCS SQL.
import { esc, uzenet, ma, szam } from '../../renderer/lib/seged.js';
import { szerkesztoLista, muveletekModulbol } from '../../renderer/lib/lista.js';
import { kereso } from '../../renderer/lib/kereso.js';

const ft = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 0 });

export async function render(el, api) {
  el.innerHTML = `
    <h1>Közvetítők</h1>
    <h2 style="margin-top:8px">Elszámolás</h2>
    <p class="muted kis" style="margin-top:-8px">Közvetítőnként az időszak rendelései a szállítás napja szerint (nap nélkül a szállítási hét hétfője), a felírt jutalék és a ténylegesen kifizetendő rész. Csak a rendeléskor rögzített jutalékkal számol: az ennél a verziónál korábbi, már végleges rendeléseknél nincs rögzített jutalék. A „függőben” rendelések összege még változhat. Az inaktívvá tett közvetítő is megkapja a jutalékát (az Aktív pipa csak a választólistákból veszi ki).</p>
    <div class="form wrap" style="align-items:flex-end">
      <label>Tól<input type="date" id="eTol" /></label><label>Ig<input type="date" id="eIg" /></label>
      <button class="btn secondary" id="eMutat">Mutat</button>
      <button class="btn" id="eExcel">Exportálás Excelbe</button></div>
    <div id="elszam"></div>
    <p>Akik ügyfelet (vagy egy ügyfél egy termékét) hozták, és extra árrést tesznek az árra. A <strong>megjelenítési név</strong> látszik a Bibliában.
    A <strong>kifizetési arány</strong> azt mondja meg, hogy a nekik felírt jutalékból mennyit kapnak meg (pl. 100% vagy 50%).
    A Bibliában mindig a felírt jutalék látszik („4000 + 1000”), az elszámolásnál a kifizetendő rész számít (50%-nál 500).</p>
    <div id="lista"></div>
    <h2>Kihez tartozik</h2>
    <p class="muted kis" style="margin-top:-8px">Közvetítő + ügyfél. Ha termék is meg van adva, csak arra a termékre érvényes (pl. a CGF-et Kapás hozta, a WDGS-t más); ha nincs, az ügyfél minden termékére.
    Ha egy ügyfélnél van termékre szóló és „minden termék” hozzárendelés is, a termékre szóló számít annál a terméknél. A jutalék összegét a Bibliában, a sor árrésénél adja meg.</p>
    <div class="kartya"><div class="form wrap" style="align-items:flex-end">
      <label>Közvetítő<select id="hKozv"></select></label>
      <label style="min-width:280px">Ügyfél<div id="hUgyfel"></div></label>
      <label>Termék<select id="hTermek"></select></label>
      <button class="btn" id="hHozzaad">Hozzárendelés</button>
    </div></div>
    <div id="hLista"></div>
    <h2 id="atH">Átemelés a régi jelölésekből</h2>
    <p class="muted kis" id="atP" style="margin-top:-8px">Az ügyfelek Jegyzet mezőjében rövidítések állnak (M.T., K.S./KAPÁS, G.R., M.G.), a Biblia-sorok megjegyzésében pedig az árrés bontása („árrés: (4000+1000)”).
    Az átemelés ezekből létrehozza a hozzárendeléseket (ügyfél + termék szinten, ahol a bontás megvan) és a jutalékokat, a régi szövegeket nem bántja.</p>
    <div id="atemel"></div>
`;
  const q = (x) => el.querySelector(x);

  let koz = [];
  async function kozvetitoValaszto() {
    koz = (await api.adat('kozvetitok', 'lista')).filter((k) => Number(k.aktiv));
    q('#hKozv').innerHTML = koz.map((k) => `<option value="${k.id}">${esc(k.teljes_nev)}</option>`).join('');
  }
  await kozvetitoValaszto();

  await szerkesztoLista({
    el: q('#lista'), kereso: false,
    muveletek: (() => {
      const m = muveletekModulbol(api, 'kozvetitok', { torolheto: false });
      return { ...m, hozzaad: async (a) => { await m.hozzaad(a); await kozvetitoValaszto(); }, modosit: async (id, a) => { await m.modosit(id, a); await kozvetitoValaszto(); await hozzaRajz(); } };
    })(),
    mezok: [
      { nev: 'teljes_nev', cim: 'Teljes név', kotelezo: true, szelesseg: '220px' },
      { nev: 'megjelenitesi_nev', cim: 'Megjelenítési név', szelesseg: '160px' },
      { nev: 'kifizetes_szazalek', cim: 'Kifizetési arány (%)', szam: true, szelesseg: '120px' },
      { nev: 'aktiv', cim: 'Aktív', tipus: 'checkbox' },
    ],
  });

  // Hozzárendelés
  const v = await api.adat('kozvetitok', 'valasztok');
  q('#hTermek').innerHTML = `<option value="">Minden termék</option>${v.termekek.map((t) => `<option value="${t.id}">${esc(t.nev)}</option>`).join('')}`;
  kereso({ el: q('#hUgyfel'), elemek: v.ugyfelek, mezok: ['nev', 'telepules'], azonosito: 'hUgyfelId', cimke: (u) => `${u.nev} (${u.telepules})` });

  async function hozzaRajz() {
    const h = await api.adat('kozvetitok', 'hozzarendelesek');
    q('#hLista').innerHTML = h.length ? `<table class="szerk"><thead><tr><th>Közvetítő</th><th>Ügyfél</th><th>Termék</th><th></th></tr></thead><tbody>
      ${h.map((x) => `<tr data-id="${x.id}"><td>${esc(x.kozvetito)}</td><td>${esc(x.ugyfel)} <span class="muted kis">${esc(x.telepules)}</span></td>
        <td>${x.termek ? esc(x.termek) : '<span class="muted">minden termék</span>'}</td><td><button class="btn kicsi secondary torol">Törlés</button></td></tr>`).join('')}</tbody></table>`
      : '<p class="muted">Még nincs hozzárendelés.</p>';
  }
  await hozzaRajz();
  q('#hHozzaad').onclick = async () => {
    try {
      await api.adat('kozvetitok', 'hozzarendelesHozzaad', { kozvetito_id: q('#hKozv').value, ugyfel_id: q('#hUgyfelId')?.value, termek_id: q('#hTermek').value });
      uzenet('Hozzárendelve.');
      await hozzaRajz();
    } catch (e) { uzenet(e.message, true); }
  };
  q('#hLista').addEventListener('click', async (e) => {
    if (!e.target.classList.contains('torol')) return;
    if (!confirm('Biztosan törli ezt a hozzárendelést? A már felírt jutalékok megmaradnak, de a Bibliában nem látszanak, és a még nem végleges rendelések újraszámolásakor a jutalék kikerül belőlük (az ár nem változik, a jutalék a mi árrésünk marad). A végleges rendelések nem változnak.')) return;
    try { await api.adat('kozvetitok', 'hozzarendelesTorol', Number(e.target.closest('tr').dataset.id)); await hozzaRajz(); } catch (err) { uzenet(err.message, true); }
  });

  // Átemelés
  async function atemelRajz() {
    const p = await api.adat('kozvetitok', 'atemelesElonezet');
    // Ha már nincs felismerhető régi bontás (az átemelés lefutott, a régi szövegek törölve lettek a Bibliából), a rész eltűnik.
    const nincs = p.jutalekDb === 0;
    for (const x of ['#atH', '#atP', '#atemel']) q(x).hidden = nincs;
    if (nincs) return;
    const tabla = (cim, sorok, oszl) => sorok.length ? `<h3>${cim}</h3><table class="szerk"><thead><tr>${oszl.map((o) => `<th>${o[0]}</th>`).join('')}</tr></thead><tbody>
      ${sorok.map((s) => `<tr>${oszl.map((o) => `<td>${esc(s[o[1]] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '';
    q('#atemel').innerHTML = `<div class="kartya">
      <p><strong>${p.ugyfelDb}</strong> ügyfélnél van közvetítő-jelölés, <strong>${p.jutalekDb}</strong> Biblia-sorban van felismerhető bontás („mi + közvetítő”).</p>
      ${tabla('Példák (az első 12)', p.peldak, [['Ügyfél', 'ugyfel'], ['Termék', 'termek'], ['Bontás', 'szoveg']])}
      ${tabla('Nem egyezik az árrés összegével (ezeket nem emeli át, kézzel kell)', p.elteres, [['Ügyfél', 'ugyfel'], ['Termék', 'termek'], ['Bontás', 'szoveg'], ['Árrés most', 'arres']])}
      ${tabla('Kézzel ellenőrzendő (nincs vagy nem illik a bontás)', p.kezi, [['Ügyfél', 'ugyfel'], ['Termék', 'termek'], ['Ok', 'ok']])}
      <div class="form"><button class="btn" id="atemelGomb">Átemelés</button></div></div>`;
    q('#atemelGomb').onclick = async () => {
      if (!confirm('Átemeli a hozzárendeléseket és a jutalékokat? A már megadott jutalékokat nem írja felül.')) return;
      try {
        const r = await api.adat('kozvetitok', 'atemeles');
        uzenet(`Átemelve: ${r.hozzarendeles} hozzárendelés, ${r.jutalek} jutalék.`);
        await hozzaRajz(); await atemelRajz();
      } catch (e) { uzenet(e.message, true); }
    };
  }
  await atemelRajz();

  // Elszámolás
  q('#eTol').value = ma().slice(0, 8) + '01'; q('#eIg').value = ma();
  q('#eMutat').onclick = async () => {
    try {
      const r = await api.adat('kozvetitok', 'elszamolas', q('#eTol').value, q('#eIg').value);
      q('#elszam').innerHTML = r.length ? r.map((k) => `<div class="kartya"><strong>${esc(k.kozvetito)}</strong>: ${k.rendeles} rendelés, ${szam(k.tonna)} t,
        felírt jutalék ${ft.format(k.jutalek)} Ft, <strong>kifizetendő ${ft.format(k.kifizetendo)} Ft</strong>
        <table class="szerk"><thead><tr><th>Szállítás napja</th><th>Ügyfél</th><th>Termék</th><th>Tonna</th><th>Jutalék Ft/t</th><th>Arány</th><th>Kifizetendő Ft</th></tr></thead><tbody>
        ${k.tetelek.map((t) => `<tr><td>${esc(t.het)}${t.vegleges ? '' : ' <span class="muted kis">(függőben)</span>'}</td><td>${esc(t.ugyfel)}</td><td>${esc(t.termek)}</td><td>${szam(t.tonna)}</td><td>${ft.format(t.jutalek)}</td><td>${ft.format(t.szazalek)}%</td><td>${ft.format(t.kifizetendo)}</td></tr>`).join('')}
        </tbody></table></div>`).join('') : '<p class="muted">Ebben az időszakban nincs közvetítős rendelés.</p>';
    } catch (e) { uzenet(e.message, true); }
  };
  q('#eExcel').onclick = async () => {
    const gomb = q('#eExcel');
    gomb.disabled = true;
    try {
      const r = await api.adat('kozvetitok', 'elszamolas', q('#eTol').value, q('#eIg').value);
      const e = await api.invoke('modul:kozvetitok-excel', r, q('#eTol').value, q('#eIg').value);
      if (!e.ok) { uzenet(e.hiba, true); return; }
      uzenet(`Excel elkészült: ${e.tetelek} tétel.`);
    } catch (e) { uzenet(e.message, true); } finally { gomb.disabled = false; }
  };
}
