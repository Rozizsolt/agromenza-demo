// Kereshető választó: beírásra szűri a listát (több mező szerint, ékezet- és kisbetű-független).
// Fel/le nyíl + Enter, vagy kattintás választ. A kiválasztott elem azonosítója a rejtett input value-jába kerül,
// és azon "change" esemény fut le.
import { esc } from './seged.js';

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// el: tároló elem; elemek: [{ id, ... }]; mezok: amelyekben keres; cimke(elem) -> megjelenő szöveg (HTML-mentes)
// kezdo: előre kiválasztott elem azonosítója (change esemény nélkül);
// rejtettAttr: extra HTML attribútumok a rejtett inputra (pl. 'class="termek" data-tetel="0"').
export function kereso({ el, elemek, mezok, cimke, alcimke = () => '', azonosito = '', placeholder = 'Kezdjen el gépelni...', kezdo = null, rejtettAttr = '' }) {
  el.classList.add('kereso');
  const elso = kezdo == null ? null : elemek.find((e) => String(e.id) === String(kezdo));
  el.innerHTML = `
    <input type="text" class="kereso-mezo" placeholder="${esc(placeholder)}" autocomplete="off" value="${elso ? esc(cimke(elso)) : ''}" />
    <button type="button" class="kereso-torles" title="Törlés" ${elso ? '' : 'hidden'}>×</button>
    <input type="hidden" ${azonosito ? `id="${esc(azonosito)}"` : ''} ${rejtettAttr} value="${elso ? esc(elso.id) : ''}" />
    <div class="kereso-lista" hidden></div>`;
  const mezo = el.querySelector('.kereso-mezo');
  const rejtett = el.querySelector('input[type=hidden]');
  const lista = el.querySelector('.kereso-lista');
  const torles = el.querySelector('.kereso-torles');
  let talalatok = [];
  let aktiv = 0;

  function rajzol() {
    const q = norm(mezo.value.trim());
    talalatok = elemek.filter((e) => !q || q.split(/\s+/).every((szo) => mezok.some((m) => norm(e[m]).includes(szo)))).slice(0, 50);
    aktiv = Math.min(aktiv, Math.max(talalatok.length - 1, 0));
    lista.innerHTML = talalatok.length
      ? talalatok.map((e, i) => `<div class="kereso-elem ${i === aktiv ? 'aktiv' : ''}" data-i="${i}">
          <div>${esc(cimke(e))}</div><div class="muted">${esc(alcimke(e))}</div></div>`).join('')
      : '<div class="kereso-ures muted">Nincs találat</div>';
    lista.hidden = false;
    lista.querySelector('.aktiv')?.scrollIntoView({ block: 'nearest' });
  }

  function valaszt(e) {
    mezo.value = e ? cimke(e) : '';
    rejtett.value = e ? e.id : '';
    torles.hidden = !e;
    lista.hidden = true;
    rejtett.dispatchEvent(new Event('change', { bubbles: true }));
  }

  mezo.addEventListener('focus', () => { mezo.select(); aktiv = 0; rajzol(); });
  mezo.addEventListener('input', () => { aktiv = 0; rajzol(); });
  mezo.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowDown') { ev.preventDefault(); aktiv = Math.min(aktiv + 1, talalatok.length - 1); rajzol(); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); aktiv = Math.max(aktiv - 1, 0); rajzol(); }
    else if (ev.key === 'Enter') { ev.preventDefault(); if (talalatok[aktiv]) valaszt(talalatok[aktiv]); }
    else if (ev.key === 'Escape') { lista.hidden = true; }
  });
  // mousedown, hogy a kattintás a mező elhagyása előtt érvényesüljön
  lista.addEventListener('mousedown', (ev) => {
    const d = ev.target.closest('.kereso-elem');
    if (d) { ev.preventDefault(); valaszt(talalatok[Number(d.dataset.i)]); }
  });
  mezo.addEventListener('blur', () => {
    lista.hidden = true;
    // Ha átírta a szöveget, de nem választott, visszaáll a kiválasztottra.
    const v = elemek.find((e) => String(e.id) === rejtett.value);
    mezo.value = v ? cimke(v) : '';
  });
  torles.addEventListener('click', () => { valaszt(null); mezo.focus(); });

  return { valaszt: (id) => valaszt(elemek.find((e) => String(e.id) === String(id)) || null) };
}
