import { glyphFor } from './glyph.js'

// A native server canvas and an in-browser canvas use the same pixel geometry.
export function paintStone(
  g: { fillStyle: unknown; fillRect: (x: number, y: number, w: number, h: number) => void },
  name: string,
) {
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
}
