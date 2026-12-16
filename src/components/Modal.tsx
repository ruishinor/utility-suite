import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { useRef, type ReactNode } from 'react'
export function Modal({
  title,
  close,
  children,
  wide = false,
  description,
}: {
  title: string
  close?: () => void
  children: ReactNode
  wide?: boolean
  description?: string
}) {
  const returnFocus = useRef<HTMLElement | null>(document.activeElement instanceof HTMLElement ? document.activeElement : null)
  return (
    <Dialog.Root open onOpenChange={(v) => !v && close?.()}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          className={'modal' + (wide ? ' wide' : '')}
          {...(!description ? { 'aria-describedby': undefined } : {})}
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            ;(e.currentTarget as HTMLElement).focus()
          }}
          onKeyDown={(e) => {
            // Keep the non-editing slash shortcut from opening browser quick-find
            // while a modal owns focus. Modified browser shortcuts and editable
            // text are unaffected.
            const target = e.target instanceof HTMLElement ? e.target : null
            if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey &&
                !target?.closest('input,textarea,select,[contenteditable=true]'))
              e.preventDefault()
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault()
            // A progress dialog may be replaced by a result or error dialog.
            // Never move focus behind a newly opened modal.
            if (document.querySelector('[role=dialog]')) return
            const target = returnFocus.current
            if (target?.isConnected && target !== document.body && !target.matches(':disabled') && target.getClientRects().length)
              target.focus({ preventScroll: true })
            else document.getElementById('main')?.focus({ preventScroll: true })
          }}
        >
          <div className="line">
            <Dialog.Title>{title}</Dialog.Title>
            {close && (
              <Dialog.Close aria-label="Close dialog" className="icon">
                <X size={20} />
              </Dialog.Close>
            )}
          </div>
          {description && <Dialog.Description className="pre">{description}</Dialog.Description>}
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
