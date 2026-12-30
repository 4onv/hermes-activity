import importlib.util
import sqlite3
import sys
import time
import types
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
NOW = int(time.time())


def db(path, schema):
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path)
    conn.executescript(schema)
    return conn


SESSIONS = '''CREATE TABLE sessions (id TEXT, source TEXT, model TEXT, parent_session_id TEXT, started_at REAL, ended_at REAL, title TEXT, input_tokens INTEGER, output_tokens INTEGER, cache_read_tokens INTEGER, cache_write_tokens INTEGER, api_call_count INTEGER, last_activity_at REAL, turn_started_at REAL, archived INTEGER, hidden INTEGER, cwd TEXT, project_id TEXT);
CREATE INDEX idx_sessions_effective_activity ON sessions(COALESCE(last_activity_at, started_at));
CREATE INDEX idx_sessions_parent ON sessions(parent_session_id);'''
BOARDS = '''CREATE TABLE tasks (id TEXT, title TEXT, assignee TEXT, status TEXT, created_at REAL, started_at REAL, completed_at REAL, session_id TEXT, block_kind TEXT);
CREATE TABLE task_runs (id INTEGER, task_id TEXT, profile TEXT, status TEXT, last_heartbeat_at REAL, started_at REAL);
CREATE TABLE task_events (id INTEGER, task_id TEXT, kind TEXT, payload TEXT, created_at REAL);'''


def session(conn, ident, **kw):
    row = dict(id=ident, source='cli', model='anthropic/claude-test', parent_session_id=None, started_at=NOW-100, ended_at=None, title=ident, input_tokens=1, output_tokens=2, cache_read_tokens=3, cache_write_tokens=4, api_call_count=1, last_activity_at=NOW-100, turn_started_at=None, archived=0, hidden=0, cwd=None, project_id=None)
    row.update(kw)
    conn.execute('INSERT INTO sessions VALUES (' + ','.join('?' for _ in row) + ')', list(row.values()))


