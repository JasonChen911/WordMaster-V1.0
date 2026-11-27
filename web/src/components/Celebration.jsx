import { useEffect, useRef } from 'react'
import { playChime } from '../useSound'

export function StudyBadge({ animated = false }) {
  return (
    <svg className={animated ? 'wm-study-badge wm-study-badge-animated' : 'wm-study-badge'}
      viewBox="0 0 112 96" width="112" height="96" fill="none" aria-hidden="true">
      <rect x="7" y="8" width="98" height="80" rx="20" fill="var(--accent-subtle)" />
      <path d="M23 27h8m-4-4v8m62 22h7m-3.5-3.5v7" stroke="var(--accent)" strokeWidth="1.5" strokeLinecap="round" opacity=".6" />
      <path d="M56 72c-9-6-18-8-29-7V34c11-1 21 1 29 7 8-6 18-8 29-7v31c-11-1-20 1-29 7Z"
        fill="var(--surface)" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" />
      <g className="wm-study-page">
        <path d="M56 68c9-6 19-8 26-7V30c-9-1-17 1-26 8v30Z" fill="var(--surface)" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" />
        <path d="M64 45c4-2 8-3 12-3m-12 10c4-2 8-3 12-3" stroke="var(--accent)" opacity=".45" strokeWidth="1.5" strokeLinecap="round" />
      </g>
      <path d="M56 68c-9-6-19-8-26-7V30c9-1 17 1 26 8v30Z" fill="var(--surface)" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" />
      <path d="M37 43c4 0 8 1 12 3m-12 4c4 0 8 1 12 3" stroke="var(--accent)" opacity=".45" strokeWidth="1.5" strokeLinecap="round" />
      <g className="wm-study-seal">
        <circle cx="80" cy="69" r="15" fill="var(--accent)" stroke="var(--surface)" strokeWidth="3" />
        <path d="m74 69 4 4 7-8" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  )
}

export default function Celebration({ wordsCount = 0, masteredToday = 0, streakDays = 0, onDismiss }) {
  const dialog = useRef(null)
  useEffect(() => {
    const panel = dialog.current
    panel.showModal()
    const sound = setTimeout(playChime, 180)
    return () => { clearTimeout(sound); panel.close() }
  }, [])

  return (
    <dialog ref={dialog} className="wm-study-reward" aria-labelledby="wm-reward-title"
      onCancel={event => { event.preventDefault(); onDismiss() }}
      onClick={event => { if (event.target === event.currentTarget) onDismiss() }}>
      <div className="wm-study-reward-content">
        <StudyBadge animated />
        <h2 id="wm-reward-title" className="text-2xl font-bold">学习完成</h2>
        <dl className="wm-study-reward-stats">
          <Stat label="本轮单词" value={wordsCount} unit="词" />
          <Stat label="今日掌握" value={masteredToday} unit="词" />
          <Stat label="连续学习" value={streakDays} unit="天" />
        </dl>
        <button autoFocus onClick={onDismiss} className="ios-button ios-button-primary w-full justify-center">继续学习</button>
      </div>
    </dialog>
  )
}

function Stat({ label, value, unit }) {
  return (
    <div>
      <dt className="text-xs" style={{ color: 'var(--text-secondary)' }}>{label}</dt>
      <dd className="text-xl font-bold tabular-nums">{value}<span className="text-xs font-normal"> {unit}</span></dd>
    </div>
  )
}
