# RESET — Un monde à reconstruire

Prototype de jeu coopératif de reconstruction. Le site permet d’explorer les ressources, de consulter les recettes et de comprendre les contributions nécessaires aux projets communs. Le catalogue et les données de démonstration sont distincts. Aucune économie multijoueur réelle ne tourne dans le navigateur.

## Site

Avec Node.js 24 et npm, exécuter depuis la racine du dépôt les commandes suivantes.

```sh
npm ci
npm run dev
```

Ouvrir [la prévisualisation locale](http://127.0.0.1:5173). Le frontend React et TypeScript utilise Vite. Les définitions se trouvent dans `src/data/` et les règles de validation dans `src/domain/`.

- `npm test` vérifie le catalogue et les explorations.
- `npm run build` vérifie les types et génère le site dans `dist/`.
- `npm run test:e2e` lance les tests de navigation avec Playwright et Chrome installé.

## Laboratoire de fabrication

Le dossier `Ollama/laboratoire/` contient une expérience indépendante. Le laboratoire conserve les propositions de fabrication dans SQLite et les représente sur une carte de dépendances. Les propositions ne sont pas injectées automatiquement dans le jeu.

Pour consulter le laboratoire en pause avec une base temporaire, exécuter cette commande puis ouvrir [la carte locale](http://127.0.0.1:8787).

```sh
node Ollama/laboratoire/server.mjs --no-run --db :memory:
```

Omettre `--db :memory:` pour utiliser le stockage local persistant. La génération de propositions requiert un serveur Ollama local avec le modèle `qwen3.5:9b`. Ni les modèles ni les bases de travail ne sont distribués.

Les tests du graphe, du stockage et de la concurrence se lancent sans modèle actif.

```sh
node --test "Ollama/laboratoire/tests/*.test.mjs"
```
