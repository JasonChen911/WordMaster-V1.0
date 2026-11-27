import { useId, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'

export default function Drawer({ title, summary, icon: Icon, open: controlledOpen, onToggle, disabled, plain, children }) {
  const [expanded, setExpanded] = useState(false)
  const open = controlledOpen ?? expanded
  const id = useId()
  const trigger = useRef(null)

  function toggle(event) {
    if (onToggle) onToggle(event)
    else setExpanded(current => !current)
  }

  return (
    <div className={plain ? 'wm-drawer wm-drawer-plain' : 'wm-drawer'} onKeyDown={event => {
      if (event.key !== 'Escape' || !open || disabled) return
      event.stopPropagation()
      toggle(event)
      trigger.current?.focus()
    }}>
      <button ref={trigger} type="button" className="wm-drawer-trigger" id={`${id}-trigger`} disabled={disabled}
        aria-expanded={open} aria-controls={id} onClick={toggle}>
        {Icon && <Icon size={16} aria-hidden="true" />}
        <span className="wm-drawer-title">{title}</span>
        {summary && <span className="wm-drawer-summary">{summary}</span>}
        <ChevronDown size={16} className="wm-drawer-chevron" aria-hidden="true" />
      </button>
      <div id={id} hidden={!open} className="wm-drawer-panel" aria-labelledby={`${id}-trigger`}>
        {open && (typeof children === 'function' ? children(() => {
          setExpanded(false)
          trigger.current?.focus()
        }) : children)}
      </div>
    </div>
  )
}

export function ChoiceDrawer({ label, value, options, onChange, renderOption, plain }) {
  return (
    <Drawer title={label} summary={options.find(option => option.id === value)?.label} plain={plain}>
      {close => (
        <div className="wm-drawer-options" role="group" aria-label={`${label}预设`}>
          {options.map(option => (
            <button key={option.id} type="button" className="wm-drawer-option" aria-pressed={value === option.id}
              onClick={() => { onChange(option.id); close() }}>
              <span className="wm-drawer-title">
                <span className="wm-drawer-option-label">{option.label}</span>
                {renderOption?.(option)}
              </span>
              {value === option.id && <Check size={16} aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </Drawer>
  )
}
