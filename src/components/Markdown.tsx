import { Fragment, type ReactNode } from 'react'
import { Check as CheckIcon } from 'lucide-react'

// 서류 본문용 작은 마크다운 렌더러. HTML 문자열을 만들지 않고 React 요소로 그린다.
// 지원: # ~ ### 제목, - 목록, 1. 목록, - [ ] 할 일, > 인용, ``` 코드, ---, **굵게**, *기울임*, `코드`, [링크](url)

type Item = { text: string; line: number; checked: boolean | null }
type Block =
  | { t: 'h'; level: number; text: string; line: number; count: number }
  | { t: 'p'; text: string; line: number }
  | { t: 'quote'; text: string; line: number }
  | { t: 'code'; text: string; line: number }
  | { t: 'ul'; items: Item[]; line: number }
  | { t: 'ol'; items: Item[]; line: number }
  | { t: 'hr'; line: number }

const HEADING = /^(#{1,3})\s+(.*)$/
const TODO = /^\s*[-*]\s+\[( |x|X)\]\s+(.*)$/
const BULLET = /^\s*[-*]\s+(.*)$/
const NUMBER = /^\s*\d+[.)]\s+(.*)$/
const QUOTE = /^>\s?(.*)$/
const RULE = /^\s*(-{3,}|\*{3,})\s*$/
const FENCE = /^\s*```/

// 마크다운 기호를 뺀 실제 글자. 자기소개서 글자 수는 이 기준으로 센다.
export function plainText(md: string) {
  return md
    .split('\n')
    .filter((l) => !FENCE.test(l) && !RULE.test(l))
    .map((l) =>
      l
        .replace(HEADING, '$2')
        .replace(/^\s*[-*]\s+\[( |x|X)\]\s+/, '')
        .replace(/^\s*[-*]\s+/, '')
        .replace(/^\s*\d+[.)]\s+/, '')
        .replace(/^>\s?/, ''),
    )
    .join('\n')
    .replace(/\[([^\]]+)\]\([^)\s]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
}

function parse(md: string): Block[] {
  const lines = md.split('\n')
  const blocks: Block[] = []
  let i = 0
  while (i < lines.length) {
    const l = lines[i]
    let m: RegExpMatchArray | null
    if (!l.trim()) {
      i++
    } else if (FENCE.test(l)) {
      const start = i++
      const body: string[] = []
      while (i < lines.length && !FENCE.test(lines[i])) body.push(lines[i++])
      i++
      blocks.push({ t: 'code', text: body.join('\n'), line: start })
    } else if ((m = l.match(HEADING))) {
      // 제목 아래 다음 제목까지의 글자 수(공백 포함). 문항별 글자 수 확인용.
      let j = i + 1
      while (j < lines.length && !HEADING.test(lines[j])) j++
      const count = plainText(lines.slice(i + 1, j).join('\n')).trim().length
      blocks.push({ t: 'h', level: m[1].length, text: m[2], line: i, count })
      i++
    } else if (RULE.test(l)) {
      blocks.push({ t: 'hr', line: i++ })
    } else if (BULLET.test(l) || NUMBER.test(l)) {
      const t = NUMBER.test(l) ? 'ol' : 'ul'
      const re = t === 'ol' ? NUMBER : BULLET
      const items: Item[] = []
      const start = i
      while (i < lines.length && re.test(lines[i])) {
        const todo = t === 'ul' ? lines[i].match(TODO) : null
        items.push(todo ? { text: todo[2], line: i, checked: todo[1] !== ' ' } : { text: lines[i].match(re)![1], line: i, checked: null })
        i++
      }
      blocks.push({ t, items, line: start })
    } else if (QUOTE.test(l)) {
      const start = i
      const body: string[] = []
      while (i < lines.length && QUOTE.test(lines[i])) body.push(lines[i++].match(QUOTE)![1])
      blocks.push({ t: 'quote', text: body.join('\n'), line: start })
    } else {
      const start = i
      const body: string[] = []
      while (i < lines.length && lines[i].trim() && !/^(#{1,3}\s|>|\s*```|\s*[-*]\s|\s*\d+[.)]\s)/.test(lines[i]) && !RULE.test(lines[i])) {
        body.push(lines[i++])
      }
      blocks.push({ t: 'p', text: body.join('\n'), line: start })
    }
  }
  return blocks
}

const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\*[^*\s][^*]*\*|https?:\/\/[^\s)]+)/g

function inline(text: string): ReactNode[] {
  return text.split('\n').flatMap((row, r) => [
    r > 0 ? <br key={`br${r}`} /> : null,
    ...row.split(INLINE).map((part, k) => {
      const key = `${r}-${k}`
      if (k % 2 === 0) return <Fragment key={key}>{part}</Fragment>
      if (part.startsWith('**')) return <strong key={key}>{part.slice(2, -2)}</strong>
      if (part.startsWith('`')) return <code key={key}>{part.slice(1, -1)}</code>
      if (part.startsWith('*')) return <em key={key}>{part.slice(1, -1)}</em>
      const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
      const href = link ? link[2] : part
      return (
        <a key={key} href={href} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
          {link ? link[1] : part}
        </a>
      )
    }),
  ])
}

export function Markdown({ text, onEditAt, onToggle }: { text: string; onEditAt: (line: number) => void; onToggle: (line: number) => void }) {
  const at = (line: number) => ({ 'data-line': line, onClick: () => onEditAt(line) })
  return (
    <div className="md">
      {parse(text).map((b) => {
        if (b.t === 'h') {
          const H = `h${b.level}` as 'h1' | 'h2' | 'h3'
          return (
            <H key={b.line} {...at(b.line)}>
              <span className="grow">{inline(b.text)}</span>
              {b.count > 0 && <span className="md-count tabular">{b.count.toLocaleString()}자</span>}
            </H>
          )
        }
        if (b.t === 'p') return <p key={b.line} {...at(b.line)}>{inline(b.text)}</p>
        if (b.t === 'quote') return <blockquote key={b.line} {...at(b.line)}>{inline(b.text)}</blockquote>
        if (b.t === 'code') return <pre key={b.line} {...at(b.line)}>{b.text}</pre>
        if (b.t === 'hr') return <hr key={b.line} {...at(b.line)} />
        const L = b.t
        return (
          <L key={b.line}>
            {b.items.map((it) => (
              <li key={it.line} className={it.checked === null ? undefined : `todo${it.checked ? ' done' : ''}`} {...at(it.line)}>
                {it.checked !== null && (
                  <button
                    className={`check${it.checked ? ' on' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      onToggle(it.line)
                    }}
                  >
                    {it.checked && <CheckIcon size={12} strokeWidth={3} />}
                  </button>
                )}
                <span>{inline(it.text)}</span>
              </li>
            ))}
          </L>
        )
      })}
    </div>
  )
}
