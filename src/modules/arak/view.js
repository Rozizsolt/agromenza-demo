import { racs } from '../../renderer/lib/racs.js';
import { ma } from '../../renderer/lib/seged.js';
import { ervenyessegSav, datumHu } from '../../renderer/lib/ervenyesseg.js';

const fmt = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 2 });

export async function render(el, api) {
  let { termekek, telephelyek, arak, tervek } = await api.adat('arak', 'tablazat');
  const kulcs = (t, p) => `${t}|${p}`;
  const terkep = new Map(arak.map((a) => [kulcs(a.termek_id, a.telephely_id), a]));
  const tervTerkep = () => {
    const m = new Map(); // termék|telephely -> [tervek dátum szerint]
    for (const t of tervek) { const k = kulcs(t.termek_id, t.telephely_id); if (!m.has(k)) m.set(k, []); m.get(k).push(t); }
    return m;
  };

  el.innerHTML = `
    <h1>Gyári árak</h1>
    <p>Nettó ár, <strong>Ft/tonna</strong>. Kattintson a cellába, írja be az új árat, és nyomjon Entert: azonnal mentődik.
    Ha egy termék egy telephelyen <strong>nem kapható</strong>, hagyja üresen a cellát (vagy törölje ki az árat):
    az árajánlatnál a program ezt a telephelyet ennél a terméknél nem veszi figyelembe.</p>
    <p class="muted">Tipp: Excelből is bemásolhat egy egész táblázatrészt. Jelölje ki az árakat az Excelben, Ctrl+C,
    majd itt kattintson a bal felső cellába, és Ctrl+V. Minden árváltozás megmarad az <strong>Ártörténet</strong> menüben.</p>
    <div id="erv"></div>
    <div id="racs"></div>`;

  const sav = ervenyessegSav({ el: el.querySelector('#erv'), tervek, valtozik: () => rajzol() });

  function rajzol() {
    const tt = tervTerkep();
    const datum = sav.allapot.datum;
    racs({
      el: el.querySelector('#racs'),
      sorFejlec: 'Termék \\ Telephely',
      uresFelirat: datum ? '' : 'nem kapható',
      sorok: termekek,
      oszlopok: telephelyek.map((t) => ({ id: t.id, nev: t.nev === t.telepules ? t.nev : `${t.nev} – ${t.telepules}` })),
      // Mától: a mostani ár. Későbbi dátum: az arra a napra felvitt ár (üres cellában szürkén a mostani).
      ertek: (t, p) => (datum ? (tt.get(kulcs(t, p)) || []).find((x) => x.ervenyes_tol === datum)?.ertek ?? null
        : terkep.get(kulcs(t, p))?.ar_ft_t ?? null),
      helyettes: (t, p) => {
        if (!datum) return null;
        const most = terkep.get(kulcs(t, p))?.ar_ft_t;
        return most == null ? '–' : fmt.format(most);
      },
      osztaly: (t, p) => (!datum && tt.has(kulcs(t, p)) ? 'tervezett' : ''),
      info: (t, p) => {
        const a = terkep.get(kulcs(t, p));
        const sorok = [];
        if (a?.frissitve) sorok.push('Utoljára változott: ' + a.frissitve);
        for (const x of tt.get(kulcs(t, p)) || [])
          sorok.push(`Előre felvitt ár (${datumHu(x.ervenyes_tol)} naptól): ${x.ertek == null ? 'nem kapható' : fmt.format(x.ertek) + ' Ft/t'}${x.megjegyzes ? ` (${x.megjegyzes})` : ''}`);
        return sorok.join('\n');
      },
      ment: async (valtozasok) => {
        await api.adat('arak', 'ment', valtozasok.map(({ sorId, oszlopId, ertek }) => ({ termekId: sorId, telephelyId: oszlopId, ar: ertek })),
          { ervenyesTol: datum, megjegyzes: sav.allapot.megjegyzes });
        if (datum) {
          tervek = (await api.adat('arak', 'tablazat')).tervek;
          sav.frissit(tervek);
        } else for (const { sorId, oszlopId, ertek } of valtozasok)
          terkep.set(kulcs(sorId, oszlopId), { ar_ft_t: ertek, frissitve: ma() });
      },
    });
  }
  rajzol();
}
