import { useRef, useState } from 'react'
import { api } from '../api'

export function normalizeSpelling(value) {
  return value.normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'").replace(/[‐‑–]/g, '-').trim().replace(/\s+/g, ' ')
}

export default function SpellingPractice({ words, sessionId, onExit }) {
  const [index, setIndex] = useState(0)
  const [input, setInput] = useState('')
  const [outcome, setOutcome] = useState(null)
  const [correct, setCorrect] = useState(0)
  const [forgot, setForgot] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef(false)
  const word = words[index]
  const heading = '看中文拼英文'

  async function markForgot() {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      await api.scheduleSpellingLapse(word.english, sessionId)
      setForgot(value => value + 1)
      setOutcome('scheduled')
    } catch {
      setError('暂时无法保存复习计划，请重试。')
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  if (!word) {
    return <section className="page">
      <h1 className="text-xl font-bold mb-3">拼词练习完成</h1>
      <p className="mb-4" style={{ color: 'var(--text-secondary)' }}>独立拼对 {correct}/{words.length} · {forgot} 词已纳入复习安排</p>
      <button className="ios-button ios-button-primary" onClick={onExit}>返回学习结果</button>
    </section>
  }

  return <section className="page">
    <div className="flex items-center justify-between gap-3 mb-4">
      <h1 className="text-xl font-bold">{heading} <span className="text-sm font-normal">{index + 1}/{words.length}</span></h1>
      <button className="ios-button ios-button-secondary" disabled={busy} onClick={onExit}>结束练习</button>
    </div>
    <div className="card">
      <p className="text-lg font-semibold break-words mb-3">{word.chinese}</p>
      {!outcome && <form className="flex flex-wrap gap-2" onSubmit={event => {
        event.preventDefault()
        if (!input.trim()) return
        const matches = normalizeSpelling(input) === normalizeSpelling(word.english)
        if (matches) setCorrect(value => value + 1)
        setOutcome(matches ? 'correct' : 'mismatch')
      }}>
        <input key={word.id} aria-label="英文拼写" className="ios-input min-w-0 flex-1" autoFocus autoComplete="off"
          spellCheck={false} placeholder="输入英文" value={input} onChange={event => setInput(event.target.value)} />
        <button type="submit" className="ios-button ios-button-primary" disabled={!input.trim()}>检查</button>
        <button type="button" className="ios-button ios-button-secondary" onClick={() => setOutcome('mismatch')}>查看答案</button>
      </form>}
      {outcome && <div className="space-y-3">
        <p className="text-sm" role="status">
          {outcome === 'correct' ? '拼对了' : outcome === 'scheduled' ? '已安排复习' : '参考答案'}：
          <strong lang="en" className="break-all">{word.english}</strong>
        </p>
        {error && <p role="alert" className="text-sm" style={{ color: 'var(--danger)' }}>{error}</p>}
        <div className="flex flex-wrap gap-2">
          {outcome === 'mismatch' && <button className="ios-button ios-button-secondary" disabled={busy}
            onClick={markForgot}>{busy ? '保存中…' : '确实忘了，加入复习'}</button>}
          <button className="ios-button ios-button-primary" disabled={busy} onClick={() => {
            setInput('')
            setError('')
            setOutcome(null)
            setIndex(value => value + 1)
          }}>{outcome === 'mismatch' ? '拼写失误或答案有歧义，跳过' : index + 1 === words.length ? '查看结果' : '下一个词'}</button>
        </div>
      </div>}
    </div>
  </section>
}
