// Oszlop szerinti rendezés táblázatokhoz: a fejlécre kattintva rendez, újabb kattintásra megfordítja.
// A választást a program megjegyzi (beallitasok modul), így újraindítás után is megmarad.
// oszlopok: [{ cim, kulcs, tipus: 'szoveg' | 'szam' | 'datum' }]  – kulcs nélküli oszlop nem rendezhető.
const abc = new Intl.Collator('hu', { sensitivity: 'base', numeric: true });

export function rendez(sorok, { kulcs, tipus, irany }) {
  if (!kulcs) return sorok;
  const sz = irany === 'le' ? -1 : 1;
  return [...sorok].sort((a, b) => {
    const x = a[kulcs], y = b[kulcs];
    if (x == null || x === '') return 1;   // üres értékek mindig a végére
    if (y == null || y === '') return -1;
    const r = tipus === 'szam' ? Number(x) - Number(y) : abc.compare(String(x), String(y)); // a dátum ÉÉÉÉ-HH-NN, szövegként jól rendeződik
    return r * sz;
  });
}

// Betölti a megjegyzett rendezést (ha van), különben az alapértelmezettet adja.
export async function rendezesBetolt(api, mentesKulcs, alap) {
  const allapot = { ...alap };
  if (!mentesKulcs) return allapot;
  try {
    const m = await api.adat('beallitasok', 'olvas', 'rendezes:' + mentesKulcs);
    if (m && m.kulcs) Object.assign(allapot, m);
  } catch { /* ha nem sikerül, marad az alap */ }
  return allapot;
}

// A <thead> sorát rajzolja ki; kattintásra rendez, elmenti a választást, és meghívja a valtozott(allapot) függvényt.
export function rendezhetoFejlec(tr, oszlopok, allapot, valtozott, { api, mentesKulcs } = {}) {
  const rajzol = () => {
    tr.innerHTML = oszlopok.map((o, i) => {
      if (!o.kulcs) return `<th>${o.cim}</th>`;
      const aktiv = allapot.kulcs === o.kulcs;
      const nyil = aktiv ? (allapot.irany === 'le' ? ' ▼' : ' ▲') : '';
      return `<th class="rendezheto ${aktiv ? 'aktiv' : ''}" data-i="${i}" title="Rendezés e szerint">${o.cim}<span class="nyil">${nyil}</span></th>`;
    }).join('');
  };
  tr.addEventListener('click', (e) => {
    const th = e.target.closest('th.rendezheto');
    if (!th) return;
    const o = oszlopok[Number(th.dataset.i)];
    if (allapot.kulcs === o.kulcs) allapot.irany = allapot.irany === 'le' ? 'fel' : 'le';
    else Object.assign(allapot, { kulcs: o.kulcs, tipus: o.tipus, irany: o.tipus === 'szoveg' ? 'fel' : 'le' });
    rajzol();
    valtozott(allapot);
    if (api && mentesKulcs)
      api.adat('beallitasok', 'ment', 'rendezes:' + mentesKulcs, { kulcs: allapot.kulcs, tipus: allapot.tipus, irany: allapot.irany }).catch(() => {});
  });
  rajzol();
}
