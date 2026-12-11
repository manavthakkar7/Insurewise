import { Icon, type SolarIconName } from '../icons/Icon'
import { Sheet } from '../ui'

/** Figma node 574:3334 — More bottom sheet for a renewal card. */
const ACTIONS: { key: 'view' | 'reminder' | 'share' | 'delete'; label: string; icon: SolarIconName; tone: 'blue' | 'red' }[] = [
  { key: 'view', label: 'View Details', icon: 'eye-linear', tone: 'blue' },
  { key: 'reminder', label: 'Set Reminder', icon: 'clock-circle-linear', tone: 'blue' },
  { key: 'share', label: 'Share Details', icon: 'forward-linear', tone: 'blue' },
  { key: 'delete', label: 'Delete Record', icon: 'trash-bin-trash-linear', tone: 'red' },
]

export function MoreActionsSheet({
  onClose,
  onView,
  onReminder,
  onShare,
  onDelete,
}: {
  onClose: () => void
  onView: () => void
  onReminder: () => void
  onShare: () => void
  onDelete: () => void
}) {
  const go = { view: onView, reminder: onReminder, share: onShare, delete: onDelete }
  return (
    <Sheet onClose={onClose} className="more-actions-sheet">
      <div className="more-actions-wrap" data-testid="more-actions-sheet">
        <h3 className="more-actions-title" id="more-actions-title">More</h3>
        <div className="more-actions">
          {ACTIONS.map((a) => (
            <button
              key={a.key}
              type="button"
              className={`more-action more-action-${a.tone}`}
              data-testid={`more-action-${a.key}`}
              onClick={() => { onClose(); go[a.key]() }}
            >
              <span className="more-action-ic">
                <Icon name={a.icon} size={28} />
              </span>
              <span className="more-action-label">{a.label}</span>
            </button>
          ))}
        </div>
      </div>
    </Sheet>
  )
}
