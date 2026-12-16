import type { LucideIcon } from 'lucide-react'

/** File format and operation are separate visual cues; the card title remains the accessible name. */
export function ToolIcon({ id, category, icon: Icon }: { id: string; category: 'PDF' | 'Images'; icon: LucideIcon }) {
  const pdf = category === 'PDF' || id === 'image-pdf'
  return (
    <span className={'tool-symbol ' + (pdf ? 'pdf-symbol' : 'image-symbol')} aria-hidden="true">
      <svg className="format-symbol" width="30" height="36" viewBox="0 0 30 36" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
        <path className="format-page" d="M5 2h13l7 7v24H5z" />
        <path className="format-fold" d="M18 2v8h7" />
        <text className="format-label" x="15" y="24" textAnchor="middle" fill="currentColor" stroke="none" fontSize="9" fontWeight="800">{pdf ? 'PDF' : 'IMG'}</text>
      </svg>
      <span className="tool-operation"><Icon size={23} /></span>
    </span>
  )
}
