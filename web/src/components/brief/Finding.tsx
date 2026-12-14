import { useState } from 'react'
import type { Insight, PostingRef } from '../../types'
import { ConfidenceTag, Icon, TextButton, TextLink, cx } from '../../ui'

const PAGE = 15

/** One finding with its confidence, posting count and the postings behind it. */
export function Finding({ ins, postings }: { ins: Insight; postings: Record<string, PostingRef> }) {
  const [open, setOpen] = useState(false)
  const [limit, setLimit] = useState(PAGE)
  const refs = ins.evidence_ids.flatMap((id) => (postings[id] ? [[id, postings[id]] as const] : []))
  const listId = `src-${ins.evidence_ids[0] ?? ins.text.slice(0, 12)}`
  return (
    <li className="border-t border-line py-4 first:border-t-0 first:pt-0">
      <p className="max-w-[70ch] text-base leading-relaxed text-ink">{ins.text}</p>
      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1">
        <ConfidenceTag level={ins.confidence} />
        <span className="text-sm text-muted tabular">
          {ins.posting_count} {ins.posting_count === 1 ? 'posting' : 'postings'}
        </span>
        {refs.length > 0 && (
          <TextButton className="text-sm" aria-expanded={open} aria-controls={listId} onClick={() => setOpen(!open)}>
            {open ? 'Hide sources' : 'Show sources'}
            <Icon name="chevron" size={14} className={cx('transition-transform duration-150', open ? '-rotate-90' : 'rotate-90')} />
          </TextButton>
        )}
      </div>
      {open && (
        <div id={listId} className="enter mt-3 rounded-sm bg-subtle px-4 py-3">
          <p className="text-xs text-muted">
            {refs.length < ins.posting_count
              ? `${refs.length} of ${ins.posting_count} postings have a link. `
              : `${refs.length} ${refs.length === 1 ? 'posting' : 'postings'}. `}
            Basis: {ins.basis}
          </p>
          <ul className="mt-2 max-h-96 space-y-1.5 overflow-y-auto pr-2 text-sm" tabIndex={0} aria-label="Source postings">
            {refs.slice(0, limit).map(([id, p]) => (
              <li key={id}>
                <TextLink href={p.url}>{p.title}</TextLink>
                <span className="text-muted">
                  {' '}
                  · {p.company}, {p.location}
                </span>
              </li>
            ))}
          </ul>
          {refs.length > limit && (
            <TextButton className="mt-3 text-sm" onClick={() => setLimit(refs.length)}>
              Show all {refs.length}
            </TextButton>
          )}
        </div>
      )}
    </li>
  )
}
