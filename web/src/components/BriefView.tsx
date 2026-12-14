import type { Brief, PostingRef } from '../types'
import { Icon, Panel, Section, TextButton } from '../ui'
import { Finding } from './brief/Finding'
import { download } from './brief/format'
import { KeyStats } from './brief/KeyStats'
import { OutlookBar } from './brief/OutlookBar'
import { RunNotes } from './brief/RunNotes'
import { TopSkills } from './brief/TopSkills'

interface Props {
  brief: Brief
  markdown: string
  postings: Record<string, PostingRef>
}

export function BriefView({ brief, markdown, postings }: Props) {
  const rn = brief.run_notes
  return (
    <Panel
      as="article"
      className="enter"
      title={
        <>
          {brief.role}
          <span className="block text-lg font-normal tracking-normal text-muted">{brief.location}</span>
        </>
      }
      actions={
        <>
          <TextButton className="text-sm" onClick={() => download('brief.md', markdown, 'text/markdown')}>
            <Icon name="download" size={15} /> Markdown
          </TextButton>
          <TextButton
            className="text-sm"
            onClick={() => download('brief.json', JSON.stringify({ ...brief, sources: postings }, null, 2), 'application/json')}
          >
            <Icon name="download" size={15} /> JSON
          </TextButton>
        </>
      }
    >
      <p className="max-w-[68ch] text-lg leading-relaxed text-ink">{brief.summary}</p>
      <OutlookBar outlook={brief.hiring_outlook} />
      <KeyStats brief={brief} />
      <div className="mt-8 space-y-8">
        <TopSkills skills={brief.recommendations.top_skills} />
        <Section title="Findings" aside={`${brief.insights.length} from ${rn.postings_analysed} postings`}>
          <ul>
            {brief.insights.map((ins, i) => (
              <Finding key={i} ins={ins} postings={postings} />
            ))}
          </ul>
        </Section>
        <RunNotes notes={rn} />
      </div>
    </Panel>
  )
}
