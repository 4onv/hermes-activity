import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

const source = await readFile(new URL('../desktop/plugin.js', import.meta.url), 'utf8')
const stub = x => `data:text/javascript,${encodeURIComponent(x)}`
const code = source.replace("'@hermes/plugin-sdk'", `'${stub('export const host={}, useQuery=()=>({isLoading:true}), StatusDot=()=>{}, RowButton=()=>{}, DisclosureCaret=()=>{}, Skeleton=()=>{}')}'`).replace("'react'", `'${stub('export const useState=v=>[typeof v==="function"?v():v,()=>{}], useEffect=()=>{}, useRef=()=>({})')}'`).replace("'react/jsx-runtime'", `'${stub('export const jsx=(type,props)=>({type,props}), jsxs=jsx')}'`)
const { default: plugin, activityHelpers: h } = await import(stub(code))

test('registers a retrievable bottom pane with host theme and preserves disclosure state', () => {
  const properties = new Map(), styles = []
  globalThis.document = {createElement:()=>({remove(){}}), head:{appendChild:node=>styles.push(node)}, documentElement:{style:{removeProperty:k=>properties.delete(k)}}}
  let pane, dispose
  const values = new Map([['open', false]])
  const ctx = {register:p=>pane=p, onDispose:f=>dispose=f, storage:{get:(k,d)=>values.has(k)?values.get(k):d, set:(k,v)=>values.set(k,v)}}
  plugin.register(ctx)
  assert.equal(plugin.name, 'Activité')
  assert.equal(pane.title, 'Activité')
  assert.equal(pane.id, 'pane-bottom')
  assert.deepEqual(pane.data.dock, {pane:'sessions',pos:'bottom'})
  assert.equal(pane.data.dock.enforce, undefined)
  assert.notEqual(pane.data.defaultCollapsed, true)
  assert.equal(pane.data.collapsible, true)
  assert.match(styles[0].textContent, /--portal-sidebar-panel-background/)
  assert.match(styles[0].textContent, /--ui-text-primary/)
  assert.doesNotMatch(styles[0].textContent, /prefers-reduced-motion/)
  const tree = pane.render().type({ctx})
  const header = tree.props.children.props.children[0]
  assert.equal(header.props['aria-expanded'], true)
  header.props.onClick()
  assert.equal(values.get('open-bottom'), false)
  assert.equal(pane.render().type({ctx}).props.children.props.children[0].props['aria-expanded'], false)
  dispose()
})

test('host tree adopts the new identity once, without overriding later moves', {skip: !process.env.HERMES_DESKTOP_SRC}, async () => {
  const {stripTypeScriptTypes} = await import('node:module')
  const treeDir = join(process.env.HERMES_DESKTOP_SRC, 'components/pane-shell/tree')
  const modelUrl = stub(stripTypeScriptTypes(await readFile(join(treeDir, 'model.ts'), 'utf8')))
  const model = await import(modelUrl)
  const adoption = stripTypeScriptTypes(await readFile(join(treeDir, 'adopt-missing.ts'), 'utf8')).replace("'./model'", JSON.stringify(modelUrl))
  const {resolveAdoptTarget} = await import(stub(adoption))
  let pane
  globalThis.document = {createElement:()=>({remove(){}}), head:{appendChild(){}}, documentElement:{style:{removeProperty(){}}}}
  plugin.register({register:p=>pane=p, onDispose(){}})
  const old = 'hermes-activity:pane', id = `${plugin.id}:${pane.id}`
  let tree = model.split('row', [model.split('column', [model.group([old], {minimized:true}), model.group(['sessions'], {id:'sessions'})]), model.group(['workspace'])])
  const adopt = tree => {
    if (model.allPaneIds(tree).includes(id)) return tree
    const target = resolveAdoptTarget(tree, id, key => key === id ? pane.data : undefined)
    return model.insertAtGroup(tree, target.groupId, id, target.pos, target.before, false)
  }
  tree = adopt(tree)
  assert.deepEqual(model.allPaneIds(tree).slice(0, 3), [old, 'sessions', id])
  assert.notEqual(model.findGroupOfPane(tree, id).minimized, true)
  tree = model.movePane(tree, id, {groupId:'sessions', pos:'top'})
  assert.deepEqual(model.allPaneIds(tree).slice(0, 3), [old, id, 'sessions'])
  assert.equal(adopt(tree), tree)
})

test('states use live status, preserving fallback on failure', () => {
  const row = { id:'x', profile:'p', running:true }
  assert.equal(h.state(row, {p:{x:'waiting'}}, {'p\u0000x':'approval'}), 'approval')
  assert.equal(h.state(row, {p:{x:'waiting'}}, {x:'approval'}), 'question')
  assert.equal(h.state(row, {p:{x:'working'}}, {}), 'running')
  assert.equal(h.state(row, {p:{x:'starting'}}, {}), 'running')
  assert.equal(h.state(row, {p:{x:'idle'}}, {}), 'done')
  assert.equal(h.state(row, {}, {}), 'running')
  assert.equal(h.state({...row,running:false}, {}, {}), 'done')
})

test('group order and nesting protect waiting, live and cyclic rows', () => {
  const r = (id,state,delegations=[],updated_at=1) => ({id,profile:'p',state,delegations,updated_at})
  const d = id => ({id,profile:'p'})
  const rows = [r('finished','done',[d('live')]),r('live','running'),r('parent','running',[d('child'),d('waiting')],3),r('child','done'),r('waiting','question'),r('a','running',[d('b')]),r('b','running',[d('a')])]
  const groups = h.group(rows)
  assert.deepEqual(groups.waiting.map(x=>x.id), ['waiting'])
  assert.deepEqual(groups.running.map(x=>x.id), ['parent','live','a','b'])
  assert.deepEqual(groups.done.map(x=>x.id), ['finished'])
  assert.deepEqual(groups.running[0].delegations.map(x=>x.id), ['child'])
})

test('usage and model formatting', () => {
  assert.equal(h.model('provider/claude-sonnet-5-6[1m]'), 'sonnet-5-6')
  assert.equal(h.model(null), 'modèle inconnu')
  assert.equal(h.usage({calls:1,tokens:0}), '1 tour · tokens non mesurés')
  assert.equal(h.usage({calls:null,tokens:null}), 'tours non mesurés · tokens non mesurés')
  assert.match(h.usage({calls:12,tokens:410000}), /12 tours · 410\s*k tokens/)
})
