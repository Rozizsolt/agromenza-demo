// Közös segédfüggvények a modulok felületéhez.

// HTML-be írt szöveg biztonságossá tétele.
export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const ftFormat = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 0 });
const szamFormat = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 2 });

// 123456 -> "123 456 Ft"
export const ft = (n) => (n == null || Number.isNaN(n) ? '–' : ftFormat.format(Math.round(n)) + ' Ft');
export const szam = (n) => (n == null || Number.isNaN(n) ? '–' : szamFormat.format(n));

// Beírt szám értelmezése: elfogadja a szóközt, pontot ezres elválasztónak és a vesszőt tizedesnek.
export function parseSzam(s) {
  if (s == null) return null;
  let t = String(s).trim().replace(/\s| /g, '');
  if (t === '') return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}

export const ma = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }; // helyi idő szerint

// Visszajelzés a képernyő alján. A sikeres mentés 2,5 mp-ig látszik; a hibaüzenet (pl. foglalt járatszám) tovább (Zsolt, 12-20):
// legalább 10 mp, hosszabb szövegnél tovább, amíg az egér rajta van, addig nem tűnik el, és a × gombbal bezárható.
// Egyszerre egy üzenet látszik: az új felváltja az előzőt (ne takarják egymást).
export function uzenet(szoveg, hiba = false) {
  document.querySelectorAll('body > .toast').forEach((x) => x.remove());
  const d = document.createElement('div');
  d.className = 'toast' + (hiba ? ' hiba' : '');
  d.setAttribute('role', hiba ? 'alert' : 'status');
  const t = document.createElement('span');
  t.textContent = szoveg;
  d.appendChild(t);
  if (hiba) {
    const x = document.createElement('button');
    x.type = 'button'; x.className = 'toast-zar'; x.title = 'Bezárás'; x.textContent = '×';
    x.onclick = () => d.remove();
    d.appendChild(x);
  }
  document.body.appendChild(d);
  const ido = hiba ? Math.max(10000, String(szoveg).length * 80) : 2500;
  let idozito = setTimeout(() => d.remove(), ido);
  if (hiba) {
    d.addEventListener('mouseenter', () => clearTimeout(idozito));
    d.addEventListener('mouseleave', () => { idozito = setTimeout(() => d.remove(), 4000); });
  }
}
