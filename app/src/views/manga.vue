<template>
  <div class="fixed bottom-0 right-0 z-50 h-16 w-16">
    <svg v-show="storeIsLoading" class="sticky h-5 w-5 animate-spin text-light-900"
         xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
      <path class="opacity-75 " fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
      <circle class="opacity-25 shadow-sm" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
    </svg>
  </div>

  <div v-if="manga" :class="[modalActive ? 'blur-md' : 'blur-0']"
       class="relative mx-auto w-full overflow-visible">
    <div class="relative w-full bg-contain bg-fixed bg-top bg-no-repeat md:py-12 lg:py-52"
         :style="{ 'backgroundImage': `url(${storeHelpers.getMangaCover(mangaId, 1440, 403, 'banner')})` }">
      <div
          class="absolute bottom-0 left-0 h-24 w-full bg-gradient-to-t from-white to-transparent dark:from-darkMain-800"></div>
    </div>

    <section class="relative -mt-16 overflow-hidden md:-mt-24 lg:-mt-52">
      <div class="container mx-auto">
        <div
            class="z-10 rounded-t-xl border-t bg-gradient-to-b from-white/50
            to-white/10 backdrop-blur-xl dark:border-0 dark:from-darkMain-800/50 dark:to-darkMain-800/10 md:flex md:flex-wrap md:p-8">
          <figure class="relative md:w-2/5 md:shrink-0 md:grow-0 md:basis-auto lg:w-1/2">
            <div class="relative flex flex-col items-center ">
              <img :src="storeHelpers.getMangaCover(mangaId, 480,720, 'cover')" alt="cover"
                   class="z-50 hidden rounded-xl md:visible"
                   :style="{'box-shadow' : classCover}"
              >
              <img data-ambient :src="storeHelpers.getMangaCover(mangaId, 480, 720, 'cover')" alt="cover">

              <p v-if="coverCaption"
                 class="z-40 -mt-8 line-clamp-1 overflow-hidden text-center text-xs font-medium tracking-tighter
               text-light-100 shadow-main-900 text-shadow-sm dark:text-light-400">
                {{ coverCaption }}
              </p>
            </div>

          </figure>

          <!-- Details -->
          <div class="p-8 md:w-3/5 md:basis-auto lg:w-2/4 xl:p-0">
            <div class="flex content-start align-middle">
              <TBaseRating v-model="mangaUserScore" :disabled="false" colorClass="bg-orange-400" sizeClass="rating-md"
                           @change="onUpdateManga"/>
              <div class="ml-auto flex space-x-2 text-light-400 dark:text-light-500">
                <div v-if="manga.readProgress > 0"
                     class="flex items-center space-x-1 rounded-xl bg-main-900/90 px-4 py-2">
                  <component :is="heroIcons['BookOpenIcon']" v-if="isLoaded" class="h-4 w-4"/>
                  <span class="text-xs text-light-200 shadow-main-900 text-shadow-sm">
                    {{ manga.readProgress }}%
                  </span>
                </div>
                <div v-if="manga.favoritesCount"
                     class="flex items-center space-x-1 rounded-xl bg-main-900/90 p-2">
                  <component :is="heroIcons['HeartIcon']" v-if="isLoaded" class="h-4 w-4"/>
                  <span class="text-xs text-light-200 shadow-main-900 text-shadow-sm">{{
                      formatNumber(manga.favoritesCount)
                    }}</span>

                  <component :is="heroIcons['StarIcon']" v-if="isLoaded" class="h-4 w-4"/>
                  <span class="text-xs text-light-200 shadow-main-900 text-shadow-sm">{{
                      Number(manga.score).toFixed(2)
                    }}</span>
                </div>
              </div>
            </div>

            <h1 class="line-clamp-1 h-0 pt-2 text-3xl font-bold uppercase tracking-wide text-main-500 dark:text-light-400 sm:h-12">
              {{ manga.canonicalTitle }}
            </h1>

            <div class="py-4">
              <div class="flex gap-x-2 overflow-y-auto whitespace-nowrap">
                <template v-if="manga.publicationDemographics">
                  <span
                      class="inline-flex items-center rounded-md bg-main-50/50 px-2 py-1
                      text-xs font-medium tracking-tight text-main-700 ring-1 ring-inset ring-main-600/20
                      dark:bg-darkLight-500/50 dark:text-light-400">
                    {{ manga.publicationDemographics }}
                  </span>
                </template>

                <template v-if="manga.contentRating">
                  <span :class="contentRatingClass(manga.contentRating)">
                    {{ manga.contentRating }}
                  </span>
                </template>

                <template v-if="manga.isLicensed">
                  <span
                      class="dart:text-accent-200 inline-flex items-center rounded-md bg-green-50/50 px-2 py-1 text-xs
                      font-medium tracking-tight text-green-700
                      ring-1 ring-inset ring-green-600/20 dark:bg-darkMain-500/50 dark:ring-0">
                    {{ t('manga.licensed') }}
                  </span>
                </template>

                <span v-for="(genre, index) in (manga.genres || []).slice(0,4)" :key="index"
                      class="inline-flex items-center rounded-full bg-main-100/50 px-2 py-1 text-xs lowercase
                       tracking-tight text-main-800 dark:bg-darkMain-500/50 dark:text-light-400 dark:ring-0">
                    {{ genre }}
                </span>
              </div>
            </div>

            <div
                class="max-h-[15rem] overflow-y-auto scrollbar-thin scrollbar-track-light-300
                 scrollbar-thumb-main-500 scrollbar-track-rounded-xl scrollbar-thumb-rounded-xl">
              <article class="pb-8 pr-8 text-main-500 dark:text-light-400">
                <p v-html="storeHelpers.getMangaDescription(manga)"
                   class="hyphens-auto text-base leading-relaxed"></p>
              </article>
            </div>



            <div class="py-4">
              <div class="grid grid-cols-2 gap-4 md:grid-cols-4">
                <dl class="col-span-1">
                  <dt class="text-sm font-medium text-light-800 dark:text-light-500">{{ t('manga.authors') }}</dt>
                  <dd v-for="(author, index) in (manga.authors || []).slice(0,2)" :key="index"
                      class="mt-1 text-sm text-main-900 dark:text-light-400">
                    {{ formatAuthor(author) }}
                  </dd>
                </dl>
                <dl v-if="yearLabel" class="col-span-1">
                  <dt class="text-sm font-medium text-light-800 dark:text-light-500">{{ t('manga.year') }}</dt>
                  <dd class="mt-1 text-sm text-main-500 dark:text-light-400">
                    {{ yearLabel }}
                  </dd>
                </dl>
                <dl class="col-span-1">
                  <dt class="text-sm font-medium text-light-800 dark:text-light-500">{{ t('manga.chapters') }}</dt>
                  <dd class="text-sm text-main-500 dark:text-light-400">
                    <span class="inline-flex items-center gap-x-1.5 rounded-md py-1">
                    <svg v-if="(ownedChapters < manga.chapterCount)" class="h-1.5 w-1.5 fill-red-500"
                         viewBox="0 0 6 6" aria-hidden="true">
                    <circle cx="3" cy="3" r="3"/>
                    </svg>
                    <svg v-else class="h-1.5 w-1.5 fill-green-500" viewBox="0 0 6 6" aria-hidden="true">
                    <circle cx="3" cy="3" r="3"/>
                    </svg>
                    {{ ownedChapters }} / {{ manga.chapterCount }}
                    </span>
                  </dd>
                </dl>
                <dl class="col-span-1">
                  <dt class="text-sm font-medium text-light-800 dark:text-light-500">{{ t('manga.space_used') }}</dt>
                  <dd class="mt-1 text-sm text-main-500 dark:text-light-400">{{ formatDiskSize }}</dd>
                </dl>
              </div>
            </div>

            <div v-if="isLoaded" class="my-4 sm:col-span-1">
              <div class=" w-full gap-x-1">
                <p class="flex text-sm font-medium text-light-800 dark:text-light-500">
                  <template v-if="lastChapters?.length > 0">
                    {{ t('manga.latest_release') }}
                    <span class="tooltip tooltip-top ml-1 h-6 w-6" :data-tip="averageReleaseIntervalTip(manga)">
                      <component :is="heroIcons['InformationCircleIcon']" class="h-5 w-5"/>
                    </span>
                  </template>
                  <template v-else>{{ t('manga.no_release') }}</template>
                </p>
              </div>

              <ul v-if="lastChapters?.length > 0" role="list" class="-ml-2 mt-1">
                <li v-for="chapter in lastChapters?.slice(0,5)" :key="chapter.id"
                    class="flex items-center py-2 text-main-500 dark:text-light-400">
                  <div class="mr-2 flex h-6 w-6 flex-none items-center justify-center">
                    <div class="h-2 w-2 rounded-full"
                         :class="useChapterDotStateClass(chapter.state)"/>
                  </div>

                  <p class="mr-2 line-clamp-1 grow text-sm leading-5">
                    <router-link v-if="chapter.state === 3" :to="storeHelpers.getChapterRouterTo(chapter)"
                                 class="font-medium hover:text-main-700 dark:hover:text-light-300">
                      {{ chapter.chapter }} - {{ chapter.titles?.en || chapter.titles?.fr || chapter.titles?.ru }}
                    </router-link>
                    <span v-else>
                      {{ chapter.chapter }} - {{ chapter.titles?.en || chapter.titles?.fr || chapter.titles?.ru }}
                    </span>
                  </p>

                  <time :datetime="chapter.readableAt" class="flex-none text-xs text-gray-500">
                    {{ formatDateTime(chapter.readableAt) }}
                  </time>
                </li>
              </ul>

              <p v-else class="mt-1 text-sm text-main-500 dark:text-light-600">
                {{ t('manga.no_chapters') }}
              </p>
            </div>

            <!-- Actions -->
            <div class="mx-auto my-6 flex overflow-y-visible">
              <div class="relative w-full min-w-0 flex-col break-words rounded-2xl bg-clip-border">
                <div class="-mx-3 flex items-center">

                  <TBaseButton :rounded="true" size="sm" variant="primary" @click="continueReading()">
                    {{ t('manga.continue_reading') }}
                  </TBaseButton>

                  <div class="flex w-4/5 justify-start px-3">
                    <span class="flex gap-x-2 rounded-md">
                      <template
                          v-for="(action, index) in [{ tip: t('general.bookmark'), click: switchBookmark, condition: manga.bookmark, icon: 'BookmarkIcon' }, { tip: t('general.mark_as_read'), click: switchReaded, condition: manga.readed, icon: 'EyeIcon' }]"
                          :key="index">
                        <button type="button" :data-tip="action.tip" @click="action.click"
                                class="tooltip tooltip-top relative inline-flex cursor-pointer items-center rounded-md
                                p-1 shadow-sm hover:bg-accent-700 hover:text-accent-100
                                focus-visible:outline focus-visible:outline-2
                                focus-visible:outline-offset-2 focus-visible:outline-accent-600
                                dark:bg-darkLight-500 dark:text-darkAccent-400
                                dark:hover:bg-darkAccent-700 dark:hover:text-darkLight-50
                                dark:focus-visible:outline-darkAccent-500"
                                :class="{'text-accent-500 dark:text-darkAccent-400': action.condition, 'text-main-300 dark:text-light-600 ': !action.condition}">
                          <component class="h-5 w-5" :is="heroIcons[action.icon]"/>
                        </button>
                      </template>
                    </span>
                  </div>

                  <div class="flex basis-1/3 items-center justify-end gap-2 px-3">
                    <TBaseButton :rounded="true" size="sm" variant="secondary" @click="openEditModal()">
                      {{ t('manga.edit_info') }}
                    </TBaseButton>
                    <TBaseDropDownMenu iconOnly>
                      <TBaseMenuItem :menuClick="() => removeManga()" :caption="t('manga.delete_manga')" icon="TrashIcon"/>
                    </TBaseDropDownMenu>
                  </div>
                </div>
              </div>
            </div>

            <!-- end actions -->
          </div>
          <!-- end details -->
        </div>
      </div>
    </section>
    <div class="relative flex justify-center border-b border-light-400 pt-12 dark:border-none sm:pt-1">
    </div>

    <section class="relative overflow-visible">
      <div class="mx-auto">
        <!-- Tabs -->
        <div class="scrollbar-custom w-full overflow-x-auto rounded-xl bg-white p-8 dark:bg-darkMain-700">
          <TBaseTabGroup class="min-h-[300px]" vAlign="center">
            <TBaseTab :title="t('manga.chapters')" icon="BookOpenIcon" :index=0 :count="pagination.totalItems">
              <div v-if="chaptersCount < 1">
                <div class="container mx-auto">
                  <section class="mx-auto max-w-7xl px-4">
                    <div class="mx-auto w-full text-center lg:w-2/3">
                      <p class="mb-3 text-xl font-bold text-main-900 md:text-2xl">Meh'</p>
                      <p class="mb-3 text-lg font-medium text-main-700">
                        {{ t('empty.no_chapters') }}
                      </p>
                    </div>
                  </section>
                  <div class="mx-auto h-full w-full justify-items-center">
                    <img src="/assets/images/nochapter.png" class="mx-auto h-[255px] w-[255px]" alt="no chapter">
                  </div>
                </div>
              </div>
              <div v-else>
                <div class="mb-8 md:flex md:items-center md:justify-between">
                  <div class="flex flex-1 flex-wrap items-center justify-center gap-2 px-2 lg:ml-6 lg:justify-end">
                    <TBaseInput placeholder="Filter chapters" iconLeft="MagnifyingGlassIcon"
                                class="min-w-0"
                                @change="onChapterSearch()" v-model="pagination.searchTerm">
                    </TBaseInput>
                    <button type="button"
                            class="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-light-400 px-2.5 py-2 text-xs font-semibold
                            text-main-600 hover:bg-accent-100 dark:bg-darkMain-500 dark:text-light-400 dark:hover:bg-darkAccent-700"
                            :title="t(chapterSortOrder === 'asc' ? 'manga.sort_asc' : 'manga.sort_desc')"
                            @click="toggleChapterSortOrder">
                      <component :is="heroIcons[chapterSortOrder === 'asc' ? 'BarsArrowUpIcon' : 'BarsArrowDownIcon']"
                                 class="h-4 w-4"/>
                      <span>{{ t(chapterSortOrder === 'asc' ? 'manga.sort_asc' : 'manga.sort_desc') }}</span>
                    </button>
                  </div>
                </div>

                <TBaseGrid id="chapters">
                  <TBaseCard
                      v-for="chapter in chaptersPaginated(pagination.currentPage, pagination.perPageItems, pagination.searchTerm).data"
                      :isSelected=false
                      :key="chapter.chapter"
                      :to="storeHelpers.getChapterRouterTo(chapter)"
                      :headerText="'c.' + chapter.chapter + (chapter.volume ? ' vol.' + chapter.volume: '')"
                      :title="chapter.titles.en || chapter.titles.fr || chapter.titles.ru"
                      :progressCaption="chapter.pages ? (chapter.readProgress * chapter.pages / 100).toFixed(0) + ' / ' + chapter.pages + ' pages' : ((chapter.job?.progress?.value > 0) && (chapter.job?.progress?.value < 100)) ? 'Downloading ... ' + chapter.job?.progress?.value + '%' : ''"
                      :image="storeHelpers.getChapterCoverPage(chapter.id, chapter.state)"
                      :contentLoading="(chapter.state === 1 || chapter.state === 2)"
                      :loading="Number(chapter.job?.progress?.value)"
                      :progression="chapter.readProgress"
                      :iconContentLoading="chapter.state === 1 ? 'DocumentSearchIcon' : 'DownloadIcon'"
                      :score="chapter.userRating"
                      :state="chapter.state"
                      :error="chapter.job?.error?.message"
                  >
                  </TBaseCard>
                </TBaseGrid>

                <!--  start of pagination -->
                <TBasePagination v-if="pagination" anchor="#chapters" :pagination="pagination"
                                 @pageChange="pageChange"></TBasePagination>
                <!--  end of pagination -->
              </div>
            </TBaseTab>

          </TBaseTabGroup>
        </div>

        <!-- end tabs -->

      </div>
      <!-- 编辑信息弹窗 -->
      <TBaseModal :show="editModalOpen" size="md" @close="closeEditModal()">
        <template #header>
          <div class="flex w-full items-center justify-between">
            <h3 class="text-sm font-medium uppercase tracking-widest text-main-400 dark:text-darkLight-50">
              {{ t('manga.edit_info') }}
            </h3>
            <component :is="heroIcons['XMarkIcon']"
                       class="h-6 w-6 cursor-pointer text-main-500 dark:text-darkAccent-400"
                       @click="closeEditModal()"/>
          </div>
        </template>

        <div class="mx-6 mb-6 space-y-4 dark:bg-darkMain-800">
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TBaseInputGroup :label="t('manga.edit_title')">
              <TBaseInput v-model="editForm.canonicalTitle" placeholder="Title"/>
            </TBaseInputGroup>
            <TBaseInputGroup :label="t('manga.edit_year')">
              <TBaseInput v-model="editForm.startYear" type="number" placeholder="2024"/>
            </TBaseInputGroup>
          </div>

          <TBaseInputGroup :label="t('manga.edit_authors')" :help-text="t('manga.edit_list_hint')">
            <TBaseInput v-model="editForm.authors" placeholder="Author A, Author B"/>
          </TBaseInputGroup>

          <TBaseInputGroup :label="t('manga.edit_genres')" :help-text="t('manga.edit_list_hint')">
            <TBaseInput v-model="editForm.genres" placeholder="Action, Comedy"/>
          </TBaseInputGroup>

          <TBaseInputGroup :label="t('manga.edit_tags')" :help-text="t('manga.edit_list_hint')">
            <TBaseInput v-model="editForm.tags" placeholder="tag1, tag2"/>
          </TBaseInputGroup>

          <TBaseInputGroup :label="t('manga.edit_description')">
            <textarea v-model="editForm.description" rows="5"
                      class="block w-full rounded-md border border-main-300 bg-white px-3 py-2 text-sm
                      text-main-900 placeholder-main-300 focus:border-accent-500 focus:outline-none focus:ring-accent-500
                      dark:border-darkLight-400 dark:bg-darkAccent-500 dark:text-light-200"></textarea>
          </TBaseInputGroup>

          <div class="flex justify-end gap-2 pt-2">
            <TBaseButton :rounded="true" size="sm" variant="secondary" :disabled="savingMeta" @click="closeEditModal()">
              {{ t('general.cancel') }}
            </TBaseButton>
            <TBaseButton :rounded="true" size="sm" variant="primary" :disabled="savingMeta" @click="saveMangaMetadata()">
              {{ t('general.save') }}
            </TBaseButton>
          </div>
        </div>
      </TBaseModal>
    </section>

  </div>

