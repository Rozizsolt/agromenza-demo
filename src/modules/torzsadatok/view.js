// Fuvarozás képernyő (helyőrző, Zsolt később bővíti). Itt NINCS SQL.
// (A modul azonosítója történeti okból „torzsadatok”: a fuvarozok tábla ennek a migrációja.)
import { esc } from '../../renderer/lib/seged.js';
import { szerkesztoLista, muveletekModulbol } from '../../renderer/lib/lista.js';

export async function render(el, api) {
  el.innerHTML = '<h1>Fuvarozás</h1><div id="tTartalom"></div>';
  await fuvar(api, el.querySelector('#tTartalom'));
}

// ---------- Fuvarozás (helyőrző, Zsolt később pontosítja) ----------

async function fuvar(api, el) {
  const m = await api.adat('torzsadatok', 'fuvarModok');
  el.innerHTML = `
    <div class="kartya ervenyesseg">
      <strong>Ez a rész még készül.</strong>
      <p class="muted kis" style="margin:6px 0 0">A fuvarozási módok teljes listáját és a szállítási díj szabályát (termék, tonna, távolság szerint) Zsolt később adja meg.
        Addig a program ideiglenes díjjal számol: km × 50 Ft/t, saját fuvarnál 0 Ft.</p>
    </div>
    <h2>Fuvarozási módok</h2>
    <table class="belso" style="width:auto"><thead><tr><th>Mód</th><th>Szállítási díj</th></tr></thead><tbody>
      ${m.modok.map((x) => `<tr><td>${esc(x)}</td><td>${x === m.sajat ? '0 Ft (saját fuvar)' : m.ideiglenes ? 'ideiglenes: km × 50 Ft/t' : 'a szabály szerint'}</td></tr>`).join('')}
    </tbody></table>
    <h2>Fuvarozó cégek</h2>
    <div id="tFuvarozok"></div>`;
  await szerkesztoLista({
    el: el.querySelector('#tFuvarozok'),
    mezok: [
      { nev: 'nev', cim: 'Név', kotelezo: true, szelesseg: '260px' },
      { nev: 'telefon', cim: 'Telefon', szelesseg: '160px' },
      { nev: 'megjegyzes', cim: 'Megjegyzés', szelesseg: '320px' },
      { nev: 'aktiv', cim: 'Aktív', tipus: 'checkbox' },
    ],
    muveletek: muveletekModulbol(api, 'torzsadatok', { elotag: 'fuvarozo' }),
    kereso: false,
    torlesKerdes: 'Biztosan törli ezt a fuvarozót?',
  });
}
