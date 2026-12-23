<template>
  <!-- Static sidebar for desktop -->
  <div class="z-40 hidden md:fixed md:inset-y-0 md:flex md:flex-col">
    <div
        class="hidden h-full w-20 border-r border-main-200/80 bg-white md:block dark:border-darkMain-300/50 dark:bg-darkMain-800">
      <div class="relative flex h-full flex-col items-center py-6">
        <router-link to="/" class="flex items-center justify-center" aria-label="Teemii home">
          <img class="h-10 w-auto shrink-0" src="/assets/icons/logo.png" alt="Timy"/>
        </router-link>

        <nav class="mt-7 flex-1" aria-label="desktop navigation">
          <ul role="list" class="flex flex-col items-center gap-1">
            <template v-for="(item, idx) in navigation" :key="item.href">
              <li v-if="idx === 2" class="my-1.5 w-8" aria-hidden="true">
                <div class="h-px w-full bg-main-200 dark:bg-darkMain-300/60"></div>
              </li>
              <li>
                <router-link :to="item.href"
                             :class="[item.current
                               ? 'bg-accent-50 text-accent-600 dark:bg-darkAccent-500/15 dark:text-darkAccent-300'
                               : 'text-main-500 hover:bg-main-100 hover:text-main-800 dark:text-light-200 dark:hover:bg-darkMain-500 dark:hover:text-light-50',
                             'group flex w-[68px] shrink-0 flex-col items-center gap-1.5 rounded-xl px-1 py-2.5 text-[10.5px] font-medium leading-none transition-colors']"
                             :aria-current="item.current ? 'page' : undefined">
                  <component :is="iconoir[item.icon]" v-if="isLoaded"
                             :class="[item.current
                               ? 'text-accent-600 dark:text-darkAccent-300'
                               : 'text-main-400 group-hover:text-main-700 dark:text-light-300 dark:group-hover:text-light-100',
                             'h-5 w-5 shrink-0 transition-colors']"
                             aria-hidden="true"/>
                  <span class="max-w-full truncate">{{ item.name }}</span>
                </router-link>
              </li>
            </template>
            <li v-if="manga" class="mt-3">
              <div class="mx-auto mb-3 h-px w-10 bg-main-200 dark:bg-darkMain-300"></div>
              <a :href="storeHelpers.getMangaHREF(manga)"
                 class="tooltip tooltip-right flex shrink-0 flex-col items-center" :data-tip="manga.canonicalTitle">
                <img :src="storeHelpers.getMangaCover(manga.id, 480, 720, 'cover')" alt="Manga cover"
                     class="h-[72px] w-12 rounded-lg object-cover ring-1 ring-black/5 transition-shadow hover:shadow-md dark:ring-white/10"/>
              </a>
            </li>
          </ul>
        </nav>

        <div class="mt-auto flex flex-col items-center gap-3 pb-2">
          <button type="button"
                  class="tooltip tooltip-right rounded-full p-2 text-main-500 transition-colors hover:bg-main-100 hover:text-main-900 dark:text-light-200 dark:hover:bg-darkMain-500 dark:hover:text-light-50"
                  :data-tip="t('navigation.toggle_theme')"
                  :aria-label="t('navigation.toggle_theme')"
                  @click="uiStore.toggleDark()">
            <component :is="uiStore.isDarkTheme ? iconoir['SunLight'] : iconoir['MoonSat']" class="h-5 w-5"/>
          </button>
          <span
              :class="[isConnected ? 'tooltip-accent' : 'tooltip-error', 'tooltip tooltip-right relative flex h-2 w-2 cursor-pointer']"
              :data-tip="statusText">
            <span v-show="eventReceived"
                  :class="[isConnected ? 'bg-emerald-500' : 'bg-red-500', 'absolute inline-flex h-full w-full animate-ping rounded-full opacity-60']"></span>
            <span
                :class="[isConnected ? 'bg-emerald-500' : 'bg-red-500', 'relative inline-flex h-2 w-2 rounded-full']"></span>
          </span>
        </div>
      </div>
    </div>
  </div>


  <!-- Mobile menu -->
  <TransitionRoot as="template" :show="mobileMenuOpen">
    <Dialog as="div" class="fixed inset-0 z-40 flex md:hidden" @close="mobileMenuOpen = false">
      <TransitionChild as="template" enter="transition-opacity ease-linear duration-300" enter-from="opacity-0"
                       enter-to="opacity-100" leave="transition-opacity ease-linear duration-300"
                       leave-from="opacity-100" leave-to="opacity-0">
        <DialogOverlay class="fixed inset-0 bg-black/50 backdrop-blur-[2px]"/>
      </TransitionChild>
      <TransitionChild as="template" enter="transition ease-in-out duration-300 transform"
                       enter-from="-translate-x-full" enter-to="translate-x-0"
                       leave="transition ease-in-out duration-300 transform" leave-from="translate-x-0"
                       leave-to="-translate-x-full">
        <div class="relative flex w-full max-w-xs flex-1 flex-col border-r border-main-200/80 bg-white pb-4 pt-5 dark:border-darkMain-300/50 dark:bg-darkMain-800">
          <TransitionChild as="template" enter="ease-in-out duration-300" enter-from="opacity-0" enter-to="opacity-100"
                           leave="ease-in-out duration-300" leave-from="opacity-100" leave-to="opacity-0">
            <div class="absolute right-0 top-1 -mr-14 p-1">
              <button type="button"
                      class="flex h-12 w-12 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                      @click="mobileMenuOpen = false">

                <component :is="heroIcons['XMarkIcon']" class="z-10 h-6 w-6 cursor-pointer text-white"/>
                <span class="sr-only">Close sidebar</span>

              </button>

            </div>
          </TransitionChild>
          <div class="flex shrink-0 items-center px-4 text-base font-semibold text-main-900 dark:text-light-50">
            <img class="mr-2 h-8 w-auto" src="/assets/icons/logo.png" alt="Teemii"/>
            TEEMII
          </div>
          <div class="mt-5 h-0 flex-1 overflow-y-auto px-2">
            <nav class="flex h-full flex-col" aria-label="mobile navigation">
              <ul role="list" class="space-y-1">
                <template v-for="(item, idx) in navigation" :key="item.href">
                  <li v-if="idx === 2" class="py-1.5" aria-hidden="true">
                    <div class="mx-2 h-px bg-main-200 dark:bg-darkMain-300/60"></div>
                  </li>
                  <li>
                    <router-link :to="item.href"
                                 @click="mobileMenuOpen = false"
                                 :class="[item.current
                                   ? 'bg-accent-50 text-accent-600 dark:bg-darkAccent-500/15 dark:text-darkAccent-300'
                                   : 'text-main-600 hover:bg-main-100 hover:text-main-900 dark:text-light-200 dark:hover:bg-darkMain-500 dark:hover:text-light-50',
                                   'group flex items-center rounded-lg px-3 py-2 text-sm font-medium transition-colors']"
                                 :aria-current="item.current ? 'page' : undefined">
                      <component :is="iconoir[item.icon]"
                                 :class="[item.current
                                   ? 'text-accent-600 dark:text-darkAccent-300'
                                   : 'text-main-400 group-hover:text-main-700 dark:text-light-300 dark:group-hover:text-light-100',
                                   'mr-3 h-5 w-5 shrink-0 transition-colors']"
                                 aria-hidden="true"/>
                      <span>{{ item.name }}</span>
                    </router-link>
                  </li>
                </template>
                <li v-if="manga">
                  <div class="mx-2 my-2 h-px bg-main-200 dark:bg-darkMain-300"></div>
                  <a :href="storeHelpers.getMangaHREF(manga)" @click="mobileMenuOpen = false"
                     class="group flex items-center rounded-lg px-3 py-2 text-sm font-medium text-main-600 transition-colors hover:bg-main-100 hover:text-main-900 dark:text-light-200 dark:hover:bg-darkMain-500 dark:hover:text-light-50">
                    <img :src="storeHelpers.getMangaCover(manga.id, 480, 720, 'cover')" alt="Manga cover"
                         class="h-8 w-6 rounded object-cover ring-1 ring-black/5 dark:ring-white/10"/>
                    <span class="mx-2 truncate">{{ manga.canonicalTitle }}</span>
                  </a>
                </li>
              </ul>
            </nav>
          </div>
          <div class="mt-2 flex shrink-0 items-center justify-between border-t border-main-200/80 px-4 pt-3 dark:border-darkMain-300/50">
            <span class="text-xs font-medium text-main-500 dark:text-light-200">{{ t('navigation.toggle_theme') }}</span>
            <button type="button"
                    class="rounded-full p-2 text-main-500 transition-colors hover:bg-main-100 hover:text-main-900 dark:text-light-200 dark:hover:bg-darkMain-500 dark:hover:text-light-50"
                    :aria-label="t('navigation.toggle_theme')"
                    @click="uiStore.toggleDark()">
              <component :is="uiStore.isDarkTheme ? iconoir['SunLight'] : iconoir['MoonSat']" class="h-5 w-5"/>
            </button>
          </div>
        </div>
      </TransitionChild>
      <div class="w-14 shrink-0" aria-hidden="true">
        <!-- Dummy element to force sidebar to shrink to fit close icon -->
      </div>
    </Dialog>
  </TransitionRoot>

  <div
      class="sticky top-0 z-40 flex items-center gap-x-4 border-b border-main-200/80 bg-white/85 px-4 py-3 backdrop-blur-xl dark:border-darkMain-300/50 dark:bg-darkMain-800/85 sm:px-6 md:hidden">
    <button type="button" class="-m-2 p-2 text-main-700 dark:text-light-200" @click="mobileMenuOpen = true">
      <span class="sr-only">Open sidebar</span>
      <component :is="heroIcons['Bars3Icon']" class="h-6 w-6"/>
    </button>
    <div class="line-clamp-1 text-base font-semibold text-main-900 dark:text-light-100">{{ pageTitle }}</div>
  </div>
