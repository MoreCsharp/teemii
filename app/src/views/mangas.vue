<template>
  <div v-show="isLoaded" class="container mx-auto w-full px-4 sm:px-6 lg:px-8">
    <div v-show="mangaCount<1" class="flex h-screen flex-col items-center justify-center">
      <div class="text-center">
        <img src="/assets/images/empty.png" alt="Empty Shelf" class="mx-auto mb-6 h-52 w-52">
        <h1 class="mb-4 text-2xl font-medium tracking-tight text-main-500 dark:text-light-400 sm:text-4xl">
          {{ t('empty.title') }}
        </h1>
        <p class="mb-6 mt-0.5 flex items-center pt-4 font-medium text-main-400 dark:text-light-500">
          {{ t('empty.subtitle') }}
        </p>
        <router-link to="/library"
                     class="inline-block rounded-md bg-accent-500 px-6 py-3 text-lg text-white dark:bg-darkAccent-500 dark:text-light-100">
          {{ t('navigation.library') }}
        </router-link>
      </div>
    </div>
  </div>

  <div class="container mx-auto" v-if="mangaCount>0 && !storeIsLoading && isLoaded">
    <div
        class="sticky left-0 top-0 z-20 mx-auto mb-8 w-full rounded-b-lg border-b border-main-200/80 bg-white/85 px-4 backdrop-blur-xl transition-all duration-100 dark:border-darkMain-300/40 dark:bg-darkMain-800/85 sm:px-6 lg:px-8">
      <div class="grid w-full pt-4 sm:grid-cols-3 ">
        <div class="hidden sm:flex">
          <div class="flex items-center">
            <div class="flex-none">
              <h1 class="text-lg font-semibold text-main-900 dark:text-light-100"> {{ t('navigation.collection') }} </h1>
              <p class="mt-1 text-xs tracking-tight text-main-500 dark:text-light-600"><b>{{ mangaCount }}</b> {{ t('general.mangas') }}
              </p>
            </div>
          </div>
        </div>
        <div>
          <nav class="navbar col-start-2 col-end-3 flex w-full justify-center" aria-label="tabs">
            <div class="sm:hidden">
              <label for="tabs" class="sr-only">Select a tab</label>
              <select id="tabs" name="tabs" @change="toggleTabs($event.target.selectedIndex)"
                      class="block w-full rounded-md border-main-300 py-2 pl-3 pr-10 text-base
                    focus:border-accent-500 focus:outline-none focus:ring-accent-500 dark:border-darkLight-400 focus:dark:bg-darkAccent-500
                    focus:dark:ring-darkAccent-500 sm:text-sm">
                <option v-for="(tab, index) in tabs" :key="index" :selected="tab.current">{{ tab.name }}</option>
              </select>
            </div>
            <div class="hidden sm:block">
              <div class="border-b border-accent-200 dark:border-darkAccent-700">
                <nav class="-mb-px flex space-x-8" aria-label="Tabs">
                  <a v-for="tab in tabs" :key="tab.name" href="#"
                     :class="[tab.current ? 'border-accent-500 text-accent-600 dark:border-darkAccent-400 dark:text-darkAccent-400' :
                    'border-transparent text-main-500 hover:border-accent-300 hover:text-main-700 dark:text-darkAccent-700 hover:dark:border-darkAccent-300 hover:dark:text-darkAccent-300',
                    'whitespace-nowrap border-b-2 px-1 py-4 text-sm font-medium']"
                     :aria-current="tab.current ? 'page' : undefined"
                     @click.prevent="toggleTabs(tab.index)"
                  >
                    {{ tab.name }}
                  </a>
                </nav>
              </div>
            </div>
          </nav>
        </div>
      </div>

      <!-- 书库顶部栏：实时搜索 + 阅读状态胶囊 + 排序，全部常驻可见 -->
      <div v-if="tabs[0].current" class="pb-4 pt-4">
        <div class="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div class="min-w-0 flex-1">
            <TBaseInput
                v-model="filters.searchText"
                :placeholder="t('mangas.search_placeholder')"
                iconLeft="MagnifyingGlassIcon"
                @input="onSearched"
            />
          </div>

          <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Read status">
            <button v-for="status in readStatusOptions" :key="status.value" type="button"
                    class="rounded-full px-3 py-1.5 text-xs font-semibold transition-colors"
                    :class="filters.readStatus === status.value
                      ? 'bg-accent-500 text-white dark:bg-darkAccent-500 dark:text-light-100'
                      : 'bg-light-400 text-main-600 hover:bg-accent-100 dark:bg-darkMain-500 dark:text-light-400 dark:hover:bg-darkAccent-700'"
                    @click="setReadStatus(status.value)">
              {{ t(status.label) }}
            </button>
          </div>

          <div class="flex items-center gap-2">
            <select v-model="filters.orderByField" aria-label="Sort by"
                    @change="onSearched"
                    class="rounded-md border border-main-300 bg-white py-1.5 pl-3 pr-8 text-xs font-medium
                    text-main-600 focus:border-accent-500 focus:outline-none focus:ring-accent-500
                    dark:border-darkLight-400 dark:bg-darkMain-500 dark:text-light-300">
              <option v-for="option in sortOptions" :key="option.value" :value="option.value">
                {{ t(option.label) }}
              </option>
            </select>
            <button type="button"
                    class="inline-flex items-center gap-1 rounded-md bg-light-400 px-2 py-1.5 text-xs font-semibold text-main-600
                    hover:bg-accent-100 dark:bg-darkMain-500 dark:text-light-400 dark:hover:bg-darkAccent-700"
                    :title="t(getSearchOrderBy ? 'manga.sort_asc' : 'manga.sort_desc')"
                    @click="sortData">
              <component :is="heroIcons[getSearchOrderBy ? 'BarsArrowUpIcon' : 'BarsArrowDownIcon']" class="h-4 w-4"/>
              <span class="hidden sm:inline">{{ t(getSearchOrderBy ? 'manga.sort_asc' : 'manga.sort_desc') }}</span>
            </button>
          </div>
        </div>

        <!-- 更多筛选：只有存在类型标签或年份范围时才出现 -->
        <div v-if="hasExtraFilters || (hasYearRange && yearsFilterActive)" class="mt-3">
          <button type="button"
                  class="inline-flex items-center gap-2 rounded-md bg-light-400 px-2 py-1 text-xs font-semibold text-main-600
                  dark:bg-darkMain-500 dark:text-light-400"
                  :aria-expanded="showMoreFilters" @click="showMoreFilters = !showMoreFilters">
            <span>{{ t('general.filters') }}</span>
            <TBaseIcon :solid="true" name="AdjustmentsHorizontalIcon" aria-hidden="true"
                       class="h-4 w-4 text-accent-700 dark:text-darkAccent-400"/>
            <span v-if="activeExtraFilterCount > 0"
                  class="rounded-full bg-accent-500 px-1.5 text-[10px] font-bold text-white dark:bg-darkAccent-500">
              {{ activeExtraFilterCount }}
            </span>
            <component :is="heroIcons[showMoreFilters ? 'ChevronUpIcon' : 'ChevronDownIcon']" class="h-4 w-4"/>
          </button>

          <div v-show="showMoreFilters"
               class="mt-2 flex flex-col gap-4 rounded-lg bg-light-400 p-4 dark:bg-darkMain-500 md:flex-row md:items-end">
            <TBaseInputGroup v-if="availableGenres.length > 0" :label="t('general.genres')" class="min-w-0 flex-1">
              <div class="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
                <button v-for="genre in availableGenres" :key="genre" type="button"
                        class="rounded-full px-2.5 py-1 text-xs transition-colors"
                        :class="filters.genres.includes(genre)
                          ? 'bg-accent-500 font-semibold text-white dark:bg-darkAccent-500'
                          : 'bg-white text-main-600 hover:bg-accent-100 dark:bg-darkMain-700 dark:text-light-400'"
                        @click="toggleGenre(genre)">
                  {{ genre }}
                </button>
              </div>
            </TBaseInputGroup>

            <TBaseInputGroup v-if="filters.years.length === 2"
                             :label="`${t('general.published')}: ${filters.years[0]} - ${filters.years[1]}`">
              <div class="pb-2">
                <TBaseVueSlider
                    class="w-full md:w-64"
                    v-model="filters.years"
                    :min="mangasYearsMinMax[0]"
                    :max="mangasYearsMinMax[1]"
                    :merge="1"
                    :tooltips="false"
                    @change="onSearched"
                ></TBaseVueSlider>
              </div>
            </TBaseInputGroup>

            <div class="flex gap-2 md:pb-2">
              <TBaseButton variant="secondary" :rounded="true" size="sm"
                           :disabled="activeExtraFilterCount === 0"
                           @click="clearGenresAndYears">
                {{ t('general.clear') }}
              </TBaseButton>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Tab 0: 书库（全部漫画网格） -->
    <div v-if="tabs[0].current" class="pb-8">
      <div v-if="filteredMangas.length > 0" class="relative flex">
        <div class="min-w-0 grow">
          <TBaseGrid id="mangas" :key="gridKey">
            <TBasePosterCard v-for="(manga) in filteredMangas" :key="manga.id"
                             :id="`manga-${(manga.canonicalTitle || '#')[0].toUpperCase()}`"
                             :to="helpers.getMangaRouterTo(manga)"
                             :title="manga.canonicalTitle"
                             :image="helpers.getMangaCover(manga.id, 240,360, 'cover', manga.state)"
                             :progress="manga.readProgress"
                             :tags="manga.genres"
                             :state="parseInt(manga.state)"
                             :contentLoading="parseInt(manga.state) === 1"
                             variant="primary"
            >
            </TBasePosterCard>
          </TBaseGrid>
        </div>
        <!-- 字母快速索引：精致悬浮胶囊，仅书库 Tab 且有字母项时显示 -->
        <div v-if="tabs[0].current && filterAlphabet.length > 0"
             class="sticky top-24 ml-3 hidden h-fit shrink-0 flex-col items-center gap-0.5 self-start rounded-full border border-main-200/80 bg-white/75 px-1.5 py-3 backdrop-blur-xl dark:border-darkMain-300/50 dark:bg-darkMain-600/70 xl:flex">
          <a v-for="letter in filterAlphabet" :key="letter" @click.prevent="scrollTo(letter)" href="#"
             class="flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-[11px] font-medium text-main-500 transition-colors hover:bg-accent-100 hover:text-accent-700 dark:text-light-500 dark:hover:bg-darkAccent-700/60 dark:hover:text-darkAccent-200">
            {{ letter }}
          </a>
        </div>
      </div>
      <div v-else class="flex flex-col items-center justify-center py-24 text-center">
        <img src="/assets/images/empty.png" alt="No result" class="mb-4 h-32 w-32 opacity-70">
        <h3 class="mb-2 text-lg font-semibold text-main-600 dark:text-light-300">
          {{ t('empty.title') }}
        </h3>
        <p class="mb-5 max-w-md text-sm text-main-400 dark:text-light-500">
          <span v-if="filters.searchText">«{{ filters.searchText }}»</span>
          <span v-if="filters.searchText && activeReadStatusLabel"> · </span>
          <span v-if="activeReadStatusLabel">{{ activeReadStatusLabel }}</span>
        </p>
        <TBaseButton variant="primary" :rounded="true" @click="resetFilters">
          {{ t('general.clear') }} {{ t('general.filters') }}
        </TBaseButton>
      </div>
    </div>

    <!-- Tab 1: 推荐 / 分组浏览 -->
    <div v-if="tabs[1].current">
      <section class="px-8 pb-4" v-if="lastMangasRead?.length>0">
        <TBaseCarousel uID="mbr" :title="t('mangas.continue_reading')" :slides="lastMangasRead"
                       :contentLoading="storeIsLoading"/>
      </section>
      <section class="px-8">
        <TBaseCarousel uID="mla" :title="t('mangas.recently_added')" :slides="lastAddedMangas"
                       :contentLoading="storeIsLoading"/>
      </section>
      <section class="px-8">
        <TBaseCarousel uID="mlp" :title="t('mangas.recently_published')" :slides="lastPublishedMangas"
                       :contentLoading="storeIsLoading"/>
      </section>
      <section v-if="preferredGenres" class="px-8">
        <TBaseCarousel uID="mtg" :title="`${t('mangas.top_mangas_in')} ${preferredGenres?.name}`"
                       :slides="topMangasByGenre"
                       :contentLoading="storeIsLoading"/>
      </section>
      <section class="px-8">
        <TBaseCarousel uID="tum" :title="t('mangas.top_unread')" :slides="topUnreadMangas"
                       :contentLoading="storeIsLoading"/>
      </section>
    </div>
  </div>
  <div class="block h-12"></div>

