/** The local fixture site the session specs drive: Bun on 127.0.0.1, a free port. */
export interface SessionFixture {
  baseUrl: string
  stop: () => Promise<void>
}

const page = async (name: string): Promise<Response> =>
  new Response(Bun.file(new URL(`./fixtures/session/${name}`, import.meta.url)), {
    headers: { 'content-type': 'text/html; charset=utf-8' },
  })

/** A list long enough that its snapshot is cut. */
const bigPage = (): Response => {
  const items = Array.from({ length: 1500 }, (_, index) => `<li>Item number ${index + 1}</li>`).join('')

  return new Response(
    `<!doctype html><html lang="en"><head><title>Big list</title></head><body><main><h1>Big list</h1><ul>${items}</ul></main></body></html>`,
    { headers: { 'content-type': 'text/html; charset=utf-8' } },
  )
}

/** A page that opens tabs: a link to a new tab, and a script window it may close again. */
const inline = (title: string, body: string): Response => new Response(
  `<!doctype html><html lang="en"><head><title>${title}</title></head><body><main>${body}</main></body></html>`,
  { headers: { 'content-type': 'text/html; charset=utf-8' } },
)

export const serveSessionFixture = (): SessionFixture => {
  const server = Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    fetch: async request => {
      switch (new URL(request.url).pathname) {
        case '/': return await page('index.html')
        case '/second': return await page('second.html')
        case '/big': return bigPage()
        case '/tabs': return inline('Tabs', '<h1>Tabs</h1><a href="/second" target="_blank">Open the second page</a>'
          + ' <button type="button" onclick="window.open(\'/child\', \'_blank\')">Pop up</button>')
        case '/child': return inline('Child', '<h1>Child</h1>'
          + '<button type="button" onclick="console.error(\'child says hi\')">Log</button>'
          + ' <button type="button" onclick="window.close()">Close this tab</button>')
        case '/upload': return inline('Upload', '<h1>Upload</h1>'
          + '<label>Attachment <input type="file" multiple onchange="document.getElementById(\'chosen\').textContent = [...this.files].map(file => file.name + \':\' + file.size).join(\',\')"></label>'
          + ' <input id="hidden" type="file" style="display:none" onchange="document.getElementById(\'chosen\').textContent = \'via button \' + [...this.files].map(file => file.name).join(\',\')">'
          + ' <button type="button" onclick="document.getElementById(\'hidden\').click()">Attach a photo</button>'
          + ' <button type="button">Does nothing</button>'
          + '<p id="chosen">none</p>')
        case '/api/items': return Response.json([{ name: 'Hammer' }, { name: 'Saw' }])
        case '/favicon.ico': return new Response(null, { status: 204 })
        default: return new Response('not here', { status: 404 })
      }
    },
  })

  return {
    baseUrl: `http://127.0.0.1:${server.port}`,
    stop: async () => { await server.stop(true) },
  }
}
