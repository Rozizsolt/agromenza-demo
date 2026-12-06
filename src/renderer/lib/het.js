// Naptári hetek (ISO: hétfőtől vasárnapig) kezelése. Minden dátum helyi idő szerint, ÉÉÉÉ-HH-NN szövegként.
const ket = (n) => String(n).padStart(2, '0');
export const datumStr = (d) => `${d.getFullYear()}-${ket(d.getMonth() + 1)}-${ket(d.getDate())}`;
export const datumbol = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const maStr = () => datumStr(new Date());

export function hetfo(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

export function eltol(d, nap) { const x = new Date(d); x.setDate(x.getDate() + nap); return x; }

const honapNap = new Intl.DateTimeFormat('hu-HU', { month: 'short', day: 'numeric' });

// A hétfővel adott hét adatai: { tol, ig, ev, szam, cimke }
export function het(hetfoDatum) {
  const h = hetfo(hetfoDatum);
  const v = eltol(h, 6);
  const csut = eltol(h, 3);
  const ev = csut.getFullYear();
  const szam = 1 + Math.round((csut - hetfo(new Date(ev, 0, 4))) / 864e5 / 7);
  return {
    tol: datumStr(h),
    ig: datumStr(v),
    ev,
    szam,
    cimke: `${ev}. ${szam}. hét (${honapNap.format(h)} – ${honapNap.format(v)})`,
  };
}

export const ezAHet = () => het(new Date());
export const jovoHet = () => het(eltol(hetfo(new Date()), 7));

// "jovo" | "ez" | "mult" | "kesobbi" – egy dátum melyik héthez tartozik a maihoz képest
export function hetJelzo(datum) {
  const most = hetfo(new Date());
  const kul = Math.round((hetfo(datumbol(datum)) - most) / 864e5 / 7);
  return kul === 0 ? 'ez' : kul === 1 ? 'jovo' : kul < 0 ? 'mult' : 'kesobbi';
}

const napNev = new Intl.DateTimeFormat('hu-HU', { weekday: 'short' });
export const datumNappal = (s) => `${s} (${napNev.format(datumbol(s))})`;
