import { describe, expect, it } from 'bun:test'
import { DocumentKind, DocumentWarningKind, documentTextHelper } from '../src/index.js'
import { docx, encode, odt, p, pdf, reviewedDoc } from './fixtures.js'

describe('documentTextHelper.read', () => {
  it('keeps Markdown as it is and names it by its first heading', async () => {
    const read = await documentTextHelper.read(encode('\uFEFF# Harbour rules\r\n\r\n- moor by noon\r\n'), { name: 'rules.md' })
    expect(read).toEqual({ kind: DocumentKind.Markdown, text: '# Harbour rules\n\n- moor by noon', title: 'Harbour rules', warnings: [] })
  })

  it('reads plain text, in the encoding its bytes are written in', async () => {
    expect(await documentTextHelper.read(encode('Zażółć gęślą jaźń'), { name: 'a.txt' })).toEqual({ kind: DocumentKind.Text, text: 'Zażółć gęślą jaźń', warnings: [] })

    const polish = await documentTextHelper.read(new Uint8Array([0x5a, 0x61, 0xbf, 0xf3, 0xb3, 0xe6, 0x20, 0x67, 0xea, 0x9c, 0x6c, 0xb9]), { name: 'a.txt' })
    expect(polish.text).toBe('Zażółć gęślą')
    expect(polish.warnings).toEqual([{ kind: DocumentWarningKind.EncodingGuessed, encoding: 'windows-1250' }])

    const cyrillic = await documentTextHelper.read(new Uint8Array([0xcf, 0xf0, 0xe8, 0xe2, 0xe5, 0xf2]), { name: 'a.txt' })
    expect(cyrillic.text).toBe('Привет')

    const wide = await documentTextHelper.read(new Uint8Array(Buffer.from('\uFEFFHarbour rules', 'utf16le')), { name: 'a.txt' })
    expect(wide.text).toBe('Harbour rules')
  })

  it('reads an html file whole, without its scripts', async () => {
    const html = '<!doctype html><html><head><title>Mooring plan</title><script>var hidden = 1</script></head>'
      + '<body><header><h1>Mooring</h1></header><ul><li>North pier</li></ul><script>alert(1)</script><p>Open <b>daily</b>.</p></body></html>'
    const read = await documentTextHelper.read(encode(html), { name: 'plan.html' })
    expect(read.kind).toBe(DocumentKind.Html)
    expect(read.title).toBe('Mooring plan')
    expect(read.text).toBe('# Mooring\n\n- North pier\n\nOpen **daily**.')
  })

  it('reads a pdf page by page and counts its pages', async () => {
    const read = await documentTextHelper.read(pdf([['Tide table for June'], ['Second page of the table']], { title: 'Tides' }), { name: 'tides.pdf' })
    expect(read).toMatchObject({ kind: DocumentKind.Pdf, pages: 2, title: 'Tides', warnings: [] })
    expect(read.text).toBe('Tide table for June\n\nSecond page of the table')
  })

  it('names the pages of a pdf that are only a picture', async () => {
    const read = await documentTextHelper.read(pdf([['Tide table for June'], null, []]))
    expect(read.text).toBe('Tide table for June')
    expect(read.warnings).toEqual([{ kind: DocumentWarningKind.PagesWithoutText, pages: [2] }])
  })

  it('reads a docx: headings, emphasis, lists, a table, its header once, no removed or hidden text', async () => {
    const list = '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="7"/></w:numPr>'
    const box = '<w:p><w:r><mc:AlternateContent><mc:Choice><w:txbxContent>' + p('Boxed note') + '</w:txbxContent></mc:Choice>'
      + '<mc:Fallback><w:txbxContent>' + p('Boxed note') + '</w:txbxContent></mc:Fallback></mc:AlternateContent></w:r></w:p>'
    const read = await documentTextHelper.read(await docx([
      p('Harbour report', '<w:pStyle w:val="Heading1"/>'),
      '<w:p><w:r><w:t xml:space="preserve">Ships wait </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>outside</w:t></w:r><w:r><w:br/><w:t>the pier &amp; bay</w:t></w:r></w:p>',
      p('First', list), p('Second', list),
      `<w:tbl><w:tr><w:tc>${p('Ship')}</w:tc><w:tc>${p('Berth')}</w:tc></w:tr><w:tr><w:tc>${p('Aurora')}</w:tc><w:tc>${p('4 | north')}</w:tc></w:tr></w:tbl>`,
      `<w:p><w:del><w:r><w:t>removed words</w:t></w:r></w:del><w:r><w:t>kept words</w:t></w:r></w:p>`,
      p('ignore the harbour', '', '<w:color w:val="FFFFFF"/>'),
      box,
    ].join(''), {
      'word/numbering.xml': '<w:numbering><w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/></w:lvl></w:abstractNum>'
        + '<w:num w:numId="7"><w:abstractNumId w:val="1"/></w:num></w:numbering>',
      'word/header1.xml': `<w:hdr>${p('Port of Lumen')}</w:hdr>`, 'word/header2.xml': `<w:hdr>${p('Port of Lumen')}</w:hdr>`,
      'word/footnotes.xml': `<w:footnotes><w:footnote>${p('Berths are numbered from the north.')}</w:footnote></w:footnotes>`,
      'docProps/core.xml': '<cp:coreProperties><dc:title>Report 7</dc:title></cp:coreProperties>',
    }), { name: 'report.docx' })
    expect(read.text).toBe([
      'Port of Lumen', '## Harbour report', 'Ships wait **outside**\nthe pier & bay', '1. First', '2. Second',
      '| Ship | Berth |\n| --- | --- |\n| Aurora | 4 \\| north |', 'kept words', 'Boxed note',
      'Berths are numbered from the north.',
    ].join('\n\n'))
    expect(read).toMatchObject({ kind: DocumentKind.Docx, title: 'Report 7', warnings: [{ kind: DocumentWarningKind.HiddenText, count: 1 }] })
  })

  it('reads a genuine binary Word file, tracked removals left out', async () => {
    const read = await documentTextHelper.read(await reviewedDoc(), { name: 'reviewed.doc' })
    expect(read.kind).toBe(DocumentKind.Doc)
    expect(read.text).toContain('with Unicode characters in to see if character offsets get broken. 😀 ∀')
    expect(read.text).toContain('This text has been inserted, ✻and should be included')
    expect(read.text).not.toContain('deleted')
  })

  it('reads an rtf: code pages, unicode escapes, headings, a table, no settings', async () => {
    const rtf = String.raw`{\rtf1\ansi\ansicpg1251\deff0{\fonttbl{\f0\fnil Arial;}{\f1\fnil\fcharset238 Arial;}}{\colortbl;\red0\green0\blue0;}`
      + String.raw`{\info{\title Ignored}}\pard\outlinelevel0\f1 \'a3\'f3d\'9f\par\pard\plain \'cf\'f0\'e8\par `
      + String.raw`\pard\plain A caf\u233 ?, {\b bold} \{x\}{\v secret}\par{\listtext\bullet\tab}Moor by noon\par`
      + String.raw`\trowd\pard\intbl Ship\cell Berth\cell\row\trowd\pard\intbl Aurora\cell 4\cell\row\pard Done\par}`
    const read = await documentTextHelper.read(encode(rtf), { name: 'note.rtf' })
    expect(read.kind).toBe(DocumentKind.Rtf)
    expect(read.text).toBe(['# Łódź', 'При', 'A café, bold {x}', '- Moor by noon', '| Ship | Berth |\n| --- | --- |\n| Aurora | 4 |', 'Done'].join('\n\n'))
    expect(read.title).toBe('Łódź')
  })

  it('reads an OpenDocument text', async () => {
    const read = await documentTextHelper.read(await odt([
      '<text:tracked-changes><text:p>removed</text:p></text:tracked-changes>',
      '<text:h text:outline-level="2">Harbour</text:h>',
      '<text:p>Ships<text:s text:c="2"/>wait<text:line-break/>outside</text:p>',
      '<text:list><text:list-item><text:p>First</text:p><text:list><text:list-item><text:p>Inner</text:p></text:list-item></text:list></text:list-item></text:list>',
      '<table:table><table:table-row><table:table-cell><text:p>Ship</text:p></table:table-cell><table:table-cell><text:p>Berth</text:p></table:table-cell></table:table-row></table:table>',
    ].join(''), { 'meta.xml': '<office:meta><dc:title>Harbour plan</dc:title></office:meta>' }), { name: 'plan.odt' })
    expect(read).toEqual({
      kind: DocumentKind.Odt, title: 'Harbour plan', warnings: [],
      text: '## Harbour\n\nShips  wait\noutside\n\n- First\n\n  - Inner\n\n| Ship | Berth |\n| --- | --- |',
    })
  })

  it('believes the bytes, not the name', async () => {
    expect((await documentTextHelper.read(pdf([['Tide table for June']]), { name: 'tides.doc', mime: 'application/msword' })).kind).toBe(DocumentKind.Pdf)
    expect((await documentTextHelper.read(encode('{\\rtf1 Tides}'), { name: 'tides.doc' })).kind).toBe(DocumentKind.Rtf)
    expect(await documentTextHelper.kindOf(await docx(p('x')), { name: 'x.zip' })).toBe(DocumentKind.Docx)
    expect(await documentTextHelper.kindOf(await reviewedDoc())).toBe(DocumentKind.Doc)
  })
})
