// A slow strip of the real Fall 2026 course titles. Purely decorative, so it is hidden from screen readers.
// The list is written out here (not imported from data/fall2026.js) so the landing page stays light.

const TITLES = [
  'Data Structures & Algorithms', 'Software Requirement Engineering', 'Computer Architecture and Logic Design',
  'Artificial Intelligence', 'Software Construction', 'Information Security', 'DevOps', 'Embedded System Design',
  'Formal Methods in Software Engineering', 'Computer Communication & Networks', 'Software Project Management',
  'Probability & Statistics', 'Numerical Analysis', 'Computer Programming', 'Applied Physics', 'MLops',
  'Engineering Management', 'Occupational Health and Safety', 'Introduction to Psychology', 'Pakistan Studies',
]
const HUES = [176, 38, 212, 286, 8, 130, 194, 342, 52, 158] // the same hues as the timetable blocks

export default function Marquee() {
  return (
    <div className="marquee" aria-hidden="true">
      <div className="marquee-track">
        {[0, 1].map((copy) => (
          <ul key={copy} className="marquee-set">
            {TITLES.map((title, i) => (
              <li key={title}>
                <span className="marquee-dot" style={{ '--h': HUES[i % HUES.length] }} />
                {title}
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  )
}