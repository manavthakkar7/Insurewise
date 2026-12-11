import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { markBulkSaved } from '../bulkUpload'
import { clearScanHandoff, peekScanHandoff } from '../scanHandoff'
import { Icon } from '../icons/Icon'
import { api } from '../api'
import { dmyyyy, POLICY_TYPES, relationFromText, relationLabel, surname } from '../format'
import type { Agency, Client, ClientFamily, Policy, PolicyType, ScanResult } from '../types'
import { Check, NavHeader, PolicyIcon, Spinner, toast, useAsync } from '../ui'

type Level = 'high' | 'med' | 'low' | 'none' | 'edited'
const level = (c?: number): Level => (c === undefined ? 'none' : c >= 0.8 ? 'high' : c >= 0.65 ? 'med' : 'low')
const LEVEL_TEXT: Record<Level, string> = { high: 'Looks right', med: 'Please check', low: 'Low confidence', none: 'Not found', edited: 'Edited' }
const METHOD_TEXT: Record<ScanResult['method'], string> = {
  PDF_TEXT: 'Read from PDF text', OCR_PDF: 'OCR on scanned PDF', OCR_IMAGE: 'OCR on photo', PLAIN_TEXT: 'Read from text file',
  GEMINI_PDF_TEXT: 'AI-read from PDF text', GEMINI_PDF_IMAGE: 'AI-read from scanned PDF', GEMINI_IMAGE: 'AI-read from photo',
}

type ClientDraft = { fullName: string; mobile: string; email: string; dob: string; address: string }
type PolicyDraft = { policyType: PolicyType | ''; agencyId: string; productName: string; policyNumber: string; startDate: string; expiryDate: string; premium: string; sumInsured: string; membersCovered: string; vehicleNumber: string }
const CLIENT_KEYS: (keyof ClientDraft)[] = ['fullName', 'mobile', 'email', 'dob', 'address']
const POLICY_KEYS: (keyof PolicyDraft)[] = ['agencyId', 'policyType', 'productName', 'policyNumber', 'sumInsured', 'premium', 'startDate', 'expiryDate', 'membersCovered']
const str = (v: any) => (v === null || v === undefined ? '' : String(v))

