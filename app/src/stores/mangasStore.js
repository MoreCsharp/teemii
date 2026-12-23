import { defineStore } from 'pinia'
import libraryAPI from '@/api/library'
import logger from '@/utils/logger'
import helpers from '@/stores/utils'

const TTL = 1000 * 60 * 60 // 1 hour

// 空值安全的排序辅助：标题走自然序，日期缺省视为 0，年份缺省排在最后
function toTimestamp (value) {
  if (!value) return 0
  const time = new Date(value).getTime()
  return Number.isFinite(time) ? time : 0
}

function toYear (value) {
  const year = Number(value)
  return Number.isFinite(year) && String(value ?? '').trim() !== '' ? year : null
}

function sortMangasByField (mangas, orderByField = 'canonicalTitle', orderBy = 'asc') {
  const direction = orderBy === 'desc' ? -1 : 1
  const list = [...mangas]
  const compareText = (a, b) => String(a || '').localeCompare(String(b || ''), undefined, { numeric: true, sensitivity: 'base' })

  return list.sort((a, b) => {
    if (orderByField === 'createdAt' || orderByField === 'lastRead') {
      return (toTimestamp(a[orderByField]) - toTimestamp(b[orderByField])) * direction
    }
    if (orderByField === 'startYear') {
      const yearA = toYear(a.startYear)
      const yearB = toYear(b.startYear)
      // 没有年份的漫画永远排在末尾，不随升降序翻转
      if (yearA === null && yearB === null) return 0
      if (yearA === null) return 1
      if (yearB === null) return -1
      return (yearA - yearB) * direction
    }
    if (orderByField === 'canonicalTitle') {
      return compareText(a.canonicalTitle, b.canonicalTitle) * direction
    }
    const valueA = a[orderByField]
    const valueB = b[orderByField]
    if (valueA == null && valueB == null) return 0
    if (valueA == null) return 1
    if (valueB == null) return -1
    if (typeof valueA === 'number' && typeof valueB === 'number') return (valueA - valueB) * direction
    return compareText(valueA, valueB) * direction
  })
}

/**
 * @typedef mangaStore
 * @type { actions | getters | state | import('pinia').Store }
 */
/**
 * @typedef useMangaStore
 * @type function
 * @param {import('pinia').Pinia | null | undefined} [pinia] - Pinia instance to retrieve the store
 * @param {import('pinia').StoreGeneric} [hot] - dev only hot module replacement
 * @returns mangaStore
 */
/**
 * @type useMangaStore
 */
