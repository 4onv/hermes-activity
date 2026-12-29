import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

const source = await readFile(new URL('../desktop/plugin.js', import.meta.url), 'utf8')
const stub = x => `data:text/javascript,${encodeURIComponent(x)}`
const code = source.replace("'@hermes/plugin-sdk'", `'${stub('export const host={state:{}}, useQuery=()=>globalThis.activityQuery || {isLoading:true}, useValue=()=>null, RowButton=()=>{}, SidebarRowLead=()=>{}, Codicon=()=>{}, Tip=()=>{}, Skeleton=()=>{}, ContextMenu=()=>{}, ContextMenuTrigger=()=>{}, ContextMenuContent=()=>{}, ContextMenuItem=()=>{}, ContextMenuSeparator=()=>{}, ContextMenuSub=()=>{}, ContextMenuSubTrigger=()=>{}, ContextMenuSubContent=()=>{}, ContextMenuCheckboxItem=()=>{}')}'`).replace("'react'", `'${stub('export const useState=v=>[typeof v==="function"?v():v,()=>{}], useEffect=()=>{}, useRef=()=>({})')}'`).replace("'react/jsx-runtime'", `'${stub('export const jsx=(type,props)=>({type,props}), jsxs=jsx')}'`)
const { default: plugin, activityHelpers: h } = await import(stub(code))

test('registers a fixed-header bottom pane and persists the view', () => {
  const styles = [], values = new Map()
  globalThis.document = {createElement:()=>({remove(){}}), head:{appendChild:node=>styles.push(node)}}
  let pane, dispose
  const ctx = {register:p=>pane=p, onDispose:f=>dispose=f, storage:{get:(k,d)=>values.has(k)?values.get(k):d, set:(k,v)=>values.set(k,v)}}
  plugin.register(ctx)
  assert.equal(pane.id, 'pane-bottom')
  assert.deepEqual(pane.data.dock, {pane:'sessions',pos:'bottom'})
  assert.equal(pane.data.headerVeto, true)
  assert.equal(pane.data.height, '40vh')
  assert.equal(pane.data.maxHeight, undefined)
  assert.equal(pane.data.collapsible, true)
  const tree = pane.render().type({ctx})
  assert.equal(tree.props.className, 'portal-sidebar hermes-activity')
  const menu = tree.props.children[0].props.children[1]
  const trigger = menu.props.children[0].props.children
  let dispatched
  globalThis.MouseEvent = class { constructor(type, options) {this.type=type;Object.assign(this,options)} }
  trigger.props.onClick({currentTarget:{getBoundingClientRect:()=>({left:12,bottom:34}),dispatchEvent:e=>{dispatched=e}}})
  assert.deepEqual([dispatched.type,dispatched.bubbles,dispatched.clientX,dispatched.clientY], ['contextmenu',true,12,34])
  const grouping = menu.props.children[1].props.children[0]
  let prevented = false
  grouping.props.children[1].props.children[1].props.onSelect({preventDefault(){prevented=true}})
  assert.equal(prevented, true)
  assert.equal(values.get('view').grouping, 'project')
  dispose()
})

test('activity request explicitly targets default profile', async () => {
  let path
  const data = await h.fetchActivity({rest:async p=>{path=p;return {conversations:[]}}})
  assert.equal(path, '/activity?profile=default')
  assert.deepEqual(data.conversations, [])
})

test('header omits the summary while group count and host background remain', () => {
  let pane, style
  globalThis.document = {createElement:()=>({remove(){}}), head:{appendChild:node=>{style=node}}}
  const ctx = {register:p=>pane=p, onDispose(){}, storage:{get:(k,d)=>d, set(){}}}
  globalThis.activityQuery = {data:{conversations:[{id:'one',profile:'p',state:'running',updated_at:1},{id:'two',profile:'p',state:'running',updated_at:2}],errors:[],failed:[],now:3}}
  try {
    plugin.register(ctx)
    const tree = pane.render().type({ctx})
    const brand = tree.props.children[0].props.children[0]
    assert.equal(brand.props.children.props.children, 'Activité')
    const group = tree.props.children[1].props.children.at(-1)[0]
    const heading = group.props.children[0].props.children
    assert.equal(heading.props.children[0].props.children, 'Au travail')
    assert.equal(heading.props.children[2].props.children, '2')
    assert.match(tree.props.className, /\bportal-sidebar\b/)
    assert.doesNotMatch(style.textContent.match(/\.hermes-activity \{[^}]+\}/)[0], /background/)
    assert.doesNotMatch(style.textContent, /prefers-reduced-motion/)
  } finally { delete globalThis.activityQuery }
})

test('filters before absorption and groups and sorts the surviving rows', () => {
  const rows = [
    {id:'p',profile:'a',project:'x',state:'running',updated_at:3,created_at:1,tokens:4,delegations:[{id:'c',profile:'a'}]},
    {id:'c',profile:'a',project:'y',state:'done',updated_at:2,created_at:4,tokens:9},
    {id:'w',profile:'b',project:'y',state:'question',updated_at:1,created_at:2,tokens:1}
  ]
  const v = {...h.viewValue({}), grouping:'project', project:['y'], sort:'created'}
  const groups = h.viewGroups(rows,v,[{id:'y',name:'Y'}])
  assert.equal(groups[0].label,'Y')
  assert.deepEqual(groups[0].rows.map(r=>r.id),['w','c'])
  assert.deepEqual(h.sortRows(rows,'tokens').map(r=>r.id),['c','p','w'])
  assert.equal(h.viewValue({sort:'created'}).grouping,'status')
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