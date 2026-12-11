import { useEffect, useRef, useState } from 'react'
import { Icon } from '../icons/Icon'
import { api, downloadFile } from '../api'
import { dmyyyy } from '../format'
import type { Agency, Resource } from '../types'
import { AgencyLogo, SearchBar, Sheet, Spinner, StickyChrome, TopHeader, toast, useAsync } from '../ui'
import { EmptyState } from '../components/EmptyState'

const TYPES = [
  { v: '', l: 'All' },
  { v: 'FORM', l: 'Forms' },
  { v: 'BROCHURE', l: 'Brochures' },
  { v: 'POLICY_COPY', l: 'Policy Copies' },
  { v: 'OTHER', l: 'Other' },
]

export default function Resources() {
  const [q, setQ] = useState('')
  const [debounced, setDebounced] = useState('')
  const [type, setType] = useState('')
  const [upload, setUpload] = useState(false)
  const [menu, setMenu] = useState<Resource | null>(null)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 250)
    return () => clearTimeout(t)
  }, [q])
  const { data, loading, reload } = useAsync(() => api<Resource[]>(`/api/resources?type=${type}&query=${encodeURIComponent(debounced)}`), [type, debounced])
  const dl = (r: Resource) => downloadFile(`/api/resources/${r.id}/download`, r.fileName).catch((e) => toast(e.message, true))
  const del = async (r: Resource) => {
    if (!confirm(`Delete “${r.title}”?`)) return
    await api(`/api/resources/${r.id}`, { method: 'DELETE' })
    setMenu(null)
    toast('Deleted')
    reload()
  }
  return (
    <>
      <StickyChrome>
      <TopHeader title="Resources" />
      <SearchBar value={q} onChange={setQ} trailing={<button type="button" className="square-btn" aria-label="Filter" onClick={() => setType('')}><Icon name="filter-linear" size={20} /></button>} />
      <div className="chips">
        {TYPES.map((t) => <button key={t.v} className={`chip${type === t.v ? ' selected' : ''}`} onClick={() => setType(t.v)}>{t.l}</button>)}
      </div>
      </StickyChrome>

      <div className="list">
        {loading && !data ? <Spinner /> : data?.length === 0 ? (
          debounced || type ? (
            <EmptyState
              illustration="search"
              title="No resources found"
              action={{ label: 'Clear filters', onClick: () => { setQ(''); setType('') } }}
            >
              We couldn’t find any files that match. Try a different name, or clear the search and filters.
            </EmptyState>
          ) : (
            <EmptyState
              illustration="resources"
              title="No resources yet"
              action={{ label: 'Upload a file', onClick: () => setUpload(true) }}
            >
              Upload forms, brochures and policy copies to keep them handy.
            </EmptyState>
          )
        ) : data?.map((r) => (
          <div key={r.id} className="row" role="button" tabIndex={0} onClick={() => dl(r)}>
            {r.agency ? <AgencyLogo agency={r.agency} /> : <span className="agency-logo" style={{ background: '#E8F2FF', color: '#007AFF' }}><Icon name="document-text-linear" size={18} /></span>}
            <span className="grow">
              <div className="title">{r.title}</div>
              <div className="meta">Uploaded on {dmyyyy(r.uploadedOn)} <span className="dot" /> {r.fileType}</div>
            </span>
            <button className="icon-circle" aria-label="Download" onClick={(e) => { e.stopPropagation(); dl(r) }}><Icon name="download-minimalistic-linear" size={18} /></button>
            <button className="icon-circle" aria-label="More" onClick={(e) => { e.stopPropagation(); setMenu(r) }}><Icon name="menu-dots-linear" size={18} /></button>
          </div>
        ))}
      </div>
      <button className="fab" aria-label="Upload resource" onClick={() => setUpload(true)}><Icon name="add-linear" size={28} /></button>
      {upload && <UploadSheet onClose={() => setUpload(false)} onDone={() => { setUpload(false); reload() }} />}
      {menu && (
        <Sheet title={menu.title} onClose={() => setMenu(null)}>
          <button className="sheet-action" onClick={() => dl(menu)}><Icon name="download-minimalistic-linear" size={20} /> Download</button>
          <button className="sheet-action danger" onClick={() => del(menu)}><Icon name="trash-bin-trash-linear" size={20} /> Delete</button>
        </Sheet>
      )}
    </>
  )
}

function UploadSheet({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const agencies = useAsync(() => api<Agency[]>('/api/agencies'), []).data || []
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('FORM')
  const [agencyId, setAgencyId] = useState('')
  const [busy, setBusy] = useState(false)
  const ref = useRef<HTMLInputElement>(null)
  const save = async () => {
    if (!file) return toast('Choose a file', true)
    setBusy(true)
    const fd = new FormData()
    fd.append('file', file)
    fd.append('title', title)
    fd.append('category', category)
    if (agencyId) fd.append('agencyId', agencyId)
    try {
      await api('/api/resources', { form: fd })
      toast('Uploaded')
      onDone()
    } catch (e: any) {
      toast(e.message, true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Sheet title="Upload Resource" onClose={onClose}>
      <div className="form" style={{ padding: 0 }}>
        <button type="button" className="upload-zone" onClick={() => ref.current?.click()}>
          <Icon name="document-text-linear" size={26} style={{ color: "#007AFF" }} />
          <b>{file ? file.name : 'Choose a file'}</b>
          <span>PDF, image or document up to 25 MB</span>
        </button>
        <input ref={ref} type="file" hidden onChange={(e) => { const f = e.target.files?.[0] || null; setFile(f); if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, '')) }} />
        <div className="field"><label>Title</label><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Portability Form" /></div>
        <div className="field">
          <span className="label">Type</span>
          <div className="pills">
            {TYPES.filter((t) => t.v).map((t) => <button type="button" key={t.v} className={`pill${category === t.v ? ' selected' : ''}`} onClick={() => setCategory(t.v)}>{t.l}</button>)}
          </div>
        </div>
        <div className="field">
          <label>Agency (optional)</label>
          <select className="input" value={agencyId} onChange={(e) => setAgencyId(e.target.value)}>
            <option value="">None</option>
            {agencies.map((a) => <option key={a.id} value={a.id}>{a.shortName || a.name}</option>)}
          </select>
        </div>
        <button className="btn btn-primary" disabled={busy || !file} onClick={save}>{busy ? 'Uploading…' : 'Upload'}</button>
      </div>
    </Sheet>
  )
}
