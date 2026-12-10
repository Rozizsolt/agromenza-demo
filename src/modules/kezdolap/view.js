import { esc, ft } from '../../renderer/lib/seged.js';

// A leggyakrabban használt funkciók nagy gombként (a többi a bal oldali menüben, csoportosítva).
// Ha Robi mást használ gyakrabban, elég ezt a listát átírni.
const NAGY_GOMBOK = [
  { modul: 'arajanlat', ikon: '🧾', cim: 'Új árajánlat', leiras: 'Ügyfél, termék, tonna: a program kiszámolja, honnan a legolcsóbb.' },
  { modul: 'arlista', ikon: '📋', cim: 'Árlista', leiras: 'Megrendelőnkénti árak, végleges számlázási ár.' },
  { modul: 'arak', ikon: '💰', cim: 'Gyári árak', leiras: 'Árak átírása, áremelés előre felvitele.' },
  { modul: 'rendelesek', ikon: '📦', cim: 'Rendelések', leiras: 'Jövő heti rendelések felvétele.' },
];

export async function render(el, api) {
  const o = await api.adat('kezdolap', 'osszefoglalo');
  const info = await api.info();
  el.innerHTML = `
    <h1>Üdvözöljük az AgroMenza programban!</h1>
    <div class="nagy-gombok">${NAGY_GOMBOK.map((g) => `<button class="nagy-gomb" data-modul="${g.modul}">
      <span class="ikon">${g.ikon}</span><span class="cim">${esc(g.cim)}</span><span class="leiras">${esc(g.leiras)}</span></button>`).join('')}</div>
    <div class="csempek">
      <div class="csempe"><div class="szam">${o.ugyfelek}</div>ügyfél</div>
      <div class="csempe"><div class="szam">${o.telephelyek}</div>telephely</div>
      <div class="csempe"><div class="szam">${o.termekek}</div>termék</div>
      <div class="csempe"><div class="szam">${o.ajanlatok}</div>mentett ajánlat</div>
    </div>
    ${o.legregebbiAr ? `<p class="muted">A legrégebben frissített gyári ár dátuma: ${esc(o.legregebbiAr)}</p>` : ''}
    <div class="kartya">
      <strong>Így készül egy árajánlat</strong>
      <ol>
        <li>Ha változtak az árak: <em>Gyári árak</em> menü, írja át a cellákat.</li>
        <li><em>Új árajánlat</em>: válassza ki az ügyfelet, a terméket és a tonnát. A program kiszámolja, honnan a legolcsóbb.</li>
        <li><em>Ajánlat mentése</em>, majd egy gombnyomással Excel és Word.</li>
      </ol>
    </div>
    ${o.legutobbiak.length ? `<h2>Legutóbbi ajánlatok</h2><table><tr><th>Szám</th><th>Dátum</th><th>Ügyfél</th><th>Összesen</th></tr>
      ${o.legutobbiak.map((a) => `<tr><td>${esc(a.szam)}</td><td>${esc(a.datum)}</td><td>${esc(a.ugyfel || '–')}</td><td>${ft(a.osszesen)}</td></tr>`).join('')}</table>` : ''}
    <p class="muted" style="margin-top:28px">Az adatok helye (ezt a fájlt érdemes rendszeresen menteni):<br>${esc(o.adatbazis)}<br>Verzió: ${esc(info.version)}</p>
  `;
  el.querySelector('.nagy-gombok').addEventListener('click', (e) => {
    const g = e.target.closest('[data-modul]');
    if (g) document.dispatchEvent(new CustomEvent('agromenza:megnyit', { detail: g.dataset.modul }));
  });
}
