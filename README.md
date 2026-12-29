# Activité

Plugin Hermes Desktop : ce qui attend une réponse, ce qui travaille, ce qui vient de finir, tous agents et projets confondus.

## Decisions

1. Plugin seul, sans modification d'Hermes, pour survivre aux mises à jour (Zacaria).
2. Présentation « A · Par état » (Zacaria).
3. Chaque ligne montre le modèle, les tours et les tokens (Zacaria).
4. Dépôt séparé de Pilotage, privé tant qu'il n'a pas demandé la publication (choix de l'agent).

## Ce que montre la section

- « T’attend » : une question ou une approbation est ouverte, que la conversation ait été lue ou non. Hermes est la seule source (`session.active_list`, puis `approval.pending`). Quand il abandonne une question restée sans réponse (`clarify_timeout`), la conversation quitte ce groupe.
- « Au travail » : un tour est en cours.
- « Terminé récemment » : le reste des dernières 24 heures, 100 conversations au plus.
- Sous une conversation : ses sous-agents et les cartes Kanban créées depuis elle.
- Tokens = entrée + sortie + cache lu et écrit. Tours = appels au modèle.

## Ce que lit le plugin

En lecture seule : `state.db` de chaque profil (table `sessions`, et la date du dernier message des tours en cours) et les `kanban.db`. Il n’écrit rien dans Hermes et n’appelle aucun service extérieur. Le seul réglage gardé est l’état plié ou déplié, dans l’application.

## Installer

1. Serveur : `hermes -p default plugins install file:///home/hermes/repos/hermes-activity --enable`
2. Application reliée à ce serveur : copier `desktop/plugin.js` dans `~/.hermes/desktop-plugins/hermes-activity/`. Seul, sans `.hermes-package.json`, il est actif d’emblée.
3. Application sur la même machine que le serveur, ou navigateur : Hermes Market › Plugins › Activité › « Desktop ».

## Tester

```
uv run -q --no-project --with pytest --with fastapi python -m pytest -q tests
node --test tests/desktop.test.mjs
```
