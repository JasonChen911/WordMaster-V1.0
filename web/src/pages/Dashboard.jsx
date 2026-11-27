import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  BookOpen, ArrowRight, Target, AlertTriangle, Flame,
  Layers, ChevronRight, BookMarked,
} from 'lucide-react'
import { api } from '../api'
import Modal from '../components/Modal'
import StartupReady from '../components/StartupReady'
import { nextOpening } from '../dailyEncouragement'
import './Dashboard.css'

const launchOpening = nextOpening(new Date(), {
  getItem: key => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
})

function greeting(date) {
  const h = date.getHours()
  if (h < 12) return '早上好'
  if (h < 18) return '下午好'
  return '晚上好'
}

export default function Dashboard() {
  const navigate = useNavigate()
  const [home, setHome] = useState(null)
  const [error, setError] = useState(null)
  const [showRecallReminder, setShowRecallReminder] = useState(false)
  const [checkingRecall, setCheckingRecall] = useState(false)

  useEffect(() => {
    api.getHome({ timeout: 12000 }).then(setHome).catch(() => setError('暂时无法载入学习进度，请重试。'))
  }, [])

  if (error) {
    return (
      <div className="page flex items-center justify-center min-h-[70vh]">
        <StartupReady />
        <div className="text-center">
          <p className="text-sm mb-5" style={{ color: 'var(--text-secondary)' }}>{error}</p>
          <button onClick={() => window.location.reload()} className="ios-button ios-button-secondary" style={{ borderRadius: 'var(--radius-md)' }}>重试</button>
        </div>
      </div>
    )
  }

  if (!home) {
    return (
      <div className="page flex items-center justify-center min-h-[70vh]">
        <div className="w-10 h-10 rounded-full border-[2.5px] animate-spin"
          style={{ borderColor: 'var(--border)', borderTopColor: 'var(--accent)' }} />
      </div>
    )
  }

  const tasks = home.remaining_tasks ?? home.total_tasks ?? 0
  const etaText = home.display_text ?? ''
  const total = home.total_tasks ?? 0
  const done = Math.max(0, Math.min(total, total - tasks))
  const nextDayDue = home.next_day_due ?? 0
  const reviewDue = home.review_due ?? 0
  const suggestion = !home.active_book ? '先选择一本词书，再开始学习。'
    : nextDayDue > 0 ? `还有 ${nextDayDue} 词待隔天回忆，可以先巩固昨天学的词。`
    : reviewDue > 0 ? `还有 ${reviewDue} 词待复习，建议先复习。`
    : tasks > 0 ? '暂无到期复习，可以开始学新词。' : '目前没有到期复习。'
  const startNew = async () => {
    const reminderKey = `wordmaster-recall-reminder-${new Date().toLocaleDateString('sv-SE')}`
    if (localStorage.getItem(reminderKey)) {
      navigate('/study?mode=new')
      return
    }
    setCheckingRecall(true)
    const latest = await api.getHome().catch(() => null)
    setCheckingRecall(false)
    if (latest) setHome(latest)
    if ((latest?.next_day_due ?? 0) > 0) {
      localStorage.setItem(reminderKey, '1')
      setShowRecallReminder(true)
    } else navigate('/study?mode=new')
  }

  const today = new Date()
  return (
    <div className="page home-dashboard">
      <StartupReady />
      {/* ═══ Header ═══ */}
      <header className="home-heading">
        <p className="text-[13px] font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
          {today.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' })}
        </p>
        <h1 className="text-[26px] font-bold tracking-tight" style={{ color: 'var(--text-primary)', letterSpacing: '-0.03em' }}>
          {greeting(today)}
        </h1>
        <p className="home-encouragement">{launchOpening}</p>
      </header>

      {/* ═══ Main task card ═══ */}
      <section className="home-today" aria-label="今日学习">
        <div className="home-today-heading">
          <span className="text-sm font-semibold" style={{ color: 'var(--text-secondary)' }}>今日学习</span>
          {home.active_book?.book_name && (
            <button type="button" onClick={() => navigate('/dictionary')}
              className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full"
              style={{ backgroundColor: 'var(--surface-tertiary)', color: 'var(--text-secondary)' }}>
              {home.active_book.book_name}
            </button>
          )}
        </div>
        <div className="home-today-body">
          <div>
            <h2 className="home-task-title">
              {tasks > 0 ? `还有 ${tasks} 个待完成任务` : total > 0 ? '今天的任务已完成' : '今天暂无学习任务'}
            </h2>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              {tasks > 0 ? (etaText && `预计 ${etaText}`) : total > 0 ? '今天的学习安排已经完成。' : '可以切换词书，或导入新材料。'}
            </p>
          </div>
          {total > 0 && (
            <div className="home-progress">
              <div className="home-progress-caption">
                <span>今日进度</span><strong className="tabular-nums">{done} / {total}</strong>
              </div>
              <div className="home-progress-scale" role="progressbar" aria-label="今日学习进度"
                aria-valuenow={done} aria-valuemin={0} aria-valuemax={total}>
                {Array.from({ length: 10 }, (_, index) => (
                  <span key={index} className="home-progress-segment" aria-hidden="true">
                    <span style={{ width: `${Math.max(0, Math.min(100, (done / total * 10 - index) * 100))}%` }} />
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="home-actions">
          <button type="button" className="home-study-button" onClick={() => navigate('/study')}>
            {tasks > 0 ? '开始学习' : total > 0 ? '再学一轮' : '打开学习'} <ArrowRight size={16} aria-hidden="true" />
          </button>
          <button type="button" disabled={checkingRecall} onClick={startNew}>直接学新词</button>
          {nextDayDue > 0 && <Link to="/study?mode=next-day">隔天回忆 · {nextDayDue} 词</Link>}
        </div>
      </section>
      <Modal open={showRecallReminder} onClose={() => setShowRecallReminder(false)}
        title="昨天学的词还没复习" message={`昨天新学的词还有 ${nextDayDue} 个已到期。可以先回忆，也可以继续学新词。`}
        confirmLabel="先复习" cancelLabel="" onConfirm={() => navigate('/study?mode=next-day')}>
        <button type="button" className="mt-3 text-sm" style={{ color: 'var(--accent)' }}
          onClick={() => navigate('/study?mode=new')}>直接学新词</button>
      </Modal>

      {/* ═══ Stat tiles ═══ */}
      <div className="home-stats">
        <StatTile icon={BookOpen} label="本词书未学" value={`${(home.new_words ?? 0).toLocaleString('zh-CN')} 词`} />
        <StatTile icon={Target} label="待复习" value={`${reviewDue} 词`} />
        <StatTile icon={AlertTriangle} label="易忘词" value={`${home.high_risk ?? 0} 词`} />
        <StatTile icon={Flame} label="连续学习" value={`${home.streak_days ?? 0} 天`} />
      </div>

      <section className="home-insight" aria-label="学习建议">
        <h2>学习建议</h2>
        <p>{suggestion}</p>
        <Link to="/analytics">查看分析 <ChevronRight size={14} aria-hidden="true" /></Link>
      </section>

      {/* ═══ Quick entries ═══ */}
      <nav className="home-shortcuts" aria-label="快捷入口">
        <h2>快捷入口</h2>
        <div className="home-shortcut-grid">
          <EntryRow icon={BookOpen} title="词书管理" desc="管理词书与词典" to="/dictionary" />
          <EntryRow icon={BookMarked} title="错词本" desc="回顾日常和游戏中的错词" to="/mistakes" />
          <EntryRow icon={Layers} title="AI 材料分析" desc="从文章提词并生成词书" to="/material" />
        </div>
      </nav>

      {/* ═══ Version ═══ */}
      <div className="text-center mt-8 pb-4">
        <span className="text-[11px] font-medium tracking-wider" style={{ color: 'var(--text-tertiary)', letterSpacing: '0.04em' }}>
          WordMaster AI
        </span>
      </div>
    </div>
  )
}

function StatTile({ icon: Icon, label, value }) {
  return (
    <div className="home-stat">
      <span><Icon size={14} aria-hidden="true" />{label}</span>
      <strong className="tabular-nums">{value}</strong>
    </div>
  )
}

function EntryRow({ icon: Icon, title, desc, to }) {
  return (
    <Link to={to} className="home-shortcut">
      <Icon size={20} aria-hidden="true" />
      <span className="home-shortcut-copy">
        <strong>{title}</strong>
        <span>{desc}</span>
      </span>
      <ChevronRight size={16} aria-hidden="true" />
    </Link>
  )
}
