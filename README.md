# Activity

A Hermes Desktop pane for recent conversations and delegations.

## Activity

The pane groups conversations from the last 24 hours by status, with subagents and Kanban cards. Rows show profile, status, age, model, turns (model calls) and tokens (input, output and cache). Unavailable values are marked as not measured.

**New chat**, under the title, shows the project and profile of the open chat and creates the next one there. Its arrow picks another project or profile. Grouped by project or by profile, each group also has a **+**: a project's + uses the profile of the group's first chat, a profile's + keeps the current project. The project must be available in the target profile; otherwise Activity says so and creates nothing. A chat appears in the list after its first message.

Use Filters to group, sort and filter the list. Under **Show**, *Status and time* and *Model and tokens* hide or show each detail line; with the status line hidden, the colored dot names the status in its tooltip. Only the active profile is read by default. To include other profiles, open Filters and select **Include all profiles**. This choice is saved until you turn it off; resetting the view keeps it. Grouping, sorting, filters, visible lines and expanded groups are also saved in Desktop plugin storage; **Reset** restores the default view.

## Data and privacy

The server reads the active profile's `state.db` (sessions and timestamps of recent messages). With **Include all profiles** enabled, it also reads other profiles' `state.db` files. It reads shared Kanban databases for linked cards and workspace-to-project mappings, and `projects.db` for project names and folders. These databases are opened read-only. The Desktop plugin calls Hermes `session.active_list` and `approval.pending` for displayed running conversations, and `openSession` when a conversation is selected. For New chat it reads the profile names, the target profile's projects (`projects.list`) and, when the open chat is not in the list, its project (`session.info`); creating a chat calls `session.create` with the project and its folder, or Desktop's own new chat without a project. Requests go to the connected Hermes server; this plugin makes no third-party network calls. View preferences are written to Desktop plugin storage.

## Install

Install the server plugin from your local checkout: `hermes -p default plugins install file://<absolute-path-to-checkout> --enable`. One installation in the `default` profile is enough to use **Include all profiles** from any chat.

- **Include all profiles** off: Activity asks the profile of the open chat. If the plugin is not enabled there, the pane says so and offers **Include all profiles**. To keep reading one profile only, install the plugin in that profile with `hermes -p <profile> plugins install file://<absolute-path-to-checkout> --enable`.
- **Include all profiles** on: Activity asks the `default` profile, which reads every profile on that Hermes server, whichever chat is open.

On the Desktop machine, copy `desktop/plugin.js` to `~/.hermes/desktop-plugins/hermes-activity/plugin.js` and place a `.hermes-package.json` alongside it containing `{"package":"hermes-activity","version":"0.4.0"}`. Enable the Desktop half in Plugins. Keep the server and Desktop halves on the same version. Hermes 1.1.0 or later is required.

## Tests

```sh
# From a Python environment with pytest and fastapi; hermes_sdk comes from the Hermes checkout
PYTHONPATH=<path-to-hermes-agent> python -m pytest -q tests
node --test tests/desktop.test.mjs
```
