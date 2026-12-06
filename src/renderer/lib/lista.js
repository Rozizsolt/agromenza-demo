// Egyszerű szerkeszthető lista: felül "új" űrlap, alatta a sorok, amelyek helyben átírhatók
// (azonnal mentődik), és törölhetők. Az adatokat a megadott függvények olvassák/írják
// (ezek az adatréteget hívják), itt nincs SQL.
//
// mezok: [{ nev: 'oszlop', cim: 'Felirat', kotelezo, szam, tipus: 'checkbox', szelesseg: '200px', lista: 'datalist-id' }]
// muveletek: { betolt(), hozzaad(adat), modosit(id, adat), torol(id) } – a torol elhagyható.
import { esc, parseSzam, uzenet } from './seged.js';
import { rendez, rendezhetoFejlec, rendezesBetolt } from './rendezes.js';

// mentesKulcs + api: a fejlécre kattintva rendezhető, és a választást a program megjegyzi.
export async function szerkesztoLista({ el, mezok, muveletek, kereso = true, extraHtml = '', api = null, mentesKulcs = null, torlesKerdes = 'Biztosan törli ezt a sort?' }) {
  const mezoNevek = mezok.map((m) => m.nev);
  const torolheto = typeof muveletek.torol === 'function';
  const ertekHtml = (m, v) => {
    if (m.tipus === 'checkbox') return `<input type="checkbox" data-mezo="${m.nev}" ${v ? 'checked' : ''} />`;
    return `<input data-mezo="${m.nev}" value="${esc(v ?? '')}" ${m.lista ? `list="${m.lista}"` : ''} style="width:${m.szelesseg || '100%'}" />`;
  };

  el.innerHTML = `${extraHtml}
    <div class="kartya"><strong>Új felvétele</strong>
      <div class="form wrap">
        ${mezok.filter((m) => m.tipus !== 'checkbox').map((m) =>
          `<input data-uj="${m.nev}" placeholder="${esc(m.cim)}${m.kotelezo ? ' *' : ''}" ${m.lista ? `list="${m.lista}"` : ''} style="width:${m.szelesseg || '200px'}" />`).join('')}
        <button class="btn" id="hozzaad">Hozzáadás</button>
      </div></div>
    ${kereso ? '<div class="form"><input id="szuro" placeholder="Keresés..." style="flex:1" /></div>' : ''}
    <table class="szerk"><thead><tr class="lista-fejlec"></tr></thead>
    <tbody id="sorok"></tbody></table>`;
  const tbody = el.querySelector('#sorok');

  // Fejléc: rendezhető, ha van mentesKulcs (alap: első oszlop ábécérendben), különben sima feliratok.
  const tipusa = (m) => (m.szam || m.tipus === 'checkbox' ? 'szam' : 'szoveg');
  const allapot = mentesKulcs
    ? await rendezesBetolt(api, mentesKulcs, { kulcs: mezok[0].nev, tipus: tipusa(mezok[0]), irany: 'fel' })
    : { kulcs: null };
  const fejlecOszlopok = [
    ...mezok.map((m) => ({ cim: esc(m.cim), kulcs: mentesKulcs ? m.nev : null, tipus: tipusa(m) })),
    ...(torolheto ? [{ cim: '' }] : []),
  ];
  rendezhetoFejlec(el.querySelector('.lista-fejlec'), fejlecOszlopok, allapot, () => frissit(), { api, mentesKulcs });

  // Űrlap-ellenőrzés: kötelező mezők, számok.
  function ellenoriz(adat) {
    for (const m of mezok) {
      if (m.tipus === 'checkbox') { adat[m.nev] = adat[m.nev] ? 1 : 0; continue; }
      let v = typeof adat[m.nev] === 'string' ? adat[m.nev].trim() : adat[m.nev];
      if (v === '') v = null;
      if (m.szam && v != null) {
        v = parseSzam(v);
        if (Number.isNaN(v)) throw new Error(`A(z) „${m.cim}” mezőbe számot írjon.`);
      }
      if (m.kotelezo && v == null) throw new Error(`A(z) „${m.cim}” mező kitöltése kötelező.`);
      adat[m.nev] = v;
    }
    return adat;
  }

  async function frissit() {
    const sorok = rendez(await muveletek.betolt(), allapot);
    const szuro = kereso ? el.querySelector('#szuro').value.trim().toLocaleLowerCase('hu') : '';
    const lathato = szuro
      ? sorok.filter((s) => mezoNevek.some((n) => String(s[n] ?? '').toLocaleLowerCase('hu').includes(szuro)))
      : sorok;
    tbody.innerHTML = lathato.length ? lathato.map((s) => `<tr data-id="${s.id}">
        ${mezok.map((m) => `<td>${ertekHtml(m, s[m.nev])}</td>`).join('')}
        ${torolheto ? `<td><button class="btn kicsi secondary torol">Törlés</button></td>` : ''}</tr>`).join('')
      : `<tr><td colspan="${mezok.length + 1}" class="muted">Nincs találat.</td></tr>`;
  }

  el.querySelector('#hozzaad').onclick = async () => {
    const adat = {};
    for (const m of mezok) adat[m.nev] = m.tipus === 'checkbox' ? 1 : el.querySelector(`[data-uj="${m.nev}"]`).value;
    try {
      await muveletek.hozzaad(ellenoriz(adat));
      el.querySelectorAll('[data-uj]').forEach((i) => (i.value = ''));
      uzenet('Hozzáadva.');
      frissit();
    } catch (e) {
      uzenet(e.message, true);
    }
  };

  tbody.addEventListener('change', async (e) => {
    const tr = e.target.closest('tr');
    if (!tr?.dataset.id) return;
    const adat = {};
    tr.querySelectorAll('[data-mezo]').forEach((i) => (adat[i.dataset.mezo] = i.type === 'checkbox' ? i.checked : i.value));
    try {
      await muveletek.modosit(Number(tr.dataset.id), ellenoriz(adat));
      uzenet('Mentve.');
    } catch (err) {
      uzenet(err.message, true);
    }
    frissit();
  });

  tbody.addEventListener('click', async (e) => {
    if (!e.target.classList.contains('torol')) return;
    if (!confirm(torlesKerdes)) return;
    try {
      await muveletek.torol(Number(e.target.closest('tr').dataset.id));
    } catch (err) {
      uzenet(err.message, true);
    }
    frissit();
  });

  if (kereso) el.querySelector('#szuro').oninput = frissit;
  await frissit();
  return { frissit };
}

// Kényelmi segéd: egy adatréteg-modul szabványos lista-műveletei.
// pl. muveletekModulbol(api, 'ugyfelek') -> ugyfelek.lista / hozzaad / modosit / torol
export function muveletekModulbol(api, modul, { elotag = '', torolheto = true } = {}) {
  const nev = (f) => (elotag ? elotag + f[0].toUpperCase() + f.slice(1) : f);
  return {
    betolt: () => api.adat(modul, nev('lista')),
    hozzaad: (adat) => api.adat(modul, nev('hozzaad'), adat),
    modosit: (id, adat) => api.adat(modul, nev('modosit'), id, adat),
    ...(torolheto ? { torol: (id) => api.adat(modul, nev('torol'), id) } : {}),
  };
}
