import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { socialCard, socialHeaders, socialRequest, tickerHtml } from '../server/social.js'

let template: string | undefined
export default {
  async fetch(request: Request) {
    const name = socialRequest(request, false)
    if (typeof name !== 'string') return name
    const card = await socialCard(name)
    template ??= await readFile(join(process.cwd(), 'dist/index.html'), 'utf8')
    return new Response(request.method === 'HEAD' ? null : tickerHtml(template, card), {
      headers: socialHeaders(card, false),
    })
  },
}
