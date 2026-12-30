import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

globalThis.activityHost = {state:{profile:'profile',focusedStoredSessionId:'focused',gatewayProfile:'gatewayProfile'}}
const source = await readFile(new URL('../desktop/plugin.js', import.meta.url), 'utf8')
const stub = x => `data:text/javascript,${encodeURIComponent(x)}`
const code = source.replace("'@hermes/plugin-sdk'", `'${stub('export const host=globalThis.activityHost, usePluginI18n=()=>globalThis.activityT || ((k,...a)=>{const v=globalThis.bundles.en[k];return typeof v==="function"?v(...a):v||k}), useQuery=o=>o.queryKey[0]==="hermes-activity"?(globalThis.activityKey=o.queryKey,globalThis.activityQuery||{isLoading:true}):(globalThis.activitySide?.[o.queryKey[0]]||{}), useValue=x=>x==="profile"?globalThis.activityProfile:x==="gatewayProfile"?globalThis.activityGatewayProfile:globalThis.activityFocused||null, CopyButton=()=>{}, RowButton=()=>{}, SidebarRowLead=()=>{}, Codicon=()=>{}, Tip=()=>{}, Skeleton=()=>{}, ContextMenu=()=>{}, ContextMenuTrigger=()=>{}, ContextMenuContent=()=>{}, ContextMenuItem=()=>{}, ContextMenuSeparator=()=>{}, ContextMenuSub=()=>{}, ContextMenuSubTrigger=()=>{}, ContextMenuSubContent=()=>{}, ContextMenuCheckboxItem=()=>{}, Dialog=()=>{}, DialogContent=()=>{}, DialogHeader=()=>{}, DialogTitle=()=>{}, DialogFooter=()=>{}, Input=()=>{}, Button=()=>{}')}'`).replace("'react'", `'${stub('export const useState=v=>[typeof v==="function"?v():v,()=>{}], useEffect=()=>{}, useRef=()=>({})')}'`).replace("'react/jsx-runtime'", `'${stub('export const jsx=(type,props)=>({type,props}), jsxs=jsx')}'`)
const { default: plugin, activityHelpers: h } = await import(stub(code))
globalThis.bundles = h.bundles
// Every node of a rendered tree, with the plugin's own rows expanded.
const nodes = n => Array.isArray(n) ? n.flatMap(nodes) : !n || typeof n !== 'object' ? [] : n.type?.name === 'Entry' ? nodes(n.type(n.props)) : [n, ...nodes(n.props?.children)]
const text = n => Array.isArray(n) ? n.map(text).join('') : n && typeof n === 'object' ? text(n.type?.name === 'Entry' ? n.type(n.props) : n.props?.children) : typeof n === 'string' ? n : ''
const byClass = (tree,name) => nodes(tree).filter(n => n.props?.className?.split(' ').includes(name))
const item = (tree,label) => nodes(tree).find(n => n.props?.onSelect && text(n) === label)
function mount(view={}) {
  const values = new Map([['view',view]])
  let pane
  globalThis.document = {createElement:()=>({remove(){}}), head:{appendChild(){}}}
  const ctx = {i18n:{register(){},t:()=>'Activity'}, register:p=>pane=p, onDispose(){}, storage:{get:(k,d)=>values.has(k)?values.get(k):d, set:(k,v)=>values.set(k,v)}}
  plugin.register(ctx)
  return {values, render:()=>pane.render().type({ctx})}
}

test('registers a fixed-header bottom pane and persists the view', () => {
  const styles = [], values = new Map()
  globalThis.document = {createElement:()=>({remove(){}}), head:{appendChild:node=>styles.push(node)}}
  let pane, dispose
  const ctx = {i18n:{register(){},t:()=>'Activity'}, register:p=>pane=p, onDispose:f=>dispose=f, storage:{get:(k,d)=>values.has(k)?values.get(k):d, set:(k,v)=>values.set(k,v)}}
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
  const scope = item(menu,'Include all profiles')
  scope.props.onSelect({preventDefault(){}})
  assert.equal(values.get('view').allProfiles,true)
  const restored = pane.render().type({ctx})
  assert.equal(item(restored,'Include all profiles').props.checked,true)
  dispose()
})

