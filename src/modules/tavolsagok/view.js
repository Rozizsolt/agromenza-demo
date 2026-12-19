// Távolságok képernyő (a sandbox Távolságok oldala alapján). Itt NINCS SQL.
// Ugyanaz a tábla, amit a Biblia km oszlopa ír: ami itt változik, a Bibliában is, és fordítva.
import { esc } from '../../renderer/lib/seged.js';
import { szerkesztoLista } from '../../renderer/lib/lista.js';

export async function render(el, api) {
  const telepulesek = await api.adat('tavolsagok', 'telepulesek');
  el.innerHTML = `<h1>Távolságok</h1>
    <p>Két település közötti közúti távolság km-ben (gyár települése és a szállítási település). Egy párt elég egyszer felvinni, a sorrend mindegy.
    Ha a Bibliában ír be km-t, az itt is megjelenik, és ami itt változik, a Bibliában is.</p>
    <datalist id="tel-lista">${telepulesek.map((t) => `<option value="${esc(t)}">`).join('')}</datalist>
    <div id="lista"></div>`;
  // A sorok azonosítója a településpár kulcsa; a lista sorszámmal dolgozik, ezért itt fordítjuk át.
  let kulcsok = [];
  await szerkesztoLista({
    el: el.querySelector('#lista'),
    muveletek: {
      betolt: async () => { const l = await api.adat('tavolsagok', 'lista'); kulcsok = l.map((x) => x.kulcs); return l.map((x, i) => ({ ...x, id: i })); },
      hozzaad: (adat) => api.adat('tavolsagok', 'hozzaad', adat),
      modosit: (id, adat) => api.adat('tavolsagok', 'modosit', kulcsok[id], adat),
      torol: (id) => api.adat('tavolsagok', 'torol', kulcsok[id]),
    },
    api, mentesKulcs: 'tavolsagok', // fejlécre kattintva rendezhető
    torlesKerdes: 'Biztosan törli ezt a távolságot? A Bibliában is üres lesz a km.',
    mezok: [
      { nev: 'telepules_a', cim: 'Gyár települése', kotelezo: true, lista: 'tel-lista', szelesseg: '240px' },
      { nev: 'telepules_b', cim: 'Szállítási település', kotelezo: true, lista: 'tel-lista', szelesseg: '240px' },
      { nev: 'km', cim: 'Távolság (km)', kotelezo: true, szam: true, szelesseg: '180px' },
    ],
  });
}
