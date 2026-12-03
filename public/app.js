// Mes tâches : interface (aucune donnée ne quitte l'appli, sauf la phrase envoyée à l'assistant)
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PRIO = [['haute', '🔴', 'Haute'], ['moyenne', '🟠', 'Moyenne'], ['basse', '🟢', 'Basse']];
  const CAT = [['travail', '💼', 'Travail'], ['perso', '🏠', 'Perso'], ['courses', '🛒', 'Courses'], ['sante', '💊', 'Santé'], ['autre', '📌', 'Autre']];
  const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'], MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const auj = () => iso(new Date()), plusJours = n => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
  const ecart = s => Math.round((new Date(s + 'T12:00:00') - new Date(auj() + 'T12:00:00')) / 864e5);
  const quand = (s, h) => { if (!s) return ''; const e = ecart(s), d = new Date(s + 'T12:00:00');
    const t = e === 0 ? "Aujourd'hui" : e === 1 ? 'Demain' : e === -1 ? 'Hier' : e > 1 && e < 7 ? JOURS[d.getDay()][0].toUpperCase() + JOURS[d.getDay()].slice(1) : `${d.getDate()} ${MOIS[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''}`;
    return t + (h ? ' · ' + h.replace(':', ' h ') : ''); };

  let taches = [], vue = 'afaire', cat = '', prio = '', texte = '', voirFaites = false, edition = null;

  // ---- API ----
  const api = async (url, opt = {}) => {
    const r = await fetch(url, { ...opt, headers: { 'content-type': 'application/json' }, credentials: 'same-origin' });
    if (r.status === 401 && !url.endsWith('/connexion')) { montrerConnexion(); throw new Error('non connecté'); }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.erreur || 'Erreur ' + r.status); return j;
  };
  const charger = async () => { taches = await api('/api/taches'); $('ecran-connexion').hidden = true; $('appli').hidden = false; rendre(); verifierRappels(); };
  const montrerConnexion = () => { $('appli').hidden = true; $('ecran-connexion').hidden = false; setTimeout(() => $('mdp').focus(), 50); };
  $('form-connexion').onsubmit = async e => { e.preventDefault(); $('erreur-connexion').hidden = true;
    try { await api('/api/connexion', { method: 'POST', body: JSON.stringify({ mdp: $('mdp').value }) }); $('mdp').value = ''; await charger(); }
    catch (er) { $('erreur-connexion').textContent = er.message; $('erreur-connexion').hidden = false; } };

  // ---- Affichage ----
  const toast = (msg, action, fn) => { const t = $('toast'); t.innerHTML = esc(msg) + (action ? ` <button type="button">${esc(action)}</button>` : ''); t.hidden = false;
    if (action) t.querySelector('button').onclick = () => { t.hidden = true; fn(); }; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 5000); };
  function entete() {
    const d = new Date(); $('date-jour').textContent = `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()].replace('.', '')}`;
    const h = d.getHours(); $('salut').textContent = (h < 5 ? 'Bonne nuit' : h < 18 ? 'Bonjour' : 'Bonsoir') + ' Sidy';
    const af = taches.filter(t => !t.fait), duJour = taches.filter(t => t.echeance === auj()), finis = duJour.filter(t => t.fait).length;
    const p = duJour.length ? finis / duJour.length : (taches.length ? taches.filter(t => t.fait).length / taches.length : 0);
    $('anneau-plein').style.strokeDashoffset = String(113.1 * (1 - p)); $('anneau-txt').textContent = duJour.length ? `${finis}/${duJour.length}` : Math.round(p * 100) + '%';
    const S = [['afaire', af.length, 'À faire'], ['auj', af.filter(t => t.echeance === auj()).length, "Aujourd'hui"], ['retard', af.filter(t => t.echeance && t.echeance < auj()).length, 'En retard'], ['urgent', af.filter(t => t.priorite === 'haute').length, 'Urgentes']];
    $('stats').innerHTML = S.map(([k, n, l]) => `<button type="button" class="stat${vue === k ? ' actif' : ''}" data-v="${k}"><b>${n}</b><small>${l}</small></button>`).join('');
    $('stats').querySelectorAll('.stat').forEach(b => b.onclick = () => { vue = vue === b.dataset.v && b.dataset.v !== 'afaire' ? 'afaire' : b.dataset.v; rendre(); });
  }
  function filtres() {
    $('filtres-cat').innerHTML = [['', '✨', 'Tout'], ...CAT].map(([k, i, n]) => `<button type="button" class="puce${cat === k ? ' actif' : ''}" data-c="${k}">${i} ${n}</button>`).join('');
    $('filtres-prio').innerHTML = [['', '', 'Toutes priorités'], ...PRIO].map(([k, i, n]) => `<button type="button" class="puce${prio === k ? ' actif' : ''}" data-p="${k}">${i} ${n}</button>`).join('');
    $('filtres-cat').querySelectorAll('.puce').forEach(b => b.onclick = () => { cat = b.dataset.c; rendre(); });
    $('filtres-prio').querySelectorAll('.puce').forEach(b => b.onclick = () => { prio = b.dataset.p; rendre(); });
  }
  const carte = t => { const c = CAT.find(x => x[0] === t.categorie) || CAT[4], e = t.echeance && !t.fait ? ecart(t.echeance) : null;
    return `<div class="tache p-${t.priorite}${t.fait ? ' fait' : ''}" data-id="${t.id}"><button type="button" class="coche" aria-label="${t.fait ? 'Rouvrir' : 'Terminer'}">${t.fait ? '✓' : ''}</button>
      <div class="t-corps"><div class="t-titre">${esc(t.titre)}</div>${t.description ? `<div class="t-desc">${esc(t.description)}</div>` : ''}
      <div class="t-meta">${t.echeance ? `<span class="etiq${e !== null && e < 0 ? ' retard' : e === 0 ? ' auj' : ''}">📅 ${esc(quand(t.echeance, t.heure))}</span>` : ''}<span class="etiq">${c[1]} ${c[2]}</span>${t.priorite === 'haute' ? '<span class="etiq haute">🔴 Urgent</span>' : ''}</div></div></div>`; };
  function rendre() {
    entete(); filtres();
    const q = texte.toLowerCase(), A = auj();
    let l = taches.filter(t => (!cat || t.categorie === cat) && (!prio || t.priorite === prio) && (!q || (t.titre + ' ' + t.description).toLowerCase().includes(q)));
    if (vue === 'auj') l = l.filter(t => t.echeance === A || (t.fait && t.echeance === A));
    if (vue === 'retard') l = l.filter(t => !t.fait && t.echeance && t.echeance < A);
    if (vue === 'urgent') l = l.filter(t => t.priorite === 'haute');
    const af = l.filter(t => !t.fait), faites = l.filter(t => t.fait);
    const G = [['retard', '⏰ En retard', af.filter(t => t.echeance && t.echeance < A)], ['', "📌 Aujourd'hui", af.filter(t => t.echeance === A)], ['', '🌅 Demain', af.filter(t => t.echeance === plusJours(1))],
      ['', '🗓️ Cette semaine', af.filter(t => t.echeance && t.echeance > plusJours(1) && t.echeance <= plusJours(7))], ['', '🔭 Plus tard', af.filter(t => t.echeance && t.echeance > plusJours(7))], ['', '📝 Sans date', af.filter(t => !t.echeance)]];
    let h = G.filter(g => g[2].length).map(([cl, titre, ts]) => `<section class="groupe ${cl}"><h2>${titre} <span class="nb">${ts.length}</span></h2>${ts.map(carte).join('')}</section>`).join('');
    if (faites.length) h += `<section class="groupe"><button type="button" class="repli" id="repli">${voirFaites ? '▾' : '▸'} Terminées (${faites.length})</button>${voirFaites ? faites.sort((a, b) => b.maj.localeCompare(a.maj)).map(carte).join('') : ''}</section>`;
    $('liste').innerHTML = h; $('vide').hidden = af.length > 0;
    if ($('repli')) $('repli').onclick = () => { voirFaites = !voirFaites; rendre(); };
    $('liste').querySelectorAll('.tache').forEach(el => { const t = taches.find(x => x.id === el.dataset.id);
      el.querySelector('.coche').onclick = e => { e.stopPropagation(); basculer(t, el); }; el.onclick = () => ouvrir(t); });
  }
  async function basculer(t, el) {
    const fait = !t.fait; el.classList.toggle('fait', fait); if (fait && navigator.vibrate) navigator.vibrate(15);
    try { Object.assign(t, await api('/api/taches/' + t.id, { method: 'PATCH', body: JSON.stringify({ fait }) })); setTimeout(rendre, 250);
      if (fait) toast('Bravo, tâche terminée ✅', 'Annuler', async () => { Object.assign(t, await api('/api/taches/' + t.id, { method: 'PATCH', body: JSON.stringify({ fait: false }) })); rendre(); }); }
    catch (e) { toast(e.message); rendre(); }
  }

  // ---- Feuille d'ajout / modification ----
  const segments = (id, liste, val) => { $(id).innerHTML = liste.map(([k, i, n]) => `<button type="button" data-k="${k}" class="${k === val ? 'actif' : ''}"><span>${i}</span>${n}</button>`).join('');
    $(id).querySelectorAll('button').forEach(b => b.onclick = () => { $(id).querySelectorAll('button').forEach(x => x.classList.toggle('actif', x === b)); }); };
  const valeur = id => $(id).querySelector('.actif')?.dataset.k;
  function ouvrir(t, ia) {
    edition = t && t.id ? t : null; const v = t || {};
    $('feuille-titre').textContent = edition ? 'Modifier la tâche' : 'Nouvelle tâche'; $('note-ia').hidden = !ia; $('f-suppr').hidden = !edition;
    $('f-titre').value = v.titre || ''; $('f-desc').value = v.description || ''; $('f-date').value = v.echeance || ''; $('f-heure').value = v.heure || '';
    segments('f-prio', PRIO, v.priorite || 'moyenne'); segments('f-cat', CAT, v.categorie || 'perso');
    $('raccourcis-date').innerHTML = [["Aujourd'hui", 0], ['Demain', 1], ['Dans 1 semaine', 7], ['Sans date', null]].map(([n, j]) => `<button type="button" data-j="${j}">${n}</button>`).join('');
    $('raccourcis-date').querySelectorAll('button').forEach(b => b.onclick = () => { $('f-date').value = b.dataset.j === 'null' ? '' : plusJours(+b.dataset.j); if (b.dataset.j === 'null') $('f-heure').value = ''; });
    $('feuille').hidden = false; if (!edition && !ia) setTimeout(() => $('f-titre').focus(), 60);
  }
  const fermer = () => { $('feuille').hidden = true; edition = null; };
  $('f-annuler').onclick = fermer; $('feuille').onclick = e => { if (e.target.id === 'feuille') fermer(); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('feuille').hidden) fermer(); });
  $('form-tache').onsubmit = async e => { e.preventDefault();
    const d = { titre: $('f-titre').value, description: $('f-desc').value, priorite: valeur('f-prio'), categorie: valeur('f-cat'), echeance: $('f-date').value || null, heure: $('f-heure').value || null };
    try { if (edition) Object.assign(edition, await api('/api/taches/' + edition.id, { method: 'PATCH', body: JSON.stringify(d) })); else taches.unshift(await api('/api/taches', { method: 'POST', body: JSON.stringify(d) }));
      toast(edition ? 'Tâche modifiée' : 'Tâche ajoutée ✨'); fermer(); rendre(); } catch (er) { toast(er.message); } };
  $('f-suppr').onclick = async () => { const t = edition; if (!t) return; fermer();
    try { await api('/api/taches/' + t.id, { method: 'DELETE' }); taches = taches.filter(x => x !== t); rendre();
      toast('Tâche supprimée', 'Annuler', async () => { const n = await api('/api/taches', { method: 'POST', body: JSON.stringify(t) }); if (t.fait) Object.assign(n, await api('/api/taches/' + n.id, { method: 'PATCH', body: JSON.stringify({ fait: true }) })); taches.push(n); rendre(); }); }
    catch (e) { toast(e.message); } };
  $('fab').onclick = () => ouvrir(null);

  // ---- Saisie rapide avec l'assistant ----
  $('form-rapide').onsubmit = async e => { e.preventDefault(); const m = $('rapide').value.trim(); if (!m) return ouvrir(null);
    const b = $('form-rapide').querySelector('.envoyer'); b.classList.add('charge'); b.disabled = true;
    try { const d = new Date(), r = await api('/api/assistant', { method: 'POST', body: JSON.stringify({ message: m, aujourdhui: auj(), jour: JOURS[d.getDay()] }) });
      if (r.proposition) { $('rapide').value = ''; ouvrir(r.proposition, r.ia); } }
    catch (er) { toast(er.message); } finally { b.classList.remove('charge'); b.disabled = false; } };

  // ---- Recherche, pied ----
  $('btn-recherche').onclick = () => { const r = $('recherche'); r.hidden = !r.hidden; if (!r.hidden) r.focus(); else { r.value = ''; texte = ''; rendre(); } };
  $('recherche').oninput = e => { texte = e.target.value; rendre(); };
  $('btn-vider').onclick = async () => { const n = taches.filter(t => t.fait).length; if (!n) return toast('Aucune tâche terminée à vider.');
    if (!confirm(`Supprimer définitivement les ${n} tâches terminées ?`)) return; await api('/api/taches/vider-terminees', { method: 'POST' }); taches = taches.filter(t => !t.fait); rendre(); toast(n + ' tâches supprimées'); };
  $('btn-deco').onclick = async () => { await api('/api/deconnexion', { method: 'POST' }); taches = []; montrerConnexion(); };

  // ---- Rappels (notifications) ----
  const majBoutonNotif = () => { $('btn-notif').textContent = !('Notification' in window) ? '🔕 Rappels' : Notification.permission === 'granted' ? '🔔 Rappels actifs' : '🔔 Activer les rappels'; };
  $('btn-notif').onclick = async () => { if (!('Notification' in window)) return toast('Ce navigateur ne permet pas les rappels. Installez l’appli sur l’écran d’accueil.');
    const p = await Notification.requestPermission(); majBoutonNotif(); if (p === 'granted') { toast('Rappels activés : tâches urgentes et à l’heure prévue.'); verifierRappels(); } };
  async function notifier(titre, corps, tag) {
    try { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) return reg.showNotification(titre, { body: corps, tag, icon: '/icone-192.png', badge: '/icone-192.png' }); new Notification(titre, { body: corps, tag, icon: '/icone-192.png' }); } catch (e) { }
  }
  function verifierRappels() {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    let vus = {}; try { vus = JSON.parse(localStorage.getItem('rappels-' + auj()) || '{}'); } catch (e) { }
    const now = new Date(), min = now.getHours() * 60 + now.getMinutes();
    for (const t of taches.filter(x => !x.fait)) {
      if (t.echeance === auj() && t.heure) { const [h, m] = t.heure.split(':').map(Number), d = h * 60 + m - min;
        if (d <= 15 && d >= -5 && !vus['h' + t.id]) { vus['h' + t.id] = 1; notifier('⏰ ' + t.titre, 'Prévu à ' + t.heure.replace(':', ' h '), 'h' + t.id); } }
      if (t.priorite === 'haute' && t.echeance && t.echeance <= auj() && !vus['u' + t.id] && now.getHours() >= 8) { vus['u' + t.id] = 1; notifier('🔴 Tâche urgente', t.titre + (t.echeance < auj() ? ' (en retard)' : " (aujourd'hui)"), 'u' + t.id); }
    }
    try { localStorage.setItem('rappels-' + auj(), JSON.stringify(vus)); } catch (e) { }
  }
  setInterval(() => { if (!$('appli').hidden) { verifierRappels(); entete(); } }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('appli').hidden) charger().catch(() => { }); });

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');
  majBoutonNotif(); charger().catch(() => { });
})();
