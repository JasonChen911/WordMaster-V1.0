import { User } from 'lucide-react'
import { avatarOptions } from '../accountProfile'
import artwork from '../assets/account-avatars.webp'

export default function ProfileAvatar({ avatar, email, size = 40 }) {
  const index = avatarOptions.findIndex(option => option.id === avatar)
  const art = index < 0 ? {} : {
    backgroundImage: `url("${artwork}")`,
    backgroundSize: '300% 200%',
    backgroundPosition: `${index % 3 * 50}% ${Math.floor(index / 3) * 100}%`,
  }
  return (
    <span aria-hidden="true" className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold leading-none"
      style={{ width: size, height: size, fontSize: size * .38, backgroundColor: 'var(--surface-tertiary)', color: 'var(--text-primary)', ...art }}>
      {index < 0 && (Array.from(email?.trim() || '')[0]?.toUpperCase() || <User size={size * .46} />)}
    </span>
  )
}
