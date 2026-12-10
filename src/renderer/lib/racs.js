// Táblázatos szerkesztő (mint egy egyszerű Excel-lap): sorok × oszlopok, minden cella egy szám.
// - Beírás után Enter vagy kattintás máshova: azonnal ment.
// - Üres cella = nincs érték (pl. a termék nem kapható azon a telephelyen).
// - Excelből kimásolt tartomány beilleszthető (Ctrl+V): a kijelölt cellától jobbra-lefelé tölti ki.
import { esc, parseSzam, uzenet } from './seged.js';

const fmt = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 2 });

// osztaly(sorId, oszlopId): extra CSS osztály a cellára; helyettes(sorId, oszlopId): a cella szürke súgószövege (üres cellánál).
export function racs({ el, sorok, oszlopok, ertek, ment, info, osztaly, helyettes, sorFejlec = '', uresFelirat = '' }) {
  el.innerHTML = `<div class="racs-keret"><table class="racs"><thead><tr><th>${esc(sorFejlec)}</th>
    ${oszlopok.map((o) => `<th>${esc(o.nev)}</th>`).join('')}</tr></thead><tbody>
    ${sorok.map((s, si) => `<tr><th>${esc(s.nev)}</th>${oszlopok.map((o, oi) => {
      const v = ertek(s.id, o.id);
      const t = info ? info(s.id, o.id) : '';
      return `<td><input data-s="${si}" data-o="${oi}" value="${v == null ? '' : fmt.format(v)}" title="${esc(t || '')}"
        class="${v == null ? 'ures' : ''} ${osztaly ? osztaly(s.id, o.id) || '' : ''}" placeholder="${esc(helyettes ? helyettes(s.id, o.id) ?? uresFelirat : uresFelirat)}" /></td>`;
    }).join('')}</tr>`).join('')}
    </tbody></table></div>`;

  const cella = (si, oi) => el.querySelector(`input[data-s="${si}"][data-o="${oi}"]`);

  async function mentes(valtozasok) {
    if (!valtozasok.length) return;
    try {
      await ment(valtozasok.map(({ si, oi, v }) => ({ sorId: sorok[si].id, oszlopId: oszlopok[oi].id, ertek: v })));
      for (const { si, oi, v } of valtozasok) {
        const c = cella(si, oi);
        c.value = v == null ? '' : fmt.format(v);
        c.classList.toggle('ures', v == null);
        c.classList.add('mentve');
        setTimeout(() => c.classList.remove('mentve'), 1200);
        c.dataset.eredeti = c.value;
      }
      uzenet(valtozasok.length === 1 ? 'Mentve.' : `${valtozasok.length} cella mentve.`);
    } catch (e) {
      uzenet('Hiba mentés közben: ' + e.message, true);
    }
  }

  el.querySelectorAll('input').forEach((c) => (c.dataset.eredeti = c.value));

  el.addEventListener('change', (e) => {
    const c = e.target;
    if (c.tagName !== 'INPUT' || c.value === c.dataset.eredeti) return;
    const v = parseSzam(c.value);
    if (Number.isNaN(v) || (v != null && v < 0)) {
      uzenet('Csak számot írjon be (pl. 142 000), vagy hagyja üresen.', true);
      c.value = c.dataset.eredeti;
      return;
    }
    mentes([{ si: Number(c.dataset.s), oi: Number(c.dataset.o), v }]);
  });

  el.addEventListener('keydown', (e) => {
    const c = e.target;
    if (c.tagName !== 'INPUT') return;
    const si = Number(c.dataset.s), oi = Number(c.dataset.o);
    const lep = { Enter: [1, 0], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[e.key];
    if (lep) {
      e.preventDefault();
      const kov = cella(si + lep[0], oi + lep[1]);
      c.blur();
      if (kov) { kov.focus(); kov.select(); }
    }
  });

  el.addEventListener('paste', (e) => {
    const c = e.target;
    if (c.tagName !== 'INPUT') return;
    const szoveg = e.clipboardData.getData('text');
    if (!/[\t\n]/.test(szoveg.trim())) return; // egyetlen érték: normál beillesztés
    e.preventDefault();
    const s0 = Number(c.dataset.s), o0 = Number(c.dataset.o);
    const valtozasok = [];
    let hibas = 0;
    szoveg.replace(/\r/g, '').replace(/\n$/, '').split('\n').forEach((sor, i) =>
      sor.split('\t').forEach((ert, j) => {
        if (!cella(s0 + i, o0 + j)) return;
        const v = parseSzam(ert.replace(/Ft/gi, ''));
        if (Number.isNaN(v)) { hibas++; return; }
        valtozasok.push({ si: s0 + i, oi: o0 + j, v });
      })
    );
    mentes(valtozasok);
    if (hibas) uzenet(`${hibas} cellát nem tudtam számként értelmezni, ezeket kihagytam.`, true);
  });
}
