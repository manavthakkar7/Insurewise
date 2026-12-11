import { useNavigate } from 'react-router-dom'
import { Icon } from '../icons/Icon'
import { api } from '../api'
import { relativeTime } from '../format'
import type { AppNotification } from '../types'
import { NavHeader, Spinner, useAsync } from '../ui'
import { EmptyState } from '../components/EmptyState'

export default function Notifications() {
  const nav = useNavigate()
  const { data, loading, setData } = useAsync(() => api<AppNotification[]>('/api/notifications'), [])
  const open = async (n: AppNotification) => {
    if (!n.read) {
      await api(`/api/notifications/${n.id}/read`, { method: 'POST' })
      setData((data || []).map((x) => (x.id === n.id ? { ...x, read: true } : x)))
    }
    if (n.deepLink) nav(n.deepLink)
  }
  const readAll = async () => {
    await api('/api/notifications/read-all', { method: 'POST' })
    setData((data || []).map((x) => ({ ...x, read: true })))
  }
  const unread = (data || []).filter((n) => !n.read).length
  return (
    <>
      <NavHeader title="Notifications" right={
        unread > 0 ? <button className="link-btn" onClick={readAll}>Read all</button>
          : <button className="circle-btn" aria-label="Notification settings" onClick={() => nav('/profile/notifications')}><Icon name="settings-linear" size={18} /></button>
      } />
      {loading && !data ? <Spinner /> : data?.length === 0 ? (
        <EmptyState
          illustration="notifications"
          title="You’re all caught up"
          action={{ label: 'View renewals', onClick: () => nav('/renewals') }}
        >
          Renewal and reminder alerts will show up here when something needs your attention.
        </EmptyState>
      ) : (
        <div className="list">
          {data?.map((n) => (
            <button key={n.id} className="row" onClick={() => open(n)} style={!n.read ? { background: '#F5F9FF' } : undefined}>
              <span className="initials" style={{ background: n.type === 'RENEWAL' ? '#FFF1F2' : n.type === 'REMINDER' ? '#E8F2FF' : '#F2F2F4', color: n.type === 'RENEWAL' ? '#DF1E43' : '#007AFF' }}>
                {n.type === 'RENEWAL' ? <Icon name="calendar-mark-linear" size={18} /> : n.type === 'REMINDER' ? <Icon name="bell-linear" size={18} /> : <Icon name="info-circle-linear" size={18} />}
              </span>
              <span className="grow">
                <div className="title" style={{ fontWeight: n.read ? 500 : 600 }}>{n.title}</div>
                <div className="meta" style={{ display: 'block', whiteSpace: 'normal', lineHeight: '18px' }}>{n.body}</div>
                <div className="meta" style={{ fontSize: 12 }}>{relativeTime(n.createdAt)}</div>
              </span>
              {!n.read && <span style={{ width: 8, height: 8, borderRadius: 9, background: '#007AFF', flex: 'none' }} />}
            </button>
          ))}
        </div>
      )}
    </>
  )
}
