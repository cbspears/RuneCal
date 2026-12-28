import { drawCard } from '../server/draw-card.js'
import { socialCard, socialHeaders, socialRequest } from '../server/social.js'
export default {
  async fetch(request: Request) {
    const name = socialRequest(request, true)
    if (typeof name !== 'string') return name
    const card = await socialCard(name)
    const bytes = request.method === 'HEAD' ? null : new Uint8Array(await drawCard(card))
    return new Response(bytes, {
      headers: {
        ...socialHeaders(card, true),
        'Content-Disposition': 'inline; filename="runecal-' + card.key + '.png"',
        'Access-Control-Allow-Origin': '*',
      },
    })
  },
}
