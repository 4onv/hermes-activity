import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const source = await readFile(new URL('../desktop/plugin.js', import.meta.url), 'utf8')
const stub = x => `data:text/javascript,${encodeURIComponent(x)}`
const code = source.replace("'@hermes/plugin-sdk'", `'${stub('export const host={}, useQuery=()=>{}, StatusDot=()=>{}, RowButton=()=>{}, DisclosureCaret=()=>{}, Skeleton=()=>{}')}'`).replace("'react'", `'${stub('export const useState=()=>{}, useEffect=()=>{}, useRef=()=>{}')}'`).replace("'react/jsx-runtime'", `'${stub('export const jsx=()=>{}, jsxs=()=>{}')}'`)
const { activityHelpers: h } = await import(stub(code))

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
