# Nuage Video — OpenAI Build Week 2026

Nuage transforme une longue vidéo YouTube en interface de lecture rapide : nuage de concepts, résumé, citations et navigation par timestamp.

La branche `openai-build-week` ajoute **Nuage Pro avec GPT‑5.6**. Luna sélectionne les concepts structurants et rédige le résumé avec un raisonnement léger; Terra génère la carte de preuves où chaque affirmation est reliée à un passage horodaté de la transcription.

## Nouveautés Build Week

- GPT‑5.6 Luna (`gpt-5.6-luna`) pour le nuage et le résumé, et GPT‑5.6 Terra (`gpt-5.6-terra`) pour la carte de preuves ;
- carte de 4 à 6 affirmations vérifiables avec timestamp et preuve source ;
- lecteur vidéo intégré qui saute au passage associé ;
- BS Meter calculé sur chaque concept affiché à partir de ses passages sources : `BS / nombre d’affirmations × 100` ;
- questions ouvertes pour guider la vérification ou l’étude ;
- validation serveur des timestamps retournés par le modèle ;
- mode Standard avec reasoning Gemma activé et repli local préservé.

Le point de départ antérieur au concours est le commit `2d461ce` du 13 juillet 2026. Les changements réalisés avec Codex après ce commit sont documentés dans [HACKATHON.md](./HACKATHON.md).

## Démarrage local

Prérequis : Node.js `>=22.13.0`.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Variables serveur :

- `OPENAI_API_KEY` : analyses GPT‑5.6 Luna et Terra du mode Pro ;
- `OPENROUTER_API_KEY` : analyse Standard existante ;
- `PRO_ACCESS_PASSWORD` : mot de passe du mode Pro.
- `YOUTUBE_INNERTUBE_API_KEY` : clé serveur utilisée pour récupérer les transcriptions sans l’exposer dans le dépôt.

## Validation

```bash
npm test
npm run build
```

Le projet est une application [vinext](https://github.com/cloudflare/vinext) déployable avec OpenAI Sites. Les clés ne sont jamais exposées au navigateur.

## Licence

MIT — voir [LICENSE](./LICENSE).
