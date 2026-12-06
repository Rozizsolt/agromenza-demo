import { szerkesztoLista, muveletekModulbol } from '../../renderer/lib/lista.js';

export async function render(el, api) {
  el.innerHTML = `<h1>Telephelyek és termékek</h1>
    <p>Ha egy telephely vagy termék megszűnik, vegye ki a pipát az „Aktív” oszlopban: így sehol nem jelenik meg, de a régi ajánlatok megmaradnak. Törölni csak azt lehet, ami még egyetlen mentett ajánlatban sem szerepel (pl. elírás).</p>
    <h2>Telephelyek (gyárak)</h2><div id="telephelyek"></div>
    <h2>Termékek</h2><div id="termekek"></div>`;
  await szerkesztoLista({
    el: el.querySelector('#telephelyek'),
    kereso: false,
    muveletek: muveletekModulbol(api, 'torzsadatok', { elotag: 'telephely' }),
    torlesKerdes: 'Biztosan törli ezt a telephelyet? A hozzá tartozó gyári árak is törlődnek. Ez nem vonható vissza.',
    mezok: [
      { nev: 'nev', cim: 'Név', kotelezo: true, szelesseg: '300px' },
      { nev: 'telepules', cim: 'Település', kotelezo: true, szelesseg: '200px' },
      { nev: 'aktiv', cim: 'Aktív', tipus: 'checkbox' },
    ],
  });
  await szerkesztoLista({
    el: el.querySelector('#termekek'),
    kereso: false,
    muveletek: muveletekModulbol(api, 'torzsadatok', { elotag: 'termek' }),
    torlesKerdes: 'Biztosan törli ezt a terméket? A hozzá tartozó gyári árak és szállítási díjak is törlődnek. Ez nem vonható vissza.',
    mezok: [
      { nev: 'nev', cim: 'Név', kotelezo: true, szelesseg: '300px' },
      { nev: 'megjegyzes', cim: 'Megjegyzés', szelesseg: '300px' },
      { nev: 'aktiv', cim: 'Aktív', tipus: 'checkbox' },
    ],
  });
}
