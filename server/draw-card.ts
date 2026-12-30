import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createCanvas, GlobalFonts, loadImage, type SKRSContext2D } from '@napi-rs/canvas'
import { paintStone } from '../shared/stone.js'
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
  paintStone(g, name)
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

async function frame(key?: string) {
  const sky = await assets()
  const c = createCanvas(1200, 630)
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#171519'
  ctx.fillRect(0, 0, 1200, 630)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(sky, -420, 0, 1890, 630)
  if (key) stone(ctx, key)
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
  return { c, ctx }
}

function address(ctx: SKRSContext2D) {
  ctx.textAlign = 'right'
  ctx.fillStyle = '#fff2da'
  ctx.font = '600 25px "Rune Mono"'
  ctx.letterSpacing = '-1px'
  ctx.fillText('runecal.com', 1131, 565)
}

export async function drawGuideCard() {
  const { c, ctx } = await frame()
  ctx.font = '700 94px "Rune Space"'
  ctx.letterSpacing = '-4px'
  ctx.fillStyle = '#fff7ed'
  ctx.fillText('How to etch', 63, 280)
  ctx.fillText('a Bitcoin Rune', 63, 376)
  ctx.font = '600 27px "Rune Mono"'
  ctx.letterSpacing = '-1px'
  ctx.fillStyle = '#ffad73'
  ctx.fillText('5 steps  ·  Supply calculator', 70, 504)
  address(ctx)
  return c.encode('png')
}

export async function drawCard(card: SocialCard) {
  const { c, ctx } = await frame(card.key)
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
  address(ctx)
  return c.encode('png')
}
