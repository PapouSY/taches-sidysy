# Mes tâches (taches.sidysy.com)

Application personnelle et privée de gestion des tâches : priorités, catégories, échéances, rappels, et un assistant qui transforme une phrase en tâche (Workers AI). Elle s'installe sur le téléphone.

Techniques : Cloudflare Workers, Hono, base D1 `taches`, interface en JavaScript sans framework.

## Lancer en local
```
npm install
npm run db:init   # la première fois
npm run dev       # http://localhost:8799 (mot de passe local dans .dev.vars)
```

## Mettre en ligne
```
npx wrangler@4 deploy
npx wrangler@4 secret put MOT_DE_PASSE   # pour changer le mot de passe
```
Secrets en ligne : `MOT_DE_PASSE`, `SECRET`.

Déploiement automatique : chaque envoi sur la branche `main` (git push) est mis en ligne par Cloudflare (Workers Builds).
