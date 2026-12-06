import { esc, ft, szam, uzenet } from '../../renderer/lib/seged.js';
import { rendez, rendezhetoFejlec, rendezesBetolt } from '../../renderer/lib/rendezes.js';

export async function render(el, api) {
  el.innerHTML = `
    <h1>Mentett ajánlatok</h1>
    <div class="form">
      <input id="kereses" placeholder="Keresés ügyfélre, számra, településre..." style="flex:1" />
      <button class="btn secondary" id="osszes">Összes ajánlat Excelben</button>
    </div>
    <table><thead><tr id="fejlec"></tr></thead>
    <tbody id="lista"></tbody></table>`;
  const lista = el.querySelector('#lista');

  // Rendezés: alapból a legújabb elöl (ajánlatszám szerint csökkenő); fejlécre kattintva más oszlop szerint.
  const allapot = await rendezesBetolt(api, 'ajanlatok', { kulcs: 'szam', tipus: 'szoveg', irany: 'le' });
  let utolsoSorok = [];
  rendezhetoFejlec(el.querySelector('#fejlec'), [
    { cim: 'Szám', kulcs: 'szam', tipus: 'szoveg' },
    { cim: 'Dátum', kulcs: 'datum', tipus: 'datum' },
    { cim: 'Ügyfél', kulcs: 'ugyfel', tipus: 'szoveg' },
    { cim: 'Szállítási hely', kulcs: 'cel_telepules', tipus: 'szoveg' },
    { cim: 'Összesen (nettó)', kulcs: 'osszesen', tipus: 'szam' },
    { cim: '' },
  ], allapot, () => rajzol(utolsoSorok), { api, mentesKulcs: 'ajanlatok' });

  const export_ = async (csatorna, id) => {
    const v = await api.invoke(csatorna, id);
    if (!v.ok) uzenet(v.hiba, true); else uzenet('Mentve: ' + v.file);
  };

  async function frissit() {
    utolsoSorok = await api.adat('ajanlatok', 'lista', el.querySelector('#kereses').value);
    rajzol(utolsoSorok);
  }

  function rajzol(osszes) {
    const sorok = rendez(osszes, allapot);
    lista.innerHTML = sorok.length ? sorok.map((a) => `
      <tr><td><strong>${esc(a.szam)}</strong></td><td>${esc(a.datum)}</td><td>${esc(a.ugyfel || '–')}</td>
        <td>${esc(a.cel_telepules)}</td><td>${ft(a.osszesen)}</td>
        <td class="gombok">
          <button class="btn kicsi secondary" data-m="reszlet" data-id="${a.id}">Részletek</button>
          <button class="btn kicsi" data-m="excel" data-id="${a.id}">Excel</button>
          <button class="btn kicsi" data-m="word" data-id="${a.id}">Word</button>
          <button class="btn kicsi secondary" data-m="torol" data-id="${a.id}" data-szam="${esc(a.szam)}">Törlés</button>
        </td></tr>
      <tr class="reszlet" id="r${a.id}" hidden><td colspan="6"></td></tr>`).join('')
      : '<tr><td colspan="6" class="muted">Még nincs mentett ajánlat. Az „Új árajánlat” menüben készíthet egyet.</td></tr>';
  }

  lista.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const id = Number(b.dataset.id);
    if (b.dataset.m === 'excel') return export_('modul:ajanlat-excel', id);
    if (b.dataset.m === 'word') return export_('modul:ajanlat-word', id);
    if (b.dataset.m === 'torol') {
      if (!confirm(`Biztosan törli a(z) ${b.dataset.szam} ajánlatot? Ez nem vonható vissza.`)) return;
      await api.adat('ajanlatok', 'torol', id);
      return frissit();
    }
    if (b.dataset.m === 'reszlet') {
      const sor = el.querySelector('#r' + id);
      if (!sor.hidden) { sor.hidden = true; return; }
      const t = await api.adat('ajanlatok', 'tetelek', id);
      sor.firstElementChild.innerHTML = `<table class="belso"><tr><th>Termék</th><th>Telephely</th><th>Km</th><th>Tonna</th>
        <th>Gyári ár</th><th>Szállítás</th><th>Egységár</th><th>Összesen</th></tr>
        ${t.map((x) => `<tr><td>${esc(x.termek_nev)}</td><td>${esc(x.telephely_nev)} (${esc(x.telephely_telepules)})</td>
          <td>${szam(x.km)}</td><td>${szam(x.tonna)}</td><td>${ft(x.ar_ft_t)}/t</td><td>${ft(x.szallitas_ft_t)}/t</td>
          <td>${ft(x.ar_ft_t + x.szallitas_ft_t)}/t</td><td>${ft(x.osszeg)}</td></tr>`).join('')}</table>`;
      sor.hidden = false;
    }
  });
  el.querySelector('#kereses').oninput = frissit;
  el.querySelector('#osszes').onclick = () => export_('modul:ajanlat-osszesito');
  frissit();
}
