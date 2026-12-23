<template>
  <div v-if="mangaCount<1 && isLoaded" class="container mx-auto w-full px-8">
    <div class="flex h-screen flex-col items-center justify-center">
      <div class="text-center">
        <img src="/assets/images/empty.png" alt="Empty Shelf" class="mx-auto mb-6 h-52 w-52">
        <h1 class="mb-4 text-2xl font-semibold text-main-800 dark:text-white">{{ t('empty.home_title') }}</h1>
        <p class="mb-6 whitespace-pre-line text-main-600 dark:text-darkLight-50">{{ t('empty.home_subtitle') }}</p>
        <router-link to="/library"
                     class="inline-block rounded-md bg-accent-500 px-6 py-3 text-lg text-white dark:bg-darkAccent-500">
          {{ t('navigation.library') }}
        </router-link>
      </div>
    </div>
  </div>

  <div v-if="mangaCount>0" class="container mx-auto w-full px-4 pb-12 sm:px-6 lg:px-8">
    <!-- 概览统计 -->
    <section class="pb-8 pt-5">
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div class="flex items-center gap-4 rounded-xl border border-main-200/80 bg-white p-5 dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
          <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-accent-50 text-accent-600 dark:bg-darkAccent-900/40 dark:text-darkAccent-300">
            <component :is="heroIcons['BookOpenIcon']" class="h-5 w-5"/>
          </span>
          <div class="min-w-0">
            <p class="text-xs font-medium text-main-500 dark:text-light-500">{{ t('home.total_mangas') }}</p>
            <p class="mt-0.5 text-2xl font-semibold leading-none tracking-tight text-main-900 dark:text-light-100">{{ mangaCount }}</p>
          </div>
        </div>

        <div class="flex items-center gap-4 rounded-xl border border-main-200/80 bg-white p-5 dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
          <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-accent-50 text-accent-600 dark:bg-darkAccent-900/40 dark:text-darkAccent-300">
            <component :is="heroIcons['Bars3BottomLeftIcon']" class="h-5 w-5"/>
          </span>
          <div class="min-w-0">
            <p class="text-xs font-medium text-main-500 dark:text-light-500">{{ t('home.total_chapters') }}</p>
            <p class="mt-0.5 text-2xl font-semibold leading-none tracking-tight text-main-900 dark:text-light-100">{{ chapterCount }}</p>
          </div>
        </div>

        <div class="flex items-center gap-4 rounded-xl border border-main-200/80 bg-white p-5 dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
          <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-accent-50 text-accent-600 dark:bg-darkAccent-900/40 dark:text-darkAccent-300">
            <component :is="heroIcons['DocumentIcon']" class="h-5 w-5"/>
          </span>
          <div class="min-w-0">
            <p class="text-xs font-medium text-main-500 dark:text-light-500">{{ t('home.page_read') }}</p>
            <p class="mt-0.5 text-2xl font-semibold leading-none tracking-tight text-main-900 dark:text-light-100">{{ stats.totalPagesRead }}</p>
          </div>
        </div>
      </div>
    </section>

    <div v-show="randMangas?.length > 0" class="mx-auto my-4">
      <TBaseSlider :slides="randMangas"/>
    </div>

    <section v-if="lastPubChapters.length>0" class="pb-8">
      <div class="rounded-xl border border-main-200/80 bg-white p-6 dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
        <h3 class="text-lg font-semibold leading-6 text-main-900 dark:text-light-100">
          {{ t('home.last_chapters') }}</h3>
        <section class="mt-2">
          <TBaseCarousel uID="mbc" :slides="lastPubChapters"/>
        </section>
      </div>
    </section>

    <section class="space-y-8">
      <div v-if="mangaCount > 0" class="rounded-xl border border-main-200/80 bg-white p-6 dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
        <TBaseTabGroup vAlign="center">
          <TBaseTab :title="t('home.recently_added')">
            <section>
              <TBaseCarousel uID="mbr" :slides="lastAddedMangas" :contentLoading="storeIsLoading" :selectable="false"/>
            </section>
          </TBaseTab>
          <TBaseTab :title="t('home.recently_read')">
            <section>
              <TBaseCarousel uID="mbr" :slides="lastMangasRead" :contentLoading="storeIsLoading"/>
            </section>
          </TBaseTab>
        </TBaseTabGroup>
      </div>

      <!-- 阅读画像：仅在有数据时渲染对应卡片 -->
      <div v-if="showWhatReadings">
        <h3 class="mb-4 text-lg font-bold text-main-900 dark:text-light-100">{{ t('home.what_readings') }}</h3>
        <div class="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">

          <template v-if="genresStats?.labels?.length > 0">
            <div class="flex flex-col items-center rounded-xl border border-main-200/80 bg-white p-5 dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
              <h3 class="self-start text-base font-semibold leading-6 text-main-900 dark:text-light-100">
                {{ t('general.genres') }}</h3>
              <CChart v-if="isLoaded"
                      class="h-[200px] w-[200px] text-main-500 dark:text-main-400 sm:h-[240px] sm:w-[240px]"
                      type="doughnut"
                      :height="300"
                      :width="300"
                      :redraw="true"
                      :data="genresStats"
                      :options="opts"/>
            </div>
          </template>

          <template v-if="topReadMangas?.length > 0">
            <div class="flex flex-col rounded-xl border border-main-200/80 bg-white p-5 dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
              <h3 class="self-start text-base font-semibold leading-6 text-main-900 dark:text-light-100">
                {{ t('home.user_top_mangas') }}</h3>
              <ul role="list" class="w-full divide-y divide-main-100 dark:divide-darkMain-300/40">
                <li v-for="manga in topReadMangas.slice(0,4)" :key="manga.slug" class="flex items-center py-3">
                  <router-link :to="storeHelpers.getMangaRouterTo(manga)" class="shrink-0">
                    <img class="h-16 w-11 rounded object-cover"
                         :src="storeHelpers.getMangaCover(manga.id, 240, 360, 'cover')" alt=""/>
                  </router-link>
                  <div class="ml-3 flex min-w-0 flex-col justify-center">
                    <router-link :to="storeHelpers.getMangaRouterTo(manga)">
                      <p class="line-clamp-1 text-left text-sm font-medium text-main-800 dark:text-light-200">
                        {{ manga.canonicalTitle }}
                      </p>
                    </router-link>
                    <p v-for="(author, index) in (manga.authors || []).slice(0,2)" :key="index"
                       class="line-clamp-1 text-left text-xs text-main-500 dark:text-light-500">
                      {{ storeHelpers.formatAuthor(author) }}
                    </p>
                  </div>
                </li>
              </ul>
            </div>
          </template>

          <template v-if="stats?.authors?.length > 0">
            <div class="flex flex-col rounded-xl border border-main-200/80 bg-white p-5 dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
              <h3 class="self-start text-base font-semibold leading-6 text-main-900 dark:text-light-100">
                {{ t('home.user_top_authors') }}
              </h3>
              <ul role="list" class="w-full divide-y divide-main-100 dark:divide-darkMain-300/40">
                <li v-for="(author, index) in stats?.authors.slice(0, 4)" :key="index" class="flex items-center py-3">
                  <TBaseAvatar :name="author.name" image="/assets/images/avatar.png" href="#"/>
                </li>
              </ul>
            </div>
          </template>

        </div>
      </div>
    </section>

  </div>
