import { host, useQuery, useValue, RowButton, SidebarRowLead, Codicon, Tip, Skeleton, ContextMenu, ContextMenuTrigger, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuSub, ContextMenuSubTrigger, ContextMenuSubContent, ContextMenuCheckboxItem } from '@hermes/plugin-sdk'
import { useState } from 'react'
import { jsx, jsxs } from 'react/jsx-runtime'

const num = new Intl.NumberFormat('fr-FR', { notation:'compact', maximumFractionDigits:1 })
const key = r => `${r.profile}\u0000${r.id}`
const waiting = s => s === 'question' || s === 'approval'
function state(row, active, approvals) {
  const live = active[row.profile]?.[row.id]
  if (live === 'waiting') return approvals[key(row)] || 'question'
  if (live === 'working' || live === 'starting') return 'running'
  if (live === 'idle') return 'done'
  return row.running ? 'running' : 'done'
}
function group(rows) {
  const byKey = new Map(rows.map(r => [key(r), r]))
  const edges = new Map(rows.map(r => [key(r), (r.delegations || []).filter(d => d.id && byKey.has(key(d))).map(key)]))
  const reaches = (from, target, seen = new Set()) => {
    if (from === target) return true
    if (seen.has(from)) return false
    seen.add(from)
    return (edges.get(from) || []).some(next => reaches(next, target, seen))
  }
  const parentOf = new Map()
  for (const parent of rows) for (const childKey of edges.get(key(parent))) {
    const child = byKey.get(childKey)
    if (!waiting(child.state) && (child.state === 'done' || parent.state !== 'done') && !reaches(childKey, key(parent)) && !parentOf.has(childKey)) parentOf.set(childKey, key(parent))
  }
  // Only a top-level parent can absorb a row.
  const candidates = new Map(parentOf)
  for (const [child, parent] of candidates) if (candidates.has(parent)) parentOf.delete(child)
  const top = rows.filter(r => !parentOf.has(key(r))).map(r => ({...r, delegations:(r.delegations || []).filter(d => !d.id || !byKey.has(key(d)) || parentOf.get(key(d)) === key(r))}))
  const sorted = predicate => top.filter(predicate).sort((a,b) => b.updated_at-a.updated_at)
  return { waiting:sorted(r=>waiting(r.state)), running:sorted(r=>r.state==='running'), done:sorted(r=>r.state==='done') }
}
const model = value => value ? value.split('/').pop().replace(/^claude-/, '').replace(/\[[^\]]*\]$/, '') : 'modèle inconnu'
const usage = r => `${r.calls == null ? 'tours non mesurés' : `${num.format(r.calls)} ${r.calls === 1 ? 'tour' : 'tours'}`} · ${r.tokens == null || (r.calls > 0 && !r.tokens) ? 'tokens non mesurés' : `${num.format(r.tokens)} tokens`}`


