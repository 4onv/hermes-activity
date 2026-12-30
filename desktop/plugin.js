import { host, usePluginI18n, useQuery, useValue, CopyButton, RowButton, SidebarRowLead, Codicon, Tip, Skeleton, ContextMenu, ContextMenuTrigger, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuSub, ContextMenuSubTrigger, ContextMenuSubContent, ContextMenuCheckboxItem, Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, Input, Button } from '@hermes/plugin-sdk'
import { useEffect, useState } from 'react'
import { jsx, jsxs } from 'react/jsx-runtime'

const bundles = {
  en: {locale:'en-US', activity:'Activity', unknownModel:'Unknown model', turnsMissing:'Turns not measured', tokensMissing:'Tokens not measured', turnCount:(n,c)=>`${n} ${c===1?'turn':'turns'}`, justNow:'Just now', minutesAgo:n=>`${n} min ago`, hoursAgo:n=>`${n} h ago`, waitingCount:n=>`${n} waiting for you`, workingCount:n=>`${n} working`, nothingRunning:'Nothing in progress', groupWaiting:'Waiting for you', groupRunning:'Working', groupDone:'Recently finished', noProject:'No project', untitled:'Untitled conversation', subagent:'subagent', model:'Model', notMeasured:'Not measured', turnsTooltip:'Turns (model calls)', delegations:(n,c)=>`${n} ${c===1?'delegation':'delegations'}`, openError:'Could not open this conversation.', filters:'Filters', grouping:'Group by', status:'Status', project:'Project', profile:'Profile', sort:'Sort', updated:'Updated', created:'Created', done:'Finished', expandAll:'Expand all', collapseAll:'Collapse all', reset:'Reset', allProfiles:'Include all profiles', updateError:'Update failed · ', notLoaded:p=>`Activity is not enabled in the ${p} profile. `, readError:'Could not read activity. ', retry:'Retry', incomplete:x=>`Incomplete read: ${x}`, statusError:x=>`Could not determine which conversations are waiting (${x}).`, noFiltered:'No conversations match these filters. ', noRecent:'No conversations in the past 24 hours.', showNext:'Show next', showMore:n=>`Show ${n} more`, state_question:'asks you a question', state_approval:'awaits your approval', state_running:'working', state_done:'finished', state_waiting:'waiting for you', state_blocked:'blocked', state_review:'in review', state_ready:'to do', state_todo:'to do', state_scheduled:'scheduled', state_triage:'to triage', cardDone:'finished', newChat:'New chat', newChatIn:(p,a)=>`New chat in ${p} · ${a}`, chooseTarget:'Choose project and profile', createError:'Could not create the chat.', projectMissing:(p,a)=>`${p} is not available in the ${a} profile. Choose another project or profile.`, show:'Show', statusLine:'Status and time', modelLine:'Model and tokens'},
  fr: {locale:'fr-FR', activity:'Activité', unknownModel:'modèle inconnu', turnsMissing:'tours non mesurés', tokensMissing:'tokens non mesurés', turnCount:(n,c)=>`${n} ${c===1?'tour':'tours'}`, justNow:'à l’instant', minutesAgo:n=>`il y a ${n} min`, hoursAgo:n=>`il y a ${n} h`, waitingCount:n=>`${n} à toi`, workingCount:n=>`${n} au travail`, nothingRunning:'rien en cours', groupWaiting:'T’attend', groupRunning:'Au travail', groupDone:'Terminé récemment', noProject:'Sans projet', untitled:'Discussion sans titre', subagent:'sous-agent', model:'Modèle', notMeasured:'non mesuré', turnsTooltip:'Tours (appels au modèle)', delegations:(n,c)=>`${n} délégation${c===1?'':'s'}`, openError:'Impossible d’ouvrir cette conversation.', filters:'Filtres', grouping:'Regroupement', status:'Statut', project:'Projet', profile:'Profil', sort:'Tri', updated:'Mis à jour', created:'Créé', done:'Terminé', expandAll:'Tout déplier', collapseAll:'Tout replier', reset:'Réinitialiser', allProfiles:'Inclure tous les profils', updateError:'Mise à jour impossible · ', notLoaded:p=>`Activité n’est pas activé dans le profil ${p}. `, readError:'Impossible de lire l’activité. ', retry:'Réessayer', incomplete:x=>`Lecture incomplète : ${x}`, statusError:x=>`Impossible de savoir quelles conversations t’attendent (${x}).`, noFiltered:'Aucune conversation avec ces filtres. ', noRecent:'Aucune conversation depuis 24 heures.', showNext:'Afficher les suivantes', showMore:n=>`Afficher ${n} de plus`, state_question:'te pose une question', state_approval:'attend ton approbation', state_running:'au travail', state_done:'terminé', state_waiting:'à toi', state_blocked:'bloquée', state_review:'en relecture', state_ready:'à faire', state_todo:'à faire', state_scheduled:'mise de côté', state_triage:'à trier', cardDone:'terminée', newChat:'Nouvelle conversation', newChatIn:(p,a)=>`Nouvelle conversation dans ${p} · ${a}`, chooseTarget:'Choisir le projet et le profil', createError:'Impossible de créer la conversation.', projectMissing:(p,a)=>`${p} n’est pas disponible dans le profil ${a}. Choisis un autre projet ou un autre profil.`, show:'Afficher', statusLine:'Statut et ancienneté', modelLine:'Modèle et tokens'}
}
const english = (key,...args) => typeof bundles.en[key] === 'function' ? bundles.en[key](...args) : bundles.en[key] || key
Object.assign(bundles.en, {openTab:'Open in new tab', newWindow:'New window', copyId:'Copy ID', copyError:'Could not copy the ID.'})
Object.assign(bundles.fr, {openTab:'Ouvrir dans un nouvel onglet', newWindow:'Nouvelle fenêtre', copyId:'Copier l’identifiant', copyError:'Impossible de copier l’identifiant.'})
Object.assign(bundles.en, {rename:'Rename…', renameTitle:'Rename chat', save:'Save', cancel:'Cancel', markUnread:'Mark as unread', markRead:'Mark as read', archive:'Archive', branch:'Branch', export:'Export', delete:'Delete', deleteTitle:'Delete chat?', deleteDesc:title=>`This will permanently delete “${title}”. This cannot be undone.`, actionError:'Could not update this conversation.', archived:'Chat archived', undo:'Undo', exported:'Chat exported'})
Object.assign(bundles.fr, {rename:'Renommer', renameTitle:'Renommer la discussion', save:'Enregistrer', cancel:'Annuler', markUnread:'Marquer comme non lue', markRead:'Marquer comme lue', archive:'Archiver', branch:'Branche', export:'Exporter', delete:'Supprimer', deleteTitle:'Supprimer la discussion ?', deleteDesc:title=>`« ${title} » sera définitivement supprimée. Cette action est irréversible.`, actionError:'Impossible de modifier cette conversation.', archived:'Discussion archivée', undo:'Annuler', exported:'Discussion exportée'})

