// Mes tâches (taches.sidysy.com) : appli privée de Sidy, protégée par un mot de passe (secret Cloudflare MOT_DE_PASSE).
import { Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';

type Env = { DB: D1Database; ASSETS: Fetcher; AI?: Ai; MOT_DE_PASSE?: string; SECRET?: string };
type Tache = { id: string; titre: string; description: string; fait: number; priorite: string; categorie: string; echeance: string | null; heure: string | null; cree: string; maj: string };
const app = new Hono<{ Bindings: Env }>();
const PRIORITES = ['basse', 'moyenne', 'haute'], CATEGORIES = ['travail', 'perso', 'courses', 'sante', 'autre'];

// --- Session : jeton signé (HMAC-SHA256) dans un cookie, valable 30 jours ---
const enc = new TextEncoder();
async function signer(secret: string, msg: string) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(msg))))).replace(/[+/=]/g, c => ({ '+': '-', '/': '_', '=': '' }[c]!));
}
const egal = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
async function connecte(c: any) {
  const j = getCookie(c, 'taches_session'), s = c.env.SECRET; if (!j || !s) return false;
  const [exp, sig] = j.split('.'); return !!exp && +exp > Date.now() && egal(sig || '', await signer(s, exp));
}
const securite = { 'x-frame-options': 'DENY', 'referrer-policy': 'same-origin', 'x-content-type-options': 'nosniff' };

app.post('/api/connexion', async c => {
  let mdp = ''; try { mdp = String((await c.req.json()).mdp || ''); } catch { }
  await new Promise(r => setTimeout(r, 500));   // ralentit les essais en série
  if (!c.env.MOT_DE_PASSE || !c.env.SECRET || !egal(mdp, c.env.MOT_DE_PASSE)) return c.json({ erreur: 'Mot de passe incorrect.' }, 401);
  const exp = String(Date.now() + 30 * 864e5);
  setCookie(c, 'taches_session', `${exp}.${await signer(c.env.SECRET, exp)}`, { httpOnly: true, secure: true, sameSite: 'Strict', path: '/', maxAge: 30 * 86400 });
  return c.json({ ok: true });
});
app.post('/api/deconnexion', c => { deleteCookie(c, 'taches_session', { path: '/' }); return c.json({ ok: true }); });
app.use('/api/*', async (c, next) => {
  if (c.req.path === '/api/connexion' || c.req.path === '/api/deconnexion') return next();
  if (!await connecte(c)) return c.json({ erreur: 'non connecté' }, 401);
  await next(); c.header('cache-control', 'no-store');
});

// --- Tâches ---
const nettoyer = (b: any, partiel = false) => {
  const t: Partial<Tache> = {};
  if (!partiel || 'titre' in b) { const v = String(b.titre ?? '').trim().slice(0, 200); if (!v) throw new Error('Le titre est obligatoire.'); t.titre = v; }
  if ('description' in b) t.description = String(b.description ?? '').slice(0, 2000);
  if ('fait' in b) t.fait = b.fait ? 1 : 0;
  if ('priorite' in b || !partiel) t.priorite = PRIORITES.includes(b.priorite) ? b.priorite : 'moyenne';
  if ('categorie' in b || !partiel) t.categorie = CATEGORIES.includes(b.categorie) ? b.categorie : 'autre';
  if ('echeance' in b) t.echeance = /^\d{4}-\d{2}-\d{2}$/.test(b.echeance || '') ? b.echeance : null;
  if ('heure' in b) t.heure = /^\d{2}:\d{2}$/.test(b.heure || '') ? b.heure : null;
  return t;
};
app.get('/api/taches', async c => c.json((await c.env.DB.prepare('SELECT * FROM taches ORDER BY fait, echeance IS NULL, echeance, heure IS NULL, heure, cree DESC').all<Tache>()).results));
app.post('/api/taches', async c => {
  try {
    const t = nettoyer(await c.req.json()), now = new Date().toISOString(), id = 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    await c.env.DB.prepare('INSERT INTO taches (id, titre, description, fait, priorite, categorie, echeance, heure, cree, maj) VALUES (?, ?, ?, 0, ?, ?, ?, ?, ?, ?)')
      .bind(id, t.titre, t.description || '', t.priorite, t.categorie, t.echeance ?? null, t.heure ?? null, now, now).run();
    return c.json(await c.env.DB.prepare('SELECT * FROM taches WHERE id = ?').bind(id).first(), 201);
  } catch (e) { return c.json({ erreur: (e as Error).message }, 400); }
});
app.patch('/api/taches/:id', async c => {
  try {
    const t = nettoyer(await c.req.json(), true), champs = Object.keys(t); if (!champs.length) return c.json({ erreur: 'Rien à modifier.' }, 400);
    await c.env.DB.prepare(`UPDATE taches SET ${champs.map(k => k + ' = ?').join(', ')}, maj = ? WHERE id = ?`).bind(...champs.map(k => (t as any)[k]), new Date().toISOString(), c.req.param('id')).run();
    const r = await c.env.DB.prepare('SELECT * FROM taches WHERE id = ?').bind(c.req.param('id')).first();
    return r ? c.json(r) : c.json({ erreur: 'Tâche introuvable.' }, 404);
  } catch (e) { return c.json({ erreur: (e as Error).message }, 400); }
});
app.delete('/api/taches/:id', async c => { await c.env.DB.prepare('DELETE FROM taches WHERE id = ?').bind(c.req.param('id')).run(); return c.json({ ok: true }); });
app.post('/api/taches/vider-terminees', async c => { const r = await c.env.DB.prepare('DELETE FROM taches WHERE fait = 1').run(); return c.json({ supprimees: r.meta.changes }); });

