// Automatic organization for new links.
//
// 1. fetchSiteInfo() looks the page up (title, description, keywords).
// 2. organizeWebsite() compares the result against the sites already saved in
//    the library, so a new link lands in the category the user would have
//    picked and gets tags from the user's own tag vocabulary. Built-in keyword
//    rules fill in when the library has nothing similar yet.

import { getWebsiteHostname, type Category, type Website } from './library'

/* ------------------------------------------------------------------ */
/* Fetching page details                                               */
/* ------------------------------------------------------------------ */

export type SiteInfo = {
  title: string
  description: string
  keywords: string[]
  // A little of the page text, used only for classification.
  text: string
  // Suggested display name for the site.
  name: string
}

const FETCH_TIMEOUT_MS = 12000

const withTimeout = (signal: AbortSignal) => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  const abort = () => controller.abort()
  signal.addEventListener('abort', abort)
  return {
    signal: controller.signal,
    done: () => {
      clearTimeout(timer)
      signal.removeEventListener('abort', abort)
    },
  }
}

const getJson = async (
  url: string,
  signal: AbortSignal,
  headers: Record<string, string> = {},
) => {
  const scoped = withTimeout(signal)
  try {
    const response = await fetch(url, { headers, signal: scoped.signal })
    if (!response.ok) return null
    return (await response.json()) as unknown
  } finally {
    scoped.done()
  }
}

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? (value as Record<string, unknown>) : {}

const asString = (value: unknown) => (typeof value === 'string' ? value : '')

const decodeEntities = (value: string) =>
  value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')

const cleanText = (value: string) =>
  decodeEntities(value).replace(/\s+/g, ' ').trim()

const capitalizeWords = (value: string) =>
  value.replace(/(^|[\s-])([a-z])/g, (_, start, letter: string) => start + letter.toUpperCase())

const hostnameCore = (hostname: string) => {
  const parts = hostname.split('.')
  // "photopea.com" -> "photopea", "app.example.co.uk" -> "example"
  if (parts.length >= 3 && parts[parts.length - 2].length <= 3) {
    return parts[parts.length - 3]
  }
  return parts.length >= 2 ? parts[parts.length - 2] : parts[0]
}

// "Photopea | Online Photo Editor" -> "Photopea"
export const nameFromTitle = (title: string, hostname: string) => {
  const cleaned = cleanText(title)
  if (!cleaned) return capitalizeWords(hostnameCore(hostname))

  const parts = cleaned
    .split(/\s+[|·•–—-]\s+|:\s+/)
    .map((part) => part.trim())
    .filter(Boolean)

  const core = hostnameCore(hostname).replace(/[^a-z0-9]/g, '')
  const squash = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '')

  const matching = parts.find((part) => {
    const squashed = squash(part)
    return squashed && (squashed.includes(core) || core.includes(squashed))
  })

  // A slogan ("All The Parts Your Car Will Ever Need") is not a name.
  const looksLikeName = parts[0].length <= 30 && parts[0].split(' ').length <= 4
  const choice = matching ?? (looksLikeName ? parts[0] : capitalizeWords(hostnameCore(hostname)))
  return choice.length > 60 ? `${choice.slice(0, 57)}…` : choice
}

// Keeps the first sentence or two, up to about 200 characters.
export const summarize = (value: string, maxLength = 200) => {
  const text = cleanText(value)
  if (text.length <= maxLength) return text

  const sentences = text.match(/[^.!?]+[.!?]+(\s|$)/g) ?? []
  let summary = ''
  for (const sentence of sentences) {
    if ((summary + sentence).trim().length > maxLength) break
    summary += sentence
  }
  if (summary.trim().length >= 40) return summary.trim()

  const cut = text.slice(0, maxLength - 1)
  return `${cut.slice(0, cut.lastIndexOf(' ') > 80 ? cut.lastIndexOf(' ') : cut.length)}…`
}

