import { esc, szam, uzenet } from '../../renderer/lib/seged.js';
import { het, jovoHet, eltol, datumbol, datumNappal } from '../../renderer/lib/het.js';

const CSOMAG = { hurkazva: 'hurkázva', omlesztve: 'ömlesztve' };
const ALLAPOT = { uj: 'új', mar_van: 'már mentve volt', ismetlodik: 'többször szerepel' };
const PAROS = { pontos: 'pontos egyezés', kozelito: 'közelítő (mennyiség eltér)', kezi: 'kézzel' };

// A gyár e-mailjében érkező rakodási kódok (járatszámok): beillesztés, előnézet, mentés, párosítás a fuvarokkal.
export async function render(el, api) {
  let aktHet = jovoHet();
  el.innerHTML = `
    <h1>Gyári rakodási kódok</h1>
    <h2>Kódok beillesztése</h2>
    <div class="kartya">
      <p class="muted">Másolja be ide a gyár e-mailjét (elég a kódos rész, de az egész levél is jó). Mentés előtt előnézetet mutat, a már mentett kódokat kihagyja.</p>
      <textarea id="szoveg" rows="7" style="width:100%" placeholder="2026.12.07&#10;A.F.  81232407  2026.50  ZC11  Hungrafeed(R) Gold / nedves  25000  KG  FCA  Szabadegyháza ..."></textarea>
      <div class="form"><button class="btn secondary" id="elonezet">Előnézet</button>
        <button class="btn kiemelt" id="ment" disabled>Mentés és párosítás</button></div>
      <div id="elonezetHely"></div>
    </div>

    <h2>Kódok a fuvarokhoz rendelve</h2>
    <div class="het-valto">
      <button class="btn secondary" id="elozo">◀ Előző hét</button>
      <div><div id="hetCim" class="het-cim"></div></div>
      <button class="btn secondary" id="kovetkezo">Következő hét ▶</button>
      <button class="btn secondary kicsi" id="jovoHetre">Ugrás a jövő hétre</button>
    </div>
    <div id="osszesito" class="csempek"></div>
    <div class="form"><button class="btn secondary" id="ujraParosit">Párosítás újra (a még párosítatlanokra)</button></div>
    <table><thead><tr><th>Nap</th><th>Járatszám</th><th>Gyár</th><th>Termék (gyári)</th><th>Mennyiség</th><th>Fuvar (rendelés)</th><th></th></tr></thead>
    <tbody id="lista"></tbody></table>
    <div id="fuvarokKod"></div>

    <h2>Termékkódok</h2>
    <p class="muted">A gyár termékkódját (pl. ZC11) egyszer rendelje hozzá a saját termékhez, így a párosítás a terméket is figyeli. Ha nincs megadva, a termék nem számít.</p>
    <div id="termekKodok"></div>`;
  const $ = (s) => el.querySelector(s);
  const termekek = (await api.adat('arajanlat', 'kezdoAdatok')).termekek;

  // ---- Beillesztés ----
  $('#elonezet').onclick = async () => {
    const e = await api.adat('gyarikodok', 'elonezet', $('#szoveg').value);
    const uj = e.sorok.filter((s) => s.allapot === 'uj').length;
    $('#ment').disabled = !uj;
    $('#elonezetHely').innerHTML = `
      ${e.hibak.map((h) => `<p style="color:var(--piros)">${esc(h)}</p>`).join('')}
      ${e.sorok.length ? `<p><strong>${e.sorok.length}</strong> kód a szövegben, ebből <strong>${uj}</strong> új.</p>
      <table><thead><tr><th>Nap</th><th>Járatszám</th><th>Hét</th><th>Termék</th><th>Mennyiség</th><th>Gyár</th><th>Állapot</th></tr></thead><tbody>
      ${e.sorok.map((s) => `<tr class="${s.allapot !== 'uj' ? 'szurke-sor' : ''}">
        <td>${esc(datumNappal(s.nap))}</td><td>${esc(s.kod)}</td><td>${esc(s.het)}</td>
        <td>${esc(s.termek_kod)} – ${esc(s.termek_szoveg)}</td><td>${szam(s.mennyiseg_kg / 1000)} t</td>
        <td>${esc(s.gyar)}${s.ismeretlen_gyar ? ' <span class="cimke">ismeretlen gyár</span>' : ''}</td>
        <td>${esc(ALLAPOT[s.allapot])}</td></tr>`).join('')}</tbody></table>` : ''}`;
  };
  $('#szoveg').addEventListener('input', () => { $('#ment').disabled = true; });
  $('#ment').onclick = async () => {
    try {
      const v = await api.adat('gyarikodok', 'ment', $('#szoveg').value);
      uzenet(`${v.uj} új kód mentve, ${v.parositva} fuvarhoz automatikusan hozzárendelve.` + (v.marVolt ? ` (${v.marVolt} már megvolt.)` : ''));
      $('#szoveg').value = ''; $('#elonezetHely').innerHTML = ''; $('#ment').disabled = true;
      frissit();
    } catch (e) { uzenet(e.message, true); }
  };

  // ---- Heti lista ----
  async function frissit() {
    $('#hetCim').textContent = aktHet.cimke;
    const [kodok, rendelesek] = await Promise.all([
      api.adat('gyarikodok', 'lista', { tol: aktHet.tol, ig: aktHet.ig }),
      api.adat('rendelesek', 'lista', { tol: aktHet.tol, ig: aktHet.ig }),
    ]);
    const parosKod = kodok.filter((k) => k.rendeles_id), nyitKod = kodok.filter((k) => !k.rendeles_id);
    const nyitFuvar = rendelesek.filter((r) => !r.jarat_szam);
    const csempe = (cim, n, piros) => `<div class="csempe" ${piros && n ? 'style="border-top-color:var(--piros)"' : ''}><div class="szam" ${piros && n ? 'style="color:var(--piros)"' : ''}>${n}</div>${esc(cim)}</div>`;
    $('#osszesito').innerHTML = csempe('kód összesen', kodok.length) + csempe('párosítva', parosKod.length)
      + csempe('párosítatlan kód', nyitKod.length, true) + csempe('kód nélküli fuvar', nyitFuvar.length, true);

    // aznapi szabad fuvarok a kézi legördülőhöz
    const szabad = {};
    for (const nap of new Set(nyitKod.map((k) => k.nap))) szabad[nap] = await api.adat('gyarikodok', 'szabadRendelesek', nap);
    const opcio = (k) => (szabad[k.nap] || []).map((r) => {
      const egyezoGyar = String(r.telephely_nev || '').toLowerCase() === String(k.gyar).toLowerCase();
      return `<option value="${r.id}">${egyezoGyar ? '' : '(másik gyár) '}${esc(r.ugyfel || '–')} – ${esc(r.termek_nev)} – ${szam(r.tonna)} t – ${esc(r.telephely_nev || '–')}</option>`;
    }).join('');

    $('#lista').innerHTML = kodok.length ? kodok.map((k) => `<tr class="${k.rendeles_id ? '' : 'piros'}">
        <td>${esc(datumNappal(k.nap))}</td><td><strong>${esc(k.kod)}</strong></td><td>${esc(k.gyar)}</td>
        <td>${esc(k.termek_kod || '')} ${esc(k.termek_szoveg || '')}</td><td>${szam(k.mennyiseg_kg / 1000)} t</td>
        <td>${k.rendeles_id
          ? `${esc(k.ugyfel || '–')} – ${esc(k.termek_nev)} – ${szam(k.tonna)} t ${k.csomagolas ? `(${CSOMAG[k.csomagolas]})` : ''}
             <span class="muted">· ${esc(PAROS[k.paros_mod] || '')}</span> <button class="btn kicsi secondary" data-lev="${k.id}">Leválaszt</button>`
          : `<select data-par="${k.id}"><option value="">– nincs fuvarhoz rendelve –</option>${opcio(k)}</select>`}</td>
        <td><button class="btn kicsi secondary" data-torol="${k.id}">Törlés</button></td></tr>`).join('')
      : '<tr><td colspan="7" class="muted">Erre a hétre nincs mentett kód.</td></tr>';

    $('#fuvarokKod').innerHTML = nyitFuvar.length ? `<p style="color:var(--piros)"><strong>Kód nélküli fuvarok ezen a héten (${nyitFuvar.length}):</strong>
      ${nyitFuvar.map((r) => esc(`${datumNappal(r.szallitas_datum)} ${r.telephely_nev || ''} ${r.ugyfel || ''} ${szam(r.tonna)} t`)).join(' · ')}</p>` : '';
  }

  $('#lista').addEventListener('change', async (e) => {
    if (!e.target.dataset.par || !e.target.value) return;
    try { await api.adat('gyarikodok', 'parosit', Number(e.target.dataset.par), Number(e.target.value)); frissit(); }
    catch (x) { uzenet(x.message, true); }
  });
  $('#lista').addEventListener('click', async (e) => {
    const t = e.target.dataset;
    if (t.lev) { await api.adat('gyarikodok', 'parosit', Number(t.lev), null); frissit(); }
    if (t.torol && confirm('Törli ezt a kódot?')) { await api.adat('gyarikodok', 'torol', Number(t.torol)); frissit(); termekKodok(); }
  });
  const lep = (nap) => { aktHet = het(eltol(datumbol(aktHet.tol), nap)); frissit(); };
  $('#elozo').onclick = () => lep(-7);
  $('#kovetkezo').onclick = () => lep(7);
  $('#jovoHetre').onclick = () => { aktHet = jovoHet(); frissit(); };
  $('#ujraParosit').onclick = async () => {
    const n = await api.adat('gyarikodok', 'automatikusParosit');
    uzenet(n ? `${n} kód hozzárendelve.` : 'Nem találtam új párosítást.');
    frissit();
  };

  // ---- Termékkódok ----
  async function termekKodok() {
    const sorok = await api.adat('gyarikodok', 'termekKodok');
    $('#termekKodok').innerHTML = sorok.length ? `<table><thead><tr><th>Gyári termékkód</th><th>Gyári terméknév</th><th>Saját termék</th></tr></thead><tbody>
      ${sorok.map((s) => `<tr><td>${esc(s.termek_kod)}</td><td>${esc(s.termek_szoveg)}</td>
        <td><select data-tk="${esc(s.termek_kod)}"><option value="">– nincs hozzárendelve –</option>
        ${termekek.map((t) => `<option value="${t.id}" ${t.id === s.termek_id ? 'selected' : ''}>${esc(t.nev)}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table>`
      : '<p class="muted">Még nincs mentett kód.</p>';
  }
  $('#termekKodok').addEventListener('change', async (e) => {
    if (!e.target.dataset.tk) return;
    await api.adat('gyarikodok', 'termekKodBeallit', e.target.dataset.tk, Number(e.target.value) || null);
    uzenet('Mentve. A „Párosítás újra” már ezt is figyelembe veszi.');
  });

  frissit();
  termekKodok();
}
