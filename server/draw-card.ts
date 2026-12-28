import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createCanvas, GlobalFonts, loadImage, type SKRSContext2D } from '@napi-rs/canvas'
import { glyphFor } from '../shared/glyph.js'
import type { SocialCard } from './social.js'

const root = process.cwd()
let art: ReturnType<typeof loadImage> | undefined
function assets() {
  if (!art) {
    GlobalFonts.register(
      readFileSync(
        join(
          root,
          'node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2',
        ),
      ),
      'Rune Space',
    )
    GlobalFonts.register(
      readFileSync(
        join(root, 'node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-600-normal.woff'),
      ),
      'Rune Mono',
    )
    art = loadImage(readFileSync(join(root, 'assets/sunrise.webp')))
  }
  return art
}

// Paint the same seven-by-seven seal as the site onto a pixel-cut slab.
// All edges and facets are drawn at game resolution before nearest-neighbor scaling.
function stone(ctx: SKRSContext2D, name: string) {
  const c = createCanvas(240, 126)
  const g = c.getContext('2d')
  const poly = (color: string, points: number[]) => {
    // Scanlines keep every step opaque, including shared edges of adjacent facets.
    g.fillStyle = color
    for (let y = 0; y < 126; y++) {
      const cross: number[] = []
      for (let i = 0; i < points.length; i += 2) {
        const j = (i + 2) % points.length,
          a = points[i + 1],
          b = points[j + 1]
        if (y >= a !== y >= b)
          cross.push(Math.round(points[i] + ((y - a) * (points[j] - points[i])) / (b - a)))
      }
      cross.sort((a, b) => a - b)
      for (let i = 0; i + 1 < cross.length; i += 2) g.fillRect(cross[i], y, cross[i + 1] - cross[i] + 1, 1)
    }
  }
  poly(
    '#ffb439',
    [
      152, 107, 155, 77, 157, 71, 157, 37, 160, 34, 160, 26, 170, 17, 202, 10, 216, 10, 226, 24, 227, 60, 231,
      101,
    ],
  )
  poly(
    '#28191e',
    [
      154, 106, 156, 80, 159, 71, 158, 38, 162, 34, 161, 27, 171, 18, 203, 10, 216, 10, 226, 24, 227, 60, 231,
      100, 206, 104, 180, 102,
    ],
  )
  poly(
    '#a04524',
    [
      154, 102, 156, 80, 159, 71, 158, 38, 162, 34, 161, 27, 171, 18, 203, 10, 216, 10, 207, 14, 173, 24, 165,
      35, 164, 75,
    ],
  )
  poly('#6a3123', [154, 104, 164, 58, 165, 32, 173, 23, 208, 13, 214, 12, 207, 17, 171, 34, 168, 66, 166, 91])
  poly(
    '#3f2424',
    [159, 99, 166, 77, 167, 32, 174, 23, 209, 13, 214, 13, 208, 18, 218, 24, 219, 76, 212, 97, 170, 101],
  )
  poly('#21181e', [165, 98, 169, 32, 175, 26, 211, 16, 217, 23, 219, 68, 217, 89, 194, 98])
  poly('#140f18', [215, 13, 226, 25, 226, 58, 230, 96, 222, 92, 220, 83, 216, 25])
  poly('#361d20', [159, 103, 165, 96, 195, 84, 193, 89, 170, 97, 168, 103])
  poly(
    '#160f17',
    [
      154, 106, 167, 97, 173, 97, 178, 94, 187, 94, 201, 89, 215, 91, 221, 86, 229, 89, 235, 85, 239, 86, 239,
      97, 216, 99, 208, 105, 200, 102, 194, 106, 180, 103, 164, 109,
    ],
  )
  poly('#552725', [159, 101, 168, 95, 176, 95, 183, 91, 189, 93, 180, 94, 172, 98])
  poly('#160e15', [160, 38, 169, 29, 174, 28, 168, 32, 167, 36])
  poly('#100d14', [191, 95, 197, 82, 201, 81, 209, 71, 205, 79, 200, 83, 201, 86])
  poly('#793625', [160, 61, 160, 41, 166, 34, 162, 42, 163, 48])
  poly('#ff8820', [155, 91, 158, 77, 163, 71, 164, 66, 164, 73, 159, 77])
  poly('#523030', [214, 16, 222, 33, 216, 28, 214, 31])
  const { cells } = glyphFor(name)
  for (const { x, y, tone } of cells) {
    const left = 173 + 5 * x,
      top = 37 + 5 * y - x
    g.fillStyle = '#130b10'
    g.fillRect(left - 1, top - 1, 7, 8)
    g.fillStyle = tone === 1 ? '#cf490f' : '#ff7810'
    g.fillRect(left, top, 5, 6)
  }
  for (const { x, y, tone } of cells) {
    const left = 173 + 5 * x,
      top = 37 + 5 * y - x
    g.fillStyle = tone === 1 ? '#ff8a16' : '#ffda3e'
    g.fillRect(left, top, 5, 5)
    g.fillStyle = tone === 1 ? '#ffb126' : '#ffed89'
    g.fillRect(left, top, 5, 1)
  }
  for (const [x, y, w] of [
    [151, 40, 1],
    [148, 58, 2],
    [139, 74, 1],
    [147, 86, 1],
    [231, 52, 1],
    [235, 61, 2],
    [233, 77, 1],
    [156, 25, 1],
    [222, 11, 1],
    [212, 77, 1],
    [167, 81, 1],
  ]) {
    g.fillStyle = '#ffcf46'
    g.fillRect(x, y, w, w)
  }
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(c, 0, 0, 1200, 630)
  ctx.save()
  ctx.globalCompositeOperation = 'screen'
  const halo = ctx.createRadialGradient(952, 260, 0, 952, 260, 172)
  halo.addColorStop(0, '#f34a1540')
  halo.addColorStop(1, '#fc650000')
  ctx.fillStyle = halo
  ctx.fillRect(770, 75, 370, 370)
  ctx.restore()
}

