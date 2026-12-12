import { esc, ft, szam, parseSzam, uzenet } from '../../renderer/lib/seged.js';
import { kereso } from '../../renderer/lib/kereso.js';
import { rendez, rendezhetoFejlec, rendezesBetolt } from '../../renderer/lib/rendezes.js';
import { jovoHet, ezAHet, hetJelzo, datumNappal, maStr } from '../../renderer/lib/het.js';

const CSOMAG = { hurkazva: 'hurkázva', omlesztve: 'ömlesztve' };
const JELZO = { jovo: '<span class="cimke">jövő hét</span>', ez: '<span class="cimke szurke">ez a hét</span>' };

export async function render(el, api) {
  const { ugyfelek, termekek } = await api.adat('arajanlat', 'kezdoAdatok');
  const jh = jovoHet();

  el.innerHTML = `
    <h1>Rendelések</h1>
    <div class="kartya racs">
      <label>Felvétel napja <input id="rogzitve" type="date" value="${maStr()}" /></label>
      <label>Szállítás napja <input id="datum" type="date" value="${jh.tol}" /></label>
      <label style="min-width:300px">Ügyfél <div id="ugyfelKereso"></div></label>
      <label style="min-width:300px">Termék <div id="termekKereso"></div></label>
      <label>Tonna <input id="tonna" placeholder="pl. 23" style="width:100px" /></label>
      <label>Csomagolás <select id="csomagolas"><option value="">–</option><option value="hurkazva">hurkázva (23 t)</option><option value="omlesztve">ömlesztve (25 t)</option></select></label>
      <label style="min-width:280px">Telephely <select id="telephely"><option value="">– előbb ügyfél és termék –</option></select></label>
      <label style="flex:1;min-width:200px">Megjegyzés <input id="megjegyzes" /></label>
      <button class="btn" id="felvesz">Rendelés felvétele</button>
    </div>
    <div class="form" style="align-items:center">
      <strong>Mutasd:</strong>
      <select id="szuro">
        <option value="jovo">Jövő hét – ${esc(jh.cimke)}</option>
        <option value="ez">Ez a hét – ${esc(ezAHet().cimke)}</option>
        <option value="mind">Minden rendelés</option>
      </select>
      <span id="osszeg" class="muted"></span>
    </div>
    <table><thead><tr id="fejlec"></tr></thead><tbody id="lista"></tbody></table>`;
  const $ = (s) => el.querySelector(s);

  kereso({ el: $('#ugyfelKereso'), azonosito: 'ugyfel', elemek: ugyfelek, mezok: ['nev', 'telepules', 'kapcsolattarto'],
    cimke: (u) => u.nev, alcimke: (u) => u.telepules, placeholder: 'Ügyfél keresése...' });
  kereso({ el: $('#termekKereso'), azonosito: 'termek', elemek: termekek, mezok: ['nev', 'megjegyzes'],
    cimke: (p) => p.nev, placeholder: 'Termék keresése...' });

  // Telephely-javaslat: ugyanaz az árszámítás, mint az árajánlatnál; alapból a legolcsóbb.
  async function forrasFrissit() {
    const sel = $('#telephely');
    const u = ugyfelek.find((x) => String(x.id) === $('#ugyfel').value);
    const termekId = Number($('#termek').value);
    if (!u || !termekId) { sel.innerHTML = '<option value="">– előbb ügyfél és termék –</option>'; return; }
    const lista = (await api.adat('arajanlat', 'forrasok', termekId, u.telepules)).filter((f) => f.egysegar != null);
    sel.innerHTML = lista.length
      ? lista.map((f, i) => `<option value="${f.telephely_id}">${esc(f.nev)} – ${ft(f.egysegar)}/t (${szam(f.km)} km)${i === 0 ? ' – legolcsóbb' : ''}</option>`).join('')
      : '<option value="">nincs kiszámolható telephely (ár vagy távolság hiányzik)</option>';
  }
  $('#ugyfel').addEventListener('change', forrasFrissit);
  $('#termek').addEventListener('change', forrasFrissit);

  $('#felvesz').onclick = async () => {
    const tonna = parseSzam($('#tonna').value);
    try {
      await api.adat('rendelesek', 'felvesz', {
        szallitasDatum: $('#datum').value,
        ugyfelId: Number($('#ugyfel').value) || null,
        termekId: Number($('#termek').value) || null,
        tonna: Number.isNaN(tonna) ? null : tonna,
        telephelyId: Number($('#telephely').value) || null,
        csomagolas: $('#csomagolas').value || null,
        megjegyzes: $('#megjegyzes').value.trim(),
        rogzitve: $('#rogzitve').value,
      });
      uzenet('Rendelés felvéve.');
      $('#tonna').value = ''; $('#megjegyzes').value = '';
      frissit();
    } catch (e) { uzenet(e.message, true); }
  };

  // Lista
  const allapot = await rendezesBetolt(api, 'rendelesek', { kulcs: 'szallitas_datum', tipus: 'datum', irany: 'fel' });
  let sorok = [];
  rendezhetoFejlec($('#fejlec'), [
    { cim: 'Felvétel napja', kulcs: 'rogzitve', tipus: 'datum' },
    { cim: 'Szállítás napja', kulcs: 'szallitas_datum', tipus: 'datum' },
    { cim: 'Ügyfél', kulcs: 'ugyfel', tipus: 'szoveg' },
    { cim: 'Település', kulcs: 'cel_telepules', tipus: 'szoveg' },
    { cim: 'Termék', kulcs: 'termek_nev', tipus: 'szoveg' },
    { cim: 'Tonna', kulcs: 'tonna', tipus: 'szam' },
    { cim: 'Csomagolás', kulcs: 'csomagolas', tipus: 'szoveg' },
    { cim: 'Telephely', kulcs: 'telephely_nev', tipus: 'szoveg' },
    { cim: 'Járatszám', kulcs: 'jarat_szam', tipus: 'szoveg' },
    { cim: 'Fuvarozó', kulcs: 'fuvarozo', tipus: 'szoveg' },
    { cim: '' },
  ], allapot, () => rajzol(), { api, mentesKulcs: 'rendelesek' });

  function rajzol() {
    const r = rendez(sorok, allapot);
    $('#lista').innerHTML = r.length ? r.map((x) => `<tr>
        <td>${esc(x.rogzitve || '–')}</td>
        <td>${esc(datumNappal(x.szallitas_datum))} ${JELZO[hetJelzo(x.szallitas_datum)] || ''}</td>
        <td>${esc(x.ugyfel || '–')}</td><td>${esc(x.cel_telepules)}</td><td>${esc(x.termek_nev)}</td>
        <td>${szam(x.tonna)} t</td><td>${esc(CSOMAG[x.csomagolas] || '–')}</td><td>${esc(x.telephely_nev || '–')}</td>
        <td>${x.jarat_szam ? esc(x.jarat_szam) : '<span class="muted">–</span>'}</td>
        <td>${x.fuvarozo ? esc(x.fuvarozo) : '<span class="muted">nincs kiosztva</span>'}</td>
        <td><button class="btn kicsi secondary" data-torol="${x.id}">Törlés</button></td></tr>`).join('')
      : '<tr><td colspan="11" class="muted">Ebben az időszakban nincs rendelés.</td></tr>';
    const t = sorok.reduce((s, x) => s + Number(x.tonna), 0);
    $('#osszeg').textContent = `${sorok.length} rendelés, összesen ${szam(t)} t`;
  }

  async function frissit() {
    const v = $('#szuro').value;
    const h = v === 'jovo' ? jh : v === 'ez' ? ezAHet() : null;
    sorok = await api.adat('rendelesek', 'lista', h ? { tol: h.tol, ig: h.ig } : {});
    rajzol();
  }
  $('#szuro').onchange = frissit;
  $('#lista').addEventListener('click', async (e) => {
    const id = e.target.dataset?.torol;
    if (!id || !confirm('Biztosan törli ezt a rendelést?')) return;
    await api.adat('rendelesek', 'torol', Number(id));
    frissit();
  });
  frissit();
}
