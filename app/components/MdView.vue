<script setup lang="ts">
// Small safe markdown renderer: headings, paragraphs, lists, tables, blockquotes, code, bold, italic,
// inline code, links. Everything is rendered as text nodes (no v-html).
interface Inline { t: 'text' | 'bold' | 'em' | 'code' | 'link', v: string, href?: string }
type Block
  = | { t: 'h', level: number, inl: Inline[] }
    | { t: 'p', inl: Inline[] }
    | { t: 'ul' | 'ol', items: Inline[][] }
    | { t: 'code', v: string }
    | { t: 'quote', inl: Inline[] }
    | { t: 'hr' }
    | { t: 'table', head: Inline[][], rows: Inline[][][] }

const props = defineProps<{ source: string }>()

function inline(s: string): Inline[] {
  const out: Inline[] = []
  const re = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*\s][^*]*\*)|(\[[^\]]+\]\([^)\s]+\))/g
  let last = 0
  for (let m = re.exec(s); m; m = re.exec(s)) {
    if (m.index > last) out.push({ t: 'text', v: s.slice(last, m.index) })
    const tok = m[0]
    if (m[1]) out.push({ t: 'code', v: tok.slice(1, -1) })
    else if (m[2]) out.push({ t: 'bold', v: tok.slice(2, -2) })
    else if (m[3]) out.push({ t: 'em', v: tok.slice(1, -1) })
    else {
      const lm = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(tok)!
      const href = lm[2]!
      // only plain web and in-site links
      if (/^(https?:\/\/|\/)/.test(href)) out.push({ t: 'link', v: lm[1]!, href })
      else out.push({ t: 'text', v: lm[1]! })
    }
    last = m.index + tok.length
  }
  if (last < s.length) out.push({ t: 'text', v: s.slice(last) })
  return out
}

const cellsOf = (l: string) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim())

const blocks = computed<Block[]>(() => {
  const lines = props.source.replace(/\r\n/g, '\n').split('\n')
  const out: Block[] = []
  let i = 0
  while (i < lines.length) {
    const l = lines[i]!
    if (!l.trim()) {
      i++
      continue
    }
    if (l.startsWith('```')) {
      const buf: string[] = []
      i++
      while (i < lines.length && !lines[i]!.startsWith('```')) buf.push(lines[i++]!)
      i++
      out.push({ t: 'code', v: buf.join('\n') })
      continue
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(l)
    if (h) {
      out.push({ t: 'h', level: h[1]!.length, inl: inline(h[2]!) })
      i++
      continue
    }
    if (/^(-{3,}|\*{3,})\s*$/.test(l)) {
      out.push({ t: 'hr' })
      i++
      continue
    }
    if (l.trim().startsWith('|') && i + 1 < lines.length && /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i + 1]!) && lines[i + 1]!.includes('-')) {
      const head = cellsOf(l).map(inline)
      i += 2
      const rows: Inline[][][] = []
      while (i < lines.length && lines[i]!.trim().startsWith('|')) rows.push(cellsOf(lines[i++]!).map(inline))
      out.push({ t: 'table', head, rows })
      continue
    }
    const li = /^\s*([-*]|\d+[.)])\s+(.*)$/.exec(l)
    if (li) {
      const ordered = /\d/.test(li[1]!)
      const items: string[] = []
      while (i < lines.length) {
        const mm = /^\s*([-*]|\d+[.)])\s+(.*)$/.exec(lines[i]!)
        if (mm) items.push(mm[2]!)
        else if (lines[i]!.trim() && /^\s{2,}/.test(lines[i]!) && items.length) items[items.length - 1] += ' ' + lines[i]!.trim()
        else break
        i++
      }
      out.push({ t: ordered ? 'ol' : 'ul', items: items.map(inline) })
      continue
    }
    if (l.startsWith('>')) {
      const buf: string[] = []
      while (i < lines.length && lines[i]!.startsWith('>')) buf.push(lines[i++]!.replace(/^>\s?/, ''))
      out.push({ t: 'quote', inl: inline(buf.join(' ')) })
      continue
    }
    const buf: string[] = []
    while (i < lines.length && lines[i]!.trim() && !/^(#{1,6}\s|```|>|\s*([-*]|\d+[.)])\s)/.test(lines[i]!) && !lines[i]!.trim().startsWith('|')) buf.push(lines[i++]!.trim())
    if (!buf.length) buf.push(lines[i++]!.trim()) // a line no rule claimed: never loop forever
    out.push({ t: 'p', inl: inline(buf.join(' ')) })
  }
  return out
})
</script>

<template>
  <div class="flex flex-col gap-3 text-sm/6 text-toned">
    <template
      v-for="(b, i) in blocks"
      :key="i"
    >
      <component
        :is="`h${Math.min(b.level + 1, 6)}`"
        v-if="b.t === 'h'"
        class="font-semibold text-highlighted"
        :class="b.level === 1 ? 'mt-2 text-2xl' : b.level === 2 ? 'mt-5 border-b border-default pb-1 text-lg' : 'mt-3 text-base'"
      >
        <MdInline :inl="b.inl" />
      </component>
      <p
        v-else-if="b.t === 'p'"
        class="max-w-3xl"
      >
        <MdInline :inl="b.inl" />
      </p>
      <component
        :is="b.t"
        v-else-if="b.t === 'ul' || b.t === 'ol'"
        class="max-w-3xl space-y-1 pl-5"
        :class="b.t === 'ul' ? 'list-disc' : 'list-decimal'"
      >
        <li
          v-for="(it, j) in b.items"
          :key="j"
        >
          <MdInline :inl="it" />
        </li>
      </component>
      <pre
        v-else-if="b.t === 'code'"
        class="overflow-x-auto rounded-md border border-default bg-elevated p-3 font-mono text-xs/5"
      >{{ b.v }}</pre>
      <blockquote
        v-else-if="b.t === 'quote'"
        class="max-w-3xl border-l-2 border-accented pl-3 text-muted"
      >
        <MdInline :inl="b.inl" />
      </blockquote>
      <hr
        v-else-if="b.t === 'hr'"
        class="border-default"
      >
      <div
        v-else-if="b.t === 'table'"
        class="overflow-x-auto rounded-md border border-default"
      >
        <table class="w-full text-xs tabular-nums">
          <thead class="bg-elevated text-left">
            <tr>
              <th
                v-for="(c, j) in b.head"
                :key="j"
                class="px-2.5 py-1.5 font-medium text-highlighted"
              >
                <MdInline :inl="c" />
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(r, j) in b.rows"
              :key="j"
              class="border-t border-default"
            >
              <td
                v-for="(c, k) in r"
                :key="k"
                class="px-2.5 py-1.5"
              >
                <MdInline :inl="c" />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>
