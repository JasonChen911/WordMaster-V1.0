import { useEffect } from 'react'

export default function StartupReady() {
  useEffect(() => {
    document.dispatchEvent(new Event('wordmaster-startup-ready'))
  }, [])
  return null
}
