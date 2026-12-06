import { szerkesztoLista, muveletekModulbol } from '../../renderer/lib/lista.js';

export async function render(el, api) {
  el.innerHTML = `<h1>Ügyfelek</h1><p>A cellákba kattintva bármi átírható, kilépéskor mentődik. A település alapján számolja a program a szállítást.</p><div id="lista"></div>`;
  await szerkesztoLista({
    el: el.querySelector('#lista'),
    muveletek: muveletekModulbol(api, 'ugyfelek'),
    api,
    mentesKulcs: 'ugyfelek',
    mezok: [
      { nev: 'nev', cim: 'Név', kotelezo: true, szelesseg: '240px' },
      { nev: 'telepules', cim: 'Település', kotelezo: true, szelesseg: '160px' },
      { nev: 'cim', cim: 'Cím', szelesseg: '180px' },
      { nev: 'adoszam', cim: 'Adószám', szelesseg: '150px' },
      { nev: 'kapcsolattarto', cim: 'Kapcsolattartó', szelesseg: '160px' },
      { nev: 'telefon', cim: 'Telefon', szelesseg: '150px' },
      { nev: 'email', cim: 'E-mail', szelesseg: '180px' },
    ],
  });
}