const fetchGitHubRepo = async (
  owner: string,
  repo: string,
  signal: AbortSignal,
): Promise<SiteInfo | null> => {
  const data = asRecord(
    await getJson(`https://api.github.com/repos/${owner}/${repo}`, signal, {
      Accept: 'application/vnd.github+json',
    }),
  )
  if (!data.name) return null

  const topics = Array.isArray(data.topics)
    ? data.topics.filter((topic): topic is string => typeof topic === 'string')
    : []
  const language = asString(data.language)
  const description = asString(data.description)

  return {
    title: asString(data.full_name),
    name: asString(data.name),
    description: description
      ? summarize(description)
      : `GitHub repository ${asString(data.full_name)}.`,
    keywords: [...topics.map((topic) => topic.replace(/-/g, ' ')), language, 'github', 'open source'].filter(Boolean),
    text: '',
  }
}

const fetchWithJina = async (
  url: string,
  hostname: string,
  signal: AbortSignal,
): Promise<SiteInfo | null> => {
  const body = asRecord(
    await getJson(`https://r.jina.ai/${url}`, signal, {
      Accept: 'application/json',
      'X-Return-Format': 'text',
    }),
  )
  const data = asRecord(body.data)
  const metadata = asRecord(data.metadata)
  const title = asString(data.title)
  const description =
    asString(data.description) ||
    asString(metadata['og:description']) ||
    asString(metadata.description)
  const text = asString(data.text) || asString(data.content)

  // A login wall or bot block is not a description of the site.
  if (!title && !description) return null
  if (/blocked|access denied|just a moment|verify you are human/i.test(title)) return null

  const keywords = asString(metadata.keywords)
    .split(',')
    .map((keyword) => cleanText(keyword))
    .filter((keyword) => keyword && keyword.length <= 30)

  return {
    title: cleanText(title),
    name: nameFromTitle(asString(metadata['og:site_name']) || title, hostname),
    description: summarize(description),
    keywords,
    text: cleanText(text).slice(0, 1500),
  }
}

const fetchWithMicrolink = async (
  url: string,
  hostname: string,
  signal: AbortSignal,
): Promise<SiteInfo | null> => {
  const body = asRecord(
    await getJson(`https://api.microlink.io/?url=${encodeURIComponent(url)}`, signal),
  )
  if (body.status !== 'success') return null

  const data = asRecord(body.data)
  const title = asString(data.title)
  const description = asString(data.description)
  if (!title && !description) return null

  return {
    title: cleanText(title),
    name: nameFromTitle(title, hostname),
    description: summarize(description),
    keywords: [],
    text: '',
  }
}

// Pages that cannot be fetched (Reddit blocks every reader) are described
// from the URL alone.
const describeFromUrl = (url: URL, hostname: string): SiteInfo | null => {
  const segments = url.pathname.split('/').filter(Boolean)

  if (/(^|\.)reddit\.com$/.test(hostname) && segments[0] === 'r' && segments[1]) {
    const subreddit = segments[1]
    return {
      title: `r/${subreddit}`,
      name: `r/${subreddit}`,
      description: `Reddit community r/${subreddit}.`,
      // The domain already says "Reddit"; the topic is in the name.
      keywords: [splitCompound(subreddit), splitCompound(subreddit)],
      text: '',
    }
  }

  return null
}

// "FREEMEDIAHECKYEAH" stays as is, but "SelfHosted" -> "self hosted".
const splitCompound = (value: string) =>
  value
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    // "CODWarzone" -> "COD Warzone"
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')

