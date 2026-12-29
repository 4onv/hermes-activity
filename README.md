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

1. Serveur distant : `hermes -p default plugins install file:///home/hermes/repos/hermes-activity --enable` (utiliser le chemin du dépôt présent sur ce serveur).
2. Mac : installer le même paquet depuis un dépôt accessible **sur le Mac**, par exemple `hermes -p default plugins install file:///Users/<utilisateur>/chemin/hermes-activity --enable`, puis ouvrir Hermes Desktop et activer sa partie Desktop si nécessaire. L’installation locale sert à matérialiser le fichier et son marqueur ; elle ne remplace pas l’installation sur le serveur. Les deux copies doivent être mises à jour ensemble.
3. Dans Plugins, la fusion dépend du nom du dossier installé côté serveur et du champ `package` du marqueur Desktop, pas de l’adresse du serveur : les deux doivent être `hermes-activity`. Une copie manuelle sans marqueur donne une ligne Desktop distincte. Ne pas copier un marqueur venant du serveur : son `source` doit exister sur le Mac, sinon Hermes peut supprimer la copie. Si le Mac n’a pas de CLI ou de dépôt local, cette procédure n’est pas automatique : il faut fournir un paquet local valide et sa synchronisation, ou accepter deux lignes avec une copie autonome de `plugin.js`.

### Migration de la disposition

À la première ouverture de cette version, la nouvelle identité `pane-bottom` est adoptée sous les conversations, dépliée, même si l’ancien panneau `pane` était minimisé. L’ancien état interne plié est remplacé une seule fois par un nouveau réglage ; les choix suivants sont conservés. L’ancien identifiant non enregistré peut rester dans l’arbre sauvegardé, mais le rendu Hermes le masque. Sans `enforce`, les déplacements et replis suivants ne sont pas annulés au redémarrage. Cette migration dépend du comportement d’adoption du client Hermes : un panneau déjà placé ou masqué sous la nouvelle identité n’est pas réinitialisé ; si l’ancre « sessions » n’est pas disponible, Hermes utilise son placement de secours.

## Tester

```
uv run -q --no-project --with pytest --with fastapi python -m pytest -q tests
node --test tests/desktop.test.mjs
# Test du modèle Hermes réel (Node 22.13+ et dépôt Hermes local)
HERMES_DESKTOP_SRC=/chemin/hermes-agent/apps/desktop/src node --test tests/desktop.test.mjs
```
