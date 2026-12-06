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

// Rövid visszajelzés a képernyő alján.
export function uzenet(szoveg, hiba = false) {
  const d = document.createElement('div');
  d.className = 'toast' + (hiba ? ' hiba' : '');
  d.textContent = szoveg;
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 2500);
}