def load(monkeypatch, root):
    monkeypatch.setitem(sys.modules, 'hermes_constants', types.SimpleNamespace(get_default_hermes_root=lambda **kwargs: root, get_hermes_home=lambda: root))
    spec = importlib.util.spec_from_file_location('activity_api', ROOT / 'dashboard/plugin_api.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_plugin_registration_entrypoint():
    sys.modules.setdefault('hermes_sdk', types.SimpleNamespace(Plugin=type('Plugin', (), {})))
    spec = importlib.util.spec_from_file_location('activity_plugin', ROOT / '__init__.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    assert isinstance(module.plugin, sys.modules['hermes_sdk'].Plugin)


def test_merged_conversations_delegations_and_errors(tmp_path, monkeypatch):
    a = db(tmp_path/'state.db', SESSIONS)
    session(a, 'parent', turn_started_at=NOW-150)
    session(a, 'stale', turn_started_at=NOW-1000, last_activity_at=NOW-500)
    session(a, 'sub', source='subagent', parent_session_id='parent', title='Subagent: recherche')
    for i, extra in enumerate([{'source':'cron'}, {'source':'oneshot'}, {'source':'tool'}, {'hidden':1}, {'archived':1}, {'api_call_count':0}]):
        session(a, f'excluded{i}', **extra)
    a.commit(); a.close()
    b = db(tmp_path/'profiles/builder/state.db', SESSIONS)
    session(b, 'worker', source='kanban', last_activity_at=NOW-10)
    b.commit(); b.close()
    corrupt = tmp_path/'profiles/broken/state.db'; corrupt.parent.mkdir(parents=True); corrupt.write_text('broken')
    board = db(tmp_path/'kanban.db', BOARDS)
    board.executemany('INSERT INTO tasks VALUES (?,?,?,?,?,?,?,?,?)', [
        ('card','Carte','builder','running',NOW-300,NOW-200,None,'parent',None),
        ('wait','Question','builder','blocked',NOW-100,None,None,'parent','needs_input'),
        ('old','Vieille','builder','done',NOW-100000,None,NOW-90000,'parent',None)])
    board.execute('INSERT INTO task_runs VALUES (?,?,?,?,?,?)', (1,'card','builder','running',NOW-20,NOW-200))
    board.execute('INSERT INTO task_events VALUES (?,?,?,?,?)', (1,'card','owner_admitted','{"session_id":"worker"}',NOW-100))
    board.commit(); board.close()
    result = load(monkeypatch, tmp_path).activity(all_profiles=True)
    assert [r['id'] for r in result['conversations']] == ['worker','parent','stale']
    parent, stale = result['conversations'][1:]
    assert parent['running'] and parent['tokens'] == 10 and not stale['running']
    assert result['errors'] == ['broken']
    assert [d.get('card', d.get('id')) for d in parent['delegations']] == ['wait','card','sub']
    card = parent['delegations'][1]
    assert (card['id'], card['profile'], card['tokens']) == ('worker','builder',10)
    assert parent['delegations'][2]['title'] == 'recherche'


def test_running_message_times_and_cap(tmp_path, monkeypatch):
    conn = db(tmp_path/'state.db', SESSIONS + '\nCREATE TABLE messages (session_id TEXT, timestamp REAL);')
    session(conn, 'parent', turn_started_at=NOW-100, last_activity_at=NOW-1)
    session(conn, 'sub', source='subagent', parent_session_id='parent', turn_started_at=NOW-100, last_activity_at=NOW-1)
    session(conn, 'worker', source='kanban', turn_started_at=NOW-100, last_activity_at=NOW-1)
    for i in range(102):
        session(conn, f'done{i:03}', last_activity_at=NOW-1000-i)
    conn.executemany('INSERT INTO messages VALUES (?,?)', [('parent', NOW-200), ('parent', NOW-150), ('sub', NOW-160), ('worker', NOW-170), ('done000', NOW-9000)])
    conn.commit(); conn.close()
    board = db(tmp_path/'kanban.db', BOARDS)
    board.execute('INSERT INTO tasks VALUES (?,?,?,?,?,?,?,?,?)', ('card','Card','default','running',NOW-300,NOW-250,None,'parent',None))
    board.execute('INSERT INTO task_runs VALUES (?,?,?,?,?,?)', (1,'card','default','running',NOW-2,NOW-250))
    board.execute('INSERT INTO task_events VALUES (?,?,?,?,?)', (1,'card','owner_admitted','{"session_id":"worker"}',NOW-100))
    board.commit(); board.close()
    result = load(monkeypatch, tmp_path).activity()
    rows = {r['id']: r for r in result['conversations']}
    assert result['truncated'] is True and len(rows) == 102
    assert rows['parent']['updated_at'] == NOW-150
    assert rows['worker']['updated_at'] == NOW-170
    assert rows['done000']['updated_at'] == NOW-1000
    assert 'done100' not in rows and 'done101' not in rows
    assert {d.get('card', d['id']): d['updated_at'] for d in rows['parent']['delegations']} == {'sub': NOW-160, 'card': NOW-170}


def test_extra_board_failure_and_missing_worker(tmp_path, monkeypatch):
    conn = db(tmp_path/'state.db', SESSIONS)
    session(conn, 'parent', api_call_count=0, turn_started_at=NOW-30)
    conn.commit(); conn.close()
    board = db(tmp_path/'kanban/boards/extra/kanban.db', BOARDS)
    board.execute('INSERT INTO tasks VALUES (?,?,?,?,?,?,?,?,?)', ('x','Sans session','builder','ready',NOW,None,None,'parent',None))
    board.execute('INSERT INTO task_events VALUES (?,?,?,?,?)', (1,'x','owner_admitted','{"session_id":"missing"}',NOW))
    board.commit(); board.close()
    bad = tmp_path/'kanban/boards/bad/kanban.db'; bad.parent.mkdir(parents=True); bad.write_text('broken')
    ignored = tmp_path/'kanban/boards/_hidden/kanban.db'; ignored.parent.mkdir(parents=True); ignored.write_text('broken')
    result = load(monkeypatch, tmp_path).activity()
    assert result['errors'] == ['bad']
    assert result['conversations'][0]['running']
    card = result['conversations'][0]['delegations'][0]
    assert card['id'] is None and card['model'] is None and card['calls'] is None and card['tokens'] is None

def test_project_resolution_and_broken_database(tmp_path, monkeypatch):
    conn = db(tmp_path/'state.db', SESSIONS)
    session(conn, 'explicit', cwd='/repo/sub', project_id='direct')
    session(conn, 'workspace', cwd='/workspace/task')
    session(conn, 'folder', cwd='/repo/sub/child')
    session(conn, 'none', cwd='/repository')
    conn.commit(); conn.close()
    board = db(tmp_path/'kanban/boards/other/kanban.db', BOARDS)
    board.execute('ALTER TABLE tasks ADD COLUMN workspace_path TEXT')
    board.execute('ALTER TABLE tasks ADD COLUMN project_id TEXT')
    board.execute("INSERT INTO tasks (id,workspace_path,project_id) VALUES ('x','/workspace/task','task')")
    board.commit(); board.close()
    projects = db(tmp_path/'projects.db', "CREATE TABLE projects(id TEXT,name TEXT,primary_path TEXT,archived INTEGER); CREATE TABLE project_folders(project_id TEXT,path TEXT);")
    projects.executemany('INSERT INTO projects VALUES (?,?,?,?)', [('direct','Direct','/direct',0),('task','Tâche','/task',0),('broad','Large','/repo',0),('narrow','Précis','/other',0),('old','Archivé','/repo/sub/child',1)])
    projects.execute("INSERT INTO project_folders VALUES ('narrow','/repo/sub')")
    projects.commit(); projects.close()
    api = load(monkeypatch, tmp_path)
    result = api.activity()
    rows = {r['id']:r for r in result['conversations']}
    assert {k:r['project'] for k,r in rows.items()} == {'explicit':'direct','workspace':'task','folder':'narrow','none':None}
    assert rows['explicit']['created_at'] == NOW-100 and 'cwd' not in rows['explicit']
    assert {p['id']:p['name'] for p in result['projects']} == {'direct':'Direct','task':'Tâche','narrow':'Précis'}
    (tmp_path/'projects.db').write_text('broken')
    assert 'projects' in api.activity()['errors']

def test_active_profile_isolation_and_explicit_opt_in(tmp_path, monkeypatch):
    for path, ident in [(tmp_path/'state.db', 'default-session'), (tmp_path/'profiles/builder/state.db', 'builder-session'), (tmp_path/'profiles/other/state.db', 'other-session')]:
        conn = db(path, SESSIONS)
        session(conn, ident)
        conn.commit(); conn.close()
    api = load(monkeypatch, tmp_path)
    assert [r['id'] for r in api.activity()['conversations']] == ['default-session']
    monkeypatch.setattr(api, 'get_hermes_home', lambda: tmp_path/'profiles/builder')
    assert [r['id'] for r in api.activity()['conversations']] == ['builder-session']
    assert {r['id'] for r in api.activity(all_profiles=True)['conversations']} == {'default-session', 'builder-session', 'other-session'}
    assert [r['id'] for r in api.activity()['conversations']] == ['builder-session']


def test_activity_exposes_persisted_read_state(tmp_path, monkeypatch):
    conn = db(tmp_path/'state.db', SESSIONS)
    conn.execute('ALTER TABLE sessions ADD COLUMN last_read_at REAL')
    for ident, watermark in [('unread', 0), ('read', NOW), ('untracked', None)]:
        conn.execute('''INSERT INTO sessions(id,source,started_at,last_activity_at,api_call_count,last_read_at)
                        VALUES (?, 'cli', ?, ?, 1, ?)''', (ident, NOW-100, NOW-20, watermark))
    conn.commit(); conn.close()
    rows = load(monkeypatch, tmp_path).activity()['conversations']
    assert {r['id']: r['unread'] for r in rows} == {'unread': True, 'read': False, 'untracked': False}


def test_session_actions_route_only_to_the_explicit_owner(tmp_path, monkeypatch):
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    import hermes_cli.web_routers.sessions as native

    for profile in ('default', 'builder'):
        path = tmp_path/'state.db' if profile == 'default' else tmp_path/'profiles'/profile/'state.db'
        conn = db(path, SESSIONS)
        session(conn, 'same')
        conn.commit(); conn.close()
    api = load(monkeypatch, tmp_path)
    rows = {p: {'same': {'title': p, 'archived': False, 'unread': False}} for p in ('default', 'builder')}
    async def snapshot(sid, request, profile):
        return {'exists': sid in rows[profile], 'runtime_revision': 7, 'runtime_generation': 2}
    async def rename(sid, body, request):
        assert body.expected_revision == 7 and body.expected_generation == 2 and body.request_id
        rows[body.profile][sid].update(body.model_dump(include={'title', 'archived', 'unread'}, exclude_none=True))
        return {'ok': True}
    async def delete(sid, request, profile, **identity):
        assert identity['expected_revision'] == 7 and identity['request_id']
        del rows[profile][sid]
        return {'ok': True}
    async def export(sid, profile):
        return rows[profile][sid]
    for name, value in [('get_session_mutation_snapshot', snapshot), ('rename_session_endpoint', rename), ('delete_session_endpoint', delete), ('export_session_endpoint', export)]:
        monkeypatch.setattr(native, name, value)
    app = FastAPI(); app.include_router(api.router)
    client = TestClient(app)
    for fields in ({'title':'Changed'}, {'unread':True}, {'unread':False}, {'archived':True}, {'archived':False}):
        assert client.post('/sessions/same/action', json={'profile':'builder', **fields}).status_code == 200
    assert rows['default']['same']['title'] == 'default'
    assert client.get('/sessions/same/export', params={'profile':'builder'}).json()['title'] == 'Changed'
    assert client.post('/sessions/same/action', json={'profile':'builder','delete':True,'unread':True}).status_code == 400
    assert client.post('/sessions/same/action', json={'profile':'../default','delete':True}).status_code == 400
    assert client.post('/sessions/same/action', json={'profile':'missing','delete':True}).status_code == 404
    assert client.post('/sessions/same/action', json={'profile':'builder','delete':True}).status_code == 200
    assert 'same' in rows['default'] and 'same' not in rows['builder']
    assert client.post('/sessions/same/action', json={'profile':'builder','title':'x'}).status_code == 404
