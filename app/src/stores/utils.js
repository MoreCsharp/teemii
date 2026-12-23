import libraryAPI from '@/api/library'
import { useUserInterfaceStore } from '@/stores/userInterfaceStore.js'

function convertToHex (rgb) {
  return '#' + rgb.map(x => x.toString(16).padStart(2, '0')).join('')
}

function convertToRGB (hex) {
  const trimmedHex = hex.startsWith('#') ? hex.substring(1) : hex

  const r = parseInt(trimmedHex.substring(0, 2), 16)
  const g = parseInt(trimmedHex.substring(2, 4), 16)
  const b = parseInt(trimmedHex.substring(4, 6), 16)

  return [r, g, b]
}

function secureRandom () {
  const buffer = new Uint32Array(1)
  window.crypto.getRandomValues(buffer)
  return buffer[0] / (0xFFFFFFFF + 1)
}

export default {
  isR18 (rating, genres) {
    const adultGenres = ['hentai', 'smut', 'yaoi', 'yuri', 'lolicon', 'adult', 'josei']

    const isAdultRating = typeof rating === 'string' && rating.toLowerCase() === 'pornographic'

    const hasAdultGenre = Array.isArray(genres) && genres.some(genre =>
      typeof genre === 'string' && adultGenres.includes(genre.toLowerCase())
    )

    return isAdultRating || hasAdultGenre
  },

  shuffleArray (array) {
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(secureRandom() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]]
    }
  },

  generateColor (colorStart, colorEnd, colorCount) {
    // const [cs, ce] = generateRandomComplementaryColors()

    const start = convertToRGB(colorStart)
    const end = convertToRGB(colorEnd)

    const saida = []
    let alpha = 0.0

    for (let i = 0; i < colorCount; i++) {
      alpha += (1.0 / colorCount)
      const c = [
        Math.round(start[0] * alpha + (1 - alpha) * end[0]),
        Math.round(start[1] * alpha + (1 - alpha) * end[1]),
        Math.round(start[2] * alpha + (1 - alpha) * end[2])
      ]
      saida.push(convertToHex(c))
    }

    return saida
  },

  getChapterCoverPage (id, state) {
    return `/api/v1/chapters/${id}/cover?t=${state}`
  },

  getChapterRouterTo (chapter) {
    if (chapter.state === 3) {
      const progress = Number(chapter.readProgress)
      const pages = Number(chapter.pages)
      let page = 1
      if (!isNaN(progress) && !isNaN(pages) && pages > 0 && progress > 0) {
        page = Math.round((progress * pages) / 100)
      }
      if (!page || isNaN(page) || page < 1) page = 1
      return {
        name: 'Chapter', params: { id: chapter.id, page }
      }
    } else {
      return { name: null, params: {} }
    }
  },

  async deleteManga (mangaId) {
    await libraryAPI.deleteManga(mangaId)
  },

  getMangaCover (id, w, h, type = 'cover', state = 0) {
    return `/api/v1/mangas/${id}/cover?width=${w}&height=${w}&type=${type}&s=${state}`
  },

  getMangaRouterTo (manga) {
    return {
      name: 'Manga', params: { id: manga.id, page: 1 }
    }
  },

  formatAuthor (author) {
    if (!author) return ''
    if (typeof author === 'string') return author
    if (typeof author === 'object') {
      if (typeof author.name === 'string' && author.name.trim()) return author.name
      if (typeof author.label === 'string') return author.label
    }
    return ''
  },

  formatAuthors (authors) {
    if (!Array.isArray(authors)) return ''
    return authors.map(a => this.formatAuthor(a)).filter(Boolean).join(', ')
  },

  getMangaDescription (manga) {
    const UserInterfaceStore = useUserInterfaceStore()
    const lang = UserInterfaceStore.userLanguage || 'en'

    const pickFrom = (obj) => {
      if (!obj) return ''
      if (typeof obj === 'string') return obj.trim()
      if (typeof obj !== 'object') return ''
      const keys = Object.keys(obj)
      // 1) 当前语言匹配：zh-CN 同时匹配 zh_CN / zh_CN_* / zh
      const langVariants = [lang, lang.replace(/-/g, '_')]
      const baseLang = lang.split(/[-_]/)[0]
      if (baseLang && !langVariants.includes(baseLang)) langVariants.push(baseLang)
      for (const variant of langVariants) {
        const exact = keys.find(key => key === variant)
        if (exact && typeof obj[exact] === 'string' && obj[exact].trim()) return obj[exact].trim()
        const prefixed = keys.find(key => key.startsWith(variant + '_'))
        if (prefixed && typeof obj[prefixed] === 'string' && obj[prefixed].trim()) return obj[prefixed].trim()
      }
      // 2) 英文回退
      for (const fallback of ['en_us', 'en', 'en_US']) {
        if (typeof obj[fallback] === 'string' && obj[fallback].trim()) return obj[fallback].trim()
      }
      // 3) 首个非空值
      const firstNonEmpty = keys.map(k => obj[k]).find(v => typeof v === 'string' && v.trim())
      return firstNonEmpty ? firstNonEmpty.trim() : ''
    }

    return pickFrom(manga?.description) || pickFrom(manga?.synopsis) || 'No description available.'
  },

  getMangaHREF (manga) {
    return `/mangas/${manga.id}/1`
  },

  getMangaSearchRouterTo (manga) {
    return {
      name: 'Search', params: { q: manga.title || manga.altTitles }
    }
  },

  mapMangaToSlide (manga, variant = 'primary') {
    return {
      id: `${manga.id}`,
      to: { name: 'Manga', params: { id: manga.id, page: 1 } },
      title: manga.canonicalTitle,
      image: `/api/v1/mangas/${manga.id}/cover?width=240&height=360&type=cover&s=${manga.state}`,
      progress: manga.readProgress,
      tags: manga.genres,
      state: parseInt(manga.state),
      variant
    }
  },

  // macro for comparing 2 dates and returning the diff for sorting
  compareDates (a, b, direction = 'asc') {
    const dA = new Date(a)
    const dB = new Date(b)
    return direction === 'asc' ? (dA - dB) : (dB - dA)
  },

  filterBySearchText (manga, searchText) {
    const term = String(searchText || '').trim().toLowerCase()
    if (!term) return true

    const candidates = []
    if (manga?.canonicalTitle) candidates.push(manga.canonicalTitle)
    if (manga?.primaryAltTitle) candidates.push(manga.primaryAltTitle)
    if (manga?.title) candidates.push(manga.title)
    if (Array.isArray(manga?.authors)) {
      manga.authors.forEach(a => {
        const name = typeof a === 'string' ? a : (a?.name || '')
        if (name) candidates.push(name)
      })
    }
    if (Array.isArray(manga?.genres)) candidates.push(...manga.genres)
    if (Array.isArray(manga?.tags)) candidates.push(...manga.tags)

    return candidates.some(v => String(v || '').toLowerCase().includes(term))
  },

  filterByYears (manga, years) {
    const [minYear, maxYear] = years
    return manga.startYear >= minYear && manga.startYear <= maxYear
  },

  filterByScores (manga, scores) {
    const [minScore, maxScore] = scores
    const score = manga.score || 0
    return (!minScore || score >= minScore) && (!maxScore || score <= maxScore)
  },

  filterByGenres (manga, genres) {
    return genres.some(genre => manga.genres.includes(genre))
  },

  filterByTypes (manga, types) {
    return types.includes(manga.publicationDemographics)
  },

  sortMangas (mangas, orderByField, orderByDirection) {
    return mangas.sort((a, b) => {
      if (a[orderByField] < b[orderByField]) return orderByDirection === 'asc' ? -1 : 1
      if (a[orderByField] > b[orderByField]) return orderByDirection === 'asc' ? 1 : -1
      return 0
    })
  }
}