</template>

<script>
import { useTranslation } from 'i18next-vue'
import { useMangaStore } from '@/stores/mangasStore'
import { useDialogStore } from '@/stores/dialogsStore'
import { useNotificationStore } from '@/stores/notificationsStore'
import * as heroIcons from '@heroicons/vue/24/solid'
import { onMounted, ref, reactive, computed } from 'vue'
import { useRoute } from 'vue-router'
import router from '../router'
import { TransitionChild, TransitionRoot, Dialog, DialogOverlay, DialogTitle } from '@headlessui/vue'
import TBaseModal from '../components/base/TBaseModal.vue'
import Ambient from '../scripts/ambient.min.js'
import helpers from '@/utils/helpers'
import storeHelpers from '@/stores/utils'
import style from '@/utils/style'
import Fuse from 'fuse.js'
import libraryAPI from '@/api/library'
import TBaseButton from '@/components/base/TBaseButton.vue'
import { pageTitle } from '@/global.js'
import TBaseInput from '@/components/base/TBaseInput.vue'
import TBaseInputGroup from '@/components/base/TBaseInputGroup.vue'
import TBaseMenuItem from '@/components/base/TBaseMenuItem.vue'
import TBaseDropDownMenu from '@/components/base/TBaseDropDownMenu.vue'
import { useChapterDotStateClass } from '@/composables/useUXHelpers'

