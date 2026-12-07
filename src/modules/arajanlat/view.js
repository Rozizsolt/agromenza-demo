import { esc, ft, szam, parseSzam, ma, uzenet } from '../../renderer/lib/seged.js';
import { kereso } from '../../renderer/lib/kereso.js';

const HIANY_SZOVEG = {
  tavolsag: 'Hiányzó távolság',
  sav: 'Nincs ilyen km-sáv',
  dij: 'Nincs szállítási díj ehhez a sávhoz',
};

export async function render(el, api) {
  // Minden adat az adatrétegből jön (arajanlat/adat.js), itt nincs SQL és nincs árszámítás.
  const { ugyfelek, termekek, telepulesek } = await api.adat('arajanlat', 'kezdoAdatok');
  const szabalyok = await api.adat('beallitasok', 'szabalyok');

  // Az ajánlat állapota
  let tetelek = [{ termekId: null, tonna: null, lista: [], valasztott: null, kezi: false }];
  let mentettId = null;

  el.innerHTML = `
    <h1>Új árajánlat</h1>
    <div class="kartya racs">
      <label style="min-width:380px">Ügyfél (keresés névre, településre, kapcsolattartóra)
        <div id="ugyfelKereso"></div></label>
      <label>Szállítási hely (település)
        <input id="cel" list="telepulesek" placeholder="pl. Cegléd" /></label>
      <label>Ajánlat kelte <input id="datum" type="date" value="${ma()}" /></label>
      <label>Érvényes (nap) <input id="ervenyes" type="number" min="1" value="${szabalyok.ajanlatErvenyesNap}" style="width:90px" /></label>
      <div class="muted" id="ervenyesIg" style="padding-bottom:10px"></div>
      <datalist id="telepulesek">${telepulesek.map((t) => `<option value="${esc(t)}">`).join('')}</datalist>
    </div>
    <div id="tetelek"></div>
    <button class="btn secondary" id="ujTetel">+ Új tétel</button>
    <div class="kartya">
      <label>Megjegyzés az ajánlaton (nem kötelező)
        <textarea id="megjegyzes" rows="2" style="width:100%"></textarea></label>
    </div>
    <div class="osszesito">
      <div>Összesen (nettó): <strong id="osszesen">–</strong></div>
      <button class="btn nagy" id="mentes">Ajánlat mentése</button>
    </div>
    <div id="mentve"></div>
  `;
  const $ = (s) => el.querySelector(s);
  const tetelDiv = $('#tetelek');
  // A kiszámolt érvényességi dátum kiírása (kelte + érvényes napok) – ez kerül a Word ajánlatba is.
  const ervenyesFrissit = () => {
    const d = $('#datum').value, n = Number($('#ervenyes').value) || 0;
    if (!d || !n) { $('#ervenyesIg').textContent = ''; return; }
    const [y, m, nap] = d.split('-').map(Number);
    const v = new Date(y, m - 1, nap + n);
    $('#ervenyesIg').textContent = `Érvényes: ${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}-ig`;
  };
  $('#datum').addEventListener('input', ervenyesFrissit);
  $('#ervenyes').addEventListener('input', ervenyesFrissit);
  ervenyesFrissit();
  kereso({
    el: $('#ugyfelKereso'),
    azonosito: 'ugyfel',
    elemek: ugyfelek,
    mezok: ['nev', 'telepules', 'kapcsolattarto', 'adoszam'],
    cimke: (u) => u.nev,
    alcimke: (u) => [u.telepules, u.kapcsolattarto].filter(Boolean).join(' · '),
    placeholder: 'Kezdje el gépelni az ügyfél nevét...',
  });

  const valasztottForras = (t) => t.lista.find((f) => f.telephely_id === t.valasztott && f.egysegar != null);
  const tetelOsszeg = (t) => {
    const f = valasztottForras(t);
    return f && t.tonna > 0 ? f.egysegar * t.tonna : null;
  };

  async function frissitForrasok(t) {
    const cel = $('#cel').value.trim();
    if (!t.termekId || !cel) { t.lista = []; t.valasztott = null; return; }
    t.lista = await api.adat('arajanlat', 'forrasok', t.termekId, cel);
    const legolcsobb = t.lista.find((f) => f.egysegar != null);
    if (!t.kezi || !valasztottForras(t)) { t.valasztott = legolcsobb ? legolcsobb.telephely_id : null; t.kezi = false; }
  }

  function rajzol() {
    tetelDiv.innerHTML = tetelek.map((t, i) => {
      const cel = $('#cel').value.trim();
      let tabla = '';
      if (!t.termekId) tabla = '<p class="muted">Válasszon terméket.</p>';
      else if (!cel) tabla = '<p class="muted">Adja meg a szállítási helyet (fent).</p>';
      else if (!t.lista.length) tabla = '<p class="hiba-szoveg">Ez a termék egyik telephelyen sem kapható (nincs ára).</p>';
      else {
        const legolcsobbId = t.lista.find((f) => f.egysegar != null)?.telephely_id;
        tabla = `<table class="forrasok"><thead><tr>
            <th></th><th>Telephely</th><th>Távolság</th><th>Gyári ár</th><th>Szállítás</th><th>Egységár</th><th>Összesen</th>
          </tr></thead><tbody>
          ${t.lista.map((f) => {
            if (f.hiany === 'tavolsag')
              return `<tr class="hianyzo"><td></td><td>${esc(f.nev)}${f.nev === f.telepules ? '' : `<br><span class="muted">${esc(f.telepules)}</span>`}</td>
                <td colspan="5">⚠️ Hiányzó távolság: ${esc(f.telepules)} – ${esc(cel)}
                  <input class="km-input" data-tetel="${i}" data-telepules="${esc(f.telepules)}" placeholder="km" style="width:80px" />
                  <button class="btn kicsi km-mentes" data-tetel="${i}" data-telepules="${esc(f.telepules)}">Mentés</button></td></tr>`;
            if (f.hiany)
              return `<tr class="hianyzo"><td></td><td>${esc(f.nev)}</td><td>${szam(f.km)} km</td>
                <td colspan="4">⚠️ ${HIANY_SZOVEG[f.hiany]} (a Szállítási díjak menüben pótolható)</td></tr>`;
            const val = f.telephely_id === t.valasztott;
            return `<tr class="${val ? 'valasztott' : ''}">
              <td><input type="radio" name="forras${i}" data-tetel="${i}" value="${f.telephely_id}" ${val ? 'checked' : ''}></td>
              <td>${esc(f.nev)}${f.nev === f.telepules ? '' : `<br><span class="muted">${esc(f.telepules)}</span>`}
                ${f.telephely_id === legolcsobbId ? '<span class="cimke">legolcsóbb</span>' : ''}</td>
              <td>${szam(f.km)} km<br><span class="muted">${esc(f.sav.nev)}</span></td>
              <td>${ft(f.ar)}/t</td><td>${ft(f.szallitas)}/t</td><td><strong>${ft(f.egysegar)}/t</strong></td>
              <td>${t.tonna > 0 ? ft(f.egysegar * t.tonna) : '–'}</td></tr>`;
          }).join('')}</tbody></table>`;
      }
      return `<div class="kartya tetel">
        <div class="tetel-fej">
          <strong>${i + 1}. tétel</strong>
          <div class="termek-kereso" data-tetel="${i}" style="width:360px"></div>
          <input class="tonna" data-tetel="${i}" placeholder="tonna" value="${t.tonna != null ? szam(t.tonna) : ''}" style="width:110px" /> t
          <span class="tetel-osszeg">${tetelOsszeg(t) != null ? ft(tetelOsszeg(t)) : ''}</span>
          ${tetelek.length > 1 ? `<button class="btn secondary kicsi torol" data-tetel="${i}">Tétel törlése</button>` : ''}
        </div>${tabla}</div>`;
    }).join('');
    // Kereshető termékválasztó minden tételhez
    tetelDiv.querySelectorAll('.termek-kereso').forEach((d) => {
      const i = d.dataset.tetel;
      kereso({
        el: d,
        elemek: termekek,
        mezok: ['nev', 'megjegyzes'],
        cimke: (p) => p.nev,
        alcimke: (p) => p.megjegyzes || '',
        placeholder: 'Termék keresése...',
        kezdo: tetelek[i].termekId,
        rejtettAttr: `class="termek" data-tetel="${i}"`,
      });
    });
    const ossz = tetelek.map(tetelOsszeg);
    $('#osszesen').textContent = ossz.some((x) => x != null) ? ft(ossz.reduce((a, b) => a + (b || 0), 0)) : '–';
  }

  async function mindentFrissit() {
    for (const t of tetelek) await frissitForrasok(t);
    rajzol();
  }

  $('#ugyfel').onchange = async () => {
    const u = ugyfelek.find((x) => String(x.id) === $('#ugyfel').value);
    if (u) $('#cel').value = u.telepules;
    await mindentFrissit();
  };
  $('#cel').onchange = mindentFrissit;
  $('#ujTetel').onclick = () => { tetelek.push({ termekId: null, tonna: null, lista: [], valasztott: null, kezi: false }); rajzol(); };

  tetelDiv.addEventListener('change', async (e) => {
    const i = Number(e.target.dataset.tetel);
    const t = tetelek[i];
    if (!t) return;
    if (e.target.classList.contains('termek')) {
      t.termekId = Number(e.target.value) || null; t.kezi = false;
      await frissitForrasok(t); rajzol();
    } else if (e.target.classList.contains('tonna')) {
      const n = parseSzam(e.target.value);
      if (Number.isNaN(n) || (n != null && n <= 0)) { uzenet('A tonna pozitív szám legyen (pl. 25 vagy 12,5).', true); return; }
      t.tonna = n; rajzol();
    } else if (e.target.type === 'radio') {
      t.valasztott = Number(e.target.value); t.kezi = true; rajzol();
    }
  });

  tetelDiv.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const i = Number(b.dataset.tetel);
    if (b.classList.contains('torol')) { tetelek.splice(i, 1); rajzol(); }
    if (b.classList.contains('km-mentes')) {
      const input = b.parentElement.querySelector('.km-input');
      const km = parseSzam(input.value);
      if (km == null || Number.isNaN(km) || km < 0) { uzenet('Adja meg a távolságot km-ben.', true); return; }
      const a = b.dataset.telepules, cel = $('#cel').value.trim();
      try {
        await api.adat('arajanlat', 'tavolsagMentes', a, cel, km);
      } catch (err) {
        return uzenet(err.message, true);
      }
      uzenet(`Távolság elmentve: ${a} – ${cel}: ${km} km`);
      await mindentFrissit();
    }
  });

  $('#mentes').onclick = async () => {
    const cel = $('#cel').value.trim();
    if (!cel) return uzenet('Adja meg a szállítási helyet.', true);
    const kesz = tetelek.filter((t) => t.termekId || t.tonna);
    if (!kesz.length) return uzenet('Adjon meg legalább egy tételt.', true);
    for (const [i, t] of kesz.entries()) {
      if (!t.termekId) return uzenet(`A(z) ${i + 1}. tételnél nincs termék kiválasztva.`, true);
      if (!(t.tonna > 0)) return uzenet(`A(z) ${i + 1}. tételnél adja meg a tonnát.`, true);
      if (!valasztottForras(t)) return uzenet(`A(z) ${i + 1}. tételhez nincs kiszámolható telephely.`, true);
    }
    let mentett;
    try {
      mentett = await api.adat('ajanlatok', 'mentes', {
        ugyfelId: Number($('#ugyfel').value) || null,
        celTelepules: cel,
        datum: $('#datum').value || ma(),
        ervenyesNap: Number($('#ervenyes').value) || 8,
        megjegyzes: $('#megjegyzes').value.trim() || null,
        tetelek: kesz.map((t) => ({ termekId: t.termekId, tonna: t.tonna, telephelyId: t.valasztott })),
      });
    } catch (err) {
      return uzenet(err.message, true);
    }
    mentettId = mentett.id;
    const szamStr = mentett.szam;

    $('#mentve').innerHTML = `<div class="kartya siker">
      ✅ Az ajánlat elmentve: <strong>${szamStr}</strong>
      <button class="btn" id="excel">Excel megnyitása</button>
      <button class="btn" id="word">Word ajánlat megnyitása</button>
      <button class="btn secondary" id="uj">Új ajánlat</button></div>`;
    $('#mentes').disabled = true;
    const export_ = async (csatorna) => {
      const v = await api.invoke(csatorna, mentettId);
      if (!v.ok) uzenet(v.hiba, true); else uzenet('Mentve: ' + v.file);
    };
    $('#excel').onclick = () => export_('modul:ajanlat-excel');
    $('#word').onclick = () => export_('modul:ajanlat-word');
    $('#uj').onclick = () => render(el, api);
  };

  rajzol();
}