// --- Assistant : transforme une phrase en tâche (IA gratuite de Cloudflare, plafonnée), sinon simple titre ---
app.post('/api/assistant', async c => {
  let m = '', auj = '', jour = ''; try { const b = await c.req.json(); m = String(b.message || '').slice(0, 400); auj = String(b.aujourdhui || ''); jour = String(b.jour || ''); } catch { }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(auj)) auj = new Date().toISOString().slice(0, 10);
  if (!m.trim()) return c.json({ proposition: null });
  const cle = 'ia_' + auj, n = Number((await c.env.DB.prepare('SELECT valeur FROM meta WHERE cle = ?').bind(cle).first<{ valeur: string }>())?.valeur || 0);
  if (c.env.AI && n < 200) {
    await c.env.DB.prepare(`INSERT INTO meta (cle, valeur) VALUES (?, '1') ON CONFLICT(cle) DO UPDATE SET valeur = CAST(valeur AS INTEGER) + 1`).bind(cle).run();
    const systeme = `Tu transformes une demande en une tâche à faire. Aujourd'hui : ${jour} ${auj}. Réponds UNIQUEMENT avec un objet JSON :
{"titre": "verbe à l'infinitif + objet, court, en français, avec une majuscule", "description": "seulement des détails concrets (lieu, numéro, objet à apporter…), sinon chaîne vide ; ne répète ni la date, ni l'heure, ni l'urgence", "priorite": "basse|moyenne|haute", "categorie": "travail|perso|courses|sante|autre", "echeance": "AAAA-MM-JJ ou null", "heure": "HH:MM ou null"}
« urgent », « important », « vite » → haute. « demain », « lundi », « dans 3 jours », « le 12 » → calcule la date exacte. Courses, achats, marché → courses. Médecin, pharmacie, sport → sante. Réunion, client, bureau, DAF, collègue → travail.`;
    try {
      const r: any = await c.env.AI.run('@cf/mistralai/mistral-small-3.1-24b-instruct' as any, { messages: [{ role: 'system', content: systeme }, { role: 'user', content: m }], max_tokens: 200 });
      const j = JSON.parse(String(r?.response || '').match(/\{[\s\S]*\}/)?.[0] || 'null');
      if (j && j.titre) { const t = String(j.titre).trim(); return c.json({ proposition: nettoyer({ ...j, titre: t.charAt(0).toUpperCase() + t.slice(1), echeance: j.echeance || null, heure: j.heure || null }), ia: true }); }
    } catch (e) { console.log('assistant :', String(e).slice(0, 150)); }
  }
  return c.json({ proposition: nettoyer({ titre: m.slice(0, 200), priorite: /urgent|important|vite/i.test(m) ? 'haute' : 'moyenne' }), ia: false });
});

app.get('*', async c => { const r = await c.env.ASSETS.fetch(c.req.raw); const h = new Headers(r.headers); for (const [k, v] of Object.entries(securite)) h.set(k, v); return new Response(r.body, { status: r.status, headers: h }); });
export default app;
