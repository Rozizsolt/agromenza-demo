import { esc, parseSzam, uzenet } from '../../renderer/lib/seged.js';
import { szerkesztoLista, muveletekModulbol } from '../../renderer/lib/lista.js';

// Beállítások: az eddig kódba írt üzleti szabályok szerkesztése. Minden adat az adatrétegből jön.
export async function render(el, api) {
  const [sz, fuvarozok, telephelyek, savok] = await Promise.all([
    api.adat('beallitasok', 'szabalyok'),
    api.adat('rendelesek', 'aktivFuvarozok'),
    api.adat('torzsadatok', 'aktivTelephelyek'),
    api.adat('szallitas', 'savok'),
  ]);
  const k = sz.kiosztas;

  el.innerHTML = `
    <h1>Beállítások</h1>
    <p>Itt állíthatók át azok a szabályok, amelyek eddig a programba voltak beleírva. A mentés után azonnal érvényesek.</p>

    <h2>Fuvarozók</h2>
    <p class="muted">A három fuvarozó neve itt átírható. Aki már nem dolgozik velünk, annál vegye ki az „Aktív” pipát.</p>
    <div id="fuvarozok"></div>

    <h2>Árajánlat</h2>
    <div class="kartya">
      <label>Az ajánlat alap érvényessége (nap) <input id="ervenyes" type="number" min="1" value="${sz.ajanlatErvenyesNap}" style="width:90px" /></label>
      <p class="muted">Az Új árajánlat képernyőn ez az érték jelenik meg alapnak, ajánlatonként felülírható.</p>
    </div>

    <h2>Km-sávok</h2>
    <div class="kartya">
      <p class="muted">Egy sávot a felső határa ad meg (pl. 25 és 50 esetén: 0–25 km és 26–50 km). A sáv határának átírása a sávhoz tartozó szállítási díjakat megtartja.</p>
      <div id="savok">${savok.map((s) => `<div class="form" style="margin:6px 0;align-items:center">
        <span style="width:110px">${esc(s.nev)}</span>
        <input data-sav="${s.id}" value="${s.ig_km}" style="width:90px" /> <span>km-ig</span>
        <button class="btn secondary kicsi" data-savment="${s.id}">Átírás</button></div>`).join('')}</div>
      <div class="form"><input id="ujSav" placeholder="Új sáv felső határa (km)" style="width:230px" />
        <button class="btn secondary" id="savHozzaad">Sáv hozzáadása</button></div>
    </div>

    <h2>Fuvarozó-kiosztás szabálya</h2>
    <div class="kartya">
      <p class="muted">A Heti fuvartervezés „Automatikus kiosztás” gombja ezt használja. A kiosztás soronként kézzel mindig átállítható.</p>
      <label><input type="radio" name="mod" value="egyenlo" ${k.mod === 'egyenlo' ? 'checked' : ''} /> <strong>Egyenlő tonna</strong> – a tonnák egyenletesen oszlanak el a fuvarozók között</label><br>
      <label><input type="radio" name="mod" value="telephely" ${k.mod === 'telephely' ? 'checked' : ''} /> <strong>Telephely szerint fix fuvarozó</strong> – minden gyárhoz egy fuvarozó tartozik</label><br>
      <label><input type="radio" name="mod" value="gyar_csomagolas" ${k.mod === 'gyar_csomagolas' ? 'checked' : ''} /> <strong>Gyár + csomagolás szerint fix fuvarozó</strong> – pl. Szabadegyháza hurkázva az 1. fuvarozóé, Szabadegyháza ömlesztve a 2.-é (így készülnek a heti fuvarterv fájlok)</label><br>
      <label><input type="radio" name="mod" value="arany" ${k.mod === 'arany' ? 'checked' : ''} /> <strong>Fix arány</strong> – a tonnák a megadott százalékok szerint oszlanak el</label>

      <div id="telephelyBlokk" style="margin-top:12px">
        <table class="szerk"><thead><tr><th>Telephely</th><th>Fuvarozó</th></tr></thead><tbody>
        ${telephelyek.map((t) => `<tr><td>${esc(t.nev)}</td><td><select data-tel="${t.id}"><option value="">– nincs megadva (egyenlő tonna) –</option>
          ${fuvarozok.map((f) => `<option value="${f.id}" ${Number(k.telephelyFuvarozo[t.id]) === f.id ? 'selected' : ''}>${esc(f.nev)}</option>`).join('')}
        </select></td></tr>`).join('')}</tbody></table>
      </div>

      <div id="gyarCsomBlokk" style="margin-top:12px">
        <table class="szerk"><thead><tr><th>Telephely</th><th>Hurkázva</th><th>Ömlesztve</th></tr></thead><tbody>
        ${telephelyek.map((t) => `<tr><td>${esc(t.nev)}</td>${['hurkazva', 'omlesztve'].map((cs) => `<td><select data-gycs="${t.id}:${cs}"><option value="">– nincs megadva (egyenlő tonna) –</option>
          ${fuvarozok.map((f) => `<option value="${f.id}" ${Number(k.gyarCsomagolasFuvarozo?.[t.id + ':' + cs]) === f.id ? 'selected' : ''}>${esc(f.nev)}</option>`).join('')}
        </select></td>`).join('')}</tr>`).join('')}</tbody></table>
        <p class="muted">Ha egy rendelésnél nincs megadva a csomagolás, a program a legkevesebb tonnát kapó fuvarozóhoz teszi.</p>
      </div>

      <div id="aranyBlokk" style="margin-top:12px">
        <table class="szerk"><thead><tr><th>Fuvarozó</th><th>Arány (%)</th></tr></thead><tbody>
        ${fuvarozok.map((f) => `<tr><td>${esc(f.nev)}</td><td><input data-arany="${f.id}" value="${k.arany[f.id] ?? Math.round(100 / fuvarozok.length)}" style="width:80px" /></td></tr>`).join('')}
        </tbody></table>
        <p class="muted" id="aranyOssz"></p>
      </div>
    </div>

    <div class="form"><button class="btn kiemelt" id="ment">Szabályok mentése</button></div>`;
  const $ = (s) => el.querySelector(s);
  const mod = () => el.querySelector('input[name=mod]:checked').value;

  const lathato = () => {
    $('#telephelyBlokk').style.display = mod() === 'telephely' ? '' : 'none';
    $('#gyarCsomBlokk').style.display = mod() === 'gyar_csomagolas' ? '' : 'none';
    $('#aranyBlokk').style.display = mod() === 'arany' ? '' : 'none';
    const ossz = [...el.querySelectorAll('[data-arany]')].reduce((s, i) => s + (parseSzam(i.value) || 0), 0);
    $('#aranyOssz').textContent = `Összesen: ${ossz} %` + (ossz === 100 ? '' : ' (nem muszáj 100, az arányokat egymáshoz viszonyítja)');
  };
  el.querySelectorAll('input[name=mod]').forEach((r) => r.addEventListener('change', lathato));
  el.querySelectorAll('[data-arany]').forEach((i) => i.addEventListener('input', lathato));
  lathato();

  $('#ment').onclick = async () => {
    try {
      const telephelyFuvarozo = {}, arany = {}, gyarCsomagolasFuvarozo = {};
      el.querySelectorAll('[data-gycs]').forEach((s) => { if (s.value) gyarCsomagolasFuvarozo[s.dataset.gycs] = Number(s.value); });
      el.querySelectorAll('[data-tel]').forEach((s) => { if (s.value) telephelyFuvarozo[s.dataset.tel] = Number(s.value); });
      el.querySelectorAll('[data-arany]').forEach((i) => {
        const n = parseSzam(i.value);
        if (n == null || Number.isNaN(n)) throw new Error('Az arányoknál számot írjon.');
        arany[i.dataset.arany] = n;
      });
      await api.adat('beallitasok', 'szabalyokMent', {
        ajanlatErvenyesNap: parseSzam($('#ervenyes').value), kiosztas: { mod: mod(), telephelyFuvarozo, arany, gyarCsomagolasFuvarozo },
      });
      uzenet('Mentve.');
    } catch (e) { uzenet(e.message, true); }
  };

  $('#savHozzaad').onclick = async () => {
    try { await api.adat('szallitas', 'savHozzaad', parseSzam($('#ujSav').value)); render(el, api); }
    catch (e) { uzenet(e.message, true); }
  };
  el.querySelectorAll('[data-savment]').forEach((b) => (b.onclick = async () => {
    try {
      await api.adat('szallitas', 'savModosit', Number(b.dataset.savment), parseSzam(el.querySelector(`[data-sav="${b.dataset.savment}"]`).value));
      render(el, api);
    } catch (e) { uzenet(e.message, true); }
  }));

  await szerkesztoLista({
    el: $('#fuvarozok'),
    kereso: false,
    muveletek: muveletekModulbol(api, 'rendelesek', { elotag: 'fuvarozo' }),
    torlesKerdes: 'Biztosan törli ezt a fuvarozót?',
    mezok: [
      { nev: 'nev', cim: 'Név', kotelezo: true, szelesseg: '260px' },
      { nev: 'megjegyzes', cim: 'Megjegyzés', szelesseg: '300px' },
      { nev: 'aktiv', cim: 'Aktív', tipus: 'checkbox' },
    ],
  });
}
