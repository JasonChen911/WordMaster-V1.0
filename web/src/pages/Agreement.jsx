import { useNavigate } from 'react-router-dom'
import { ArrowLeft, FileText } from 'lucide-react'
import agreement from '../../../license_agreement.txt?raw'

const [header, ...sections] = agreement.trim().split(/\r?\n\s*\r?\n/)
const [title, ...metadata] = header.split(/\r?\n/)

export default function Agreement() {
  const navigate = useNavigate()

  return (
    <div className="page">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate('/settings')} className="ios-icon-button" aria-label="返回设置">
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>软件使用协议</h1>
      </div>
      <article className="rounded-2xl p-4 sm:p-6" style={{
        backgroundColor: 'var(--surface-secondary)', border: '1px solid var(--border)',
        color: 'var(--text-secondary)', userSelect: 'text', overflowWrap: 'anywhere',
      }}>
        <div className="flex items-center gap-2.5 mb-3">
          <FileText size={18} aria-hidden="true" style={{ color: 'var(--accent)' }} />
          <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>{title}</h2>
        </div>
        <div className="space-y-1 text-xs mb-5">
          {metadata.map(line => <p key={line}>{line}</p>)}
        </div>
        <div className="text-sm leading-7 space-y-3">
          {sections.map(block => {
            const [first, ...lines] = block.split(/\r?\n/)
            return first.startsWith('## ') ? (
              <div key={first} className="pt-3">
                <h3 className="font-semibold" style={{ color: 'var(--text-primary)' }}>{first.slice(3)}</h3>
                {lines.length > 0 && <p>{lines.join(' ')}</p>}
              </div>
            ) : <p key={block}>{block}</p>
          })}
        </div>
      </article>
    </div>
  )
}
