// Ügyfelek képernyő: bal oldalt kereshető ügyféllista, jobb oldalt a kiválasztott ügyfél adatai.
// Minden mező azonnal mentődik, amikor kilép belőle. Itt NINCS SQL.
import { esc, uzenet } from '../../renderer/lib/seged.js';

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const datumHu = (d) => (d ? d.replaceAll('-', '. ') + '.' : '–');
const tonnaFmt = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 1 });

export async function render(el, api) {
  let ugyfelek = await api.adat('ugyfelek', 'lista');
  let valasztott = null;
  let szuro = '';
  let inaktivakIs = false;
  const MAGYARAZ = { 1: 'Látszik a Bibliában.', 0: 'Inaktív: nem látszik a Bibliában és a választólistákban, a rendelései megmaradnak.' };

  el.innerHTML = `
    <h1>Ügyfelek</h1>
    <p class="muted" style="margin-top:-6px">Az ügyfelek minden adata egy helyen. Amit beír, azonnal mentődik. A Biblia és a rendelések ugyanezt a listát használják.</p>
    <div class="ugyfel-oldal">
      <div class="ugyfel-lista-keret">
        <div class="form"><input id="uSzuro" placeholder="Keresés (név, település, jegyzet)..." style="flex:1" /></div>
        <div class="ugyfel-lista-eszkoz"><button class="btn kicsi" id="uUj">+ Új ügyfél</button>
          <label class="pipa-sor"><input type="checkbox" id="uInaktiv" /> Inaktívak is</label></div>
        <div class="muted kis" id="uDb"></div>
        <ul class="ugyfel-lista" id="uLista"></ul>
      </div>
      <div class="ugyfel-adatlap" id="uAdat"><p class="muted">Válasszon ügyfelet a listából.</p></div>
    </div>`;
  const listaEl = el.querySelector('#uLista');
  const adatEl = el.querySelector('#uAdat');

  function listaRajzol() {
    const sz = norm(szuro);
    const lat = ugyfelek.filter((u) => (inaktivakIs || Number(u.aktiv)) && (!sz || norm(`${u.nev} ${u.telepules} ${u.kod ?? ''}`).includes(sz)));
    const inakt = ugyfelek.filter((u) => !Number(u.aktiv)).length;
    el.querySelector('#uDb').textContent = `${lat.length} ügyfél${inakt && !inaktivakIs ? ` (+ ${inakt} inaktív, rejtve)` : ''}`;
    listaEl.innerHTML = lat.map((u) => `<li><button type="button" data-id="${u.id}" class="${u.id === valasztott ? 'aktiv' : ''} ${Number(u.aktiv) ? '' : 'inaktiv'}">
      <span>${esc(u.nev)}${Number(u.aktiv) ? '' : ' <span class="cimke szurke">inaktív</span>'}</span><span class="muted kis">${esc([u.telepules, u.kod].filter(Boolean).join(' · '))}</span></button></li>`).join('');
  }
  listaRajzol();
  el.querySelector('#uInaktiv').addEventListener('change', (e) => { inaktivakIs = e.target.checked; listaRajzol(); });
  el.querySelector('#uSzuro').addEventListener('input', (e) => { szuro = e.target.value; listaRajzol(); });
  listaEl.addEventListener('click', (e) => { const b = e.target.closest('button[data-id]'); if (b) megnyit(Number(b.dataset.id)); });

  el.querySelector('#uUj').onclick = () => {
    valasztott = null; listaRajzol();
    adatEl.innerHTML = `<h2 style="margin-top:0">Új ügyfél</h2>
      <div class="form wrap">
        <input id="ujNev" placeholder="Név *" style="width:320px" />
        <input id="ujTelep" placeholder="Település" style="width:200px" />
        <button class="btn" id="ujMent">Felvétel</button>
      </div>
      <p class="muted kis">A többi adatot a felvétel után töltheti ki.</p>`;
    adatEl.querySelector('#ujNev').focus();
    adatEl.querySelector('#ujMent').onclick = async () => {
      try {
        const id = await api.adat('ugyfelek', 'hozzaad', { nev: adatEl.querySelector('#ujNev').value, telepules: adatEl.querySelector('#ujTelep').value });
        ugyfelek = await api.adat('ugyfelek', 'lista');
        uzenet('Az ügyfél felvéve.');
        await megnyit(id);
      } catch (err) { uzenet(err.message, true); }
    };
  };

  const mezo = (nev, cim, ertek, { szel = '100%', tipus = 'text', ro = false, hint = '' } = {}) => `
    <label class="ugyfel-mezo" style="width:${szel}"><span>${esc(cim)}</span>
      <input type="${tipus}" data-mezo="${nev}" value="${esc(ertek ?? '')}" ${ro ? 'readonly tabindex="-1" class="ro"' : ''} ${hint ? `placeholder="${esc(hint)}"` : ''} /></label>`;
  const cimMezok = (elo, c, ro = false) => `<div class="ugyfel-sor">
      ${mezo(elo + 'irsz', 'Irányítószám', c.irsz, { szel: '110px', ro })}
      ${mezo(elo + 'varos', 'Város', c.varos, { szel: '200px', ro })}
      ${mezo(elo + 'utca', 'Utca', c.utca, { szel: '240px', ro })}
      ${mezo(elo + 'hazszam', 'Házszám', c.hazszam, { szel: '90px', ro })}</div>`;

  async function megnyit(id) {
    valasztott = id;
    listaRajzol();
    let r;
    try { r = await api.adat('ugyfelek', 'reszletek', id); } catch (err) { uzenet(err.message, true); return; }
    const u = r.ugyfel;
    const [kozvetitok, valasztok] = await Promise.all([
      api.adat('kozvetitok', 'lista').then((l) => l.filter((k) => Number(k.aktiv))),
      api.adat('kozvetitok', 'valasztok'),
    ]);
    const szamlaCim = { irsz: u.szamla_irsz, varos: u.szamla_varos, utca: u.szamla_utca, hazszam: u.szamla_hazszam };
    adatEl.innerHTML = `
      <h2 style="margin-top:0">${esc(u.nev)}</h2>
      <div class="kartya" data-csoport="ugyfel">
        <div class="ugyfel-allapot">
          <label class="pipa-sor"><input type="checkbox" data-mezo="aktiv" ${Number(u.aktiv) ? 'checked' : ''} /> Aktív</label>
          <span class="muted kis" id="aktivMagyaraz">${MAGYARAZ[Number(u.aktiv) ? 1 : 0]}</span>
          <button type="button" class="btn secondary kicsi" id="uTorol">Végleges törlés</button>
        </div>
        <strong>Alapadatok</strong>
        <div class="ugyfel-sor">
          ${mezo('nev', 'Név', u.nev, { szel: '300px' })}
          ${mezo('telepules', 'Település (a Biblia távolságához)', u.telepules, { szel: '220px' })}
          ${mezo('kod', 'Jegyzet', u.kod, { szel: '140px' })}
        </div>
        <div class="ugyfel-sor">
          ${mezo('telefon', 'Telefon', u.telefon, { szel: '170px', tipus: 'tel' })}
          ${mezo('email', 'E-mail', u.email, { szel: '250px', tipus: 'email' })}
          ${mezo('adoszam', 'Adószám', u.adoszam, { szel: '160px', hint: '12345678-1-12' })}
          ${mezo('bankszamla', 'Bankszámlaszám', u.bankszamla, { szel: '300px', hint: '12345678-12345678-12345678' })}
        </div>
      </div>
      <div class="kartya" data-csoport="ugyfel">
        <strong>Számlázási cím</strong>
        ${cimMezok('szamla_', szamlaCim)}
        <label class="pipa-sor"><input type="checkbox" data-mezo="szamla_mas_nevre" ${u.szamla_mas_nevre ? 'checked' : ''} /> Más nevére megy a számla</label>
        <div class="ugyfel-sor" id="masNev" ${u.szamla_mas_nevre ? '' : 'hidden'}>
          ${mezo('szamla_nev', 'Kinek a nevére menjen a számla', u.szamla_nev, { szel: '340px' })}
        </div>
      </div>
      <div class="kartya">
        <strong>Szállítási címek</strong>
        <div id="cimek">${r.cimek.map((c, i) => `<div class="ugyfel-cim" data-cim="${c.id}">
          <div class="ugyfel-cim-fej"><span>${i + 1}. szállítási cím</span>
            <label class="pipa-sor"><input type="checkbox" data-mezo="ugyanaz_mint_szamlazasi" ${c.ugyanaz_mint_szamlazasi ? 'checked' : ''} /> Ugyanaz, mint a számlázási</label>
            <button type="button" class="btn secondary kicsi" data-torol="${c.id}">Törlés</button></div>
          ${cimMezok('', c.ugyanaz_mint_szamlazasi ? szamlaCim : c, !!c.ugyanaz_mint_szamlazasi)}</div>`).join('')
          || '<p class="muted kis">Még nincs szállítási cím.</p>'}</div>
        <button type="button" class="btn secondary kicsi" id="ujCim">+ Szállítási cím</button>
      </div>
      <div class="kartya" id="kozvKartya">
        <strong>Közvetítők</strong>
        <p class="muted kis" style="margin:4px 0 8px">Ki hozta az ügyfelet, és melyik termék után jár neki jutalék. Termék nélkül az ügyfél minden termékére érvényes. A jutalék összegét a Bibliában, a sor árrésénél kell megadni.</p>
        <div id="kozvLista"></div>
        <div class="form wrap" style="align-items:flex-end">
          <label>Közvetítő<select id="kKozv">${kozvetitok.map((k) => `<option value="${k.id}">${esc(k.megjelenitesi_nev)}</option>`).join('')}</select></label>
          <label>Termék<select id="kTermek"><option value="">Minden termék</option>${valasztok.termekek.map((t) => `<option value="${t.id}">${esc(t.nev)}</option>`).join('')}</select></label>
          <button type="button" class="btn secondary kicsi" id="kHozzaad">+ Közvetítő hozzárendelése</button>
        </div>
      </div>
      <div class="kartya" data-csoport="ugyfel">
        <strong>Megjegyzés</strong>
        <textarea data-mezo="megjegyzes" rows="3" style="width:100%;margin-top:6px">${esc(u.megjegyzes ?? '')}</textarea>
      </div>
      <div class="kartya">
        <strong>A Bibliából (csak olvasható)</strong>
        <p class="kis" style="margin:6px 0">Utolsó rendelés: <strong>${datumHu(r.utolso)}</strong> · Rendelések száma: <strong>${r.rendelesDb}</strong></p>
        ${r.termekek.length ? `<table class="belso" style="width:auto"><thead><tr><th>Rendelt termék</th><th>Utolsó rendelés</th><th class="jobb">Rendelések</th><th class="jobb">Tonna</th></tr></thead><tbody>
          ${r.termekek.map((t) => `<tr><td>${esc(t.nev)}</td><td>${datumHu(t.utolso)}</td><td class="jobb">${t.rendelesek}</td><td class="jobb">${t.rendelesek ? tonnaFmt.format(t.tonna) : '–'}</td></tr>`).join('')}
        </tbody></table>` : '<p class="muted kis">Ennek az ügyfélnek még nincs sora a Bibliában.</p>'}
      </div>`;

    // Ügyfél mezői: kilépéskor (change) mentés.
    adatEl.querySelectorAll('[data-csoport="ugyfel"]').forEach((k) => k.addEventListener('change', async (e) => {
      const m = e.target.dataset.mezo;
      if (!m || e.target.readOnly) return;
      const ertek = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      try {
        await api.adat('ugyfelek', 'modosit', id, { [m]: ertek });
        uzenet('Mentve.');
        if (m === 'szamla_mas_nevre') adatEl.querySelector('#masNev').hidden = !ertek;
        if (m.startsWith('szamla_') && m !== 'szamla_nev' && m !== 'szamla_mas_nevre') {
          // a „ugyanaz, mint a számlázási” címek is frissüljenek
          adatEl.querySelectorAll(`.ugyfel-cim input.ro[data-mezo="${m.slice(7)}"]`).forEach((i) => { i.value = e.target.value; });
        }
        if (m === 'aktiv') adatEl.querySelector('#aktivMagyaraz').textContent = MAGYARAZ[ertek ? 1 : 0];
        if (['nev', 'telepules', 'kod', 'aktiv'].includes(m)) {
          ugyfelek = await api.adat('ugyfelek', 'lista'); listaRajzol();
          if (m === 'nev') adatEl.querySelector('h2').textContent = e.target.value;
        }
      } catch (err) { uzenet(err.message, true); await megnyit(id); }
    }));

    // Végleges törlés: csak rendelés nélküli ügyfélnél (az adatréteg is ellenőrzi).
    adatEl.querySelector('#uTorol').onclick = async () => {
      if (r.rendelesDb > 0) {
        uzenet(`Ennek az ügyfélnek már ${r.rendelesDb} rendelése van, ezért nem törölhető. Vegye ki az „Aktív” pipát.`, true);
        return;
      }
      const biblia = r.termekek.length ? ` A Bibliából is törlődik ${r.termekek.length} sora.` : '';
      if (!confirm(`Biztosan véglegesen törli: ${u.nev}?${biblia}\n\nEz nem vonható vissza.`)) return;
      try {
        await api.adat('ugyfelek', 'torol', id);
        uzenet('Az ügyfél törölve.');
        ugyfelek = await api.adat('ugyfelek', 'lista');
        valasztott = null;
        listaRajzol();
        adatEl.innerHTML = '<p class="muted">Válasszon ügyfelet a listából.</p>';
      } catch (err) { uzenet(err.message, true); }
    };

    // Közvetítők: ennél az ügyfélnél (a Közvetítők oldal ugyanezt a hozzárendelést mutatja)
    async function kozvRajz() {
      const h = (await api.adat('kozvetitok', 'hozzarendelesek')).filter((x) => x.ugyfel_id === id);
      adatEl.querySelector('#kozvLista').innerHTML = h.length
        ? `<table class="belso" style="width:auto;margin-bottom:8px"><thead><tr><th>Közvetítő</th><th>Termék</th><th></th></tr></thead><tbody>${h.map((x) => `<tr><td>${esc(x.kozvetito)}</td>
          <td>${x.termek ? esc(x.termek) : '<span class="muted">minden termék</span>'}</td><td><button type="button" class="btn secondary kicsi" data-kozv-torol="${x.id}">Törlés</button></td></tr>`).join('')}</tbody></table>`
        : '<p class="muted kis">Nincs közvetítő hozzárendelve.</p>';
    }
    await kozvRajz();
    adatEl.querySelector('#kozvLista').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-kozv-torol]');
      if (!b || !confirm('Biztosan törli ezt a hozzárendelést? A már felírt jutalékok megmaradnak, de a Bibliában nem látszanak, és a még nem végleges rendelések újraszámolásakor a jutalék kikerül belőlük (az ár nem változik, a jutalék a mi árrésünk marad).')) return;
      try { await api.adat('kozvetitok', 'hozzarendelesTorol', Number(b.dataset.kozvTorol)); await kozvRajz(); } catch (err) { uzenet(err.message, true); }
    });
    adatEl.querySelector('#kHozzaad').onclick = async () => {
      try {
        await api.adat('kozvetitok', 'hozzarendelesHozzaad', { kozvetito_id: adatEl.querySelector('#kKozv').value, ugyfel_id: id, termek_id: adatEl.querySelector('#kTermek').value });
        uzenet('Hozzárendelve.');
        await kozvRajz();
      } catch (err) { uzenet(err.message, true); }
    };

    // Szállítási címek
    const cimekEl = adatEl.querySelector('#cimek');
    cimekEl.addEventListener('change', async (e) => {
      const doboz = e.target.closest('[data-cim]');
      const m = e.target.dataset.mezo;
      if (!doboz || !m || e.target.readOnly) return;
      const ertek = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      try {
        await api.adat('ugyfelek', 'cimModosit', Number(doboz.dataset.cim), { [m]: ertek });
        uzenet('Mentve.');
        if (m === 'ugyanaz_mint_szamlazasi') await megnyit(id);
      } catch (err) { uzenet(err.message, true); }
    });
    cimekEl.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-torol]');
      if (!b || !confirm('Biztosan törli ezt a szállítási címet?')) return;
      try { await api.adat('ugyfelek', 'cimTorol', Number(b.dataset.torol)); await megnyit(id); } catch (err) { uzenet(err.message, true); }
    });
    adatEl.querySelector('#ujCim').onclick = async () => {
      try {
        // az első cím alapból a számlázási címet követi
        await api.adat('ugyfelek', 'cimHozzaad', id, { ugyanaz_mint_szamlazasi: r.cimek.length === 0 });
        await megnyit(id);
      } catch (err) { uzenet(err.message, true); }
    };
  }

  if (ugyfelek.length) await megnyit(ugyfelek[0].id);
}