export default function Scan() {
  const nav = useNavigate()
  const fileRef = useRef<HTMLInputElement>(null)
  const preferredClientId = useRef<number | undefined>(undefined)
  const preferredPolicyId = useRef<number | undefined>(undefined)
  const returnTo = useRef<string | undefined>(undefined)
  const bulkId = useRef<string | undefined>(undefined)
  const agencies = useAsync(() => api<Agency[]>('/api/agencies'), []).data || []
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<ScanResult | null>(null)
  const [mode, setMode] = useState<'new' | 'update'>('new')
  const [client, setClient] = useState<ClientDraft>({ fullName: '', mobile: '', email: '', dob: '', address: '' })
  const [policy, setPolicy] = useState<PolicyDraft>({ policyType: '', agencyId: '', productName: '', policyNumber: '', startDate: '', expiryDate: '', premium: '', sumInsured: '', membersCovered: '', vehicleNumber: '' })
  const [edited, setEdited] = useState<Set<string>>(new Set())
  const [apply, setApply] = useState<Set<string>>(new Set())
  const [addPolicy, setAddPolicy] = useState(true)
  const [keepDoc, setKeepDoc] = useState(true)
  const [members, setMembers] = useState<Set<number>>(new Set())
  const [existing, setExisting] = useState<{ client: Client; policies: Policy[]; family?: ClientFamily } | null>(null)
  const [saving, setSaving] = useState(false)
  const [showText, setShowText] = useState(false)

  const read = async (f?: File) => {
    if (!f) return
    setFile(f); setBusy(true); setRes(null); setExisting(null)
    try {
      const fd = new FormData()
      fd.append('file', f)
      const ac = new AbortController()
      const timer = window.setTimeout(() => ac.abort(), 60_000)
      let r: ScanResult
      try {
        r = await api<ScanResult>('/api/ocr/extract', { form: fd, signal: ac.signal })
      } catch (err: any) {
        if (err?.name === 'AbortError' || ac.signal.aborted) throw new Error('Reading the policy took too long. Please try again, or enter the details yourself.')
        throw err
      } finally {
        window.clearTimeout(timer)
      }
      await applyExtracted(f, r)
    } catch (e: any) {
      clearScanHandoff()
      toast(e.message, true)
    } finally {
      setBusy(false)
    }
  }

  const applyExtracted = async (f: File, r: ScanResult) => {
      const v = (k: string) => str(r.fields[k]?.value)
      setClient({ fullName: v('fullName'), mobile: v('mobile'), email: v('email'), dob: v('dob'), address: v('address') })
      setPolicy({
        policyType: (v('policyType') as PolicyType) || '', agencyId: v('agencyId'), productName: v('productName'), policyNumber: v('policyNumber'),
        startDate: v('startDate'), expiryDate: v('expiryDate'), premium: v('premium'), sumInsured: v('sumInsured'), membersCovered: v('membersCovered'), vehicleNumber: v('vehicleNumber'),
      })
      setEdited(new Set())
      const insured = v('fullName').toLowerCase()
      setMembers(new Set(r.members.map((m, i) => (m.name.toLowerCase() !== insured ? i : -1)).filter((i) => i >= 0)))
      const forClientId = preferredClientId.current
      const forPolicyId = preferredPolicyId.current
      if (forClientId) {
        const ex = await api<{ client: Client; policies: Policy[]; family?: ClientFamily }>(`/api/clients/${forClientId}`)
        setExisting(ex)
        setMode('update')
        const pinned = forPolicyId ? ex.policies.find((p) => p.id === forPolicyId) : undefined
        if (r.match?.clientId === forClientId && !forPolicyId) {
          setApply(new Set((r.match.diff || []).filter((d) => d.confidence >= 0.65).map((d) => `${d.target}.${d.field}`)))
          setAddPolicy(!r.match.policyId)
          setRes(r)
        } else {
          const pinPolicyId = pinned?.id ?? (r.match?.clientId === forClientId ? r.match.policyId : null)
          const pinName = pinned ? (pinned.productName || pinned.policyType) : (r.match?.clientId === forClientId ? r.match.policyName : null)
          setApply(new Set((r.match?.diff || []).filter((d) => d.confidence >= 0.65 && (!forPolicyId || d.target !== 'POLICY' || true)).map((d) => `${d.target}.${d.field}`)))
          if (pinned) {
            // fill in every extracted policy field so the new term can be saved
            setApply(new Set([...(r.match?.diff || []).filter((d) => d.confidence >= 0.65).map((d) => `${d.target}.${d.field}`), ...POLICY_KEYS.map((k) => `POLICY.${k}`)]))
          }
          setAddPolicy(!pinPolicyId)
          setRes({
            ...r,
            match: {
              clientId: forClientId,
              clientName: ex.client.fullName,
              matchedBy: pinned ? 'selected' : (r.match?.clientId === forClientId ? r.match.matchedBy : 'selected'),
              confidence: 1,
              policyId: pinPolicyId ?? null,
              policyName: pinName ?? null,
              diff: r.match?.clientId === forClientId ? (r.match.diff || []) : [],
            },
          })
        }
      } else {
        setApply(new Set((r.match?.diff || []).filter((d) => d.confidence >= 0.65).map((d) => `${d.target}.${d.field}`)))
        setMode(r.match ? 'update' : 'new')
        setAddPolicy(!r.match?.policyId)
        setRes(r)
        if (r.match) api(`/api/clients/${r.match.clientId}`).then(setExisting).catch(() => {})
      }
      clearScanHandoff()
  }

  const readRef = useRef(read)
  readRef.current = read
  const applyRef = useRef(applyExtracted)
  applyRef.current = applyExtracted
  useEffect(() => {
    const handoff = peekScanHandoff()
    if (!handoff?.file) return
    preferredClientId.current = handoff.clientId
    preferredPolicyId.current = handoff.policyId
    returnTo.current = handoff.returnTo
    bulkId.current = handoff.bulkId
    if (handoff.result) {
      const f = handoff.file
      const r = handoff.result
      setFile(f)
      setBusy(true)
      setRes(null)
      setExisting(null)
      applyRef.current(f, r).catch((e: any) => {
        clearScanHandoff()
        toast(e.message, true)
      }).finally(() => setBusy(false))
    } else {
      void readRef.current(handoff.file)
    }
  }, [])

  // drop members already in the matched client's family
  useEffect(() => {
    if (!existing?.family || !res) return
    const names = new Set(existing.family.members.map((m) => m.fullName.toLowerCase()))
    setMembers((cur) => new Set([...cur].filter((i) => !names.has(res.members[i].name.toLowerCase()))))
  }, [existing, res])

  const conf = (k: string): Level => (edited.has(k) ? 'edited' : level(res?.fields[k]?.confidence))
  const setC = (k: keyof ClientDraft, val: string) => { setClient({ ...client, [k]: val }); setEdited(new Set(edited).add(k)) }
  const setP = (k: keyof PolicyDraft, val: string) => { setPolicy({ ...policy, [k]: val }); setEdited(new Set(edited).add(k)) }
  const toggle = (set: Set<any>, v: any, fn: (s: Set<any>) => void) => { const n = new Set(set); n.has(v) ? n.delete(v) : n.add(v); fn(n) }

  const policyBody = (base?: Policy) => ({
    policyType: policy.policyType || base?.policyType, agencyId: Number(policy.agencyId || base?.agency.id),
    productName: policy.productName || base?.productName || null, policyNumber: policy.policyNumber || base?.policyNumber || null,
    startDate: policy.startDate || base?.startDate || null, expiryDate: policy.expiryDate || base?.expiryDate || null,
    premium: policy.premium ? Number(policy.premium) : base?.premium ?? null, sumInsured: policy.sumInsured ? Number(policy.sumInsured) : base?.sumInsured ?? null,
    membersCovered: policy.membersCovered || base?.membersCovered || null,
  })
  const policyOk = !!(policy.policyType && policy.agencyId && policy.expiryDate)
  const extractedValue = (target: string, field: string) => (target === 'CLIENT' ? (client as any)[field] : (policy as any)[field])

  const selectedMembers = res ? res.members.filter((_, i) => members.has(i)) : []
  const changeCount = mode === 'update' ? [...apply].length + (res?.match?.policyId ? 0 : addPolicy ? 1 : 0) + selectedMembers.length : 0

  const addMembers = async (clientId: number, clientName: string, familyId?: number | null) => {
    if (!selectedMembers.length) return
    let fid = familyId
    if (!fid) fid = (await api<{ id: number }>('/api/families', { body: { name: `${surname(clientName)} family`, headClientId: clientId } })).id
    for (const m of selectedMembers) {
      await api(`/api/families/${fid}/members`, { body: { newClient: { fullName: m.name, dob: m.dob }, relation: relationFromText(m.relation) === 'HEAD' ? 'OTHER' : relationFromText(m.relation) } })
    }
  }
  const upload = async (policyId: number) => {
    if (!file || !keepDoc) return
    const fd = new FormData()
    fd.append('file', file)
    await api(`/api/policies/${policyId}/document`, { form: fd })
  }

  const save = async () => {
    if (!res) return
    setSaving(true)
    try {
      if (mode === 'new') {
        if (!client.fullName.trim()) throw new Error('Name is required')
        if (!policyOk) throw new Error('Insurer, category and expiry date are needed for the policy')
        const r = await api<{ client: Client; policies: Policy[] }>('/api/clients', {
          body: { fullName: client.fullName, mobile: client.mobile || null, email: client.email || null, dob: client.dob || null, address: client.address || null, policies: [policyBody()] },
        })
        if (r.policies[0]) await upload(r.policies[0].id)
        await addMembers(r.client.id, r.client.fullName, null)
        toast('Client added from policy copy')
        if (bulkId.current) markBulkSaved(bulkId.current)
        nav(returnTo.current || `/clients/${r.client.id}`, { replace: true })
      } else {
        const m = res.match!
        const ex = existing || (await api<{ client: Client; policies: Policy[]; family?: ClientFamily }>(`/api/clients/${m.clientId}`))
        const c = ex.client
        const pick = (field: keyof ClientDraft, cur: any) => (apply.has(`CLIENT.${field}`) ? client[field] || null : cur ?? null)
        if (CLIENT_KEYS.some((k) => apply.has(`CLIENT.${k}`))) {
          await api(`/api/clients/${c.id}`, { method: 'PUT', body: {
            fullName: pick('fullName', c.fullName) || c.fullName, mobile: pick('mobile', c.mobile), email: pick('email', c.email), dob: pick('dob', c.dob), address: pick('address', c.address),
          } })
        }
        if (m.policyId) {
          const cur = ex.policies.find((p) => p.id === m.policyId)!
          const policyChanges = POLICY_KEYS.filter((k) => apply.has(`POLICY.${k}`))
          let targetId = cur.id
          // a later expiry on a completed term = this is the renewed copy: create the next-year policy and update that
          if (!cur.awaitingDetails && apply.has('POLICY.expiryDate') && cur.expiryDate && policy.expiryDate > cur.expiryDate) {
            const renewed = await api<{ previous: Policy; next: Policy }>(`/api/policies/${cur.id}/renew`, { body: { newExpiryDate: policy.expiryDate } })
            if (renewed.next?.id) targetId = renewed.next.id
          }
          if (policyChanges.length || cur.awaitingDetails) {
            const body: any = {
              policyType: policy.policyType || cur.policyType, agencyId: Number(policy.agencyId || cur.agency.id), productName: policy.productName || cur.productName, policyNumber: policy.policyNumber || cur.policyNumber,
              startDate: policy.startDate || cur.startDate, expiryDate: policy.expiryDate || cur.expiryDate, premium: policy.premium ? Number(policy.premium) : cur.premium, sumInsured: policy.sumInsured ? Number(policy.sumInsured) : cur.sumInsured, membersCovered: policy.membersCovered || cur.membersCovered || null,
            }
            for (const k of policyChanges) {
              const val = (policy as any)[k]
              body[k] = k === 'agencyId' ? Number(val) : k === 'premium' || k === 'sumInsured' ? (val ? Number(val) : null) : val || null
            }
            await api(`/api/policies/${targetId}`, { method: 'PUT', body })
          }
          await upload(targetId)
        } else if (addPolicy) {
          if (!policyOk) throw new Error('Insurer, category and expiry date are needed to add the policy')
          const p = await api<Policy>(`/api/clients/${c.id}/policies`, { body: policyBody() })
          await upload(p.id)
        }
        await addMembers(c.id, c.fullName, ex.family?.id)
        toast('Client updated from policy copy')
        if (bulkId.current) markBulkSaved(bulkId.current)
        nav(returnTo.current || `/clients/${c.id}`, { replace: true })
      }
    } catch (e: any) {
      toast(e.message, true)
    } finally {
      setSaving(false)
    }
  }

  /* ---------- upload state */
  if (!res) {
    return (
      <>
        <NavHeader title="Scan Policy Copy" onBack={returnTo.current ? () => nav(returnTo.current!) : undefined} />
        <div className="form">
          <button type="button" className="upload-zone tall" onClick={() => fileRef.current?.click()} disabled={busy}>
            {busy ? <Spinner /> : <Icon name="scanner-linear" size={36} style={{ color: "#007AFF" }} />}
            <b>{busy ? `Reading ${file?.name}…` : 'Upload policy PDF or photo'}</b>
            <span>{busy ? 'This can take up to half a minute.' : 'We read the insured’s details, policy number, dates, premium and members. You review everything before it’s saved.'}</span>
          </button>
          <div className="scan-tips">
            <div><Icon name="document-text-linear" size={16} /> Original PDFs from the insurer read best.</div>
            <div><Icon name="gallery-linear" size={16} /> Photos: flat page, good light, whole page in frame.</div>
            <div><Icon name="user-check-rounded-linear" size={16} /> If the client already exists, you’ll see what changed.</div>
          </div>
        </div>
        <input ref={fileRef} type="file" hidden accept=".pdf,.png,.jpg,.jpeg,.webp,.tif,.tiff,.txt" onChange={(e) => { read(e.target.files?.[0]); e.target.value = '' }} />
      </>
    )
  }

  /* ---------- review state */
  const m = res.match
  const matchedPolicy = m?.policyId ? existing?.policies.find((p) => p.id === m.policyId) : null
  const found = Object.keys(res.fields).filter((k) => !['renewalDate', 'insurer'].includes(k)).length
  return (
    <>
      <NavHeader title="Review Details" onBack={returnTo.current ? () => nav(returnTo.current!) : undefined} />
      <div className="form">
        <div className="scan-head">
          <span className={`file-ic${res.method === 'OCR_IMAGE' || res.method === 'GEMINI_IMAGE' ? ' img' : ''}`}>{res.method === 'OCR_IMAGE' || res.method === 'GEMINI_IMAGE' ? <Icon name="gallery-linear" size={20} /> : <Icon name="document-text-linear" size={20} />}</span>
          <span className="grow">
            <b>{file?.name}</b>
            <span className="hint">{METHOD_TEXT[res.method]} • {found} fields • {(res.millis / 1000).toFixed(1)}s</span>
          </span>
          <button className="link-btn" onClick={() => fileRef.current?.click()}><Icon name="restart-linear" size={14} /> Other file</button>
        </div>
        <div className="conf-legend">
          <span><i className="lv high" /> Looks right</span><span><i className="lv med" /> Please check</span><span><i className="lv none" /> Not found</span>
        </div>
        {res.warnings.map((w) => <div key={w} className="notice warn"><Icon name="danger-triangle-linear" size={15} /> {w}</div>)}

        {m && (
          <div className="match-card">
            <div className="mc-top">
              <Icon name="user-check-rounded-linear" size={20} />
              <span className="grow">
                <b>{m.clientName}</b> is already your client
                <span className="hint">Matched by {m.matchedBy} • {Math.round(m.confidence * 100)}%{m.policyName ? ` • policy ${m.policyName}` : ''}</span>
              </span>
            </div>
            <div className="segmented">
              <button className={mode === 'update' ? 'on' : ''} onClick={() => setMode('update')}>Update {m.clientName.split(' ')[0]}</button>
              <button className={mode === 'new' ? 'on' : ''} onClick={() => setMode('new')}>Create new client</button>
            </div>
          </div>
        )}

        {mode === 'update' && m ? (
          <>
            <div className="section-title flush">Changes found {m.diff.length > 0 && <span className="hint">tap to include or skip</span>}</div>
            {m.diff.length === 0 && <div className="notice ok"><Icon name="check-circle-linear" size={15} /> Everything on this copy already matches your records.</div>}
            <div className="diff-list">
              {m.diff.map((d) => {
                const key = `${d.target}.${d.field}`
                const on = apply.has(key)
                const show = (field: string, v: any) => field === 'agencyId' ? agencies.find((a) => String(a.id) === String(v))?.shortName || v
                  : ['dob', 'startDate', 'expiryDate'].includes(field) ? dmyyyy(v) : ['premium', 'sumInsured'].includes(field) && v ? `₹${Number(v).toLocaleString('en-IN')}` : v
                return (
                  <button key={key} className={`diff-row${on ? ' on' : ''} lv-${level(d.confidence)}`} onClick={() => toggle(apply, key, setApply)}>
                    <Check on={on} />
                    <span className="grow">
                      <span className="dl">{d.target === 'POLICY' ? 'Policy • ' : ''}{d.label}<i className={`lv ${level(d.confidence)}`} title={LEVEL_TEXT[level(d.confidence)]} /></span>
                      <span className="dv">
                        <s>{d.current === null || d.current === '' ? 'empty' : show(d.field, d.current)}</s>
                        <Icon name="arrow-right-linear" size={13} />
                        <b>{show(d.field, extractedValue(d.target, d.field) || d.extracted)}</b>
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
            {matchedPolicy && apply.has('POLICY.expiryDate') && matchedPolicy.expiryDate && policy.expiryDate > matchedPolicy.expiryDate && (
              <div className="notice ok"><Icon name="check-circle-linear" size={15} /> New expiry is later, so this will be recorded as a renewal.</div>
            )}
            {!m.policyId && (
              <button className={`diff-row${addPolicy ? ' on' : ''}`} onClick={() => setAddPolicy(!addPolicy)}>
                <Check on={addPolicy} />
                <span className="grow"><span className="dl">Add this policy to {m.clientName.split(' ')[0]}</span><span className="hint">No matching policy on file</span></span>
              </button>
            )}
            {(m.diff.length > 0 || addPolicy) && (
              <details className="edit-values">
                <summary>Edit extracted values</summary>
                <ClientFields client={client} setC={setC} conf={conf} />
                <PolicyFields policy={policy} setP={setP} conf={conf} agencies={agencies} />
              </details>
            )}
          </>
        ) : (
          <>
            <div className="section-title flush">Client</div>
            <ClientFields client={client} setC={setC} conf={conf} />
            <div className="section-title flush">Policy</div>
            <PolicyFields policy={policy} setP={setP} conf={conf} agencies={agencies} />
          </>
        )}

        {res.members.length > 0 && (
          <>
            <div className="section-title flush"><Icon name="users-group-rounded-linear" size={16} /> Members covered</div>
            <div className="diff-list">
              {res.members.map((mem, i) => {
                const isInsured = mem.name.toLowerCase() === client.fullName.toLowerCase()
                const inFamily = existing?.family?.members.some((x) => x.fullName.toLowerCase() === mem.name.toLowerCase())
                const disabled = isInsured || (mode === 'update' && inFamily)
                return (
                  <button key={i} className={`diff-row${members.has(i) && !disabled ? ' on' : ''}`} disabled={disabled} onClick={() => toggle(members, i, setMembers)}>
                    {disabled ? <Icon name="check-circle-linear" size={20} style={{ color: "#38c793" }} /> : <Check on={members.has(i)} />}
                    <span className="grow">
                      <span className="dl">{mem.name}</span>
                      <span className="hint">
                        {mem.relation ? mem.relation[0].toUpperCase() + mem.relation.slice(1) : 'Member'}{mem.dob ? ` • ${dmyyyy(mem.dob)}` : ''}
                        {isInsured ? ' • the client' : disabled ? ' • already in family' : ` • add as ${relationLabel(relationFromText(mem.relation) === 'HEAD' ? 'OTHER' : relationFromText(mem.relation)).toLowerCase()}`}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
            {selectedMembers.length > 0 && (
              <div className="hint">
                {selectedMembers.length} {selectedMembers.length === 1 ? 'person' : 'people'} will be added to {mode === 'update' && existing?.family ? existing.family.name : `a new ${surname(client.fullName || m?.clientName || 'Client')} family`}.
              </div>
            )}
          </>
        )}

        <button className={`diff-row${keepDoc ? ' on' : ''}`} onClick={() => setKeepDoc(!keepDoc)}>
          <Check on={keepDoc} />
          <span className="grow"><span className="dl">Save this file as the policy copy</span></span>
        </button>
        <button className="link-btn" style={{ alignSelf: 'flex-start' }} onClick={() => setShowText(!showText)}>{showText ? 'Hide' : 'Show'} text read from the file</button>
        {showText && <pre className="raw-text">{res.text || '(no text)'}</pre>}
      </div>
      <div className="bottom-cta">
        <button className="btn btn-primary" disabled={saving || (mode === 'update' && changeCount === 0 && !keepDoc)} onClick={save}>
          {saving ? 'Saving…' : mode === 'new' ? 'Create client' : changeCount ? `Apply ${changeCount} change${changeCount === 1 ? '' : 's'}` : 'Save policy copy'}
        </button>
      </div>
      <input ref={fileRef} type="file" hidden accept=".pdf,.png,.jpg,.jpeg,.webp,.tif,.tiff,.txt" onChange={(e) => { read(e.target.files?.[0]); e.target.value = '' }} />
    </>
  )
}

function ConfField({ label, k, conf, children, req }: { label: string; k: string; conf: (k: string) => Level; children: ReactNode; req?: boolean }) {
  const lv = conf(k)
  return (
    <div className={`field conf lv-${lv}`}>
      <label>
        {label}{req && <span className="req">*</span>}
        <span className={`conf-badge ${lv}`}>{LEVEL_TEXT[lv]}</span>
      </label>
      {children}
    </div>
  )
}

function ClientFields({ client, setC, conf }: { client: ClientDraft; setC: (k: keyof ClientDraft, v: string) => void; conf: (k: string) => Level }) {
  return (
    <>
      <ConfField label="Name" k="fullName" conf={conf} req><input className="input" value={client.fullName} onChange={(e) => setC('fullName', e.target.value)} aria-label="Name" /></ConfField>
      <div className="row2">
        <ConfField label="Mobile" k="mobile" conf={conf}><input className="input" inputMode="tel" value={client.mobile} onChange={(e) => setC('mobile', e.target.value.replace(/[^\d+]/g, ''))} aria-label="Mobile" /></ConfField>
        <ConfField label="Date of birth" k="dob" conf={conf}><input className="input" type="date" value={client.dob} onChange={(e) => setC('dob', e.target.value)} aria-label="Date of birth" /></ConfField>
      </div>
      <ConfField label="Email" k="email" conf={conf}><input className="input" type="email" value={client.email} onChange={(e) => setC('email', e.target.value)} aria-label="Email" /></ConfField>
      <ConfField label="Address" k="address" conf={conf}><textarea className="input" rows={2} value={client.address} onChange={(e) => setC('address', e.target.value)} aria-label="Address" /></ConfField>
    </>
  )
}

function PolicyFields({ policy, setP, conf, agencies }: { policy: PolicyDraft; setP: (k: keyof PolicyDraft, v: string) => void; conf: (k: string) => Level; agencies: Agency[] }) {
  return (
    <>
      <ConfField label="Insurer" k="agencyId" conf={conf} req>
        <select className="input" value={policy.agencyId} onChange={(e) => setP('agencyId', e.target.value)} aria-label="Insurer">
          <option value="">Select insurer</option>
          {agencies.map((a) => <option key={a.id} value={a.id}>{a.shortName || a.name}</option>)}
        </select>
      </ConfField>
      <ConfField label="Category" k="policyType" conf={conf} req>
        <div className="pills">
          {POLICY_TYPES.map((t) => (
            <button type="button" key={t.value} className={`pill${policy.policyType === t.value ? ' selected' : ''}`} onClick={() => setP('policyType', t.value)}>
              <PolicyIcon type={t.value} size={16} /> {t.label}
            </button>
          ))}
        </div>
      </ConfField>
      <ConfField label="Policy name" k="productName" conf={conf}><input className="input" value={policy.productName} onChange={(e) => setP('productName', e.target.value)} aria-label="Policy name" /></ConfField>
      <ConfField label="Policy no." k="policyNumber" conf={conf}><input className="input" value={policy.policyNumber} onChange={(e) => setP('policyNumber', e.target.value)} aria-label="Policy number" /></ConfField>
      <div className="row2">
        <ConfField label="Sum insured (₹)" k="sumInsured" conf={conf}><input className="input" inputMode="decimal" value={policy.sumInsured} onChange={(e) => setP('sumInsured', e.target.value.replace(/[^\d.]/g, ''))} aria-label="Sum insured" /></ConfField>
        <ConfField label="Premium (₹)" k="premium" conf={conf}><input className="input" inputMode="decimal" value={policy.premium} onChange={(e) => setP('premium', e.target.value.replace(/[^\d.]/g, ''))} aria-label="Premium" /></ConfField>
      </div>
      <div className="row2">
        <ConfField label="Start date" k="startDate" conf={conf}><input className="input" type="date" value={policy.startDate} onChange={(e) => setP('startDate', e.target.value)} aria-label="Start date" /></ConfField>
        <ConfField label="Expiry date" k="expiryDate" conf={conf} req><input className="input" type="date" value={policy.expiryDate} onChange={(e) => setP('expiryDate', e.target.value)} aria-label="Expiry date" /></ConfField>
      </div>
      {(policy.vehicleNumber || policy.policyType === 'MOTOR' || conf('vehicleNumber') !== 'none') && (
        <ConfField label="Vehicle no." k="vehicleNumber" conf={conf}><input className="input" value={policy.vehicleNumber} onChange={(e) => setP('vehicleNumber', e.target.value)} aria-label="Vehicle number" /></ConfField>
      )}
      {(policy.membersCovered || conf('membersCovered') !== 'none') && (
        <ConfField label="Members covered" k="membersCovered" conf={conf}><textarea className="input" rows={2} value={policy.membersCovered} onChange={(e) => setP('membersCovered', e.target.value)} aria-label="Members covered" /></ConfField>
      )}
    </>
  )
}