test('activity request uses active profile and explicit opt-in', async () => {
  let path
  const data = await h.fetchActivity({rest:async p=>{path=p;return {conversations:[]}}})
  assert.equal(path, '/activity')
  await h.fetchActivity({rest:async p=>{path=p;return {conversations:[]}}},true)
  assert.equal(path, '/activity?profile=default&all_profiles=true')
  assert.deepEqual(data.conversations, [])
  assert.deepEqual(await h.fetchActivity({rest:async()=>{throw new Error('404: Not Found')}}), {missing:true})
  await assert.rejects(h.fetchActivity({rest:async()=>{throw new Error('500: broken')}}), /500/)
})

test('a 404 names the profile and offers to include all profiles', () => {
  const values = new Map([['view',{status:['done']}]])
  let pane
  globalThis.document = {createElement:()=>({remove(){}}), head:{appendChild(){}}}
  const ctx = {i18n:{register(){},t:()=>'Activity'}, register:p=>pane=p, onDispose(){}, storage:{get:(k,d)=>values.has(k)?values.get(k):d, set:(k,v)=>values.set(k,v)}}
  globalThis.activityProfile = 'builder'
  globalThis.activityQuery = {data:{missing:true},refetch(){}}
  const message = () => pane.render().type({ctx}).props.children[2].props.children[1].props.children
  try {
    plugin.register(ctx)
    for (const [locale,text,label] of [['en',/not enabled in the builder profile/,'Include all profiles'],['fr',/pas activé dans le profil builder/,'Inclure tous les profils']]) {
      globalThis.activityT = (k,...a) => {const v=h.bundles[locale][k];return typeof v === 'function' ? v(...a) : v}
      assert.match(message()[0], text)
      assert.equal(message()[1].props.children, label)
    }
    delete globalThis.activityT
    assert.deepEqual(globalThis.activityKey, ['hermes-activity','builder'])
    message()[1].props.onClick()
    assert.equal(values.get('view').allProfiles, true)
    assert.deepEqual(values.get('view').status, ['done'])
    assert.match(message()[0], /not enabled in the default profile/)
    assert.deepEqual(globalThis.activityKey, ['hermes-activity','all'])
    assert.equal(message()[1].props.children, 'Retry')
    globalThis.activityQuery = {data:{conversations:[],errors:[],failed:[],now:3}}
    pane.render().type({ctx}).props.children[2].props.children[4].props.children[1].props.onClick()
    assert.deepEqual([values.get('view').status,values.get('view').allProfiles], [[],true])
  } finally { delete globalThis.activityT; delete globalThis.activityQuery; delete globalThis.activityProfile }
})

