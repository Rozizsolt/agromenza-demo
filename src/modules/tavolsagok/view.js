import { esc } from '../../renderer/lib/seged.js';
import { szerkesztoLista, muveletekModulbol } from '../../renderer/lib/lista.js';

export async function render(el, api) {
  const telepulesek = await api.adat('tavolsagok', 'telepulesek');
  el.innerHTML = `<h1>Távolságok</h1>
    <p>Két település közötti közúti távolság km-ben. Egy párt elég egyszer felvinni, a sorrend mindegy.
    Ha egy ajánlatnál hiányzik egy távolság, a program ott helyben is megkérdezi.</p>
    <datalist id="tel-lista">${telepulesek.map((t) => `<option value="${esc(t)}">`).join('')}</datalist>
    <div id="lista"></div>`;
  await szerkesztoLista({
    el: el.querySelector('#lista'),
    muveletek: muveletekModulbol(api, 'tavolsagok'),
    api,
    mentesKulcs: 'tavolsagok',
    mezok: [
      { nev: 'telepules_a', cim: 'Egyik település', kotelezo: true, lista: 'tel-lista', szelesseg: '220px' },
      { nev: 'telepules_b', cim: 'Másik település', kotelezo: true, lista: 'tel-lista', szelesseg: '220px' },
      { nev: 'km', cim: 'Távolság (km)', kotelezo: true, szam: true, szelesseg: '120px' },
    ],
  });
}
