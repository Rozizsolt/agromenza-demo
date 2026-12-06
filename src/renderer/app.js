// A felület vázát adja: bal oldali menü a modulokból, jobb oldalon a kiválasztott modul.
const menu = document.getElementById('menu');
const content = document.getElementById('content');

async function openModule(mod, button) {
  document.querySelectorAll('#menu button').forEach((b) => b.classList.remove('active'));
  button.classList.add('active');
  content.innerHTML = '';
  try {
    const view = await import(`../modules/${mod.folder}/view.js`);
    await view.render(content, window.api);
  } catch (err) {
    content.innerHTML = `<h1>Hiba</h1><p>A(z) „${mod.title}” modul nem tudott betöltődni.</p><pre>${err}</pre>`;
  }
}

const modules = await window.api.modules();
modules.forEach((mod, i) => {
  const li = document.createElement('li');
  const btn = document.createElement('button');
  btn.textContent = `${mod.icon || '•'}  ${mod.title}`;
  btn.onclick = () => openModule(mod, btn);
  li.appendChild(btn);
  menu.appendChild(li);
  if (i === 0) openModule(mod, btn);
});