</template>

<script>
import { ref, onMounted, computed } from 'vue'
import { useRoute } from 'vue-router'
import * as heroIcons from '@heroicons/vue/24/outline'
import { useSocketStore } from '@/stores/socketsStore'
import { useMangaStore } from '@/stores/mangasStore'
import { useUserInterfaceStore } from '@/stores/userInterfaceStore'
import storeHelpers from '@/stores/utils'
import {
  XMarkIcon,
} from '@heroicons/vue/24/outline'
import { pageTitle } from '@/global.js'
import {
  Dialog,
  DialogOverlay,
  Menu,
  MenuButton,
  MenuItem,
  MenuItems,
  TransitionChild,
  TransitionRoot
} from '@headlessui/vue'
import * as iconoir from '@iconoir/vue'
import { useTranslation } from 'i18next-vue'

export default {
  components: {
    Dialog,
    DialogOverlay,
    Menu,
    MenuButton,
    MenuItem,
    MenuItems,
    TransitionChild,
    TransitionRoot
  },
  setup () {
    const { t } = useTranslation()
    const route = useRoute()

    const isRouteActive = (href) => {
      const p = route.path || '/'
      if (href === '/') return p === '/'
      return p === href || p.startsWith(`${href}/`)
    }

    // 左侧导航顺序：阅读区（首页 -> 收藏）在前，管理区（目录 -> 设置）在后
    const navigation = computed(() => [
      { name: t('navigation.home'), href: '/', primary: true, icon: 'HomeSimple', current: isRouteActive('/') },
      { name: t('navigation.collection'), href: '/mangas', primary: true, icon: 'BookStack', current: isRouteActive('/mangas') },
      { name: t('navigation.library'), href: '/library', primary: false, icon: 'Folder', current: isRouteActive('/library') },
      { name: t('navigation.settings'), href: '/settings', primary: false, icon: 'Settings', current: isRouteActive('/settings') }
    ])

    const navTitle = computed(() => {
      const active = navigation.value.find(item => item.current)
      return active ? active.name : t('navigation.home')
    })
    const isLoaded = ref(false)
    const mobileMenuOpen = ref(false)

    const socketStore = useSocketStore()
    const storeIsLoading = computed(() => socketStore.getIsLoading)
    const isConnected = computed(() => socketStore.getIsConnected)
    const eventReceived = computed(() => socketStore.getNotificationReceived)
    const mangasStore = useMangaStore()
    const uiStore = useUserInterfaceStore()
    const manga = computed(() => mangasStore.getLastManga)

    const statusText = computed(() => {
      if (storeIsLoading.value) {
        return t('navigation.backend_loading')
      } else if (isConnected.value) {
        return t('navigation.backend_running')
      } else {
        return t('navigation.backend_stopped')
      }
    })

    onMounted(() => {
      isLoaded.value = true
    })
    return {
      t,
      pageTitle,
      navTitle,
      XMarkIcon,
      storeHelpers,
      manga,
      statusText,
      iconoir,
      heroIcons,
      isLoaded,
      navigation,
      mobileMenuOpen,
      storeIsLoading,
      isConnected,
      eventReceived,
      uiStore
    }
  }
}
</script>