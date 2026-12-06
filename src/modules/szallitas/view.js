import { parseSzam, uzenet } from '../../renderer/lib/seged.js';
import { racs } from '../../renderer/lib/racs.js';

export async function render(el, api) {
  const { termekek, savok, dijak } = await api.adat('szallitas', 'tablazat');
  const kulcs = (t, s) => `${t}|${s}`;
  const terkep = new Map(dijak.map((d) => [kulcs(d.termek_id, d.sav_id), d.dij_ft_t]));

  el.innerHTML = `
    <h1>Szállítási díjak</h1>
    <p>Nettó <strong>Ft/tonna</strong>, termékenként és távolság-sávonként. Beírás után Enter: azonnal mentődik.
    Excelből is bemásolható (Ctrl+C, majd itt Ctrl+V).</p>
    <div id="racs"></div>
    <div class="kartya">
      <strong>Km-sávok</strong>
      <p class="muted">Egy sávot a felső határa ad meg. Például 25 és 50 esetén a sávok: 0–25 km és 26–50 km.</p>
      <div class="form">
        <input id="ujSav" placeholder="Új sáv felső határa (km)" style="width:260px" />
        <button class="btn" id="savHozzaad">Sáv hozzáadása</button>
      </div>
      <div>${savok.map((s) => `<span class="cimke nagy">${s.nev}
        <button class="x" data-id="${s.id}" title="Sáv törlése">×</button></span>`).join(' ')}</div>
    </div>`;

  racs({
    el: el.querySelector('#racs'),
    sorFejlec: 'Termék \\ Távolság',
    sorok: termekek,
    oszlopok: savok,
    ertek: (t, s) => terkep.get(kulcs(t, s)) ?? null,
    ment: (valtozasok) =>
      api.adat('szallitas', 'ment', valtozasok.map(({ sorId, oszlopId, ertek }) => ({ termekId: sorId, savId: oszlopId, dij: ertek }))),
  });

  el.querySelector('#savHozzaad').onclick = async () => {
    try {
      await api.adat('szallitas', 'savHozzaad', parseSzam(el.querySelector('#ujSav').value));
      render(el, api);
    } catch (e) {
      uzenet(e.message, true);
    }
  };
  el.querySelectorAll('button.x').forEach((b) => (b.onclick = async () => {
    if (!confirm('Biztosan törli ezt a sávot és a hozzá tartozó díjakat?')) return;
    await api.adat('szallitas', 'savTorol', Number(b.dataset.id));
    render(el, api);
  }));
}
