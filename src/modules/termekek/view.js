// Termékek képernyő (a sandbox Gyári árak + Telephelyek és termékek oldala alapján): minden termék minden gyárhoz
// egy mátrixban, alatta a terméklista és az alapértelmezett fuvarozási mód. Itt NINCS SQL.
import { esc, uzenet, ma } from '../../renderer/lib/seged.js';
import { racs, NINCS } from '../../renderer/lib/racs.js';
import { ervenyessegSav, datumHu } from '../../renderer/lib/ervenyesseg.js';
import { szerkesztoLista } from '../../renderer/lib/lista.js';

const fmt = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 2 });
const kulcs = (t, p) => `${t}|${p}`;

export async function render(el, api) {
  let g = await api.adat('biblia', 'gyariArTablazat');
  el.innerHTML = `
    <h1>Termékek és gyári árak</h1>
    <p>Nettó gyári ár, <strong>Ft/tonna</strong>. Kattintson a cellába, írja be az új árat, és nyomjon Entert: azonnal mentődik, és a Biblia is ezzel számol.
    Ha egy termék egy gyárban <strong>nem kapható</strong>, hagyja üresen a cellát (vagy törölje ki az árat): a Bibliában ez a gyár ennél a terméknél nem jelenik meg.</p>
    <p class="muted">Tipp: Excelből is bemásolhat egy egész táblázatrészt. Jelölje ki az árakat az Excelben, Ctrl+C, majd itt kattintson a bal felső cellába, és Ctrl+V.
    Sárga cella = becsült ár (még nincs valódi gyári árlista). „Ettől a naptól” módban a kitörölt cella az előre felvitt árat törli;
    ha a termék attól a naptól nem lesz kapható abban a gyárban, írjon a cellába „x”-et. Minden árváltozás megmarad az <strong>Ártörténet</strong> menüben.</p>
    <div id="erv"></div>
    <div id="racs"></div>
    <h2>Termékek</h2>
    <p class="muted kis" style="margin-top:-8px">Ha egy termék megszűnik, vegye ki a pipát az „Aktív” oszlopban: így sehol nem jelenik meg, de a régi rendelések megmaradnak.</p>
    <div id="lista"></div>
    <h2>A termékek alapértelmezett fuvarozási módja</h2>
    <p class="muted kis" style="margin-top:-8px">A Bibliában vevőnként átírható (egy vevőnél egy termékre minden gyárnál ugyanaz). Saját fuvarnál a szállítási költség 0 Ft.</p>
    <div class="form wrap" id="modok"></div>`;

  const tervTerkep = () => {
    const m = new Map(); // termék|gyár -> [előre felvitt árak dátum szerint]
    for (const t of g.tervek) { const k = kulcs(t.termek_id, t.telephely_id); if (!m.has(k)) m.set(k, []); m.get(k).push(t); }
    return m;
  };
  // ervenyessegSav: egy-egy jövőbeli napra hány ár van felvíve
  const sav = ervenyessegSav({ el: el.querySelector('#erv'), tervek: g.tervek, valtozik: () => rajzol() });

  function rajzol() {
    const terkep = new Map(g.arak.map((a) => [kulcs(a.termek_id, a.telephely_id), a]));
    const tt = tervTerkep();
    const datum = sav.allapot.datum;
    racs({
      el: el.querySelector('#racs'),
      sorFejlec: 'Termék \\ Gyár',
      uresFelirat: datum ? '' : 'nem kapható',
      sorok: g.termekek,
      oszlopok: g.telephelyek.map((t) => ({ id: t.id, nev: t.nev === t.telepules ? t.nev : `${t.nev} – ${t.telepules}` })),
      // Mától: a mostani ár. Későbbi dátum: az arra a napra felvitt ár (üres cellában szürkén a mostani).
      // Jövőbeli napon a felvitt „nem kapható” külön értékként (NINCS) látszik, az üres cella = nincs terv aznapra.
      nemKaphato: !!datum,
      ertek: (t, p) => {
        if (!datum) return terkep.get(kulcs(t, p))?.ar ?? null;
        const terv = (tt.get(kulcs(t, p)) || []).find((x) => x.ervenyes_tol === datum);
        return !terv ? null : terv.ertek == null ? NINCS : terv.ertek;
      },
      helyettes: (t, p) => {
        if (!datum) return null;
        const most = terkep.get(kulcs(t, p))?.ar;
        return most == null ? '–' : fmt.format(most);
      },
      osztaly: (t, p) => [!datum && tt.has(kulcs(t, p)) ? 'tervezett' : '', !datum && terkep.get(kulcs(t, p))?.kitalalt ? 'kitalalt' : ''].join(' '),
      info: (t, p) => {
        const a = terkep.get(kulcs(t, p));
        const sorok = [];
        if (a) sorok.push(`${datumHu(a.tol)} naptól érvényes${a.kitalalt ? ', becsült ár' : ''}`);
        for (const x of tt.get(kulcs(t, p)) || [])
          sorok.push(`Előre felvitt ár (${datumHu(x.ervenyes_tol)} naptól): ${x.ertek == null ? 'nem kapható' : fmt.format(x.ertek) + ' Ft/t'}${x.megjegyzes ? ` (${x.megjegyzes})` : ''}`);
        return sorok.join('\n');
      },
      ment: async (valtozasok) => {
        const cella = ({ sorId, oszlopId, ertek }) => ({ termekId: sorId, telephelyId: oszlopId, ertek: ertek === NINCS ? null : ertek });
        // Jövőbeli napon a kitörölt cella a tervet törli (marad a korábbi ár), nem „nem kapható”-t rögzít.
        const torlendo = datum ? valtozasok.filter((v) => v.ertek == null) : [];
        const mentendo = valtozasok.filter((v) => !torlendo.includes(v));
        if (torlendo.length) await api.adat('biblia', 'gyariTervTorol', datum, torlendo.map(cella));
        if (mentendo.length) await api.adat('biblia', 'gyariArMent', datum || ma(), mentendo.map(cella), { megjegyzes: sav.allapot.megjegyzes });
        g = await api.adat('biblia', 'gyariArTablazat');
        if (datum) sav.frissit(g.tervek);
      },
    });
  }
  rajzol();

  function modok() {
    el.querySelector('#modok').innerHTML = g.termekek.map((t) => `<label>${esc(t.nev)}<select data-termek="${t.id}">
      <option value="">–</option>${g.fuvarModok.map((m) => `<option ${t.alap_fuvar_mod === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>`).join('');
  }
  modok();
  el.querySelector('#modok').addEventListener('change', async (e) => {
    try { await api.adat('biblia', 'termekFuvarModMent', Number(e.target.dataset.termek), e.target.value); uzenet('Mentve.'); }
    catch (err) { uzenet(err.message, true); }
  });

  // Terméklista: új termék, átnevezés, aktív pipa. Változás után a mátrix is frissül.
  const ujra = async () => { g = await api.adat('biblia', 'gyariArTablazat'); rajzol(); modok(); };
  await szerkesztoLista({
    el: el.querySelector('#lista'),
    kereso: false,
    muveletek: {
      betolt: () => api.adat('termekek', 'lista'),
      hozzaad: async (adat) => { await api.adat('termekek', 'hozzaad', adat); await ujra(); },
      modosit: async (id, adat) => { await api.adat('termekek', 'modosit', id, adat); await ujra(); },
    },
    mezok: [
      { nev: 'nev', cim: 'Termék neve', kotelezo: true, szelesseg: '320px' },
      { nev: 'aktiv', cim: 'Aktív', tipus: 'checkbox' },
    ],
  });
}