</template>

<script>
import { pageTitle } from '@/global.js'
import storeHelpers from '@/stores/utils'
import { onMounted, computed, ref } from 'vue'
import * as heroIcons from '@heroicons/vue/24/outline'
import { CChart } from '@coreui/vue-chartjs'
import { useMangaStore } from '@/stores/mangasStore'
import { useChapterStore } from '@/stores/chaptersStore'
import { useStatStore } from '@/stores/statsStore'
import TBaseSlider from '@/components/base/TBaseSlider.vue'
import { useUserInterfaceStore } from '@/stores/userInterfaceStore.js'
import { useTranslation } from 'i18next-vue'

export default {
  name: 'Home',
  components: {
    TBaseSlider,
    CChart
  },
  props: [],
  setup () {
    const isLoaded = ref(false)
    const { t } = useTranslation()

    // #region new pinia implementation
    const UserInterfaceStore = useUserInterfaceStore()

    const statsStore = useStatStore()
    const stats = computed(() => statsStore.getStats)
    const genresStats = computed(() => statsStore.getStatsByGenre)

    const chaptersStore = useChapterStore()
    const chapters = computed(() => chaptersStore.getChapters)
    const chapterCount = computed(() => chaptersStore.getChaptersCount)
    const mangasStore = useMangaStore()
    const randomManga = computed(() => mangasStore.getRandomMangas)
    const storeIsLoading = computed(() => mangasStore.getIsLoading)
    const lastAddedMangas = computed(() => mangasStore.getLastAddedMangas('primary'))
    const lastMangasRead = computed(() => mangasStore.getMangasRead('primary'))
    const topReadMangas = computed(() => mangasStore.getMangasTopRead)
    const mangaCount = computed(() => mangasStore.getMangaCount)

    // 「你在看什么」整块仅在三张卡片都有/至少一张有数据时渲染
    const showWhatReadings = computed(() => {
      return (genresStats.value?.labels?.length > 0) ||
        (topReadMangas.value?.length > 0) ||
        (stats.value?.authors?.length > 0)
    })

    const suggestions = ref({ data: [], loading: true })
    const topMangas = ref({ data: [], loading: true })

    // #endregion

    // computed

    const randMangas = computed(() => {
      return randomManga.value.map((m) => {
        return {
          title: m.canonicalTitle,
          image: storeHelpers.getMangaCover(m.id, 1440, 403, 'banner'),
          content: m.title,
          description: storeHelpers.getMangaDescription(m),
          route: storeHelpers.getMangaRouterTo(m)
        }
      })
    })

    const lastPubChapters = computed(() => {
      return chapters.value
        .slice(0, 10)
        .filter(c => c.manga)
        .map(c => {
          const manga = c.manga || {}
          return {
            id: c.id,
            to: storeHelpers.getMangaRouterTo(manga),
            title: `Chap. ${c.chapter} ${c.titles?.en ?? ''}`,
            image: storeHelpers.getMangaCover(manga.id, 240, 360, 'cover', manga.state),
            progress: manga.readProgress,
            tags: [manga.canonicalTitle],
            state: manga.state,
            variant: 'primary'
          }
        })
    })

    const opts = {
      animation: false,
      responsive: true,
      cutout: '85%',
      radius: '70%',
      plugins: {
        tooltip: {
          callbacks: {
            labelColor: function (context) {
              return {
                borderColor: UserInterfaceStore.isDarkTheme ? '#fff' : '#584e64',
                backgroundColor: UserInterfaceStore.isDarkTheme ? '#fff' : '#584e64',
                borderWidth: 1
              }
            }
          }
        },
        legend: {
          display: true,
          position: 'bottom',
          align: 'start',
          textAlign: 'center',
          labels: {
            color: UserInterfaceStore.isDarkTheme ? '#fff' : '#584e64'
          }
        }
      },
      elements: {
        arc: {
          spacing: 10,
          borderRadius: 8
        }
      }
    }

    onMounted(() => {
      document.title = 'Home - Teemii'
      pageTitle.value = 'Home'
      mangasStore.fetchMangas().then(() => {
        isLoaded.value = true
      })
      statsStore.fetchStats()
      chaptersStore.fetchChapters()
    })

    // expose
    return {
      t,
      // pinia
      storeHelpers,
      randMangas,
      genresStats,
      topMangas,
      suggestions,
      storeIsLoading,
      lastAddedMangas,
      lastMangasRead,
      topReadMangas,
      mangaCount,
      lastPubChapters,
      stats,
      // end pinia
      opts,
      heroIcons,
      chapterCount,
      isLoaded,
      showWhatReadings
    }
  }
}
</script>