export const useMangaStore = defineStore('manga', {
  state: () => ({
    // current context as seen by the user
    manga: null,
    lastManga: null,
    diskSize: 0,
    suggestions: [],
    chapters: [],
    lastChapters: [],
    chapterCount: 0,
    ownedChapters: 0,
    // collection
    mangas: [],
    mangasUnread: [],
    mangasRead: [],
    mangasLastAdded: [],
    mangasLastPublished: [],
    mangasTopRead: [],
    randomMangas: [],
    mangaCount: 0,
    // helpers for filtering
    yearsMinMax: [],
    years: [],
    scoresMinMax: [],
    scores: [],
    // common store properties
    isLoading: false,
    updatedAt: null
  }),
  getters: {
    getLastManga: (state) => {
      if (!state.lastManga) {
        return state.manga
      } else {
        return state.lastManga
      }
    },
    getRandomMangas: (state) => {
      return state.randomMangas
    },
    getMangasTopRead: (state) => {
      return state.mangasTopRead
    },
    getMangasFiltered: (state) => (filters = {}) => {
      const readStatus = filters.readStatus || 'all'
      const matchesReadStatus = (manga) => {
        const progress = Number(manga.readProgress) || 0
        const readed = Boolean(manga.readed)
        if (readStatus === 'unread') return progress <= 0 && !readed
        if (readStatus === 'completed') return readed || progress >= 100
        if (readStatus === 'reading') return progress > 0 && progress < 100 && !readed
        return true
      }
      // 年份区间只在两端都是有限数字、且漫画自身有 startYear 时才参与过滤
      const validYearRange = Array.isArray(filters.years) &&
        filters.years.length === 2 &&
        filters.years.every(y => y !== null && y !== '' && Number.isFinite(Number(y)))
      const minYear = validYearRange ? Number(filters.years[0]) : null
      const maxYear = validYearRange ? Number(filters.years[1]) : null

      const filteredMangas = state.mangas.filter(manga => {
        let isFiltered = true
        if (filters.searchText?.trim().length > 0) {
          isFiltered &&= helpers.filterBySearchText(manga, filters.searchText)
        }
        if (validYearRange && manga.startYear !== null && manga.startYear !== undefined && manga.startYear !== '') {
          const year = Number(manga.startYear)
          isFiltered &&= Number.isFinite(year) && year >= minYear && year <= maxYear
        }
        if (filters.genres?.length > 0) {
          isFiltered &&= helpers.filterByGenres(manga, filters.genres)
        }
        if (readStatus !== 'all') {
          isFiltered &&= matchesReadStatus(manga)
        }
        return isFiltered
      })
      return sortMangasByField(filteredMangas, filters.orderByField, filters.orderBy)
    },
    getAvailableGenres: (state) => {
      const genres = new Set()
      state.mangas.forEach(manga => {
        (manga.genres || []).forEach(genre => {
          if (typeof genre === 'string' && genre.trim()) genres.add(genre.trim())
        })
      })
      return [...genres].sort((a, b) => a.localeCompare(b))
    },
    getScores: (state) => {
      return state.scores
    },
    getScoresMinMAX: (state) => {
      return state.scoresMinMax
    },
    getYears: (state) => {
      return state.years
    },
    getYearsMinMAX: (state) => {
      return state.yearsMinMax
    },
    getMangaCount: (state) => {
      return state.mangaCount
    },
    getLastPublishedMangas: (state) => {
      return state.mangasLastPublished.map((m) => {
        return helpers.mapMangaToSlide(m)
      })
    },
    getLastAddedMangas: (state) => (variant = 'primary') => {
      return state.mangasLastAdded.map((m) => {
        return helpers.mapMangaToSlide(m, variant)
      })
    },
    getMangasRead: (state) => (variant = 'primary') => {
      return state.mangasRead.map((m) => {
        return helpers.mapMangaToSlide(m, variant)
      })
    },
    getMangasByGenre: (state) => (genreFilter) => {
      return state.mangas.map((m) => {
        return helpers.mapMangaToSlide(m)
      }).filter((m) => {
        return m.tags.includes(genreFilter)
      })
    },
    getMangaUnread: (state) => {
      return state.mangasUnread.map((m) => {
        return helpers.mapMangaToSlide(m)
      })
    },
    getMangas: (state) => {
      return state.mangas
    },
    getOwnedChapters: (state) => {
      return state.ownedChapters
    },
    getIsLoading: (state) => {
      return state.isLoading
    },
    getMangaChapterCount: (state) => {
      return state.chapterCount
    },
    getMangaLastPublishedChapters: (state) => {
      return state.lastChapters
    },
    getMangaChapters: (state) => {
      return state.chapters
    },
    getManga: (state) => {
      return state.manga
    },
    getDiskSize: (state) => {
      return state.diskSize
    },
    getSuggestions: (state) => {
      return state.suggestions.map((m) => {
        return {
          id: m.id,
          to: { name: 'Search', params: { q: m.title || m.altTitles } },
          title: m.title,
          image: m.cover,
          progress: 0,
          tags: m.genre,
          state: 2,
          variant: 'primary'
        }
      })
    }
  },
  actions: {
    async updateMangaReaded (mangaId) {
      try {
        this.manga.readed = !this.manga.readed
        const data = {
          id: mangaId,
          readed: this.manga.readed,
          readProgress: this.manga.readed ? 100 : 0
        }
        const res = await libraryAPI.postManga(mangaId, data)
        if (res.success) {
          this.updatedAt = Date.now()
        } else {
          logger.warn('API call succeeded but returned failure: ', res)
        }
      } catch (e) {
        logger.error('API call failed: ', e)
      }
    },
    async updateMangaBookmark (mangaId) {
      try {
        this.manga.bookmark = !this.manga.bookmark
        const data = {
          id: mangaId,
          bookmark: this.manga.bookmark
        }
        const res = await libraryAPI.postManga(mangaId, data)
        if (res.success) {
          this.updatedAt = Date.now()
        } else {
          logger.warn('API call succeeded but returned failure: ', res)
        }
      } catch (e) {
        logger.error('API call failed: ', e)
      }
    },
    async updateMangaMonitor (mangaId) {
      try {
        this.manga.monitor = !this.manga.monitor
        const data = {
          id: mangaId,
          monitor: this.manga.monitor
        }
        const res = await libraryAPI.postManga(mangaId, data)
        if (res.success) {
          this.updatedAt = Date.now()
        } else {
          logger.warn('API call succeeded but returned failure: ', res)
        }
      } catch (e) {
        logger.error('API call failed: ', e)
      }
    },
    async updateChapterStatus (data) {
      // the item need to be replaced in the chapters array for reactive updates
      const index = this.chapters.findIndex(c => c.id === data.chapter.id)
      const updatedChapter = data.chapter
      updatedChapter.job = data.job

      if (index !== -1) {
        this.chapters[index] = {
          ...updatedChapter
        }
      }
    },
    async prepareChapterForDownload (chapterId) {
      // lookup chapters state and change state to 1
      const chapter = this.chapters.find(c => c.id === chapterId)
      if (chapter) {
        chapter.state = 1
      }
    },
    async fetchMangas () {
      this.isLoading = true
      try {
        const res = await libraryAPI.getMangas()
        if (res.success) {
          this.updatedAt = Date.now()
          this.mangas = [...res.body]

          // 首页顶部大图轮播用的随机漫画。
          // 原来要求 manga 带 agent 刮来的 bannerImage，本地扫描的漫画没有该字段，
          // 会导致轮播整个为空；现在 banner 由扫描时就地生成，直接不设门槛。
          this.randomMangas = [...res.body]
          helpers.shuffleArray(this.randomMangas)
          this.randomMangas = this.randomMangas.slice(0, 10)

          this.mangasRead = [...res.body].filter(manga => manga.readProgress >= 1).sort((a, b) => {
            return helpers.compareDates(a.lastRead, b.lastRead, 'desc')
          })
          this.mangasUnread = [...res.body].filter(manga => manga.readProgress <= 1)
          this.mangasLastAdded = [...res.body].sort((a, b) => {
            return helpers.compareDates(a.createdAt, b.createdAt, 'desc')
          })
          this.mangasLastPublished = [...res.body].sort((a, b) => {
            return helpers.compareDates(a.lastRelease, b.lastRelease, 'desc')
          })

          this.mangaCount = res.body.length

          // get years
          const years = [...res.body].flatMap(manga => [
            parseInt(manga.startYear, 10),
            parseInt(manga.endYear, 10)
          ])
          const validYears = years.filter(year => !isNaN(year))
          if (validYears.length === 0) {
            this.yearsMinMax = []
            this.years = []
          } else {
            this.yearsMinMax = [Math.min(...validYears), Math.max(...validYears)]
            this.years = [...new Set(validYears)].sort((a, b) => a - b)
          }

          // get scores
          const scores = [...res.body].flatMap(manga => [
            Number(manga.score)
          ])

          const validScores = scores.filter(score => Number.isFinite(score))
          if (validScores.length === 0) {
            this.scoresMinMax = [0, 10]
            this.scores = []
          } else {
            this.scoresMinMax = [Math.min(...validScores), Math.max(...validScores)]
            this.scores = [...new Set(validScores)].sort((a, b) => a - b)
          }
        } else {
          logger.warn('API call succeeded but returned failure: ', res)
        }

        // get top read mangas
        this.mangasTopRead = [...this.mangas].sort((a, b) => {
          return parseInt(b.readProgress) - parseInt(a.readProgress)
        })
      } catch (e) {
        logger.error('API call failed: ', e)
      } finally {
        this.isLoading = false
      }
    },
    async fetchChapters (mangaId) {
      this.isLoading = true
      try {
        const res = await libraryAPI.getChapterManga(mangaId)
        if (res.success) {
          this.updatedAt = Date.now()
          this.chapters = res.body
          this.chapterCount = this.chapters.length

          // get last 10 chapters sorted by chapter number
          this.lastChapters = this.chapters.toSorted((a, b) => {
            return b.chapter - a.chapter
          }).slice(0, 10)

          this.ownedChapters = res.body.reduce((count, chapter) => {
            return count + (chapter.state === 3 ? 1 : 0)
          }, 0)
        } else {
          logger.warn('API call succeeded but returned failure: ', res)
        }
      } catch (e) {
        logger.error('API call failed: ', e)
      } finally {
        this.isLoading = false
      }
    },
    async fetchDiskSize (mangaId) {
      this.isLoading = true
      try {
        const res = await libraryAPI.getMangaSize(mangaId)
        if (res.success) {
          this.updatedAt = Date.now()
          this.diskSize = res.body.totalSize
        } else {
          logger.warn('API call succeeded but returned failure: ', res)
        }
      } catch (e) {
        logger.error('API call failed: ', e)
      } finally {
        this.isLoading = false
      }
    },
    async fetchManga (mangaId) {
      this.isLoading = true
      try {
        const res = await libraryAPI.getManga(mangaId)
        if (res.success) {
          this.lastManga = this.manga
          this.updatedAt = Date.now()
          this.manga = res.body
          // remove links from description (description/synopsis 可能为空或缺少 en_us/fr_fr)
          this.manga.description = this.manga.description || {}
          this.manga.synopsis = this.manga.synopsis || {}
          const stripLinks = (text) => {
            if (typeof text !== 'string') return ''
            return text.replace(/https?:\/\/\S+/g, '')
          }
          this.manga.description.en = stripLinks(this.manga.description.en_us || this.manga.description.en || '')
          this.manga.description.fr = stripLinks(this.manga.description.fr_fr || this.manga.description.fr || '')

          this.suggestions = []
        } else {
          logger.warn('API call succeeded but returned failure: ', res)
        }
      } catch (e) {
        logger.error('API call failed: ', e)
      } finally {
        this.isLoading = false
      }
    },
  }
})
