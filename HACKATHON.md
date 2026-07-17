# OpenAI Build Week — dossier de preuve

## Candidature

- **Projet** : Nuage Video
- **Track recommandé** : Apps for Your Life
- **Baseline pré-concours** : `15fcbf7` — 2026-07-13
- **Branche concours** : `openai-build-week`
- **Début du travail concours** : 2026-07-17
- **Modèles intégrés** : `gpt-5.6-luna` pour le nuage et le résumé; `gpt-5.6` (alias officiel de GPT‑5.6 Sol) pour la carte de preuves
- **Outil de développement** : Codex
- **Session Codex** : `019f6ea5-ca64-7da2-af8f-01cd2e2354f6`

## Ce qui existait avant

Nuage acceptait une URL YouTube, récupérait sa transcription, construisait un nuage de concepts, permettait de naviguer aux timestamps et générait un résumé. Le mode Pro utilisait Gemini 2.5 Flash via OpenRouter.

## Ce qui est nouveau

1. Le mode Pro appelle directement l’API OpenAI avec GPT‑5.6 Luna, en raisonnement léger, pour la sélection des concepts et le résumé.
2. Une nouvelle route `/api/evidence-map` transforme les segments horodatés en affirmations vérifiables.
3. Les timestamps générés sont rapprochés de segments sources réels et rejetés s’ils sont à plus de trois secondes d’un timestamp fourni.
4. Une nouvelle surface “Carte de preuves” affiche les affirmations, leur justification, les questions ouvertes et un lecteur qui saute au passage exact.
5. L’interface Pro, les tests et la documentation distinguent explicitement le travail réalisé pendant la Build Week.

## Parcours de démonstration (moins de 3 minutes)

1. Ouvrir Nuage et sélectionner **Pro**.
2. Coller une longue vidéo YouTube disposant de sous-titres publics.
3. Montrer le nuage de concepts et le résumé GPT‑5.6 Luna.
4. Descendre à la **Carte de preuves**.
5. Cliquer sur deux timestamps pour montrer que le lecteur ouvre les passages sources.
6. Montrer brièvement ce document et l’historique Git à partir de `15fcbf7`.

## Checklist Devpost restante

- [x] ajouter `OPENAI_API_KEY`, `OPENROUTER_API_KEY` et `PRO_ACCESS_PASSWORD` aux secrets d’hébergement ;
- [x] tester une vidéo réelle en Pro sur le site déployé ;
- [x] publier la version Build Week sur `https://nuage-video.estebanriu.chatgpt.site` ;
- [x] vérifier qu’aucune clé API n’est suivie par Git ou présente dans l’historique ;
- [x] rendre le dépôt public accessible aux juges : `https://github.com/zatoichi68/nuage-video-build-week` ;
- [ ] enregistrer une démo publique YouTube de moins de 3 minutes avec voix ;
- [ ] envoyer le Session ID Codex ci-dessus via la page `/feedback` ;
- [ ] confirmer l’admissibilité du lieu de résidence (les résidents du Québec sont exclus) ;
- [ ] soumettre avant le 21 juillet 2026 à 17 h PDT.

Le texte prêt à copier et le script vidéo se trouvent dans [DEVPOST_SUBMISSION.md](./DEVPOST_SUBMISSION.md).

## Audit de préparation — 2026-07-17

- Build vinext, tests et lint : réussis.
- Déploiement public : HTTP 200.
- Secrets : `.env.example` contient uniquement les noms de variables; aucun motif de clé OpenAI n’est présent dans le dépôt ou son historique.
- Dépendances de production : aucun avis de sévérité élevée; deux avis PostCSS modérés et transitifs. Le correctif proposé par npm impose une régression majeure de Next, donc il n’est pas appliqué avant la soumission.
