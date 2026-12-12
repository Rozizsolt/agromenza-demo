import { esc } from '../../renderer/lib/seged.js';

// A kezdőlap a telepített modulokból áll össze: minden átemelt modul kap egy nagy gombot.
// Amikor egy modul átkerül ide, nem kell hozzányúlni: a gomb magától megjelenik.
export async function render(el, api) {
  const modulok = (await api.modules()).filter((m) => m.id !== 'kezdolap');
  const info = await api.info();
  const utvonal = await api.adat('kezdolap', 'adatbazis');
  el.innerHTML = `
    <h1>Üdvözöljük az AgroMenza programban!</h1>
    ${modulok.length ? `<div class="nagy-gombok">${modulok.map((m) => `<button class="nagy-gomb" data-modul="${esc(m.id)}">
      <span class="ikon">${esc(m.icon || '•')}</span><span class="cim">${esc(m.title)}</span></button>`).join('')}</div>`
    : `<div class="kartya"><strong>Ez a program még üres keret.</strong>
        <p>Itt csak azok a funkciók lesznek, amelyeket külön kértek. Az első modul átemelése után a bal oldali menüben és ezen az oldalon is megjelenik.</p></div>`}
    <p class="muted" style="margin-top:28px">Az adatok helye (ezt a fájlt érdemes rendszeresen menteni):<br>${esc(utvonal)}<br>Verzió: ${esc(info.version)}</p>
  `;
  el.querySelector('.nagy-gombok')?.addEventListener('click', (e) => {
    const g = e.target.closest('[data-modul]');
    if (g) document.dispatchEvent(new CustomEvent('agromenza:megnyit', { detail: g.dataset.modul }));
  });
}
