import { racs } from '../../renderer/lib/racs.js';
import { ma } from '../../renderer/lib/seged.js';

export async function render(el, api) {
  const { termekek, telephelyek, arak } = await api.adat('arak', 'tablazat');
  const kulcs = (t, p) => `${t}|${p}`;
  const terkep = new Map(arak.map((a) => [kulcs(a.termek_id, a.telephely_id), a]));

  el.innerHTML = `
    <h1>Gyári árak</h1>
    <p>Nettó ár, <strong>Ft/tonna</strong>. Kattintson a cellába, írja be az új árat, és nyomjon Entert: azonnal mentődik.
    Ha egy termék egy telephelyen <strong>nem kapható</strong>, hagyja üresen a cellát (vagy törölje ki az árat):
    az árajánlatnál a program ezt a telephelyet ennél a terméknél nem veszi figyelembe.</p>
    <p class="muted">Tipp: Excelből is bemásolhat egy egész táblázatrészt. Jelölje ki az árakat az Excelben, Ctrl+C,
    majd itt kattintson a bal felső cellába, és Ctrl+V.</p>
    <div id="racs"></div>`;

  racs({
    el: el.querySelector('#racs'),
    sorFejlec: 'Termék \\ Telephely',
    uresFelirat: 'nem kapható',
    sorok: termekek,
    oszlopok: telephelyek.map((t) => ({ id: t.id, nev: t.nev === t.telepules ? t.nev : `${t.nev} – ${t.telepules}` })),
    ertek: (t, p) => terkep.get(kulcs(t, p))?.ar_ft_t ?? null,
    info: (t, p) => {
      const a = terkep.get(kulcs(t, p));
      return a?.frissitve ? 'Utoljára frissítve: ' + a.frissitve : '';
    },
    ment: async (valtozasok) => {
      await api.adat('arak', 'ment', valtozasok.map(({ sorId, oszlopId, ertek }) => ({ termekId: sorId, telephelyId: oszlopId, ar: ertek })));
      for (const { sorId, oszlopId, ertek } of valtozasok)
        terkep.set(kulcs(sorId, oszlopId), { ar_ft_t: ertek, frissitve: ma() });
    },
  });
}