</template>
<script>
import { useTranslation } from 'i18next-vue'
import { useMangaStore } from '@/stores/mangasStore'
import { useStatStore } from '@/stores/statsStore'
import * as heroIcons from '@heroicons/vue/24/solid'
import helpers from '@/stores/utils'
import { computed, onMounted, reactive, ref } from 'vue'
import { pageTitle } from '@/global.js'

export default {
  name: 'Mangas',
  setup () {
    const { t } = useTranslation()

    const tabs = ref([
      { index: 0, name: t('mangas.library'), href: '#', current: true },
      { index: 1, name: t('mangas.recommended'), href: '#', current: false }
    ])

    const filters = reactive({
      orderBy: 'asc',
      orderByField: 'canonicalTitle',
      searchText: '',
      years: [],
      genres: [],
      readStatus: 'all'
    })
    const isLoaded = ref(false)
    const showMoreFilters = ref(false)

    const readStatusOptions = [
      { value: 'all', label: 'mangas.read_status_all' },
      { value: 'unread', label: 'mangas.read_status_unread' },
      { value: 'reading', label: 'mangas.read_status_reading' },
      { value: 'completed', label: 'mangas.read_status_completed' }
    ]

    const sortOptions = [
      { value: 'canonicalTitle', label: 'mangas.sort_title' },
      { value: 'createdAt', label: 'mangas.sort_added' },
      { value: 'lastRead', label: 'mangas.sort_read' },
      { value: 'startYear', label: 'mangas.sort_year' }
    ]

    // #region new pinia implementation
    const statsStore = useStatStore()
    const stats = computed(() => statsStore.getStats)
    const mangasStore = useMangaStore()
    const storeIsLoading = computed(() => mangasStore.getIsLoading)
    const topUnreadMangas = computed(() => mangasStore.getMangaUnread)
    const lastMangasRead = computed(() => mangasStore.getMangasRead('primary'))
    const lastAddedMangas = computed(() => mangasStore.getLastAddedMangas('primary'))
    const lastPublishedMangas = computed(() => mangasStore.getLastPublishedMangas)
    const mangaCount = computed(() => mangasStore.getMangaCount)
    const mangasYearsMinMax = computed(() => mangasStore.getYearsMinMAX)
    const availableGenres = computed(() => mangasStore.getAvailableGenres)

    const hasYearRange = computed(() => {
      return Array.isArray(mangasYearsMinMax.value) &&
        mangasYearsMinMax.value.length === 2 &&
        mangasYearsMinMax.value.every(y => Number.isFinite(Number(y))) &&
        Number(mangasYearsMinMax.value[0]) < Number(mangasYearsMinMax.value[1])
    })

    // 同步年份筛选的初始值（null 会触发 @vueform/slider 报错，只能用空数组或 [min,max]）
    function syncYearsFilter () {
      filters.years = hasYearRange.value ? [...mangasYearsMinMax.value] : []
    }

    const hasExtraFilters = computed(() => availableGenres.value.length > 0)
    const hasFiltersSection = computed(() => hasExtraFilters.value || activeExtraFilterCount.value > 0)

    const activeExtraFilterCount = computed(() => {
      return filters.genres.length + (hasYearRange.value && yearsFilterActive.value ? 1 : 0)
    })

    const yearsFilterActive = computed(() => {
      if (!hasYearRange.value) return false
      return Number(filters.years[0]) !== Number(mangasYearsMinMax.value[0]) ||
        Number(filters.years[1]) !== Number(mangasYearsMinMax.value[1])
    })

    const activeReadStatusLabel = computed(() => {
      if (filters.readStatus === 'all') return ''
      const option = readStatusOptions.find(o => o.value === filters.readStatus)
      return option ? t(option.label) : ''
    })

    const topMangasByGenre = computed(() => {
      if (!preferredGenres.value) return []
      return mangasStore.getMangasByGenre(preferredGenres.value.name)
    })

    const filteredMangas = computed(() => mangasStore.getMangasFiltered(filters))
    // #endregion

    const gridKey = ref(0)
    const openTab = ref(0)

    // computed
    const getSearchOrderBy = computed(() => {
      return filters.orderBy === 'asc' || filters.orderBy == null
    })

    const getSearchOrderName = computed(() =>
      getSearchOrderBy.value ? 'ascending' : 'descending'
    )

    const filterAlphabet = computed(() => {
      const letters = filteredMangas.value.map((m) => {
        if (m.canonicalTitle && m.canonicalTitle.length > 0) {
          const firstLetter = m.canonicalTitle[0].toUpperCase() || ''
          if (firstLetter.match(/[a-z]/i)) {
            return firstLetter
          } else {
            return '#'
          }
        } else {
          return ''
        }
      })
      // remove duplicates
      const uniqueLetters = [...new Set(letters)].filter(Boolean)
      // sort alphabetically
      uniqueLetters.sort((a, b) => a.localeCompare(b))
      return uniqueLetters
    })

    const preferredGenres = computed(() => {
      return stats.value.genres?.[0]
    })

    function toggleTabs (tabNumber) {
      if (tabNumber === openTab.value) return
      tabs.value[openTab.value].current = false
      tabs.value[tabNumber].current = true
      openTab.value = tabNumber
    }

    function scrollTo (letter) {
      const element = document.getElementById(`manga-${letter}`)
      if (element) {
        const headerOffset = 132
        const elementPosition = element.getBoundingClientRect().top
        const offsetPosition = elementPosition + window.scrollY - headerOffset

        window.scrollTo({
          top: offsetPosition,
          behavior: 'smooth'
        })
      }
    }

    async function onSearched () {
      gridKey.value += 1
    }

    function sortData () {
      filters.orderBy = filters.orderBy === 'asc' ? 'desc' : 'asc'
      onSearched()
    }

    function setReadStatus (status) {
      filters.readStatus = status
      onSearched()
    }

    function toggleGenre (genre) {
      const index = filters.genres.indexOf(genre)
      if (index === -1) {
        filters.genres.push(genre)
      } else {
        filters.genres.splice(index, 1)
      }
      onSearched()
    }

    function clearSearch () {
      filters.searchText = ''
      onSearched()
    }

    function clearGenresAndYears () {
      filters.genres = []
      syncYearsFilter()
      onSearched()
    }

    function resetFilters () {
      filters.searchText = ''
      filters.genres = []
      filters.readStatus = 'all'
      filters.orderByField = 'canonicalTitle'
      filters.orderBy = 'asc'
      syncYearsFilter()
      onSearched()
    }

    // 兼容旧调用
    function clearFilter () {
      resetFilters()
    }

    onMounted(() => {
      statsStore.fetchStats()
      mangasStore.fetchMangas().then(() => {
        document.title = 'Mangas - Teemii'
        pageTitle.value = 'Collection - ' + mangaCount.value + ' mangas'
        syncYearsFilter()
        setTimeout(() => {
          isLoaded.value = true
        }, 100)
      })
    })

    // expose
    return {
      t,
      heroIcons,
      // pinia
      storeIsLoading,
      lastMangasRead,
      lastAddedMangas,
      lastPublishedMangas,
      mangaCount,
      mangasYearsMinMax,
      availableGenres,
      filteredMangas,
      // filters
      filters,
      readStatusOptions,
      sortOptions,
      hasExtraFilters,
      hasFiltersSection,
      hasYearRange,
      activeExtraFilterCount,
      activeReadStatusLabel,
      showMoreFilters,
      setReadStatus,
      toggleGenre,
      clearSearch,
      clearGenresAndYears,
      resetFilters,
      clearFilter,
      sortData,
      getSearchOrderBy,
      getSearchOrderName,
      gridKey,
      onSearched,
      topMangasByGenre,
      preferredGenres,
      topUnreadMangas,
      scrollTo,
      tabs,
      helpers,
      toggleTabs,
      openTab,
      filterAlphabet,
      isLoaded
    }
  }
}
</script>
