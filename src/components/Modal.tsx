import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close?: () => void
  children: ReactNode
  wide?: boolean
}) {
  return (
    <Dialog.Root open onOpenChange={(v) => !v && close?.()}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          className={'modal' + (wide ? ' wide' : '')}
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            ;(e.currentTarget as HTMLElement).focus()
          }}
        >
          <div className="line">
            <Dialog.Title>{title}</Dialog.Title>
            {close && (
              <Dialog.Close aria-label="Close" className="icon">
                <X size={20} />
              </Dialog.Close>
            )}
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
