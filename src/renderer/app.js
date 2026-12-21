// A felület vázát adja: bal oldali menü a modulokból, jobb oldalon a kiválasztott modul.
// A menü csoportosítva van (lenyíló csoportok); a modul a module.js „csoport” mezőjével kerül egy csoportba.
// Csoport nélküli modul önálló menüpont (Kezdőlap felül, Beállítások alul, a sorrend az „order” szerint).
const menu = document.getElementById('menu');
const content = document.getElementById('content');

const CSOPORTOK = [
  { id: 'arak', nev: 'Árak és törzsadatok', icon: '💰' },
  { id: 'elemzes', nev: 'Elemzés', icon: '📊' },
];
const NYITOTT_KULCS = 'agromenza:menu-nyitott';
let nyitottTarolt = [];
try { nyitottTarolt = JSON.parse(localStorage.getItem(NYITOTT_KULCS) || '[]'); } catch { /* sérült érték: üres */ }
const nyitott = new Set(nyitottTarolt);
const nyitottMent = () => localStorage.setItem(NYITOTT_KULCS, JSON.stringify([...nyitott]));

// ---- Belépés és kapcsolat (felhő üzemmódban; helyi üzemmódban ez az egész kimarad) ----
const sav = document.createElement('div');
sav.id = 'kapcsolat-sav';
sav.hidden = true;
sav.textContent = '⚠ NINCS INTERNETKAPCSOLAT – az adatok csak olvashatók (az utolsó mentett állapot látszik), módosítani nem lehet.';
document.body.prepend(sav);
const savFrissit = (online) => { sav.hidden = online; document.body.classList.toggle('offline', !online); };

async function bejelentkezes(a) {
  const hatter = document.createElement('div');
  hatter.id = 'belepes';
  const elso = !!a.elsoInditas;
  hatter.innerHTML = `<form class="belepes-doboz" autocomplete="off">
    <div class="wordmark"><span class="agro">Agro</span><span class="menza">Menza</span></div>
    <p class="muted kis">${elso ? 'Első indítás: hozd létre az adminisztrátori felhasználót.' : 'Jelentkezz be.'}</p>
    <label>Név<input name="nev" required /></label>
    <label>Jelszó${elso ? ' (legalább 8 karakter)' : ''}<input name="jelszo" type="password" required /></label>
    <div class="belepes-hiba" role="alert"></div>
    <button class="btn nagy" type="submit">${elso ? 'Létrehozás és belépés' : 'Belépés'}</button>
  </form>`;
  document.body.appendChild(hatter);
  await new Promise((kesz) => {
    const urlap = hatter.querySelector('form');
    // Az utoljára használt név megjegyezve (a jelszót nem jegyezzük meg itt).
    const utolso = !elso && localStorage.getItem('agromenza:utolso-nev');
    if (utolso) urlap.nev.value = utolso;
    (utolso ? urlap.jelszo : urlap.nev).focus();
    urlap.onsubmit = async (e) => {
      e.preventDefault();
      const gomb = urlap.querySelector('button');
      gomb.disabled = true;
      try {
        await (elso ? window.api.auth.elso : window.api.auth.belep)(urlap.nev.value, urlap.jelszo.value);
        localStorage.setItem('agromenza:utolso-nev', urlap.nev.value.trim());
        hatter.remove();
        kesz();
      } catch (err) {
        urlap.querySelector('.belepes-hiba').textContent = err.message;
        urlap.jelszo.value = '';
        gomb.disabled = false;
      }
    };
  });
}

const allapot = window.api.auth ? await window.api.auth.allapot() : { felho: false }; // a webes demóban nincs belépés
if (allapot.teszt) { // próbakörnyezet: jól látható jelzés, hogy ne keverjük össze az éles adattal
  const t = document.createElement('div');
  t.id = 'teszt-sav';
  t.textContent = 'TESZT ADATBÁZIS – próbaadatok, nem az éles rendszer';
  document.body.prepend(t);
  document.title = 'Agromenza – TESZT';
}
if (allapot.felho && allapot.elavult) { // az adatbázis újabb minimum verziót kér: addig nem lehet dolgozni, amíg az app nem frissül
  const e = document.createElement('div');
  e.id = 'belepes';
  e.innerHTML = `<div class="belepes-doboz"><div class="wordmark"><span class="agro">Agro</span><span class="menza">Menza</span></div>
    <h2>Frissítés szükséges</h2>
    <p>Ez a gép a ${allapot.elavult.jelenlegi} verziót használja, de legalább a <b>${allapot.elavult.min}</b> kell, hogy az adatok épségben maradjanak.</p>
    <p class="muted kis">Az új verziót az app magától letölti, és újraindítást ajánl. Ha nem történik semmi, nyomd meg a gombot, vagy telepítsd az új telepítőt.</p>
    <button class="btn nagy" id="frissKeres">Frissítés keresése</button></div>`;
  document.body.appendChild(e);
  e.querySelector('#frissKeres').onclick = () => window.api.frissitesKeres();
  window.api.frissitesKeres();
  await new Promise(() => {}); // innen nincs tovább
}
if (allapot.felho) {
  window.api.elavultFigyel(() => location.reload());
  savFrissit(allapot.online);
  window.api.kapcsolatFigyel(savFrissit);
  window.api.kilepveFigyel(() => location.reload()); // letiltották vagy megváltozott a jelszava: újra be kell lépni
  if (!allapot.belepve) await bejelentkezes(allapot);
}
const belepett = allapot.felho ? await window.api.auth.allapot() : null;

// A Felhasználók menüpont csak felhő üzemmódban, adminisztrátornak látszik.
const modules = (await window.api.modules()).filter((m) => m.id !== 'felhasznalok' || (belepett && belepett.felhasznalo?.szerep === 'admin'));
const gombok = new Map(); // modul id -> menügomb

async function openModule(mod) {
  document.querySelectorAll('#menu button.modul').forEach((b) => b.classList.remove('active'));
  const btn = gombok.get(mod.id);
  btn?.classList.add('active');
  // a modul csoportja legyen nyitva
  if (mod.csoport && !nyitott.has(mod.csoport)) { nyitott.add(mod.csoport); nyitottMent(); csoportAllapot(); } // a már nyitott/zárt csoportokat nem bántjuk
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
if (belepett) {
  const be = document.createElement('div');
  be.className = 'sidebar-lab';
  be.innerHTML = `Belépve: <strong></strong><br /><button class="btn secondary" type="button" style="margin-top:6px">Kilépés</button>`;
  be.querySelector('strong').textContent = belepett.felhasznalo.nev;
  be.querySelector('button').onclick = async () => { await window.api.auth.kilep(); location.reload(); };
  document.getElementById('sidebar').insertBefore(be, document.querySelector('.sidebar-lab'));
}

if (modules.length) openModule(modules[0]);

// Az app verziószáma a menü alján (a frissítés látható legyen).
(async () => { try { const i = window.api?.info && await window.api.info(); const e = document.getElementById('verzio'); if (e && i?.version) e.textContent = 'Verzió ' + i.version; } catch { /* demó: nincs verzió */ } })();
