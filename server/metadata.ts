import { site } from '../shared/links.js'

interface PageInfo {
  title: string
  description: string
  url: string
  image: string
  alt: string
  label: string
}

export function etchingHtml(shell: string) {
  return pageHtml(shell, {
    title: 'How to etch a Bitcoin Rune | RuneCal',
    label: 'How to etch a Bitcoin Rune',
    description:
      'Check a name, calculate the supply and follow a Rune from commitment to confirmation. Includes a worked example using XKCD.',
    url: site + '/etching',
    image: site + '/etching.png',
    alt: 'How to etch a Bitcoin Rune · 5 steps and a supply calculator on RuneCal.',
  })
    .replace('property="og:type" content="website"', 'property="og:type" content="article"')
    .replace(/<link rel="preload" as="image" [^>]*>/, '')
}

const escapeMeta = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
export function pageHtml(shell: string, card: PageInfo) {
  const title = escapeMeta(card.title)
  const desc = escapeMeta(card.description)
  const alt = escapeMeta(card.alt)
  // Replace the default metadata in place. Each field must have exactly one
  // value before an unfurler or a browser has executed any JavaScript.
  const metadata: Record<string, string> = {
    description: desc,
    'og:title': title,
    'og:description': desc,
    'og:url': card.url,
    'og:image': card.image,
    'og:image:alt': alt,
    'twitter:title': title,
    'twitter:description': desc,
    'twitter:image': card.image,
    'twitter:image:alt': alt,
  }
  return shell
    .replace(/<meta\s+(name|property)="([^"]+)"\s+content="[^"]*"\s*\/?>/g, (source, attr, key) =>
      Object.hasOwn(metadata, key)
        ? '<meta ' + attr + '="' + key + '" content="' + metadata[key] + '" />'
        : source,
    )
    .replace(/<link rel="canonical" href="[^"]*"\s*\/?>/, '<link rel="canonical" href="' + card.url + '" />')
    .replace(/<title>[^<]*<\/title>/, '<title>' + title + '</title>')
    .replace(
      /<noscript>[^<]*<\/noscript>/,
      '<noscript><h1>' +
        escapeMeta(card.label) +
        '</h1><p>' +
        desc +
        '</p><a href="/">RuneCal calendar</a></noscript>',
    )
}