const labels = {question:'te pose une question',approval:'attend ton approbation',running:'au travail',done:'terminé',waiting:'à toi',blocked:'bloquée',review:'en relecture',ready:'à faire',todo:'à faire',scheduled:'mise de côté',triage:'à trier'}
const cardLabels = {...labels, done:'terminée'}
const tone = s => waiting(s) || s === 'waiting' ? 'warn' : s === 'running' ? 'good' : s === 'blocked' ? 'bad' : 'muted'
function age(t, now) {
  const minutes = Math.max(0, Math.floor((now-t)/60))
  return minutes < 1 ? 'à l’instant' : minutes < 60 ? `il y a ${minutes} min` : `il y a ${Math.floor(minutes/60)} h`
}
function summary(rows) {
  const w = rows.filter(x => waiting(x.state) || x.state === 'waiting').length
  const r = rows.filter(x => x.state === 'running').length
  return [w && `${w} à toi`, r && `${r} au travail`].filter(Boolean).join(' · ') || 'rien en cours'
}
const timeout = promise => new Promise((resolve,reject) => {
  const timer = setTimeout(() => reject(new Error('timeout')), 4000)
  Promise.resolve(promise).then(v => { clearTimeout(timer); resolve(v) }, e => { clearTimeout(timer); reject(e) })
})
async function fetchActivity(ctx) {
  // The API is enabled only on the default profile, not the focused chat's profile.
  const data = await ctx.rest('/activity?profile=default')
  const profiles = [...new Set(data.conversations.filter(r=>r.running && r.source !== 'kanban').map(r=>r.profile))]
  const active = {}, failed = [], approvals = {}
  await Promise.all(profiles.map(async profile => {
    try {
      const result = await timeout(host.request('session.active_list', {profile}))
      active[profile] = Object.fromEntries(result.sessions.map(s=>[s.id,s.status]))
    } catch { failed.push(profile) }
  }))
  await Promise.all(data.conversations.filter(r => active[r.profile]?.[r.id] === 'waiting').map(async r => {
    try {
      const result = await timeout(host.request('approval.pending', {session_id:r.id, profile:r.profile}))
      approvals[key(r)] = result.approvals.length ? 'approval' : 'question'
    } catch { approvals[key(r)] = 'question' }
  }))
  return {...data, failed, conversations:data.conversations.map(r=>({...r,state:state(r,active,approvals)}))}
}
function open(row) { Promise.resolve().then(()=>host.openSession(row.id,{profile:row.profile})).catch(e=>host.notifyError(e,'Impossible d’ouvrir cette conversation.')) }
const defaults = {grouping:'status', sort:'updated', status:[], project:[], profile:[], open:{}}
function viewValue(value) {
  const v = value && typeof value === 'object' ? value : {}
  return {grouping:['status','project','profile'].includes(v.grouping) ? v.grouping : 'status', sort:['updated','created','tokens'].includes(v.sort) ? v.sort : 'updated', status:Array.isArray(v.status) ? v.status : [], project:Array.isArray(v.project) ? v.project : [], profile:Array.isArray(v.profile) ? v.profile : [], open:v.open && typeof v.open === 'object' ? v.open : {}}
}
const bucket = r => waiting(r.state) ? 'waiting' : r.state === 'running' ? 'running' : 'done'
function filterRows(rows, view) {
  return rows.filter(r => (!view.status.length || view.status.includes(bucket(r))) && (!view.project.length || view.project.includes(r.project || '')) && (!view.profile.length || view.profile.includes(r.profile)))
}
function sortRows(rows, sort) {
  const field = {created:'created_at', tokens:'tokens', updated:'updated_at'}[sort] || 'updated_at'
  return [...rows].sort((a,b) => (b[field] ?? -1) - (a[field] ?? -1) || (b.updated_at || 0) - (a.updated_at || 0))
}
function viewGroups(rows, view, projects=[]) {
  const absorbed = group(filterRows(rows,view))
  const top = [...absorbed.waiting,...absorbed.running,...absorbed.done]
  if (view.grouping === 'status') return [['waiting','T’attend'],['running','Au travail'],['done','Terminé récemment']].map(([id,label])=>({id:`status:${id}`,label,rows:sortRows(top.filter(r=>bucket(r)===id),view.sort)})).filter(g=>g.rows.length)
  const names = Object.fromEntries(projects.map(p=>[p.id,p.name]))
  const groups = new Map()
  for (const r of top) {
    const value = view.grouping === 'project' ? (r.project || '') : r.profile
    if (!groups.has(value)) groups.set(value,[])
    groups.get(value).push(r)
  }
  return [...groups].map(([value,items])=>({id:`${view.grouping}:${value}`,label:view.grouping === 'project' ? (value ? names[value] || value : 'Sans projet') : value,rows:sortRows(items,view.sort).sort((a,b)=>['waiting','running','done'].indexOf(bucket(a))-['waiting','running','done'].indexOf(bucket(b)))})).sort((a,b)=> {
    const rank = g => Math.min(...g.rows.map(r=>['waiting','running','done'].indexOf(bucket(r))))
    return rank(a)-rank(b) || Math.max(...b.rows.map(r=>r.updated_at || 0))-Math.max(...a.rows.map(r=>r.updated_at || 0))
  })
}
export const activityHelpers = { state, group, model, usage, filterRows, sortRows, viewGroups, viewValue, fetchActivity }
const dot = s => waiting(s) || s === 'waiting' ? 'size-1.5 rounded-full bg-ds-warning' : s === 'running' ? 'size-1.5 rounded-full bg-(--ui-accent)' : s === 'blocked' ? 'size-1.5 rounded-full activity-blocked' : 'size-1 rounded-full bg-(--ui-text-quaternary)'
function Entry({row, now, focused, delegation=false}) {
  const [expanded, setExpanded] = useState(false)
  const isCard = delegation && row.kind === 'card'
  const text = delegation ? (isCard ? cardLabels[row.state] : labels[row.state]) : labels[row.state]
  const title = row.title || 'Discussion sans titre'
  const second = `${delegation && !isCard ? 'sous-agent' : row.profile || 'default'} · ${text || row.state} · ${age(row.updated_at,now)}`
  const metric = (name,label,value) => jsxs('span',{className:'metric',children:[jsx(Tip,{label,children:jsx('span',{'aria-label':label,role:'img',children:jsx(Codicon,{name})})}),value]})
  const content = [jsx(SidebarRowLead,{children:jsx('span',{className:dot(row.state),'aria-hidden':true})}),jsxs('span',{className:'lines',children:[jsx('span',{className:'portal-session-title',title,children:title}),jsx('span',{className:'meta',children:second}),(!delegation || row.model) && jsxs('span',{className:'meta metrics',children:[metric('chip','Modèle',row.model ? model(row.model) : 'non mesuré'),' · ',metric('comment-discussion','Tours (appels au modèle)',row.calls == null ? 'non mesuré' : num.format(row.calls)),' · ',row.tokens == null || (row.calls > 0 && !row.tokens) ? 'tokens non mesurés' : `${num.format(row.tokens)}\u00a0tokens`]})]})]
  const ds = row.delegations || []
  return jsxs('div',{children:[jsx('div',{className:'portal-session-item',children:row.id ? jsxs(RowButton,{className:'portal-session-row','aria-current':focused === row.id ? 'page' : undefined,onClick:()=>open(row),children:content}) : jsxs('div',{className:'portal-session-row',children:content})}),ds.length > 0 && jsxs('div',{className:'sub',children:[jsxs('button',{className:'more',type:'button','aria-expanded':expanded,onClick:()=>setExpanded(!expanded),children:[jsx(Codicon,{name:expanded ? 'chevron-down' : 'chevron-right'}),` ${ds.length} délégation${ds.length === 1 ? '' : 's'} · ${summary(ds)}`]}),expanded && ds.map((d,i)=>jsx(Entry,{row:d,now,focused,delegation:true},`${d.kind}-${d.id || d.card}-${i}`))]})]})
}
function Pane({ctx}) {
  const [view,setView] = useState(()=>viewValue(ctx.storage.get('view',defaults)))
  const [limits,setLimits] = useState({})
  const focused = useValue(host.state.focusedStoredSessionId)
  const query = useQuery({queryKey:['hermes-activity'], queryFn:()=>fetchActivity(ctx), refetchInterval:5000})
  const data = query.data, rows = data?.conversations || []
  const groups = viewGroups(rows,view,data?.projects || [])
  const save = next => {setView(next);ctx.storage.set('view',next)}
  const change = (field,value) => save({...view,[field]:value})
  const customized = view.grouping !== 'status' || view.sort !== 'updated' || view.status.length || view.project.length || view.profile.length
  const hasFilters = view.status.length || view.project.length || view.profile.length
  const isOpen = id => view.open[id] ?? id !== 'status:done'
  const allClosed = groups.length > 0 && groups.every(g=>!isOpen(g.id))
  const choose = (field,value,multi) => multi ? change(field,view[field].includes(value) ? view[field].filter(x=>x!==value) : [...view[field],value]) : change(field,value)
  const submenu = (label,field,options,multi=false) => jsxs(ContextMenuSub,{children:[jsx(ContextMenuSubTrigger,{children:field === 'grouping' ? `${label} · ${options.find(x=>x[0]===view[field])?.[1]}` : label}),jsx(ContextMenuSubContent,{children:options.map(([id,text])=>jsx(ContextMenuCheckboxItem,{checked:multi ? view[field].includes(id) : view[field]===id,onSelect:e=>{e.preventDefault();choose(field,id,multi)},children:text},id))})]},field)
  const projectOptions = (data?.projects || []).map(p=>[p.id,p.name]).concat([['','Sans projet']])
  const profiles = [...new Set(rows.map(r=>r.profile))].sort().map(p=>[p,p])
  const menu = jsxs(ContextMenu,{children:[jsx(ContextMenuTrigger,{asChild:true,children:jsx('button',{type:'button',className:'portal-sidebar-search-toggle','aria-label':'Filtres','data-active':customized ? 'true' : undefined,onClick:e=>{const r=e.currentTarget.getBoundingClientRect();e.currentTarget.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:r.left,clientY:r.bottom}))},children:jsx(Codicon,{name:'list-filter'})})}),jsxs(ContextMenuContent,{children:[submenu('Regroupement','grouping',[['status','Statut'],['project','Projet'],['profile','Profil']]),submenu('Tri','sort',[['updated','Mis à jour'],['created','Créé'],['tokens','Tokens']]),jsx(ContextMenuSeparator,{}),jsx('div',{className:'px-2 py-1 text-xs text-(--ui-text-tertiary)',children:'Filtres'}),submenu('Statut','status',[['waiting','T’attend'],['running','Au travail'],['done','Terminé']],true),submenu('Projet','project',projectOptions,true),submenu('Profil','profile',profiles,true),jsx(ContextMenuSeparator,{}),jsx(ContextMenuItem,{onSelect:()=>change('open',{...view.open,...Object.fromEntries(groups.map(g=>[g.id,allClosed]))}),children:allClosed ? 'Tout déplier' : 'Tout replier'}),!!customized && jsx(ContextMenuItem,{onSelect:()=>save(viewValue(null)),children:'Réinitialiser'})]})]})
  const error404 = query.error?.status === 404 || query.error?.statusCode === 404 || /\b404\b/.test(query.error?.message || '')
  return jsxs('div',{className:'portal-sidebar hermes-activity',children:[jsxs('div',{className:'activity-head',children:[jsxs('div',{className:'portal-sidebar-brand',children:[jsx('div',{className:'portal-sidebar-wordmark',children:'Activité'}),jsx('div',{className:'portal-sidebar-brand-caption',children:data ? summary(rows) : ''})]}),menu]}),jsxs('div',{className:'activity-scroll',children:[
    query.isLoading && !data && [0,1,2].map(i=>jsxs('div',{className:'placeholder',children:[jsx(Skeleton,{className:'skeleton'}),jsx(Skeleton,{className:'skeleton'}),jsx(Skeleton,{className:'skeleton'})]},i)),
    query.isError && jsxs('div',{className:'message',children:[data ? 'Mise à jour impossible · ' : error404 ? 'Activité n’est pas encore chargée sur ce serveur Hermes. ' : 'Impossible de lire l’activité. ',jsx('button',{type:'button',onClick:()=>query.refetch(),children:'Réessayer'})]}),
    data && data.errors.length > 0 && jsx('div',{className:'message',children:`Lecture incomplète : ${data.errors.join(', ')}`}),
    data && data.failed.length > 0 && jsx('div',{className:'message',children:`Impossible de savoir quelles conversations t’attendent (${data.failed.join(', ')}).`}),
    data && !groups.length && jsxs('div',{className:'message',children:[hasFilters ? 'Aucune conversation avec ces filtres. ' : 'Aucune conversation depuis 24 heures.',!!hasFilters && jsx('button',{type:'button',onClick:()=>save(viewValue(null)),children:'Réinitialiser'})]}),
    groups.map(g=>{const opened=isOpen(g.id), cap=view.grouping === 'status' ? (g.id==='status:done' ? (limits[g.id] || 50) : Infinity) : (limits[g.id] || 5);let done=0;const visible=g.rows.filter(r=>bucket(r)!=='done' || ++done<=cap), remaining=done-Math.min(done,cap);return jsxs('section',{children:[jsx('div',{className:'portal-section-header',children:jsxs('button',{type:'button',className:'portal-section-title','aria-expanded':opened,onClick:()=>change('open',{...view.open,[g.id]:!opened}),children:[jsx('span',{className:'portal-section-label',children:g.label}),jsx(Codicon,{name:'chevron-down',className:'portal-section-chevron'}),jsx('span',{className:'portal-section-count',children:`${g.rows.length}${g.id==='status:done' && data?.truncated ? '+' : ''}`})]})}),opened && visible.map(r=>jsx(Entry,{row:r,now:data.now,focused},key(r))),opened && remaining>0 && jsx('button',{type:'button',className:'more',onClick:()=>setLimits({...limits,[g.id]:cap+(view.grouping==='status'?50:5)}),children:view.grouping==='status' ? 'Afficher les suivantes' : `Afficher ${remaining} de plus`})]},g.id)})
  ]})]})
}
const css = `
.hermes-activity {display:flex;flex-direction:column;background:var(--artwork-panel-noise, none), var(--portal-sidebar-panel-background, var(--background-base));color:var(--ui-text-primary)}
.hermes-activity .activity-head {display:flex;flex:none;justify-content:space-between;gap:var(--portal-sidebar-action-gap, 8px);padding:8px var(--portal-sidebar-head-end, 16px)}
.hermes-activity .activity-scroll {min-height:0;overflow-y:auto;padding:0 var(--portal-sidebar-gutter, 16px)}
.hermes-activity .portal-session-row {height:auto;padding-block:5px;align-items:flex-start}
.hermes-activity .lines {display:flex;flex:1;min-width:0;flex-direction:column}
.hermes-activity .portal-session-title,.hermes-activity .meta {display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hermes-activity .meta,.hermes-activity .message,.hermes-activity .more {color:var(--portal-sidebar-meta, var(--ui-text-tertiary));font-size:var(--portal-type-meta-size, 12px)}
.hermes-activity .meta.metrics {white-space:normal}
.hermes-activity .metric {display:inline-flex;align-items:center;gap:3px}
.hermes-activity .metric svg {width:12px;height:12px}
.hermes-activity .activity-blocked {background:var(--ui-red, var(--ui-accent))}
.hermes-activity .sub {margin-left:18px;border-left:1px solid var(--ui-stroke-tertiary)}
.hermes-activity .more,.hermes-activity .message {padding:6px}
.hermes-activity .message button {text-decoration:underline}
.hermes-activity .placeholder {padding:6px}.hermes-activity .skeleton {height:10px;margin:4px 0;width:75%}
`
export default {id:'hermes-activity',name:'Activité',register(ctx) {
  const style = document.createElement('style'); style.textContent=css; document.head.appendChild(style)
  ctx.onDispose(()=>style.remove())
  ctx.register({id:'pane-bottom',area:'panes',title:'Activité',data:{placement:'left',collapsible:true,headerVeto:true,dock:{pane:'sessions',pos:'bottom'},height:'40vh'},render:()=>jsx(Pane,{ctx})})
}}
