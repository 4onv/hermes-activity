import { host, useQuery, StatusDot, RowButton, DisclosureCaret, Skeleton } from '@hermes/plugin-sdk'
import { useState, useEffect, useRef } from 'react'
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
export const activityHelpers = { state, group, model, usage }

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
  const data = await ctx.rest('/activity')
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
function Entry({row, now, delegation=false}) {
  const [expanded, setExpanded] = useState(false)
  const isCard = delegation && row.kind === 'card'
  const text = delegation ? (isCard ? cardLabels[row.state] : labels[row.state]) : labels[row.state]
  const title = row.title || 'Discussion sans titre'
  const second = `${delegation && !isCard ? 'sous-agent' : row.profile || 'default'} · ${text || row.state} · ${age(row.updated_at,now)}`
  const content = jsxs('span',{className:'row-inner',children:[jsx(StatusDot,{tone:tone(row.state)}),jsxs('span',{className:'lines',children:[jsx('span',{className:'title',title,children:title}),jsx('span',{className:'meta',children:second}),(!delegation || row.model) && jsx('span',{className:'meta',children:`${model(row.model)} · ${usage(row)}`})]})]})
  const ds = row.delegations || []
  const count = `${ds.length} délégation${ds.length === 1 ? '' : 's'}`
  const info = summary(ds)
  return jsxs('div',{children:[row.id ? jsx(RowButton,{className:'row',onClick:()=>open(row),children:content}) : jsx('div',{className:'row',children:content}),ds.length > 0 && jsxs('div',{className:'sub',children:[jsxs('button',{className:'disclosure',type:'button','aria-expanded':expanded,onClick:()=>setExpanded(!expanded),children:[jsx(DisclosureCaret,{open:expanded}),`${count}${info === 'rien en cours' ? '' : ` · ${info}`}`]}),expanded && ds.map((d,i)=>jsx(Entry,{row:d,now,delegation:true},`${d.kind}-${d.id || d.card}-${i}`))]})]})
}
function Pane({ctx}) {
  const [openPane,setOpen] = useState(()=>ctx.storage.get('open-bottom',true))
  const [done,setDone] = useState(false)
  const [limit,setLimit] = useState(50)
  const content = useRef(null)
  const query = useQuery({queryKey:['hermes-activity'], queryFn:()=>fetchActivity(ctx), refetchInterval:5000})
  const data = query.data
  useEffect(()=>{
    const el = content.current
    if (!el) return
    const measure = () => {
      const height = el.scrollHeight
      document.documentElement.style.setProperty('--hermes-activity-max', `${height}px`)
      document.documentElement.style.setProperty('--hermes-activity-height', `min(${height}px, 45vh)`)
    }
    const observer = new ResizeObserver(measure); observer.observe(el); measure()
    return ()=>observer.disconnect()
  },[openPane,data,done,limit,query.isError,query.isLoading])
  const groups = group(data?.conversations || [])
  const draw = rows => rows.map(r=>jsx(Entry,{row:r,now:data.now},key(r)))
  const error404 = query.error?.status === 404 || query.error?.statusCode === 404 || /\b404\b/.test(query.error?.message || '')
  return jsx('div',{className:'hermes-activity',children:jsxs('div',{ref:content,className:'content',children:[
    jsxs('button',{type:'button',className:'header','aria-expanded':openPane,onClick:()=>{ctx.storage.set('open-bottom',!openPane);setOpen(!openPane)},children:[jsx(DisclosureCaret,{open:openPane}),jsx('strong',{children:'Activité'}),jsx('span',{className:'meta',children:data && summary([...groups.waiting,...groups.running])})]}),
    openPane && jsxs('div',{className:'body',children:[
      query.isLoading && !data && [0,1,2].map(i=>jsxs('div',{className:'placeholder',children:[jsx(Skeleton,{className:'skeleton title'}),jsx(Skeleton,{className:'skeleton meta'}),jsx(Skeleton,{className:'skeleton meta'})]},i)),
      query.isError && jsxs('div',{className:'message',children:[data ? 'Mise à jour impossible' : error404 ? 'Activité n’est pas encore chargée sur ce serveur Hermes.' : 'Impossible de lire l’activité.', ' ',jsx('button',{type:'button',onClick:()=>query.refetch(),children:'Réessayer'})]}),
      data && data.errors.length > 0 && jsx('div',{className:'message',children:`Lecture incomplète : ${data.errors.join(', ')}`}),
      data && data.failed.length > 0 && jsx('div',{className:'message',children:`Impossible de savoir quelles conversations t’attendent (${data.failed.join(', ')}).`}),
      data && !data.conversations.length && jsx('div',{className:'message',children:'Aucune conversation depuis 24 heures.'}),
      groups.waiting.length > 0 && jsxs('section',{children:[jsx('div',{className:'group',children:'T’attend'}),draw(groups.waiting)]}),
      groups.running.length > 0 && jsxs('section',{children:[jsx('div',{className:'group',children:'Au travail'}),draw(groups.running)]}),
      groups.done.length > 0 && jsxs('section',{children:[jsxs('button',{type:'button',className:'disclosure','aria-expanded':done,onClick:()=>setDone(!done),children:[jsx(DisclosureCaret,{open:done}),`Terminé récemment · ${groups.done.length}${data.truncated ? '+' : ''}`]}),done && draw(groups.done.slice(0,limit)),done && groups.done.length > limit && jsx('button',{type:'button',className:'disclosure',onClick:()=>setLimit(limit+50),children:'Afficher les suivantes'})]})
    ]})
  ]})})
}
const css = `
.hermes-activity {height:100%; min-width:0; overflow:auto; color:var(--ui-text-primary, var(--midground)); background:var(--artwork-panel-noise, none), linear-gradient(var(--portal-sidebar-panel-background, var(--background-base)), var(--portal-sidebar-panel-background, var(--background-base)))}
.hermes-activity .content {min-width:0; padding:4px 16px}
.hermes-activity button {color:inherit; font:inherit; background:none; border:0; cursor:pointer; text-align:left}
.hermes-activity .message button {color:var(--ui-text-primary); text-decoration:underline}
.hermes-activity button:focus-visible {outline:2px solid var(--ui-accent); outline-offset:-2px}
.hermes-activity .header,.hermes-activity .disclosure {display:flex; align-items:center; gap:5px; width:100%; min-width:0; min-height:32px; padding:4px}
.hermes-activity .header .meta {overflow:hidden; text-overflow:ellipsis; white-space:nowrap; margin-left:auto}
.hermes-activity .group,.hermes-activity .disclosure,.hermes-activity .message {color:var(--ui-text-secondary); font-size:var(--portal-sidebar-label-size); padding:6px 4px}
.hermes-activity section {margin-top:8px}
.hermes-activity .row {display:block; width:calc(100% + 16px); min-width:0; min-height:44px; margin:0 -8px; padding:5px 12px; border-radius:6px}
.hermes-activity button.row:hover,.hermes-activity button.disclosure:hover,.hermes-activity button.header:hover {background:var(--ui-row-hover-background)}
.hermes-activity .row-inner {display:flex; align-items:flex-start; gap:7px; min-width:0}
.hermes-activity .row-inner > :first-child {flex:none; margin-top:5px}
.hermes-activity .lines {display:block; flex:1; min-width:0}
.hermes-activity .title,.hermes-activity .meta {display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap}
.hermes-activity .meta {color:var(--ui-text-tertiary); font-size:var(--portal-type-meta-size)}
.hermes-activity .sub {margin-left:18px; padding-left:5px; border-left:1px solid var(--ui-stroke-tertiary)}
.hermes-activity .placeholder {padding:6px; min-height:44px}
.hermes-activity .skeleton {height:10px; margin:4px 0; width:75%}
.hermes-activity .skeleton.meta {width:55%}
@media (pointer:coarse) {.hermes-activity .header,.hermes-activity .disclosure {min-height:44px}}
`
export default {id:'hermes-activity',name:'Activité',register(ctx) {
  const style = document.createElement('style'); style.textContent=css; document.head.appendChild(style)
  ctx.onDispose(()=>{style.remove(); document.documentElement.style.removeProperty('--hermes-activity-max'); document.documentElement.style.removeProperty('--hermes-activity-height')})
  ctx.register({id:'pane-bottom',area:'panes',title:'Activité',data:{placement:'left',collapsible:true,dock:{pane:'sessions',pos:'bottom'},height:'var(--hermes-activity-height, 14rem)',maxHeight:'var(--hermes-activity-max, 60vh)'},render:()=>jsx(Pane,{ctx})})
}}
