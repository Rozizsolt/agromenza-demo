import { parseSzam, uzenet } from '../../renderer/lib/seged.js';
import { racs } from '../../renderer/lib/racs.js';
import { ervenyessegSav, datumHu } from '../../renderer/lib/ervenyesseg.js';

const fmt = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 2 });

export async function render(el, api) {
  let { termekek, savok, dijak, tervek } = await api.adat('szallitas', 'tablazat');
  const kulcs = (t, s) => `${t}|${s}`;
  const terkep = new Map(dijak.map((d) => [kulcs(d.termek_id, d.sav_id), d.dij_ft_t]));
  const tervTerkep = () => {
    const m = new Map();
    for (const t of tervek) { const k = kulcs(t.termek_id, t.sav_id); if (!m.has(k)) m.set(k, []); m.get(k).push(t); }
    return m;
  };

  el.innerHTML = `
    <h1>Szállítási díjak</h1>
    <p>Nettó <strong>Ft/tonna</strong>, termékenként és távolság-sávonként. Beírás után Enter: azonnal mentődik.
    Excelből is bemásolható (Ctrl+C, majd itt Ctrl+V). Minden változás megmarad az <strong>Ártörténet</strong> menüben.</p>
    <div id="erv"></div>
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

  const sav = ervenyessegSav({ el: el.querySelector('#erv'), tervek, valtozik: () => rajzol() });

  function rajzol() {
    const tt = tervTerkep();
    const datum = sav.allapot.datum;
    racs({
      el: el.querySelector('#racs'),
      sorFejlec: 'Termék \\ Távolság',
      sorok: termekek,
      oszlopok: savok,
      ertek: (t, s) => (datum ? (tt.get(kulcs(t, s)) || []).find((x) => x.ervenyes_tol === datum)?.ertek ?? null
        : terkep.get(kulcs(t, s)) ?? null),
      helyettes: (t, s) => {
        if (!datum) return null;
        const most = terkep.get(kulcs(t, s));
        return most == null ? '–' : fmt.format(most);
      },
      osztaly: (t, s) => (!datum && tt.has(kulcs(t, s)) ? 'tervezett' : ''),
      info: (t, s) => (tt.get(kulcs(t, s)) || []).map((x) =>
        `Előre felvitt díj (${datumHu(x.ervenyes_tol)} naptól): ${x.ertek == null ? 'nincs díj' : fmt.format(x.ertek) + ' Ft/t'}${x.megjegyzes ? ` (${x.megjegyzes})` : ''}`).join('\n'),
      ment: async (valtozasok) => {
        await api.adat('szallitas', 'ment', valtozasok.map(({ sorId, oszlopId, ertek }) => ({ termekId: sorId, savId: oszlopId, dij: ertek })),
          { ervenyesTol: datum, megjegyzes: sav.allapot.megjegyzes });
        if (datum) {
          tervek = (await api.adat('szallitas', 'tablazat')).tervek;
          sav.frissit(tervek);
        } else for (const { sorId, oszlopId, ertek } of valtozasok) terkep.set(kulcs(sorId, oszlopId), ertek);
      },
    });
  }
  rajzol();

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