export default {
  name: 'Manga',
  components: {
    TBaseDropDownMenu,
    TBaseMenuItem,
    TBaseButton,
    TBaseInput,
    TBaseInputGroup,
    heroIcons,
    TransitionChild,
    TransitionRoot,
    Dialog,
    DialogOverlay,
    DialogTitle,
    TBaseModal
  },
  props: ['id'],
  setup () {
    const { t } = useTranslation()
    // #region new pinia implementation
    const route = useRoute()
    const mangaId = route.params.id

    const pagination = reactive({})
    pagination.currentPage = route.params.page || 1
    pagination.perPageItems = 20
    pagination.limit = 10
    pagination.searchTerm = ''

    const dialogStore = useDialogStore()
    const mangasStore = useMangaStore()
    const notificationsStore = useNotificationStore()
    const storeIsLoading = computed(() => mangasStore.getIsLoading)
    const manga = computed(() => mangasStore.getManga)
    const diskSize = computed(() => mangasStore.getDiskSize)
    const suggestions = computed(() => mangasStore.getSuggestions)
    const mangaChapters = computed(() => mangasStore.getMangaChapters)
    const chaptersCount = computed(() => mangasStore.getMangaChapterCount)
    const lastChapters = computed(() => mangasStore.getMangaLastPublishedChapters)
    const ownedChapters = computed(() => mangasStore.getOwnedChapters)

    function imgPlaceholder (e) {
      e.target.src = 'https://via.placeholder.com/24x24'
    }

    // 章节自然序：数值优先，其次按带数字识别的 localeCompare（兼容 前篇/后篇 等命名）
    const chapterSortOrder = ref('asc')

    function compareChapters (a, b) {
      const na = parseFloat(a.chapter)
      const nb = parseFloat(b.chapter)
      if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb
      return String(a.chapter || '').localeCompare(String(b.chapter || ''), undefined, { numeric: true })
    }

    function toggleChapterSortOrder () {
      chapterSortOrder.value = chapterSortOrder.value === 'asc' ? 'desc' : 'asc'
      // 切换排序后回到第 1 页
      if (Number(pagination.currentPage) !== 1) {
        pageChange(1)
      }
    }

    function sortedReadableChapters () {
      const list = [...(mangaChapters.value || [])]
      list.sort(compareChapters)
      // 优先可用（已就绪）的章节
      const readable = list.filter(c => c.state === 3)
      return readable.length ? readable : list
    }

    function continueReading () {
      const readStatus = manga.value?.readStatus || null
      const all = sortedReadableChapters()

      if (readStatus && readStatus.lastChapter) {
        const lastChapter = all.find((chapter) => chapter.chapter === readStatus.lastChapter) ||
          (mangaChapters.value || []).find((chapter) => chapter.chapter === readStatus.lastChapter)
        if (lastChapter?.id) {
          const page = Math.max(1, Number(readStatus.lastPage) || 1)
          router.push({ name: 'Chapter', params: { id: lastChapter.id, page } })
          return
        }
      }

      // 无阅读进度：跳到章节号最小的第一话第 1 页
      const firstChapter = all[0]
      if (firstChapter?.id) {
        router.push({ name: 'Chapter', params: { id: firstChapter.id, page: 1 } })
      }
    }

    function onTabChange (data) {
      if (data.index === 1) {
      } else if (data.index === 2) {
      }
    }

    async function updatePagination () {
      pagination.count = chaptersCount.value
      pagination.totalCount = chaptersCount.value
      pagination.totalPages = Math.ceil(chaptersCount.value / pagination.perPageItems)
    }

    // computed
    const formatDiskSize = computed(() => {
      return helpers.formatBytes(diskSize.value)
    })

    const formatDateTime = (date) => {
      const options = { year: 'numeric', month: 'long', day: 'numeric' }
      const locales = navigator.languages || navigator.language || 'en-US'
      try {
        return new Date(date).toLocaleDateString(locales, options) || '?'
      } catch (e) {
        return '?'
      }
    }

    const formatNumber = (number) => {
      return helpers.humanizeNumber(number)
    }

    const onChapterSearch = async () => {
      pagination.currentPage = 1

      await router.push({
        name: 'Manga',
        params: {
          id: mangaId,
          page: pagination.currentPage
        }
      })
    }

    const chaptersPaginated = (page, perPageItems, term) => {
      let chapters = [...(mangaChapters.value || [])].sort(compareChapters)
      if (chapterSortOrder.value === 'desc') {
        chapters.reverse()
      }

      // use fuse.js to search in chapters
      if (term) {
        const fuse = new Fuse(chapters, {
          keys: ['chapter', 'titles.en', 'titles.fr', 'titles.ru', 'titles.es'],
          threshold: 0.4
        })
        chapters = fuse.search(term).map((result) => result.item)
      }

      return helpers.Paginator(chapters, page, perPageItems)
    }
    // #endregion

    const modalActive = ref(false)
    const isLoaded = ref(false)
    const mangaColor = reactive({})
    const mangaUserScore = ref(0)
    const ambient = ref(null)
    const selected = reactive({ open: false, data: null })

    const averageReleaseIntervalTip = (manga) => {
      if (manga) { return `Computed average release interval ±${manga.averageReleaseInterval} days` } else { return '' }
    }

    function addHashToLocation (params) {
      history.pushState(
        {},
        null,
        router.resolve(params).href
      )
    }

    function pageChange (page) {
      pagination.currentPage = page
      // replace url params

      // store to history
      addHashToLocation({
        name: 'Manga',
        params: {
          id: mangaId,
          page
        }
      })
    }

    async function userValidationDeleteManga () {
      const payload = {
        title: t('manga.delete_manga'),
        message: t('manga.delete_manga_confirm'),
        yesLabel: t('general.yes'),
        noLabel: t('general.no'),
        variant: 'danger',
        hideNoButton: false
      }
      return dialogStore.openDialog(payload)
    }

    async function removeManga () {
      const go = await userValidationDeleteManga()
      if (go) {
        await storeHelpers.deleteManga(mangaId)
        notificationsStore.showNotification({
          title: t('manga.manga_deleted'),
          message: `${manga.value.canonicalTitle} ${t('manga.manga_has_being_deleted')} `,
          type: 'success'
        })
        router.push({
          name: 'Mangas',
          params: {}
        })
      }
    }

    async function switchBookmark () {
      await mangasStore.updateMangaBookmark(mangaId)
    }

    async function switchReaded () {
      await mangasStore.updateMangaReaded(mangaId)
    }

    function contentRatingClass (rating) {
      if (rating === 'safe') {
        return 'inline-flex items-center rounded-md dark:bg-darkLight-500/50 dart:text-accent-200 dark:ring-0 bg-green-50/50 px-2 py-1 text-xs font-medium tracking-tight text-green-700 ring-1 ring-inset ring-green-600/20'
      } else {
        return 'inline-flex items-center rounded-md dark:bg-darkLight-500/50 dart:text-red-200 dark:ring-0 bg-red-50/50 px-2 py-1 text-xs font-medium tracking-tight text-red-700 ring-1 ring-inset ring-red-600/20'
      }
    }

    const classCover = computed(() => {
      // filter: drop-shadow(0 0 0.75rem rgba(r, g, b, 0.8));
      const color = mangaColor.data
      const rgb = []
      if (color) {
        rgb[0] = parseInt((style.trimhex(color)).substring(0, 2), 16)
        rgb[1] = parseInt((style.trimhex(color)).substring(2, 4), 16)
        rgb[2] = parseInt((style.trimhex(color)).substring(4, 6), 16)
      } else {
        return '0 0 0.75rem rgba(0, 0, 0, 0.5)'
      }
      return `0 0 2.75rem rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.38)`
    })

    async function onUpdateManga () {
      const mangaUpdate = {
        userRating: parseFloat(mangaUserScore.value)
      }
      return await libraryAPI.postManga(mangaId, mangaUpdate)
    }

    const mangaPublisher = computed(() => {
      const publishers = manga.value?.publishers || []
      return publishers[0] || ''
    })

    // 封面下方的一行信息：只有真正有内容时才拼接，避免出现孤零零的 " - 出版商"
    const coverCaption = computed(() => {
      const m = manga.value || {}
      const primaryAltTitle = String(m.primaryAltTitle || '').trim()
      const showAltTitle = primaryAltTitle && primaryAltTitle !== String(m.canonicalTitle || '').trim()
      const serialization = String(m.serialization || '').trim()
      const publisher = String(mangaPublisher.value || '').trim()
      const parts = []
      if (showAltTitle) parts.push(primaryAltTitle)
      if (serialization) parts.push(serialization)
      if (publisher) {
        parts.push(`${t('manga.published_by')} ${formatAuthor(publisher)}`)
      }
      return parts.join(' - ')
    })

    // 年份：只有 startYear 存在时才展示，有 endYear 或 status 才追加 " - ..."
    const yearLabel = computed(() => {
      const m = manga.value || {}
      const startYear = String(m.startYear ?? '').trim()
      if (!startYear) return ''
      const tail = String(m.endYear ?? '').trim() || String(m.status ?? '').trim()
      return tail ? `${startYear} - ${tail}` : startYear
    })

    const formatAuthor = (author) => storeHelpers.formatAuthor(author)

    // ---- 编辑信息 ----
    const editModalOpen = ref(false)
    const savingMeta = ref(false)
    const editForm = reactive({
      canonicalTitle: '',
      authors: '',
      startYear: '',
      genres: '',
      tags: '',
      description: ''
    })

    function splitList (value) {
      return String(value || '').split(/[,，]/).map(v => v.trim()).filter(Boolean)
    }

    function openEditModal () {
      const m = manga.value || {}
      editForm.canonicalTitle = m.canonicalTitle || ''
      editForm.authors = storeHelpers.formatAuthors(m.authors)
      editForm.startYear = m.startYear ?? ''
      editForm.genres = (m.genres || []).join(', ')
      editForm.tags = (m.tags || []).join(', ')
      editForm.description = storeHelpers.getMangaDescription(m) === 'No description available.'
        ? ''
        : storeHelpers.getMangaDescription(m)
      editModalOpen.value = true
    }

    function closeEditModal () {
      editModalOpen.value = false
    }

    async function saveMangaMetadata () {
      if (savingMeta.value) return
      savingMeta.value = true
      const description = editForm.description || ''
      const payload = {
        canonicalTitle: editForm.canonicalTitle.trim(),
        authors: splitList(editForm.authors),
        startYear: editForm.startYear === '' ? null : Number(editForm.startYear),
        genres: splitList(editForm.genres),
        tags: splitList(editForm.tags),
        description: { ...(manga.value?.description || {}), en_us: description },
        synopsis: { ...(manga.value?.synopsis || {}), en: description }
      }
      try {
        const res = await libraryAPI.postManga(mangaId, payload)
        if (res.success) {
          editModalOpen.value = false
          await mangasStore.fetchManga(mangaId)
          notificationsStore.showNotification({
            title: t('manga.edit_saved'),
            message: payload.canonicalTitle || '',
            type: 'success'
          })
        } else {
          notificationsStore.showNotification({
            title: t('manga.edit_failed'),
            message: res.message || '',
            type: 'error'
          })
        }
      } finally {
        savingMeta.value = false
      }
    }

    ambient.value = new Ambient({
      insertCSS: false,
      retainAttributes: false,
      blur: -1
    })

    onMounted(async () => {
      await Promise.all([
        mangasStore.fetchManga(mangaId),
        mangasStore.fetchDiskSize(mangaId),
        mangasStore.fetchChapters(mangaId)
      ])

      const current = manga.value || {}
      document.title = current.canonicalTitle || 'Manga - Teemii'
      pageTitle.value = current.canonicalTitle || ''
      mangaColor.data = current.color
      mangaUserScore.value = parseFloat(current.userRating) || 0
      updatePagination()
      ambient.value.mount()
      isLoaded.value = true
    })
    // expose
    return {
      t,
      imgPlaceholder,
      useChapterDotStateClass,
      onChapterSearch,
      contentRatingClass,
      continueReading,
      switchReaded,
      switchBookmark,
      manga,
      ownedChapters,
      formatDateTime,
      formatDiskSize,
      suggestions,
      storeIsLoading,
      onTabChange,
      storeHelpers,
      formatNumber,
      //
      ambient,
      mangaUserScore,
      onUpdateManga,
      averageReleaseIntervalTip,
      classCover,
      mangaPublisher,
      coverCaption,
      yearLabel,
      chapterSortOrder,
      toggleChapterSortOrder,
      formatAuthor,
      editModalOpen,
      editForm,
      savingMeta,
      openEditModal,
      closeEditModal,
      saveMangaMetadata,
      lastChapters,
      removeManga,
      heroIcons,
      selected,
      chaptersPaginated,
      mangaId,
      pageChange,
      isLoaded,
      pagination,
      chaptersCount,
      modalActive
    }
  }
}
</script>
