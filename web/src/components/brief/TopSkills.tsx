import { Section } from '../../ui'

export function TopSkills({ skills }: { skills: string[] }) {
  return (
    <Section title="Skills and credentials to lead the job ad with">
      {skills.length ? (
        <ol className="flex flex-wrap gap-x-6 gap-y-2 text-base">
          {skills.map((s, i) => (
            <li key={s} className="flex items-baseline gap-2">
              <span className="text-sm text-faint tabular">{i + 1}</span>
              <span className="font-medium text-ink">{s}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted">Not enough skill data in these postings.</p>
      )}
    </Section>
  )
}
