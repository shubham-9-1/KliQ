// Small, safe Markdown renderer for AI output. It builds React elements
// (never raw HTML), so model output cannot inject markup or scripts.
import { Fragment } from 'react'

const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\((https?:\/\/[^)\s]+)\)|\*[^*\s][^*]*\*|\[p\.? ?\d+[–-]?\d*\])/g

function renderInline(text, keyPrefix) {
  const parts = []
  let last = 0
  let match
  let index = 0
  INLINE.lastIndex = 0
  while ((match = INLINE.exec(text))) {
    if (match.index > last) parts.push(text.slice(last, match.index))
    const token = match[0]
    const key = `${keyPrefix}-${index += 1}`
    if (token.startsWith('**')) parts.push(<strong key={key}>{token.slice(2, -2)}</strong>)
    else if (token.startsWith('`')) parts.push(<code key={key}>{token.slice(1, -1)}</code>)
    else if (token.startsWith('[p')) parts.push(<span key={key} className="page-ref">{token.slice(1, -1)}</span>)
    else if (token.startsWith('[')) { const label = token.slice(1, token.indexOf('](')); parts.push(<a key={key} href={match[2]} target="_blank" rel="noreferrer noopener">{label}</a>) }
    else parts.push(<em key={key}>{token.slice(1, -1)}</em>)
    last = match.index + token.length
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}

export default function Markdown({ text, className = '' }) {
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n')
  const blocks = []
  let index = 0
  while (index < lines.length) {
    const line = lines[index]
    const key = `b${index}`
    if (/^```/.test(line)) {
      const code = []
      index += 1
      while (index < lines.length && !/^```/.test(lines[index])) { code.push(lines[index]); index += 1 }
      index += 1
      blocks.push(<pre key={key}><code>{code.join('\n')}</code></pre>)
      continue
    }
    const heading = line.match(/^(#{1,4})\s+(.*)$/)
    if (heading) {
      const Tag = `h${Math.min(6, heading[1].length + 2)}`
      blocks.push(<Tag key={key}>{renderInline(heading[2], key)}</Tag>)
      index += 1
      continue
    }
    if (/^\s*\|.*\|\s*$/.test(line)) {
      const rows = []
      while (index < lines.length && /^\s*\|.*\|\s*$/.test(lines[index])) { rows.push(lines[index]); index += 1 }
      const cells = rows.filter((row) => !/^\s*\|[\s:|-]+\|\s*$/.test(row)).map((row) => row.trim().slice(1, -1).split('|').map((cell) => cell.trim()))
      blocks.push(<div className="md-table" key={key}><table><thead><tr>{cells[0].map((cell, cellIndex) => <th key={cellIndex}>{renderInline(cell, `${key}h${cellIndex}`)}</th>)}</tr></thead><tbody>{cells.slice(1).map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}>{renderInline(cell, `${key}r${rowIndex}c${cellIndex}`)}</td>)}</tr>)}</tbody></table></div>)
      continue
    }
    if (/^\s*([-*•]|\d+[.)])\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line)
      const items = []
      while (index < lines.length && /^\s*([-*•]|\d+[.)])\s+/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*([-*•]|\d+[.)])\s+/, ''))
        index += 1
      }
      const List = ordered ? 'ol' : 'ul'
      blocks.push(<List key={key}>{items.map((item, itemIndex) => <li key={itemIndex}>{renderInline(item, `${key}-${itemIndex}`)}</li>)}</List>)
      continue
    }
    if (/^>\s?/.test(line)) {
      blocks.push(<blockquote key={key}>{renderInline(line.replace(/^>\s?/, ''), key)}</blockquote>)
      index += 1
      continue
    }
    if (!line.trim()) { index += 1; continue }
    const paragraph = []
    while (index < lines.length && lines[index].trim() && !/^(#{1,4}\s|```|\s*([-*•]|\d+[.)])\s+|\s*\|.*\|\s*$|>)/.test(lines[index])) { paragraph.push(lines[index]); index += 1 }
    blocks.push(<p key={key}>{paragraph.map((part, partIndex) => <Fragment key={partIndex}>{partIndex > 0 && <br />}{renderInline(part, `${key}-${partIndex}`)}</Fragment>)}</p>)
  }
  return <div className={`markdown ${className}`}>{blocks}</div>
}
