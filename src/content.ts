// Turns the /content folder into the files and folders on the desktop.
export type Doc = {
  path: string
  name: string
  folder: string | null
  kind: 'md' | 'pdf'
  body: string
  url: string
  summary: string
  date: string
}

const md = import.meta.glob('/content/**/*.md', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>
const pdf = import.meta.glob('/content/**/*.pdf', { eager: true, query: '?url', import: 'default' }) as Record<string, string>

function split(path: string) {
  const parts = path.replace('/content/', '').split('/')
  const file = parts.pop()!
  return { folder: parts.length ? parts.join('/') : null, file }
}

function frontmatter(raw: string) {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/)
  const meta: Record<string, string> = {}
  m?.[1].split(/\r?\n/).forEach((line) => {
    const i = line.indexOf(':')
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim()
  })
  return { meta, body: m ? raw.slice(m[0].length) : raw }
}

export const docs: Doc[] = [
  ...Object.entries(md).map(([path, raw]): Doc => {
    const { folder, file } = split(path)
    const { meta, body } = frontmatter(raw)
    return { path, folder, name: file.replace(/\.md$/, ''), kind: 'md', body, url: '', summary: meta.summary ?? '', date: meta.date ?? '' }
  }),
  ...Object.entries(pdf).map(([path, url]): Doc => {
    const { folder, file } = split(path)
    return { path, folder, name: file, kind: 'pdf', body: '', url, summary: '', date: '' }
  }),
].sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name))

const photo = import.meta.glob('/content/CV.jpg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
export const cvPhoto = photo['/content/CV.jpg']
export const cvText = docs.find((d) => d.path === '/content/CV.md')
export const cvPdf = docs.find((d) => d.path === '/content/CV.pdf')
export const folders = [...new Set(docs.map((d) => d.folder).filter((f): f is string => !!f))].sort()
