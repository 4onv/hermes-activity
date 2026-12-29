# Activité

Plugin Hermes Desktop : ce qui attend une réponse, ce qui travaille, ce qui vient de finir, tous agents et projets confondus.

## Ce que montre le panneau

Les conversations des dernières 24 heures sont regroupées par défaut en « T’attend », « Au travail » et « Terminé récemment », avec leurs sous-agents et cartes Kanban. Les lignes montrent le profil, l’état, l’ancienneté, le modèle, les tours (appels au modèle) et les tokens (entrée + sortie + cache lu et écrit). Les valeurs indisponibles sont indiquées comme non mesurées.

Le bouton Filtres permet de regrouper par statut, projet ou profil, de trier par mise à jour, création ou tokens, et de filtrer par statut, projet et profil. Tous les groupes se replient ; les conversations terminées sont chargées par pages dans la liste. La vue (regroupement, tri, filtres et état des groupes) est conservée dans le stockage de l’application.

## Ce que lit le plugin

En lecture seule : `state.db` de chaque profil (sessions et dates des derniers messages des tours en cours), les `kanban.db` et `projects.db` (projets et dossiers). Les appels Hermes `session.active_list` et `approval.pending` précisent l’état en cours. Aucun service extérieur n’est appelé. La vue est écrite uniquement dans le stockage du plugin Desktop.

## Installer

1. Serveur distant : `hermes -p default plugins install file:///home/hermes/repos/hermes-activity --enable` (adapter le chemin au serveur).
2. Sur le Mac, copier `desktop/plugin.js` dans `~/.hermes/desktop-plugins/hermes-activity/plugin.js` et placer à côté un fichier `.hermes-package.json` contenant exactement `{"package":"hermes-activity","version":"0.2.1"}`. Ne pas ajouter `source` : un chemin source inexistant conduit Hermes à supprimer le dossier.
3. Dans Plugins, activer une fois la partie « Desktop » : une moitié marquée est désactivée par défaut. Mettre à jour ensemble le serveur et la copie Mac.

## Tester

```
uv run -q --no-project --with pytest --with fastapi python -m pytest -q tests
node --test tests/desktop.test.mjs
# Test du modèle Hermes réel (Node 22.13+ et dépôt Hermes local)
HERMES_DESKTOP_SRC=/chemin/hermes-agent/apps/desktop/src node --test tests/desktop.test.mjs
```