function wordmark(ctx: SKRSContext2D) {
  ctx.save()
  ctx.translate(68, 65)
  ctx.scale(1.36, 1.36)
  ctx.beginPath()
  ctx.moveTo(2, 8)
  ctx.lineTo(17, 0)
  ctx.lineTo(32, 8)
  ctx.lineTo(32, 27)
  ctx.lineTo(17, 36)
  ctx.lineTo(2, 27)
  ctx.closePath()
  ctx.fillStyle = '#ff7028'
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(12, 9)
  ctx.lineTo(12, 27)
  ctx.moveTo(12, 16)
  ctx.lineTo(23, 9)
  ctx.moveTo(12, 22)
  ctx.lineTo(23, 15)
  ctx.strokeStyle = 'white'
  ctx.lineWidth = 3.2
  ctx.lineCap = 'square'
  ctx.stroke()
  ctx.restore()
  ctx.font = '700 44px "Rune Space"'
  ctx.letterSpacing = '-2px'
  ctx.fillStyle = '#fff9ee'
  ctx.fillText('RuneCal', 127, 105)
}

function headline(ctx: SKRSContext2D, name: string) {
  const text = name.length > 30 ? name.replaceAll('•', '') : name
  let lines = [text]
  if (text.length > 11) {
    let best = Infinity
    for (let i = 2; i < text.length - 1; i++) {
      if (text[i] === '•') continue
      const weight = Math.abs(text.length / 2 - i) + (text[i - 1] === '•' ? 0 : 2.5)
      if (weight < best) {
        lines = [text.slice(0, i), text.slice(i)]
        best = weight
      }
    }
  }
  ctx.fillStyle = '#fff7ed'
  let size = lines.length === 2 ? 105 : 200
  for (; size > 24; size--) {
    ctx.font = '700 ' + size + 'px "Rune Space"'
    ctx.letterSpacing = -size * 0.021 + 'px'
    if (lines.every((line) => ctx.measureText(line).width < 627)) break
  }
  const middle = 298
  for (const [index, line] of lines.entries()) {
    ctx.fillText(line, 64, middle + size * 0.355 + (index - (lines.length - 1) / 2) * size * 1.02)
  }
}

export async function drawCard(card: SocialCard) {
  const sky = await assets()
  const c = createCanvas(1200, 630)
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#171519'
  ctx.fillRect(0, 0, 1200, 630)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(sky, -420, 0, 1890, 630)
  stone(ctx, card.key)
  const grad = ctx.createLinearGradient(0, 0, 920, 0)
  for (const [offset, color] of [
    [0, '#131317'],
    [0.28, '#161418fd'],
    [0.48, '#1d1619ef'],
    [0.62, '#23191cb6'],
    [0.76, '#32191744'],
    [1, '#2e151000'],
  ] as const)
    grad.addColorStop(offset, color)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 1200, 630)
  const vignette = ctx.createLinearGradient(0, 350, 0, 630)
  vignette.addColorStop(0, '#15101500')
  vignette.addColorStop(1, '#151015c9')
  ctx.fillStyle = vignette
  ctx.fillRect(0, 350, 1200, 280)
  wordmark(ctx)
  headline(ctx, card.label)
  function fact(x: number, label: string, value: string) {
    ctx.font = '600 21px "Rune Mono"'
    ctx.letterSpacing = '2px'
    ctx.fillStyle = '#ffad73'
    ctx.fillText(label, x, 482)
    ctx.font = '600 39px "Rune Mono"'
    ctx.letterSpacing = '-1.6px'
    ctx.fillStyle = '#fff9ed'
    ctx.fillText(value, x, 539)
  }
  fact(70, card.genesis ? 'ORIGIN' : 'UNLOCK BLOCK', card.genesis ? 'Genesis' : card.block)
  if (card.id) fact(390, 'RUNE ID', card.id)
  ctx.textAlign = 'right'
  ctx.fillStyle = '#fff2da'
  ctx.font = '600 25px "Rune Mono"'
  ctx.letterSpacing = '-1px'
  ctx.fillText('runecal.com', 1131, 565)
  return c.encode('png')
}
