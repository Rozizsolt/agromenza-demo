// Árak érvényessége a táblázatos árképernyőkön (Gyári árak, Szállítási díjak):
// „Mától” = a beírt ár azonnal érvényes; „Későbbi dátumtól” = előre felvitt ár, azon a napon lép életbe magától.
// Záró dátum nincs: egy ár addig érvényes, amíg újabb ár életbe nem lép.
import { esc } from './seged.js';

const holnap = () => { const d = new Date(); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const datumHu = (s) => (s ? s.replace(/-/g, '. ') + '.' : '');

// tervek: [{ ervenyes_tol, megjegyzes }]; valtozik({ datum, megjegyzes }) – datum null = mától
export function ervenyessegSav({ el, tervek, valtozik }) {
  const allapot = { datum: null, megjegyzes: '' };

  function rajzol() {
    const napok = new Map();
    for (const t of tervek) {
      const e = napok.get(t.ervenyes_tol) || { db: 0, megjegyzes: t.megjegyzes };
      e.db++;
      napok.set(t.ervenyes_tol, e);
    }
    el.innerHTML = `<div class="kartya ervenyesseg">
      <div class="form wrap" style="align-items:center;margin:0">
        <strong>A beírt ár érvényes:</strong>
        <label class="pipa"><input type="radio" name="erv" value="ma" ${allapot.datum ? '' : 'checked'} /> mától</label>
        <label class="pipa"><input type="radio" name="erv" value="kesobb" ${allapot.datum ? 'checked' : ''} /> ettől a naptól:</label>
        <input type="date" id="ervDatum" min="${holnap()}" value="${esc(allapot.datum || '')}" ${allapot.datum ? '' : 'disabled'} />
        <input id="ervMegj" placeholder="Megjegyzés, pl. januári áremelés (nem kötelező)" value="${esc(allapot.megjegyzes)}" style="flex:1;min-width:260px" />
      </div>
      ${allapot.datum ? `<p class="figyelem">Most a <strong>${datumHu(allapot.datum)}</strong> naptól érvényes árakat írja. Ezek azon a napon maguktól életbe lépnek,
        addig a mostani árak maradnak. Az üres cellában szürkén a mostani ár látszik.</p>` : ''}
      ${napok.size ? `<p class="muted kis" style="margin:8px 0 0">Előre felvitt árváltozások:
        ${[...napok].map(([d, e]) => `<button class="btn secondary kicsi" data-nap="${esc(d)}">${datumHu(d)} · ${e.db} ár${e.megjegyzes ? ` · ${esc(e.megjegyzes)}` : ''}</button>`).join(' ')}
        <span>(kattintson rá a módosításhoz; a teljes lista az Ártörténet menüben)</span></p>` : ''}
    </div>`;
  }

  const jelez = () => valtozik({ ...allapot });
  el.addEventListener('change', (e) => {
    if (e.target.name === 'erv') {
      allapot.datum = e.target.value === 'kesobb' ? (el.querySelector('#ervDatum').value || holnap()) : null;
      rajzol(); jelez();
    } else if (e.target.id === 'ervDatum') {
      const v = e.target.value;
      if (!v || v < holnap()) { e.target.value = allapot.datum; return; }
      allapot.datum = v; rajzol(); jelez();
    }
  });
  el.addEventListener('input', (e) => { if (e.target.id === 'ervMegj') allapot.megjegyzes = e.target.value; });
  el.addEventListener('click', (e) => {
    const d = e.target.closest('[data-nap]')?.dataset.nap;
    if (!d) return;
    allapot.datum = d;
    allapot.megjegyzes = tervek.find((t) => t.ervenyes_tol === d)?.megjegyzes || '';
    rajzol(); jelez();
  });
  rajzol();
  return {
    allapot,
    frissit(ujTervek) { tervek = ujTervek; const f = document.activeElement?.id; rajzol(); if (f) el.querySelector('#' + f)?.focus(); },
  };
}
