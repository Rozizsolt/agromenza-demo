// Gyárak képernyő. Itt NINCS SQL.
import { szerkesztoLista, muveletekModulbol } from '../../renderer/lib/lista.js';

export async function render(el, api) {
  el.innerHTML = `<h1>Gyárak</h1>
    <p class="muted" style="margin-top:-6px">A gyárak (telephelyek), ahonnan szállítunk. A település a távolság számításához kell. A rövidített név a Biblia Excel-exportjában a termék neve után áll zárójelben (üresen a gyár neve vagy rövidítése).
      Új gyár a Termékek oldalon kap árakat, és ahol van ára, a Bibliában is megjelenik. Törlés után a gyár sehol nem látszik (a régi rendelésekben megmarad a neve).</p>
    <div id="lista"></div>`;
  await szerkesztoLista({
    el: el.querySelector('#lista'),
    mezok: [
      { nev: 'nev', cim: 'Gyár neve', kotelezo: true, szelesseg: '280px' },
      { nev: 'telepules', cim: 'Település', szelesseg: '240px' },
      { nev: 'becenev', cim: 'Rövidített név (az Excelben a terméknév után)', szelesseg: '240px' },
    ],
    muveletek: muveletekModulbol(api, 'gyarak'),
    kereso: false,
    torlesKerdes: 'Biztosan törli ezt a gyárat? A Bibliában és az árakban nem fog látszani.',
  });
}
