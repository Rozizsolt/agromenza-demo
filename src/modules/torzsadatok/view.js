// Törzsadatok képernyő: fülek. Itt NINCS SQL (api.adat hívások).
import { esc, uzenet, ma } from '../../renderer/lib/seged.js';
import { racs } from '../../renderer/lib/racs.js';
import { szerkesztoLista, muveletekModulbol } from '../../renderer/lib/lista.js';

const datumHu = (s) => (s ? s.replace(/-/g, '. ') + '.' : '');
const FULEK = [['arak', 'Termékárak telephelyenként'], ['fuvar', 'Fuvarozás']];
const allapot = { ful: 'arak', datum: ma() };

export async function render(el, api) {
  el.innerHTML = `
    <h1>Törzsadatok</h1>
    <div class="szegmens" id="tFulek">${FULEK.map(([k, c]) => `<button type="button" data-k="${k}">${esc(c)}</button>`).join('')}</div>
    <div id="tTartalom" style="margin-top:14px"></div>`;
  const q = (s) => el.querySelector(s);

  async function mutat() {
    el.querySelectorAll('#tFulek button').forEach((b) => b.classList.toggle('aktiv', b.dataset.k === allapot.ful));
    if (allapot.ful === 'arak') await arak(api, q('#tTartalom'));
    else await fuvar(api, q('#tTartalom'));
  }
  q('#tFulek').onclick = (e) => { const k = e.target.dataset?.k; if (k) { allapot.ful = k; mutat(); } };
  await mutat();
}

// ---------- Termékárak telephelyenként ----------

async function arak(api, el) {
  let g;
  try { g = await api.adat('biblia', 'gyariArak', allapot.datum); } catch (e) { uzenet(e.message, true); return; }
  const ar = new Map(g.arak.map((a) => [`${a.termek_id}|${a.telephely_id}`, a]));
  el.innerHTML = `
    <div class="kartya ervenyesseg">
      <div class="form wrap" style="align-items:center;margin:0">
        <strong>Az árak ezen a napon / a beírt ár ettől a naptól érvényes:</strong>
        <input type="date" id="tDatum" value="${esc(allapot.datum)}" />
        ${allapot.datum !== ma() ? '<button class="btn secondary kicsi" id="tMa">Vissza a mai napra</button>' : ''}
      </div>
      <p class="muted kis" style="margin:8px 0 0">Egy ár addig érvényes, amíg újabb nem lép életbe (a korábbi napok ára nem változik). Előre felvitt áremeléshez
        állítsa a dátumot arra a napra, amikortól az új ár él. Üres cella = ebből a gyárból nem kapható.
        <span class="becsult">*</span> sárga cella = becsült ár (még nincs valódi gyári árlista). Excelből kimásolt tartomány beilleszthető (Ctrl+V).
        ${g.kesobbiValtozasok.length ? `<br><strong>Előre felvitt árváltozás:</strong> ${g.kesobbiValtozasok.map((d) => `<button class="btn secondary kicsi" data-nap="${d}">${datumHu(d)}</button>`).join(' ')}` : ''}</p>
    </div>
    <h2>Gyári ár (nettó Ft/t), ${datumHu(allapot.datum)}</h2>
    <div id="tRacs"></div>
    <h2>A termékek alapértelmezett fuvarozási módja</h2>
    <p class="muted kis" style="margin-top:-8px">A Bibliában vevőnként átírható (egy vevőnél egy termékre minden gyárnál ugyanaz). Saját fuvarnál a szállítási költség 0 Ft.</p>
    <div class="form wrap" id="tModok">${g.termekek.map((t) => `<label>${esc(t.nev)}<select data-termek="${t.id}">
      <option value="">–</option>${g.fuvarModok.map((m) => `<option ${t.alap_fuvar_mod === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>`).join('')}</div>`;

  racs({
    el: el.querySelector('#tRacs'),
    sorok: g.termekek,
    oszlopok: g.telephelyek,
    sorFejlec: 'Termék',
    ertek: (termekId, telId) => ar.get(`${termekId}|${telId}`)?.ar ?? null,
    osztaly: (termekId, telId) => (ar.get(`${termekId}|${telId}`)?.kitalalt ? 'kitalalt' : ''),
    info: (termekId, telId) => { const a = ar.get(`${termekId}|${telId}`); return a ? `${datumHu(a.tol)}-tól${a.kitalalt ? ', becsült ár' : ''}` : ''; },
    ment: (valtozasok) => api.adat('biblia', 'gyariArMent', allapot.datum, valtozasok.map((v) => ({ telephelyId: v.oszlopId, termekId: v.sorId, ertek: v.ertek }))),
  });

  el.querySelector('#tDatum').addEventListener('change', (e) => { if (e.target.value) { allapot.datum = e.target.value; arak(api, el); } });
  el.querySelector('#tMa')?.addEventListener('click', () => { allapot.datum = ma(); arak(api, el); });
  el.querySelectorAll('[data-nap]').forEach((b) => b.addEventListener('click', () => { allapot.datum = b.dataset.nap; arak(api, el); }));
  el.querySelector('#tModok').addEventListener('change', async (e) => {
    try { await api.adat('biblia', 'termekFuvarModMent', Number(e.target.dataset.termek), e.target.value); uzenet('Mentve.'); }
    catch (err) { uzenet(err.message, true); }
  });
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