test('header omits the summary while group count and host background remain', () => {
  let pane, style
  globalThis.document = {createElement:()=>({remove(){}}), head:{appendChild:node=>{style=node}}}
  const ctx = {i18n:{register(){},t:()=>'Activity'}, register:p=>pane=p, onDispose(){}, storage:{get:(k,d)=>d, set(){}}}
  globalThis.activityQuery = {data:{conversations:[{id:'one',profile:'p',state:'running',updated_at:1},{id:'two',profile:'p',state:'running',updated_at:2}],errors:[],failed:[],now:3}}
  try {
    plugin.register(ctx)
    const tree = pane.render().type({ctx})
    const brand = tree.props.children[0].props.children[0]
    assert.equal(brand.props.children.props.children, 'Activity')
    const group = tree.props.children[2].props.children.at(-1)[0]
    const heading = group.props.children[0].props.children[0]
    assert.equal(heading.props.children[0].props.children, 'Working')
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
  plugin.register({i18n:{register(){},t:()=>'Activity'}, register:p=>pane=p, onDispose(){}})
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
  assert.equal(h.model(null), 'Unknown model')
  assert.equal(h.usage({calls:1,tokens:0}), '1 turn · Tokens not measured')
  assert.equal(h.usage({calls:null,tokens:null}), 'Turns not measured · Tokens not measured')
  assert.match(h.usage({calls:12,tokens:410000}), /12 turns · 410\s*K tokens/)
})

test('locale bundles format numbers and durations and saved scope is explicit', () => {
  for (const locale of ['en','fr']) {
    const t = (k,...args) => typeof h.bundles[locale][k] === 'function' ? h.bundles[locale][k](...args) : h.bundles[locale][k]
    assert.equal(h.age(0, 120, t), locale === 'en' ? '2 min ago' : 'il y a 2 min')
    assert.match(h.usage({calls:1,tokens:1500},t), locale === 'en' ? /1\.5K/ : /1,5\s*k/)
  }
  assert.equal(h.viewValue({allProfiles:true}).allProfiles,true)
  assert.equal(h.viewValue({allProfiles:'true'}).allProfiles,false)
})

const shop = {id:'s',name:'Shop',primary_path:'/w/shop'}
const rows = [{id:'one',profile:'writing',project:'s',title:'One',model:'m',calls:1,tokens:5,state:'running',updated_at:2,delegations:[{id:'sub',kind:'subagent',title:'Sub',model:'m',calls:1,tokens:5,state:'done',updated_at:1}]},{id:'two',profile:'default',project:null,title:'Two',state:'done',updated_at:1}]
const loaded = {data:{conversations:rows,projects:[shop],errors:[],failed:[],now:3}}

test('thread menu and single click send the requested host options', async () => {
  const calls = []
  Object.assign(globalThis.activityHost, {openSession:async (id,options)=>calls.push(['open',id,options]), notifyError:(e,label)=>calls.push(['error',e.message,label])})
  globalThis.activityQuery = loaded
  globalThis.activityGatewayProfile = 'writing'
  try {
    for (const locale of ['en','fr']) {
      globalThis.activityT = (k,...a) => {const v=h.bundles[locale][k];return typeof v === 'function' ? v(...a) : v}
      const tree = mount({open:{'status:done':true}}).render()
      const row = byClass(tree,'portal-session-row')[0]
      await row.props.onClick()
      for (const [label,icon] of [[h.bundles[locale].openTab,'browser'],[h.bundles[locale].newWindow,'link-external']]) {
        const action = item(tree,label)
        assert.equal(action.props.children[0].props.name,icon)
        assert.equal(action.props.children[0].props.size,'0.875rem')
        await action.props.onSelect()
      }
      const copy = nodes(tree).find(n=>n.type?.name === 'CopyButton')
      assert.deepEqual([copy.props.appearance,copy.props.iconClassName,copy.props.label,copy.props.text], ['context-menu-item','size-3.5 text-current',h.bundles[locale].copyId,'one'])
      assert.deepEqual(calls.splice(0), [
        ['open','one',{profile:'writing',intent:'sidebar'}],
        ['open','one',{profile:'writing',intent:'tab'}],
        ['open','one',{profile:'writing',intent:'window'}]
      ])
      const other = byClass(tree,'portal-session-item')[1]
      assert.equal(item(other,h.bundles[locale].newWindow),undefined)
      await item(other,h.bundles[locale].openTab).props.onSelect()
      assert.deepEqual(calls.splice(0), [['open','two',{profile:'default',intent:'tab'}]])
    }
    nodes(mount().render()).find(n=>n.type?.name === 'CopyButton').props.onCopyError(new Error('denied'))
    assert.deepEqual(calls.splice(0), [['error','denied',h.bundles.fr.copyError]])
    globalThis.activityHost.openSession = async()=>{throw new Error('offline')}
    await byClass(mount().render(),'portal-session-row')[0].props.onClick()
    assert.deepEqual(calls, [['error','offline',h.bundles.fr.openError]])
  } finally { delete globalThis.activityT; delete globalThis.activityQuery; delete globalThis.activityGatewayProfile }
})

test('session operations carry the owner and refuse an unknown owner', async () => {
  const calls = []
  const ctx = {rest:async (path,options)=>{calls.push([path,options]);return {messages:[]}}}
  const row = {id:'fake/id',profile:'writer'}
  for (const fields of [{title:'Name'},{unread:true},{archived:true},{delete:true}]) await h.sessionAction(ctx,row,fields)
  assert.deepEqual(calls.map(x=>x[1].body), [
    {profile:'writer',title:'Name'}, {profile:'writer',unread:true}, {profile:'writer',archived:true}, {profile:'writer',delete:true}
  ])
  assert.ok(calls.every(x=>x[0] === '/sessions/fake%2Fid/action?profile=writer'))
  await assert.rejects(h.sessionAction(ctx,{id:'x'},{delete:true}), /owner/)
  Object.assign(globalThis.activityHost, {request:async (method,params)=>{calls.push([method,params]);return {stored_session_id:'branch'}},openSession:async (id,opts)=>calls.push([id,opts])})
  await h.branch(row)
  assert.equal(calls.at(-2)[0], 'session.branch_stored')
  assert.equal(calls.at(-2)[1].profile, 'writer')
  assert.equal(calls.at(-2)[1].parent_session_id, 'fake/id')
  assert.deepEqual(calls.at(-1), ['branch',{profile:'writer'}])
  let downloaded
  globalThis.document = {createElement:()=>({click(){downloaded=this.download}})}
  await h.exportChat(ctx,row)
  assert.equal(calls.at(-1)[0], '/sessions/fake%2Fid/export?profile=writer')
  assert.equal(downloaded,'session-fakeid.json')
})

test('a chat is created in the target profile, and in the project only when that profile has it', async () => {
  const calls = []
  Object.assign(globalThis.activityHost, {
    newChat:async p => calls.push(['newChat',p]), openSession:async (id,o) => calls.push(['open',id,o.profile]),
    request:async (method,params) => { calls.push([method,params]); return method === 'projects.list' ? {projects:[shop,{id:'old',name:'Old',archived:true}]} : {stored_session_id:'new'} }
  })
  assert.equal(await h.createChat({project:'',profile:'writing'}), null)
  assert.deepEqual(calls.splice(0), [['newChat','writing']])
  assert.equal(await h.createChat({project:'s',profile:'writing'},'Shop'), 'new')
  assert.deepEqual(calls.splice(0), [['projects.list',{profile:'writing'}],['session.create',{profile:'writing',project_id:'s',cwd:'/w/shop',cwd_explicit:true}],['open','new','writing']])
  for (const project of ['absent','old']) await assert.rejects(h.createChat({project,profile:'writing'},'Old'), /Old is not available in the writing profile/)
  assert.ok(calls.every(c => c[0] === 'projects.list'))
})

test('the new chat line follows the open chat and groups other than status get a +', async () => {
  const calls = [], line = tree => text(byClass(tree,'portal-new-session-main')), plus = tree => byClass(tree,'portal-section-action')
  Object.assign(globalThis.activityHost, {newChat:async p => calls.push(p), request:async()=>{throw new Error('offline')}, notifyError:(e,m)=>calls.push([e.message,m])})
  globalThis.activityQuery = loaded
  try {
    globalThis.activityProfile = 'writing'; globalThis.activityFocused = 'one'
    const byStatus = mount().render()
    assert.equal(line(byStatus), 'New chatShop · writing')
    assert.equal(plus(byStatus).length, 0)
    assert.deepEqual(plus(mount({grouping:'project'}).render()).map(b=>b.props['aria-label']), ['New chat in Shop · writing','New chat in No project · default'])
    assert.deepEqual(plus(mount({grouping:'profile'}).render()).map(b=>b.props['aria-label']), ['New chat in Shop · writing','New chat in Shop · default'])
    await byClass(byStatus,'portal-new-session-main')[0].props.onClick()
    assert.deepEqual(calls.splice(0), [['offline','Could not create the chat.']])
    globalThis.activityFocused = 'older'
    globalThis.activitySide = {'hermes-activity-chat':{isLoading:true}}
    assert.equal(line(mount().render()), 'New chat')
    globalThis.activitySide = {'hermes-activity-chat':{data:{project:{id:'z',name:'Zoo'}}}}
    assert.equal(line(mount().render()), 'New chatZoo · writing')
    globalThis.activityProfile = 'default'; globalThis.activityFocused = null
    const none = mount().render()
    assert.equal(line(none), 'New chatNo project · default')
    await byClass(none,'portal-new-session-main')[0].props.onClick()
    assert.deepEqual(calls, ['default'])
  } finally { delete globalThis.activityQuery; delete globalThis.activityProfile; delete globalThis.activityFocused; delete globalThis.activitySide }
})

test('each detail line hides on its own, everywhere, and reset brings both back', () => {
  globalThis.activityQuery = loaded
  try {
    for (const status of [true,false]) for (const model of [true,false]) {
      const pane = mount({show:{status,model},open:{'status:done':true}}), tree = pane.render(), all = nodes(tree)
      const metas = all.filter(n => n.props?.className === 'meta' && / · (Just now|\d)/.test(text(n)))
      assert.equal(metas.length, status ? 2 : 0)
      assert.equal(byClass(tree,'metrics').length, model ? 2 : 0)
      assert.deepEqual(byClass(tree,'activity-state').map(n=>n.props['aria-label']), status ? [] : ['Working','Finished'])
      const reset = item(tree,'Reset')
      assert.equal(!!reset, !(status && model))
      reset?.props.onSelect()
      assert.deepEqual(pane.values.get('view').show, {status:true,model:true})
    }
    const pane = mount()
    item(pane.render(),'Model and tokens').props.onSelect({preventDefault(){}})
    assert.deepEqual(pane.values.get('view').show, {status:true,model:false})
  } finally { delete globalThis.activityQuery }
})
