import { useEffect, useMemo, useState } from 'react'
import { marked } from 'marked'
import { cvPdf, cvPhoto, cvText, docs, folders, type Doc } from '../content'
import { site } from '../site'
import { Icon } from './Icon'

// The Markdown comes from this project's own /content folder at build time, never from visitors.
function Markdown({ text }: { text: string }) {
  const html = useMemo(() => marked.parse(text, { async: false }), [text])
  return <div dangerouslySetInnerHTML={{ __html: html }} />
}

/** Shows content/CV.pdf when there is one, otherwise content/CV.md laid out as a page. */
export function CvViewer() {
  const [zoom, setZoom] = useState(1)
  if (cvPdf) return <PdfViewer doc={cvPdf} />
  return (
    <div className="viewer">
      <div className="bar">
        <button aria-label="Zoom out" disabled={zoom <= 0.7} onClick={() => setZoom((v) => +(v - 0.15).toFixed(2))}>−</button>
        <span>{Math.round(zoom * 100)}%</span>
        <button aria-label="Zoom in" disabled={zoom >= 1.6} onClick={() => setZoom((v) => +(v + 0.15).toFixed(2))}>+</button>
      </div>
      <div className="desk"><article className="paper cv" style={{ fontSize: `${zoom * 16}px` }}>{cvPhoto && <img src={cvPhoto} alt={site.name} />}<Markdown text={cvText?.body ?? ''} /></article></div>
    </div>
  )
}

function PdfViewer({ doc }: { doc: Doc }) {
  return (
    <div className="viewer">
      <div className="bar"><a href={doc.url} target="_blank" rel="noreferrer">Open in new tab</a><a href={doc.url} download={doc.name}>Download</a></div>
      <iframe src={doc.url} title={doc.name} />
    </div>
  )
}

export function DocViewer({ doc }: { doc: Doc }) {
  if (doc.kind === 'pdf') return <PdfViewer doc={doc} />
  return <div className="reader"><article><Markdown text={doc.body} /></article></div>
}

export function Finder({ start, onOpen, onTitle }: { start: string; onOpen: (d: Doc) => void; onTitle: (t: string) => void }) {
  const [folder, setFolder] = useState(start)
  useEffect(() => { onTitle(folder) }, [folder, onTitle])
  const files = docs.filter((d) => d.folder === folder)
  return (
    <div className="finder">
      <aside>{folders.map((f) => <button key={f} aria-current={f === folder} onClick={() => setFolder(f)}><Icon name="folder" />{f}</button>)}</aside>
      <ul>
        {files.map((d) => (
          <li key={d.path}>
            <button onClick={() => onOpen(d)}>
              <Icon name={d.kind === 'pdf' ? 'pdf' : 'page'} />
              <span><b>{d.name}</b>{d.summary && <small>{d.summary}</small>}</span>
              <time>{d.date}</time>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Contact() {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try { await navigator.clipboard.writeText(site.email); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch { /* the address is on screen either way */ }
  }
  return (
    <div className="contact">
      <h3>Get in touch</h3>
      <p><a href={`mailto:${site.email}`}>{site.email}</a><button onClick={copy}>{copied ? 'Copied' : 'Copy'}</button></p>
      <ul>{site.links.map((l) => <li key={l.label}><a href={l.href} target="_blank" rel="noreferrer">{l.label}</a></li>)}</ul>
    </div>
  )
}