const ID = 'hermes-activity'
const num = t => new Intl.NumberFormat(t('locale'), {notation:'compact', maximumFractionDigits:1})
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
const model = (value, t=english) => value ? value.split('/').pop().replace(/^claude-/, '').replace(/\[[^\]]*\]$/, '') : t('unknownModel')
const usage = (r, t=english) => `${r.calls == null ? t('turnsMissing') : t('turnCount', num(t).format(r.calls), r.calls)} · ${r.tokens == null || (r.calls > 0 && !r.tokens) ? t('tokensMissing') : `${num(t).format(r.tokens)} tokens`}`
const tone = s => waiting(s) || s === 'waiting' ? 'warn' : s === 'running' ? 'good' : s === 'blocked' ? 'bad' : 'muted'
function age(t, now, tr) {
  const minutes = Math.max(0, Math.floor((now-t)/60))
  return minutes < 1 ? tr('justNow') : minutes < 60 ? tr('minutesAgo', num(tr).format(minutes)) : tr('hoursAgo', num(tr).format(Math.floor(minutes/60)))
}
function summary(rows, t) {
  const w = rows.filter(x => waiting(x.state) || x.state === 'waiting').length
  const r = rows.filter(x => x.state === 'running').length
  return [w && t('waitingCount', num(t).format(w)), r && t('workingCount', num(t).format(r))].filter(Boolean).join(' · ') || t('nothingRunning')
}
const timeout = promise => new Promise((resolve,reject) => {
  const timer = setTimeout(() => reject(new Error('timeout')), 4000)
  Promise.resolve(promise).then(v => { clearTimeout(timer); resolve(v) }, e => { clearTimeout(timer); reject(e) })
})
async function fetchActivity(ctx, allProfiles=false) {
  // Requests follow the open chat's profile; the opt-in read goes through the default profile, where the plugin may be the only copy.
  let data
  try { data = await ctx.rest(allProfiles ? '/activity?profile=default&all_profiles=true' : '/activity') } catch (e) {
    // Returned, not thrown: an errored query with no data goes back to the loading state at every poll.
    if (e?.status === 404 || e?.statusCode === 404 || /\b404\b/.test(e?.message || '')) return {missing:true}
    throw e
  }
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
function open(row, t, intent='sidebar') { return Promise.resolve().then(()=>host.openSession(row.id,{profile:row.profile,intent})).catch(e=>host.notifyError(e,t('openError'))) }
async function createChat({project, profile}, name, t=english) {
  if (!project) { await host.newChat(profile); return null }
  const {projects} = await host.request('projects.list', {profile})
  const found = projects.find(p => p.id === project && !p.archived)
  if (!found) throw new Error(t('projectMissing', name, profile))
  // Hermes lists a chat only once it has a message, so an unused one stays out of sight.
  const chat = await host.request('session.create', {profile, project_id:project, ...(found.primary_path && {cwd:found.primary_path, cwd_explicit:true})})
  const id = chat.stored_session_id || chat.session_id
  await host.openSession(id, {profile})
  return id
}
const defaults = {grouping:'status', sort:'updated', status:[], project:[], profile:[], show:{status:true, model:true}, allProfiles:false, open:{}}
function viewValue(value) {
  const v = value && typeof value === 'object' ? value : {}
  return {grouping:['status','project','profile'].includes(v.grouping) ? v.grouping : 'status', sort:['updated','created','tokens'].includes(v.sort) ? v.sort : 'updated', status:Array.isArray(v.status) ? v.status : [], project:Array.isArray(v.project) ? v.project : [], profile:Array.isArray(v.profile) ? v.profile : [], show:{status:v.show?.status !== false, model:v.show?.model !== false}, allProfiles:v.allProfiles === true, open:v.open && typeof v.open === 'object' ? v.open : {}}
}
const bucket = r => waiting(r.state) ? 'waiting' : r.state === 'running' ? 'running' : 'done'
function filterRows(rows, view) {
  return rows.filter(r => (!view.status.length || view.status.includes(bucket(r))) && (!view.project.length || view.project.includes(r.project || '')) && (!view.profile.length || view.profile.includes(r.profile)))
}
function sortRows(rows, sort) {
  const field = {created:'created_at', tokens:'tokens', updated:'updated_at'}[sort] || 'updated_at'
  return [...rows].sort((a,b) => (b[field] ?? -1) - (a[field] ?? -1) || (b.updated_at || 0) - (a.updated_at || 0))
}
function viewGroups(rows, view, projects=[], t=english) {
  const absorbed = group(filterRows(rows,view))
  const top = [...absorbed.waiting,...absorbed.running,...absorbed.done]
  if (view.grouping === 'status') return [['waiting',t('groupWaiting')],['running',t('groupRunning')],['done',t('groupDone')]].map(([id,label])=>({id:`status:${id}`,label,rows:sortRows(top.filter(r=>bucket(r)===id),view.sort)})).filter(g=>g.rows.length)
  const names = Object.fromEntries(projects.map(p=>[p.id,p.name]))
  const groups = new Map()
  for (const r of top) {
    const value = view.grouping === 'project' ? (r.project || '') : r.profile
    if (!groups.has(value)) groups.set(value,[])
    groups.get(value).push(r)
  }
  return [...groups].map(([value,items])=>({id:`${view.grouping}:${value}`,label:view.grouping === 'project' ? (value ? names[value] || value : t('noProject')) : value,rows:sortRows(items,view.sort).sort((a,b)=>['waiting','running','done'].indexOf(bucket(a))-['waiting','running','done'].indexOf(bucket(b)))})).sort((a,b)=> {
    const rank = g => Math.min(...g.rows.map(r=>['waiting','running','done'].indexOf(bucket(r))))
    return rank(a)-rank(b) || Math.max(...b.rows.map(r=>r.updated_at || 0))-Math.max(...a.rows.map(r=>r.updated_at || 0))
  })
}
async function sessionAction(ctx, row, fields) {
  if (!row.id || !row.profile) throw new Error('Missing session owner')
  return ctx.rest(`/sessions/${encodeURIComponent(row.id)}/action?profile=${encodeURIComponent(row.profile)}`, {method:'POST',body:{profile:row.profile,...fields}})
}
async function branch(row) {
  if (!row.id || !row.profile) throw new Error('Missing session owner')
  const result = await host.request('session.branch_stored',{profile:row.profile,parent_session_id:row.id,idempotency_key:crypto.randomUUID()})
  await host.openSession(result.stored_session_id || result.session_id,{profile:row.profile})
}
async function exportChat(ctx,row) {
  if (!row.id || !row.profile) throw new Error('Missing session owner')
  const data = await ctx.rest(`/sessions/${encodeURIComponent(row.id)}/export?profile=${encodeURIComponent(row.profile)}`)
  const url = URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
  try { const a = document.createElement('a'); a.href=url; a.download=`session-${row.id.replace(/[^a-zA-Z0-9_-]/g,'').slice(0,40) || 'export'}.json`; a.click() } finally { URL.revokeObjectURL(url) }
}
export const activityHelpers = { state, group, model, usage, filterRows, sortRows, viewGroups, viewValue, fetchActivity, createChat, sessionAction, branch, exportChat, age, bundles }
const dot = s => waiting(s) || s === 'waiting' ? 'size-1.5 rounded-full bg-ds-warning' : s === 'running' ? 'size-1.5 rounded-full bg-(--ui-accent)' : s === 'blocked' ? 'size-1.5 rounded-full activity-blocked' : 'size-1 rounded-full bg-(--ui-text-quaternary)'
function Entry({row, now, focused, show, ctx, refresh, delegation=false}) {
  const t = usePluginI18n(ID)
  const gatewayProfile = useValue(host.state.gatewayProfile)
  const [expanded, setExpanded] = useState(false)
  const [dialog, setDialog] = useState(null)
  const [value, setValue] = useState(row.title || '')
  const [busy, setBusy] = useState(false)
  const run = async action => { try { await action(); await refresh?.() } catch (e) { host.notifyError(e,t('actionError')) } }
  const mutate = fields => sessionAction(ctx,row,fields)
  const submit = async () => {
    if (busy) return
    setBusy(true)
    try { await mutate(dialog === 'delete' ? {delete:true} : {title:value.trim()}); setDialog(null); await refresh?.() } catch (e) { host.notifyError(e,t('actionError')) } finally { setBusy(false) }
  }
  const isCard = delegation && row.kind === 'card'
  const text = t((isCard && row.state === 'done') ? 'cardDone' : `state_${row.state}`)
  const title = row.title || t('untitled')
  const second = `${delegation && !isCard ? t('subagent') : row.profile || 'default'} · ${text || row.state} · ${age(row.updated_at,now,t)}`
  const metric = (name,label,value) => jsxs('span',{className:'metric',children:[jsx(Tip,{label,children:jsx('span',{'aria-label':label,role:'img',children:jsx(Codicon,{name})})}),value]})
  const stateLabel = (text || row.state).replace(/^./, c => c.toUpperCase())
  const point = jsx('span',{className:dot(row.state),'aria-hidden':true})
  const content = [jsx(SidebarRowLead,{children:show.status ? point : jsx(Tip,{label:stateLabel,children:jsx('span',{className:'activity-state',role:'img','aria-label':stateLabel,children:point})})}),jsxs('span',{className:'lines',children:[jsx('span',{className:'portal-session-title',title,children:title}),show.status && jsx('span',{className:'meta',children:second}),show.model && (!delegation || row.model) && jsxs('span',{className:'meta metrics',children:[metric('chip',t('model'),row.model ? model(row.model,t) : t('notMeasured')),' · ',metric('comment-discussion',t('turnsTooltip'),row.calls == null ? t('notMeasured') : num(t).format(row.calls)),' · ',row.tokens == null || (row.calls > 0 && !row.tokens) ? t('tokensMissing') : `${num(t).format(row.tokens)}\u00a0tokens`]})]})]
  const ds = row.delegations || []
  const button = jsxs(RowButton,{className:'portal-session-row','aria-current':focused === row.id ? 'page' : undefined,onClick:()=>open(row,t),children:content})
  const menu = jsxs(ContextMenu,{children:[jsx(ContextMenuTrigger,{asChild:true,children:button}),jsxs(ContextMenuContent,{children:[
    jsxs(ContextMenuItem,{onSelect:()=>open(row,t,'tab'),children:[jsx(Codicon,{name:'browser',size:'0.875rem'}),jsx('span',{children:t('openTab')})]}),
    // shortcut: the SDK drops the owner route for window opens, omit other profiles until it forwards it.
    row.profile && row.profile === gatewayProfile && jsxs(ContextMenuItem,{onSelect:()=>open(row,t,'window'),children:[jsx(Codicon,{name:'link-external',size:'0.875rem'}),jsx('span',{children:t('newWindow')})]}),
    jsx(ContextMenuSeparator,{}),
    jsxs(ContextMenuItem,{onSelect:()=>{setValue(row.title || '');setDialog('rename')},children:[jsx(Codicon,{name:'edit'}),t('rename')]}),
    row.unread != null && jsxs(ContextMenuItem,{onSelect:()=>run(()=>mutate({unread:!row.unread})),children:[jsx(Codicon,{name:row.unread?'mail-read':'mail'}),t(row.unread?'markRead':'markUnread')]}),
    jsx(CopyButton,{appearance:'context-menu-item',errorMessage:t('copyError'),iconClassName:'size-3.5 text-current',label:t('copyId'),onCopyError:e=>host.notifyError(e,t('copyError')),text:row.id}),
    jsx(ContextMenuSeparator,{}),
    jsxs(ContextMenuItem,{onSelect:()=>run(()=>branch(row)),children:[jsx(Codicon,{name:'repo-forked'}),t('branch')]}),
    jsxs(ContextMenuItem,{onSelect:()=>run(async()=>{await exportChat(ctx,row);host.notify({kind:'success',message:t('exported')})}),children:[jsx(Codicon,{name:'cloud-download'}),t('export')]}),
    jsx(ContextMenuSeparator,{}),
    jsxs(ContextMenuItem,{onSelect:()=>run(async()=>{await mutate({archived:true});host.notify({kind:'success',message:t('archived'),durationMs:4000,action:{label:t('undo'),onClick:()=>run(()=>mutate({archived:false}))}})}),children:[jsx(Codicon,{name:'archive'}),t('archive')]}),
    jsxs(ContextMenuItem,{className:'text-destructive focus:text-destructive',onSelect:()=>setDialog('delete'),children:[jsx(Codicon,{name:'trash'}),t('delete')]})
  ]})]})
  return jsxs('div',{children:[jsx('div',{className:'portal-session-item',children:row.id ? menu : jsxs('div',{className:'portal-session-row',children:content})}),jsx(Dialog,{open:!!dialog,onOpenChange:o=>!o && !busy && setDialog(null),children:jsxs(DialogContent,{children:[jsx(DialogHeader,{children:jsx(DialogTitle,{children:t(dialog === 'delete' ? 'deleteTitle':'renameTitle')})}),dialog === 'delete' ? jsx('p',{children:t('deleteDesc',title)}) : jsx(Input,{'aria-label':t('renameTitle'),autoFocus:true,value,onChange:e=>setValue(e.target.value),onKeyDown:e=>{if(e.key==='Enter'){e.preventDefault();submit()}}}),jsxs(DialogFooter,{children:[jsx(Button,{variant:'ghost',disabled:busy,onClick:()=>setDialog(null),children:t('cancel')}),jsx(Button,{variant:dialog === 'delete' ? 'destructive' : 'default',disabled:busy,onClick:submit,children:t(dialog === 'delete' ? 'delete':'save')})]})]})}),ds.length > 0 && jsxs('div',{className:'sub',children:[jsxs('button',{className:'more',type:'button','aria-expanded':expanded,onClick:()=>setExpanded(!expanded),children:[jsx(Codicon,{name:expanded ? 'chevron-down' : 'chevron-right'}),` ${t('delegations',num(t).format(ds.length),ds.length)} · ${summary(ds,t)}`]}),expanded && ds.map((d,i)=>jsx(Entry,{row:d,now,focused,show,ctx,refresh,delegation:true},`${d.kind}-${d.id || d.card}-${i}`))]})]})
}
function ActivityTitle() {
  const t = usePluginI18n(ID)
  return t('activity')
}
const openMenu = e => { const r = e.currentTarget.getBoundingClientRect(); e.currentTarget.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:r.left,clientY:r.bottom})) }
function Pane({ctx}) {
  const t = usePluginI18n(ID)
  const profile = useValue(host.state.profile)
  const [view,setView] = useState(()=>viewValue(ctx.storage.get('view',defaults)))
  const [limits,setLimits] = useState({})
  const focused = useValue(host.state.focusedStoredSessionId)
  const query = useQuery({queryKey:['hermes-activity',view.allProfiles ? 'all' : profile], queryFn:()=>fetchActivity(ctx,view.allProfiles), refetchInterval:5000})
  const missing = query.data?.missing, data = missing ? undefined : query.data, rows = data?.conversations || []
  const groups = viewGroups(rows,view,data?.projects || [],t)
  const at = focused || `draft:${profile}`, row = rows.find(r=>r.id === focused)
  const [pick,setPick] = useState(null)
  useEffect(()=>setPick(p=>p?.at === at ? p : null),[at])
  const picked = pick?.at === at ? pick : null
  // Chats outside the list: older than 24 hours, or without a first message.
  const chat = useQuery({queryKey:['hermes-activity-chat',profile,focused], queryFn:()=>host.request('session.info',{session_id:focused,profile}), enabled:!!focused && !row && !picked && !query.isLoading, retry:3})
  const target = picked || {profile, project:(row ? row.project : focused && chat.data?.project?.id) || ''}
  const known = useQuery({queryKey:['hermes-activity-projects',target.profile], queryFn:()=>host.request('projects.list',{profile:target.profile}), refetchInterval:60000})
  const agents = useQuery({queryKey:['hermes-activity-profiles'], queryFn:()=>host.profiles.list(), refetchInterval:60000})
  const available = (known.data?.projects || []).filter(p=>!p.archived)
  const projectName = id => id ? [...available,...(data?.projects || []),chat.data?.project,picked?.named].find(p=>p?.id === id)?.name || id : t('noProject')
  const targetReady = !(focused && !row && !picked && (query.isLoading || chat.isLoading)) && (!target.project || projectName(target.project) !== target.project || !known.isLoading)
  const [creating,setCreating] = useState(null)
  const create = async (to,from) => {
    if (creating) return
    setCreating(from)
    const name = projectName(to.project)
    try {
      const id = await createChat(to,name,t)
      if (id) setPick({...to,at:id,named:{id:to.project,name}})
    } catch (e) { host.notifyError(e,t('createError')) } finally { setCreating(null) }
  }
  const choice = (field,label,options) => jsxs(ContextMenuSub,{children:[jsx(ContextMenuSubTrigger,{children:`${label} · ${options.find(x=>x[0]===target[field])?.[1] || (field === 'project' ? projectName(target.project) : target.profile)}`}),jsx(ContextMenuSubContent,{children:options.map(([id,text])=>jsx(ContextMenuCheckboxItem,{checked:target[field] === id,onSelect:e=>{e.preventDefault();setPick({...target,[field]:id,at,named:{id:target.project,name:projectName(target.project)}})},children:text},id))})]},field)
  const save = next => {setView(next);ctx.storage.set('view',next)}
  const reset = () => save(viewValue({allProfiles:view.allProfiles}))
  const change = (field,value) => save({...view,[field]:value})
  const customized = !view.show.status || !view.show.model || view.grouping !== 'status' || view.sort !== 'updated' || view.status.length || view.project.length || view.profile.length
  const hasFilters = view.status.length || view.project.length || view.profile.length
  const isOpen = id => view.open[id] ?? id !== 'status:done'
  const allClosed = groups.length > 0 && groups.every(g=>!isOpen(g.id))
  const choose = (field,value,multi) => multi ? change(field,view[field].includes(value) ? view[field].filter(x=>x!==value) : [...view[field],value]) : change(field,value)
  const submenu = (label,field,options,multi=false) => jsxs(ContextMenuSub,{children:[jsx(ContextMenuSubTrigger,{children:field === 'grouping' ? `${label} · ${options.find(x=>x[0]===view[field])?.[1]}` : label}),jsx(ContextMenuSubContent,{children:options.map(([id,text])=>jsx(ContextMenuCheckboxItem,{checked:multi ? view[field].includes(id) : view[field]===id,onSelect:e=>{e.preventDefault();choose(field,id,multi)},children:text},id))})]},field)
  const projectOptions = (data?.projects || []).map(p=>[p.id,p.name]).concat([['',t('noProject')]])
  const profiles = [...new Set(rows.map(r=>r.profile))].sort().map(p=>[p,p])
  const menu = jsxs(ContextMenu,{children:[jsx(ContextMenuTrigger,{asChild:true,children:jsx('button',{type:'button',className:'portal-sidebar-search-toggle','aria-label':t('filters'),'data-active':customized ? 'true' : undefined,onClick:openMenu,children:jsx(Codicon,{name:'list-filter'})})}),jsxs(ContextMenuContent,{children:[submenu(t('grouping'),'grouping',[['status',t('status')],['project',t('project')],['profile',t('profile')]]),submenu(t('sort'),'sort',[['updated',t('updated')],['created',t('created')],['tokens','Tokens']]),jsx(ContextMenuSeparator,{}),jsx('div',{className:'px-2 py-1 text-xs text-(--ui-text-tertiary)',children:t('show')}),...[['status','statusLine'],['model','modelLine']].map(([id,label])=>jsx(ContextMenuCheckboxItem,{checked:view.show[id],onSelect:e=>{e.preventDefault();change('show',{...view.show,[id]:!view.show[id]})},children:t(label)},id)),jsx(ContextMenuSeparator,{}),jsx('div',{className:'px-2 py-1 text-xs text-(--ui-text-tertiary)',children:t('filters')}),submenu(t('status'),'status',[['waiting',t('groupWaiting')],['running',t('groupRunning')],['done',t('done')]],true),submenu(t('project'),'project',projectOptions,true),submenu(t('profile'),'profile',profiles,true),jsx(ContextMenuCheckboxItem,{checked:view.allProfiles,onSelect:e=>{e.preventDefault();save({...view,allProfiles:!view.allProfiles,profile:[]})},children:t('allProfiles')}),jsx(ContextMenuSeparator,{}),jsx(ContextMenuItem,{onSelect:()=>change('open',{...view.open,...Object.fromEntries(groups.map(g=>[g.id,allClosed]))}),children:allClosed ? t('expandAll') : t('collapseAll')}),!!customized && jsx(ContextMenuItem,{onSelect:reset,children:t('reset')})]})]})
  const newChat = jsxs('div',{className:'portal-new-session',children:[
    jsxs('button',{type:'button',className:'portal-new-session-main','aria-busy':creating === 'line',onClick:()=>targetReady && create(target,'line'),children:[jsx(Codicon,{name:creating === 'line' ? 'loading' : 'add',spinning:creating === 'line',className:'portal-new-session-icon'}),jsxs('span',{className:'lines',children:[jsx('span',{className:'portal-new-session-label',children:t('newChat')}),targetReady ? jsx('span',{className:'meta',children:`${projectName(target.project)} · ${target.profile}`}) : jsx(Skeleton,{className:'skeleton'})]})]}),
    jsxs(ContextMenu,{children:[jsx(ContextMenuTrigger,{asChild:true,children:jsx('button',{type:'button',className:'portal-new-session-picker','aria-label':t('chooseTarget'),'aria-haspopup':'menu',onClick:openMenu,children:jsx(Codicon,{name:'chevron-down',className:'portal-section-chevron'})})}),jsxs(ContextMenuContent,{children:[choice('project',t('project'),[['',t('noProject')],...available.map(p=>[p.id,p.name])]),choice('profile',t('profile'),(agents.data?.profiles || [{name:target.profile}]).map(p=>[p.name,p.name]))]})]})
  ]})
  const plus = g => {
    const value = g.id.slice(g.id.indexOf(':')+1)
    const to = view.grouping === 'project' ? {project:value,profile:g.rows[0].profile} : {project:target.project,profile:value}
    const label = t('newChatIn',view.grouping === 'project' ? g.label : projectName(to.project),to.profile)
    return jsx(Tip,{label,children:jsx('button',{type:'button',className:'portal-section-action','aria-label':label,'aria-busy':creating === g.id,onClick:()=>(view.grouping === 'project' || targetReady) && create(to,g.id),children:jsx(Codicon,{name:creating === g.id ? 'loading' : 'add',spinning:creating === g.id})})})
  }
  return jsxs('div',{className:'portal-sidebar hermes-activity',children:[jsxs('div',{className:'activity-head',children:[jsx('div',{className:'portal-sidebar-brand',children:jsx('div',{className:'portal-sidebar-wordmark',children:t('activity')})}),menu]}),newChat,jsxs('div',{className:'activity-scroll',children:[
    query.isLoading && !query.data && [0,1,2].map(i=>jsxs('div',{className:'placeholder',children:[jsx(Skeleton,{className:'skeleton'}),jsx(Skeleton,{className:'skeleton'}),jsx(Skeleton,{className:'skeleton'})]},i)),
    (missing || query.isError) && jsxs('div',{className:'message',children:[missing ? t('notLoaded',view.allProfiles ? 'default' : profile || 'default') : data ? t('updateError') : t('readError'),missing && !view.allProfiles ? jsx('button',{type:'button',onClick:()=>save({...view,allProfiles:true,profile:[]}),children:t('allProfiles')}) : jsx('button',{type:'button',onClick:()=>query.refetch(),children:t('retry')})]}),
    data && data.errors.length > 0 && jsx('div',{className:'message',children:t('incomplete',data.errors.join(', '))}),
    data && data.failed.length > 0 && jsx('div',{className:'message',children:t('statusError',data.failed.join(', '))}),
    data && !groups.length && jsxs('div',{className:'message',children:[hasFilters ? t('noFiltered') : t('noRecent'),!!hasFilters && jsx('button',{type:'button',onClick:reset,children:t('reset')})]}),
    groups.map(g=>{const opened=isOpen(g.id), cap=view.grouping === 'status' ? (g.id==='status:done' ? (limits[g.id] || 50) : Infinity) : (limits[g.id] || 5);let done=0;const visible=g.rows.filter(r=>bucket(r)!=='done' || ++done<=cap), remaining=done-Math.min(done,cap);return jsxs('section',{children:[jsxs('div',{className:'portal-section-header',children:[jsxs('button',{type:'button',className:'portal-section-title','aria-expanded':opened,onClick:()=>change('open',{...view.open,[g.id]:!opened}),children:[jsx('span',{className:'portal-section-label',children:g.label}),jsx(Codicon,{name:'chevron-down',className:'portal-section-chevron'}),jsx('span',{className:'portal-section-count',children:`${num(t).format(g.rows.length)}${g.id==='status:done' && data?.truncated ? '+' : ''}`})]}),view.grouping !== 'status' && plus(g)]}),opened && visible.map(r=>jsx(Entry,{row:r,now:data.now,focused,show:view.show,ctx,refresh:query.refetch},key(r))),opened && remaining>0 && jsx('button',{type:'button',className:'more',onClick:()=>setLimits({...limits,[g.id]:cap+(view.grouping==='status'?50:5)}),children:view.grouping==='status' ? t('showNext') : t('showMore',num(t).format(remaining))})]},g.id)})
  ]})]})
}
const css = `
.hermes-activity {display:flex;flex-direction:column;color:var(--ui-text-primary)}
.hermes-activity .activity-head {display:flex;flex:none;justify-content:space-between;gap:var(--portal-sidebar-action-gap, 8px);padding:8px var(--portal-sidebar-head-end, 16px)}
.hermes-activity .portal-new-session {margin:0 var(--portal-sidebar-gutter, 16px) 4px}
.hermes-activity .portal-new-session > button,.hermes-activity .portal-section-action {display:flex;align-items:center;cursor:pointer}
.hermes-activity .portal-new-session-main {padding-block:6px;text-align:start}
.hermes-activity .portal-section-action {justify-content:center;flex:none}
.hermes-activity :is(.portal-new-session > button,.portal-section-action):focus-visible {outline:2px solid var(--ui-accent);outline-offset:-2px}
.hermes-activity .activity-state {display:grid;place-items:center;width:100%;height:100%}
.hermes-activity .portal-session-row:not(:has(.meta)) {align-items:center;min-height:0}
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
export default {id:ID,name:'Activity',register(ctx) {
  ctx.i18n.register(bundles)
  const style = document.createElement('style'); style.textContent=css; document.head.appendChild(style)
  ctx.onDispose(()=>style.remove())
  ctx.register({id:'pane-bottom',area:'panes',title:ctx.i18n.t('activity'),data:{tabTitle:()=>jsx(ActivityTitle,{}),placement:'left',collapsible:true,headerVeto:true,dock:{pane:'sessions',pos:'bottom'},height:'40vh'},render:()=>jsx(Pane,{ctx})})
}}