export const fetchSiteInfo = async (
  rawUrl: string,
  signal: AbortSignal,
): Promise<SiteInfo | null> => {
  const hostname = getWebsiteHostname(rawUrl)
  if (!hostname) return null

  const url = new URL(/^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`)

  const fromUrl = describeFromUrl(url, hostname)
  if (fromUrl) return fromUrl

  const segments = url.pathname.split('/').filter(Boolean)
  const attempts: (() => Promise<SiteInfo | null>)[] = []

  if (hostname === 'github.com' && segments.length >= 2) {
    attempts.push(() => fetchGitHubRepo(segments[0], segments[1], signal))
  }
  attempts.push(
    () => fetchWithJina(url.href, hostname, signal),
    () => fetchWithMicrolink(url.href, hostname, signal),
  )

  for (const attempt of attempts) {
    if (signal.aborted) return null
    try {
      const info = await attempt()
      if (info) return info
    } catch {
      if (signal.aborted) return null
      // Try the next source.
    }
  }

  return null
}

/* ------------------------------------------------------------------ */
/* Classification                                                      */
/* ------------------------------------------------------------------ */

type ClassificationRule = {
  keywords: string[]
  // Words that identify a matching category in the user's own list.
  categoryHints: string[]
  tags: string[]
}

// Fallback knowledge for links that look like nothing in the library yet.
const classificationRules: ClassificationRule[] = [
  { keywords: ['netflix', 'hulu', 'disney', 'plex', 'jellyfin', 'streaming', 'stream', 'movie', 'film', 'tv show', 'series', 'anime', 'watch'], categoryHints: ['streaming', 'movies', 'video', 'entertainment'], tags: ['Streaming', 'Movies', 'TV'] },
  { keywords: ['spotify', 'soundcloud', 'bandcamp', 'music', 'song', 'playlist', 'audio', 'podcast', 'stem', 'vocals'], categoryHints: ['audio', 'music'], tags: ['Audio', 'Music'] },
  { keywords: ['github', 'gitlab', 'npm', 'developer', 'programming', 'code', 'coding', 'api', 'sdk', 'framework', 'library', 'javascript', 'typescript', 'python', 'react', 'css', 'html', 'frontend', 'backend'], categoryHints: ['development', 'coding', 'web development'], tags: ['Development', 'Coding'] },
  { keywords: ['learn', 'course', 'courses', 'tutorial', 'lesson', 'education', 'university', 'study', 'practice', 'exercises'], categoryHints: ['education', 'programming education', 'learning'], tags: ['Education', 'Courses'] },
  { keywords: ['ai', 'chatgpt', 'openai', 'claude', 'gemini', 'gpt', 'llm', 'artificial intelligence', 'machine learning', 'generative', 'generator', 'prompt'], categoryHints: ['ai'], tags: ['AI'] },
  { keywords: ['photo', 'photos', 'image', 'images', 'picture', 'photoshop', 'background remover', 'upscale', 'crop', 'resize'], categoryHints: ['photo', 'image editing', 'image'], tags: ['Photo', 'Images'] },
  { keywords: ['video', 'videos', 'editor', 'premiere', 'after effects', 'animation', 'motion', 'youtube', 'clip'], categoryHints: ['video', 'motion graphics'], tags: ['Video'] },
  { keywords: ['figma', 'canva', 'dribbble', 'behance', 'design', 'font', 'fonts', 'icons', 'ui', 'color palette'], categoryHints: ['design', 'creative', 'graphics'], tags: ['Design', 'Creative'] },
  { keywords: ['3d print', '3d printing', 'printables', 'thingiverse', 'stl', 'filament', 'slicer'], categoryHints: ['3d printing'], tags: ['3D Printing', 'Models'] },
  { keywords: ['cad', 'blender', '3d model', '3d models', 'modeling', 'sketchfab'], categoryHints: ['3d', 'cad'], tags: ['3D', 'CAD'] },
  { keywords: ['bmw', 'audi', 'mercedes', 'volkswagen', 'toyota', 'car', 'cars', 'vehicle', 'automotive', 'oem', 'parts catalog'], categoryHints: ['automotive', 'cars'], tags: ['Automotive', 'Cars'] },
  { keywords: ['repair', 'ifixit', 'teardown', 'diy', 'fix', 'service manual'], categoryHints: ['repair', 'diy'], tags: ['Repair', 'Guides'] },
  { keywords: ['steam', 'playstation', 'xbox', 'nintendo', 'game', 'games', 'gaming', 'multiplayer', 'gamer', 'esports', 'fps', 'shooter', 'battle royale', 'loadout', 'loadouts', 'tier list', 'meta', 'fortnite', 'valorant', 'apex legends', 'battlefield', 'counter strike', 'league of legends'], categoryHints: ['gaming', 'games'], tags: ['Games', 'Gaming'] },
  { keywords: ['call of duty', 'cod', 'warzone', 'modern warfare', 'black ops', 'mw2', 'mw3', 'mw4', 'bo6', 'bo7', 'dmz', 'verdansk', 'camo', 'camos'], categoryHints: ['call of duty'], tags: ['Call of Duty', 'Warzone'] },
  { keywords: ['mod', 'mods', 'modding', 'nexusmods'], categoryHints: ['game modding', 'modding'], tags: ['Modding', 'Mods'] },
  { keywords: ['emulator', 'emulators', 'emulation', 'rom', 'roms', 'retro', 'bios'], categoryHints: ['emulators', 'emulation'], tags: ['Emulator', 'Emulation'] },
  { keywords: ['game key', 'game keys', 'cd key', 'key shop', 'cheap games', 'gift card'], categoryHints: ['keys shops', 'keys'], tags: ['Games', 'Keys', 'Deals'] },
  { keywords: ['amazon', 'ebay', 'etsy', 'aliexpress', 'shop', 'shopping', 'store', 'buy', 'marketplace', 'deals'], categoryHints: ['shopping', 'stores'], tags: ['Shopping'] },
  { keywords: ['torrent', 'torrents', 'magnet', 'tracker', 'qbittorrent'], categoryHints: ['torrent', 'piracy'], tags: ['Torrent', 'Piracy'] },
  { keywords: ['piracy', 'pirate', 'warez', 'cracked', 'repack', 'repacks', 'free download', 'ddl', 'usenet'], categoryHints: ['piracy'], tags: ['Piracy', 'Download'] },
  { keywords: ['extension', 'extensions', 'chrome web store', 'firefox add', 'addon', 'add-on', 'userscript', 'userscripts'], categoryHints: ['browser extensions', 'extensions'], tags: ['Browser', 'Extension'] },
  { keywords: ['wallpaper', 'wallpapers', 'theme', 'themes', 'rainmeter', 'customize', 'customization', 'desktop', 'taskbar', 'cursor'], categoryHints: ['desktop customization', 'customization'], tags: ['Customization', 'Desktop'] },
  { keywords: ['pdf'], categoryHints: ['pdf'], tags: ['PDF'] },
  { keywords: ['convert', 'converter', 'conversion', 'file format', 'compress', 'compressor'], categoryHints: ['file conversion', 'conversion'], tags: ['Converter', 'Files'] },
  { keywords: ['hardware', 'pc build', 'gpu', 'cpu', 'benchmark', 'drivers', 'pc parts'], categoryHints: ['pc', 'hardware'], tags: ['PC', 'Hardware'] },
  { keywords: ['hosting', 'host', 'deploy', 'domain', 'domains', 'server', 'vps', 'cdn'], categoryHints: ['web hosting', 'hosting'], tags: ['Hosting', 'Web'] },
  { keywords: ['book', 'books', 'ebook', 'ebooks', 'reading', 'novel', 'manga', 'comics'], categoryHints: ['books', 'reading'], tags: ['Books', 'Reading'] },
  { keywords: ['money', 'earn', 'income', 'side hustle', 'freelance', 'passive income'], categoryHints: ['side hustles', 'money'], tags: ['Money', 'Side Hustle'] },
  { keywords: ['software', 'download', 'windows', 'app', 'apps', 'open source', 'desktop app'], categoryHints: ['software', 'tools'], tags: ['Software'] },
  { keywords: ['tool', 'tools', 'utility', 'utilities', 'online tool', 'free tool'], categoryHints: ['tools', 'general utilities', 'utilities'], tags: ['Tools', 'Utilities'] },
  { keywords: ['reddit', 'forum', 'community', 'discord', 'social'], categoryHints: ['social', 'community', 'subreddits'], tags: ['Community'] },
  { keywords: ['wikipedia', 'dictionary', 'encyclopedia', 'reference', 'documentation', 'docs', 'wiki'], categoryHints: ['reference', 'documentation'], tags: ['Reference'] },
]

const STOPWORDS = new Set(
  'a an and are as at be by can for from has have how in into is it its of on or our that the their this to with you your all any more most new no not one only out over so than then they them use used using via was we what when where which who will www com org net io app https http html php free online best'.split(' '),
)

const stem = (word: string) => {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1)
  return word
}

export const tokenize = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((word) => word.length >= 2 && !STOPWORDS.has(word))
    .map(stem)

const normalizePhrase = (value: string) => tokenize(value).join(' ')

// The text looks like it contains the phrase, as whole words.
const containsPhrase = (normalizedText: string, phrase: string) => {
  const normalized = normalizePhrase(phrase)
  return normalized.length > 0 && ` ${normalizedText} `.includes(` ${normalized} `)
}

type WeightedText = { text: string; weight: number }

const addTokens = (vector: Map<string, number>, parts: WeightedText[]) => {
  parts.forEach(({ text, weight }) => {
    tokenize(text).forEach((token) => {
      vector.set(token, (vector.get(token) ?? 0) + weight)
    })
  })
  return vector
}

const SHARED_HOSTS =
  /(^|\.)(reddit\.com|github\.com|gitlab\.com|youtube\.com|medium\.com|discord\.(gg|com)|x\.com|twitter\.com|google\.com|sites\.google\.com|notion\.site|itch\.io|greasyfork\.org|chromewebstore\.google\.com|addons\.mozilla\.org)$/

// Hostnames and paths say a lot about a link: "printables.com" or
// "reddit.com/r/Piracy". Sites under the same domain share the domain token.
const urlParts = (url: string): WeightedText[] => {
  const hostname = getWebsiteHostname(url)
  if (!hostname) return []

  // On hosts full of unrelated pages, the path says more than the domain.
  const shared = SHARED_HOSTS.test(hostname)

  const parts: WeightedText[] = [
    { text: `domain${hostname.replace(/[^a-z0-9]/g, '')}`, weight: shared ? 0.5 : 2 },
    { text: splitCompound(hostnameCore(hostname)), weight: shared ? 0.5 : 2 },
  ]

  try {
    const path = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).pathname
    const segments = path.split('/').filter(Boolean).slice(0, 3)
    parts.push({ text: segments.map(splitCompound).join(' '), weight: shared ? 2 : 1 })
  } catch {
    // Hostname alone is fine.
  }

  return parts
}

type IndexedSite = {
  site: Website
  vector: Map<string, number>
  norm: number
}

export type LibraryIndex = {
  sites: IndexedSite[]
  idf: Map<string, number>
  // Every tag the user has used, keyed by lowercase, in their own casing.
  tags: Map<string, { label: string; count: number }>
}

const weighVector = (raw: Map<string, number>, idf: Map<string, number>, fallbackIdf: number) => {
  const vector = new Map<string, number>()
  let sum = 0
  raw.forEach((count, token) => {
    const weight = (1 + Math.log(count)) * (idf.get(token) ?? fallbackIdf)
    vector.set(token, weight)
    sum += weight * weight
  })
  return { vector, norm: Math.sqrt(sum) }
}

export const buildLibraryIndex = (websites: Website[]): LibraryIndex => {
  const rawVectors = websites.map((site) =>
    addTokens(new Map(), [
      { text: site.name, weight: 2 },
      { text: site.description, weight: 1 },
      { text: site.tags.join(' '), weight: 2 },
      ...urlParts(site.url),
    ]),
  )

  const documentFrequency = new Map<string, number>()
  rawVectors.forEach((vector) => {
    vector.forEach((_, token) => {
      documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1)
    })
  })

  const total = websites.length
  const idf = new Map<string, number>()
  documentFrequency.forEach((frequency, token) => {
    idf.set(token, Math.log((total + 1) / (frequency + 0.5)))
  })

  const fallbackIdf = Math.log(total + 1)
  const sites = websites.map((site, index) => ({
    site,
    ...weighVector(rawVectors[index], idf, fallbackIdf),
  }))

  const tags = new Map<string, { label: string; count: number }>()
  websites.forEach((site) =>
    site.tags.forEach((tag) => {
      const key = tag.trim().toLowerCase()
      if (!key) return
      const existing = tags.get(key)
      tags.set(key, { label: existing?.label ?? tag.trim(), count: (existing?.count ?? 0) + 1 })
    }),
  )

  return { sites, idf, tags }
}

export type OrganizeInput = {
  url: string
  name: string
  description: string
  info: SiteInfo | null
  // Ignore this saved site, e.g. the one being edited.
  excludeId?: number | null
}

export type Organization = {
  category: string
  tags: string[]
  // Saved sites that drove the choice, most similar first.
  similarSites: string[]
  confidence: 'high' | 'medium' | 'low' | 'none'
}

const MAX_TAGS = 5
const NEIGHBOURS = 8

export const organizeWebsite = (
  input: OrganizeInput,
  index: LibraryIndex,
  categories: Category[],
): Organization => {
  const hostname = getWebsiteHostname(input.url)
  if (!hostname) {
    return { category: 'Uncategorized', tags: [], similarSites: [], confidence: 'none' }
  }

  const info = input.info

  const fullText = normalizePhrase(
    [
      input.name,
      input.description,
      info?.title,
      info?.description,
      (info?.keywords ?? []).join(' '),
      info?.text?.slice(0, 600),
      hostname,
    ].join(' '),
  )
  // Title, description and keywords count for more than body text.
  const headlineText = normalizePhrase(
    [input.name, input.description, info?.title, info?.description, (info?.keywords ?? []).join(' '), hostnameCore(hostname)].join(' '),
  )

  const squashedHeadline = headlineText.replace(/ /g, '')

  const matchedRules = classificationRules
    .map((rule) => ({
      rule,
      score: rule.keywords.reduce(
        (score, keyword) =>
          score + (containsPhrase(headlineText, keyword) ? 1 : containsPhrase(fullText, keyword) ? 0.3 : 0),
        0,
      ),
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)

  // What the rules recognise is added to the search, so "Warzone" also finds
  // saved sites described as "Call of Duty".
  const recognised = matchedRules
    .slice(0, 3)
    .flatMap(({ rule, score }) => (score >= 1 ? [rule.categoryHints[0], ...rule.tags] : []))
    .join(' ')

  const queryRaw = addTokens(new Map(), [
    { text: input.name || info?.name || '', weight: 2 },
    { text: input.description || info?.description || '', weight: 1 },
    { text: info?.title ?? '', weight: 1 },
    { text: (info?.keywords ?? []).join(' '), weight: 2 },
    { text: info?.text ?? '', weight: 0.15 },
    { text: recognised, weight: 1 },
    ...urlParts(input.url),
  ])

  // Words the user never used are still informative, but less proven.
  const { vector: query, norm: queryNorm } = weighVector(
    queryRaw,
    index.idf,
    Math.log(index.sites.length + 1) * 0.5,
  )

  /* Nearest saved sites ------------------------------------------- */
  const neighbours = queryNorm === 0
    ? []
    : index.sites
        .filter(({ site }) => site.id !== input.excludeId)
        .map((entry) => {
          let dot = 0
          query.forEach((weight, token) => {
            const other = entry.vector.get(token)
            if (other) dot += weight * other
          })
          return { entry, similarity: entry.norm ? dot / (queryNorm * entry.norm) : 0 }
        })
        .filter((item) => item.similarity > 0.04)
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, NEIGHBOURS)

  /* Category scores ------------------------------------------------- */
  const usable = categories.filter((item) => item.name !== 'Uncategorized')
  const categoryScores = new Map<string, number>()
  const addScore = (name: string, value: number) =>
    categoryScores.set(name, (categoryScores.get(name) ?? 0) + value)

  // Per category, the best match counts fully and each further one less, so
  // a big category does not win just by having many loosely similar sites.
  const seenPerCategory = new Map<string, number>()
  neighbours.forEach(({ entry, similarity }) => {
    const name = entry.site.category
    if (!usable.some((item) => item.name === name)) return
    const seen = seenPerCategory.get(name) ?? 0
    seenPerCategory.set(name, seen + 1)
    addScore(name, similarity * [1, 0.5, 0.25, 0.12][Math.min(seen, 3)])
  })

  usable.forEach((category) => {
    const categoryName = normalizePhrase(category.name)
    if (!categoryName) return

    // The category's own name appears in the page details ("PDF Tools").
    const nameWords = categoryName.split(' ').filter((word) => !['tool', 'site', 'general'].includes(word))
    const nameHits = nameWords.filter((word) => containsPhrase(headlineText, word)).length
    if (nameWords.length > 0 && nameHits > 0) {
      addScore(category.name, 0.25 * (nameHits / nameWords.length))
    }

    // Run-together names such as "r/3Dprinting" or "pdftools.com".
    const squashedName = nameWords.join('')
    if (squashedName.length >= 5 && squashedHeadline.includes(squashedName) && nameWords.length > 1) {
      addScore(category.name, 0.8)
    }

    matchedRules.slice(0, 3).forEach(({ rule, score }) => {
      const hints = rule.categoryHints.map(normalizePhrase)
      const exact = hints.includes(categoryName)
      const hinted = exact || hints.some((hint) => ` ${categoryName} `.includes(` ${hint} `))
      // A rule naming a subcategory exactly ("Call of Duty") is the most specific match.
      const weight = exact && category.parent ? 0.15 : 0.06
      if (hinted) addScore(category.name, weight * Math.min(score, 3))
    })
  })

  // A child category also supports its parent a little, so "Torrent Sites"
  // evidence is not lost when the parent "Piracy" is the closer fit.
  const childBoosts: [string, number][] = []
  usable.forEach((category) => {
    if (category.parent && categoryScores.has(category.name)) {
      childBoosts.push([category.parent, (categoryScores.get(category.name) ?? 0) * 0.25])
    }
  })
  childBoosts.forEach(([parent, value]) => {
    if (usable.some((item) => item.name === parent)) addScore(parent, value)
  })

  const ranked = [...categoryScores.entries()].sort((a, b) => b[1] - a[1])
  const [best] = ranked
  const bestScore = best?.[1] ?? 0
  const category = best && bestScore >= 0.08 ? best[0] : 'Uncategorized'
  const confidence: Organization['confidence'] =
    category === 'Uncategorized'
      ? 'none'
      : bestScore >= 0.45
        ? 'high'
        : bestScore >= 0.2
          ? 'medium'
          : 'low'

  /* Tags ------------------------------------------------------------ */
  const tagScores = new Map<string, number>()
  // "3dprinting" from a URL is the user's existing "3D Printing" tag.
  const knownBySquashed = new Map<string, string>()
  index.tags.forEach((_, key) => knownBySquashed.set(key.replace(/[^a-z0-9]/g, ''), key))

  const addTag = (label: string, value: number) => {
    const raw = label.trim().toLowerCase()
    const key = knownBySquashed.get(raw.replace(/[^a-z0-9]/g, '')) ?? raw
    if (!key || key.length > 30) return
    tagScores.set(key, (tagScores.get(key) ?? 0) + value)
  }

  // Tags the user already uses that are named in the page details.
  index.tags.forEach((_, key) => {
    if (containsPhrase(headlineText, key)) addTag(key, 1)
    else if (containsPhrase(fullText, key)) addTag(key, 0.35)
  })

  // Tags shared by similar saved sites, especially in the chosen category.
  neighbours.forEach(({ entry, similarity }) => {
    const sameCategory = entry.site.category === category
    entry.site.tags.forEach((tag) => addTag(tag, similarity * (sameCategory ? 1.6 : 0.4)))
  })

  matchedRules.slice(0, 2).forEach(({ rule }) => {
    rule.tags.forEach((tag) => addTag(tag, 0.3))
  })

  // Page keywords and GitHub topics that are short and specific.
  ;(info?.keywords ?? []).slice(0, 8).forEach((keyword) => {
    if (keyword.split(' ').length <= 3) addTag(keyword, 0.4)
  })

  const label = (key: string) => {
    const known = index.tags.get(key)
    if (known) return known.label
    return key.length <= 3 && !/\d/.test(key) ? key.toUpperCase() : capitalizeWords(key)
  }

  const chosen: string[] = []
  const chosenStems = new Set<string>()
  ;[...tagScores.entries()]
    .filter(([, score]) => score >= 0.3)
    .sort((a, b) => b[1] - a[1] || (index.tags.get(b[0])?.count ?? 0) - (index.tags.get(a[0])?.count ?? 0))
    .forEach(([key]) => {
      if (chosen.length >= MAX_TAGS) return
      // Skip "Game" when "Games" is already in.
      const stemKey = normalizePhrase(key)
      if (!stemKey || chosenStems.has(stemKey)) return
      chosenStems.add(stemKey)
      chosen.push(label(key))
    })

  return {
    category,
    tags: chosen,
    similarSites: neighbours
      .filter(({ entry }) => entry.site.category === category)
      .slice(0, 3)
      .map(({ entry }) => entry.site.name),
    confidence,
  }
}
