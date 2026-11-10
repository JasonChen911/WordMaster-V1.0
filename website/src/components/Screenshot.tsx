import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

type Props = {
  src: string
  alt: string
  width: number
  height: number
  priority?: boolean
}

export default function Screenshot({ src, alt, width, height, priority = false }: Props) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [open])

  return <>
    <button type="button" className="screenshot-open" onClick={() => setOpen(true)} aria-label={`放大查看：${alt}`}>
      <img src={src} alt={alt} width={width} height={height} loading={priority ? 'eager' : 'lazy'} />
    </button>
    {open && typeof document !== 'undefined' && createPortal(
      <div className="screenshot-lightbox" role="dialog" aria-modal="true" aria-label={alt} onClick={() => setOpen(false)}>
        <button type="button" className="screenshot-close" aria-label="关闭大图" onClick={() => setOpen(false)}><X size={22} /></button>
        <img src={src} alt={alt} width={width} height={height} onClick={event => event.stopPropagation()} />
      </div>, document.body)}
  </>
}
