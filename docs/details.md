# Activity details

## Conversations and view settings

Activity groups conversations active in the last 24 hours by status. Rows show profile, status, age, model, turns (model calls) and tokens (input, output and cache); unavailable values are marked as not measured. The list includes running conversations and up to 100 other recent conversations. Archived, hidden, cron, subagent, one-shot and tool sessions are excluded from the top-level list. Recent subagents and linked Kanban cards appear beneath their parent conversation.

Click a conversation to focus it if already open. Otherwise, Desktop uses the last focused chat split where available, or the main chat. Activity passes the `sidebar` intent to Desktop; the installed SDK forwards it at runtime, although its TypeScript options do not yet list that intent. Right-click a conversation or an identifiable delegation to open it in a tab, copy its ID, rename, branch, export, archive or delete it. Read/unread is offered when the list can measure the persisted watermark. Archive has an Undo notification; Delete requires confirmation. **New window** is offered only for the gateway's current profile; if the host cannot open a window it falls back to a tab. Actions use the row's profile. Cards without a linked session have no menu.

Pin/Unpin and Appearance are omitted: Desktop's sidebar reads local pin and color stores keyed by session lineage, which the plugin SDK does not expose with owner-qualified state. Move to project is also omitted. Desktop's plugin window path does not forward the owner route, so other-profile window opens are omitted. The plugin passes the row's profile when opening a tab, but the SDK's Sessions workspace does not forward its owner route to the tab-opening core; same-ID sessions across owners are not verified. The backend mutations use Hermes's native session mutation snapshot and fenced handlers, with the selected owner profile. Branch uses `session.branch_stored`. Compatibility with older Desktop and Hermes builds has not been verified.

In plugin-host isolation, the host forwards an admission flag rather than the original native principal; the native mutation handlers may reject these actions with an authorization error. The owner profile also needs the plugin enabled when Hermes routes the request to that profile. Neither hosted isolation nor native Desktop was exercised by the fixture tests.

**New chat** uses the project and profile of the open chat; its arrow lets you pick another project or profile. When grouped by project or profile, each group also has a **+**: a project's + uses the profile of the group's first chat, and a profile's + keeps the current project. The project must be available in the target profile; otherwise Activity says so and creates nothing. A chat appears in the list after its first message.

Use **Filters** to group, sort and filter the list. Under **Show**, *Status and time* and *Model and tokens* hide or show each detail line. With the status line hidden, the colored dot names the status in its tooltip. Grouping, sorting, filters, visible lines and expanded groups are saved in Desktop plugin storage; **Reset** restores the default view but keeps the all-profiles choice.

Only the active profile is read by default. To include other profiles, select **Include all profiles** in Filters. This choice is saved until you turn it off.

## Profiles and local installation

Install and enable the server plugin in `default` to use **Include all profiles** from any chat. With that option off, Activity asks the profile of the open chat. If the plugin is not enabled there, the pane says so and offers **Include all profiles**. To keep reading one profile only, install the plugin in that profile too:

```sh
hermes -p <profile> plugins install Zacaria/hermes-activity --enable
```

With **Include all profiles** on, Activity asks the `default` profile, which reads every profile on that Hermes server, whichever chat is open.

For development from a local checkout, install the server half with `hermes -p default plugins install file://<absolute-path-to-checkout> --enable`. On the Desktop machine, copy `desktop/plugin.js` to `~/.hermes/desktop-plugins/hermes-activity/plugin.js` and place a `.hermes-package.json` alongside it containing `{"package":"hermes-activity","version":"0.4.2"}`. Enable the Desktop half in Plugins. Keep the server and Desktop halves on the same version. Hermes 1.1.0 or later is required.

## Data and privacy

The server reads the active profile's `state.db` (sessions and timestamps of recent messages). With **Include all profiles** enabled, it also reads other profiles' `state.db` files. It reads shared Kanban databases for linked cards and workspace-to-project mappings, and `projects.db` for project names and folders. These databases are opened read-only.

The Desktop plugin calls Hermes `session.active_list` and `approval.pending` for displayed running conversations, and `openSession` when a conversation is selected. Copy ID writes the selected identifier to the system clipboard. A menu action can change the selected session through Hermes's session handlers, permanently delete it and its session artifacts, branch its history, or download its full JSON export. For New chat it reads the profile names, the target profile's projects (`projects.list`) and, when the open chat is not in the list, its project (`session.info`); creating a chat calls `session.create` with the project and its folder, or Desktop's own new chat without a project. Requests go to the connected Hermes server; this plugin makes no third-party network calls. View preferences are written to Desktop plugin storage.

## Tests

```sh
# From a Python environment with pytest and fastapi; hermes_sdk comes from the Hermes checkout
PYTHONPATH=<path-to-hermes-agent> python -m pytest -q tests
node --test tests/desktop.test.mjs
```
