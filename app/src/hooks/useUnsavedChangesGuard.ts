import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { confirmAction } from '../features/layout/confirmAction'

/** While `isDirty`, prompts before leaving the page or clicking an internal link. */
export function useUnsavedChangesGuard(isDirty: boolean) {
  const navigate = useNavigate()

  useEffect(() => {
    if (!isDirty) return
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null
      const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return
      const href = anchor.getAttribute('href')
      if (!href || href.startsWith('http') || href.startsWith('mailto:') || href.startsWith('blob:')) return
      event.preventDefault()
      event.stopPropagation()
      if (confirmAction('You have unsaved changes. Leave this project anyway?')) navigate(href)
    }
    window.addEventListener('beforeunload', beforeUnload)
    document.addEventListener('click', onClick, true)
    return () => {
      window.removeEventListener('beforeunload', beforeUnload)
      document.removeEventListener('click', onClick, true)
    }
  }, [isDirty, navigate])
}
