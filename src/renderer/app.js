// A felület vázát adja: bal oldali menü a modulokból, jobb oldalon a kiválasztott modul.
// A menü csoportosítva van (lenyíló csoportok); a modul a module.js „csoport” mezőjével kerül egy csoportba.
// Csoport nélküli modul önálló menüpont (Kezdőlap felül, Beállítások alul, a sorrend az „order” szerint).
const menu = document.getElementById('menu');
const content = document.getElementById('content');

const CSOPORTOK = [
  { id: 'ertekesites', nev: 'Értékesítés', icon: '🧾' },
  { id: 'rendelesek', nev: 'Rendelések', icon: '📦' },
  { id: 'arak', nev: 'Árak és törzsadatok', icon: '💰' },
  { id: 'elemzes', nev: 'Elemzés', icon: '📊' },
];
const NYITOTT_KULCS = 'agromenza-robi:menu-nyitott';
const nyitott = new Set(JSON.parse(localStorage.getItem(NYITOTT_KULCS) || '[]'));
const nyitottMent = () => localStorage.setItem(NYITOTT_KULCS, JSON.stringify([...nyitott]));

const modules = await window.api.modules();
const gombok = new Map(); // modul id -> menügomb

async function openModule(mod) {
  document.querySelectorAll('#menu button.modul').forEach((b) => b.classList.remove('active'));
  const btn = gombok.get(mod.id);
  btn?.classList.add('active');
  // a modul csoportja legyen nyitva
  if (mod.csoport && !(nyitott.size === 1 && nyitott.has(mod.csoport))) { nyitott.clear(); nyitott.add(mod.csoport); nyitottMent(); csoportAllapot(); }
  content.innerHTML = '';
  content.scrollTop = 0;
  try {
    const view = await import(`../modules/${mod.folder}/view.js`);
    await view.render(content, window.api);
  } catch (err) {
    content.innerHTML = `<h1>Hiba</h1><p>A(z) „${mod.title}” modul nem tudott betöltődni.</p><pre>${err}</pre>`;
  }
}

// Bármelyik képernyő megnyithat egy másik modult (pl. a Kezdőlap nagy gombjai):
// document.dispatchEvent(new CustomEvent('agromenza:megnyit', { detail: 'arlista' }))
document.addEventListener('agromenza:megnyit', (e) => {
  const mod = modules.find((m) => m.id === e.detail);
  if (mod) openModule(mod);
});

function modulGomb(mod, alpont = false) {
  const li = document.createElement('li');
  const btn = document.createElement('button');
  btn.className = 'modul' + (alpont ? ' alpont' : '');
  btn.textContent = alpont ? mod.title : `${mod.icon || '•'}  ${mod.title}`;
  btn.onclick = () => openModule(mod);
  gombok.set(mod.id, btn);
  li.appendChild(btn);
  return li;
}

function csoportAllapot() {
  menu.querySelectorAll('li.csoport').forEach((li) => {
    const nyit = nyitott.has(li.dataset.csoport);
    li.classList.toggle('nyitva', nyit);
    li.querySelector('.csoport-fej').setAttribute('aria-expanded', String(nyit));
  });
}

// Önálló menüpontok a csoportok előtt (order < 50) és után (order >= 50), a csoportok a köztük.
const onallo = modules.filter((m) => !m.csoport || !CSOPORTOK.some((c) => c.id === m.csoport));
onallo.filter((m) => (m.order ?? 100) < 50).forEach((m) => menu.appendChild(modulGomb(m)));
for (const cs of CSOPORTOK) {
  const tagok = modules.filter((m) => m.csoport === cs.id);
  if (!tagok.length) continue;
  const li = document.createElement('li');
  li.className = 'csoport';
  li.dataset.csoport = cs.id;
  li.innerHTML = `<button class="csoport-fej" type="button"><span>${cs.icon}  ${cs.nev}</span><span class="nyil">▸</span></button><ul></ul>`;
  li.querySelector('.csoport-fej').onclick = () => {
    // egyszerre csak egy csoport legyen nyitva, így minden menüpont ráfér a képernyőre
    if (nyitott.has(cs.id)) nyitott.delete(cs.id); else { nyitott.clear(); nyitott.add(cs.id); }
    nyitottMent();
    csoportAllapot();
  };
  tagok.forEach((m) => li.querySelector('ul').appendChild(modulGomb(m, true)));
  menu.appendChild(li);
}
onallo.filter((m) => (m.order ?? 100) >= 50).forEach((m) => document.getElementById('menu-alul').appendChild(modulGomb(m)));
csoportAllapot();

if (modules.length) openModule(modules[0]);
