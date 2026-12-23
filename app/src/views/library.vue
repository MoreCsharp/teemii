<template>
  <div class="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
    <!-- 页面标题 + 顶部操作组（与设置页统一：直接印在画布上，无悬空白条） -->
    <header class="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight text-main-900 dark:text-light-50">
          {{ t('navigation.library') }}
        </h1>
        <p class="mt-1.5 text-sm text-main-500 dark:text-light-600">
          {{ t('library.page_subtitle') }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <span v-if="running"
              class="inline-flex items-center gap-1.5 rounded-full bg-accent-50 px-3 py-1 text-xs font-medium text-accent-700 ring-1 ring-accent-200 dark:bg-darkAccent-500/15 dark:text-darkAccent-300 dark:ring-darkAccent-700/60">
          <span class="h-1.5 w-1.5 animate-ping rounded-full bg-accent-500 dark:bg-darkAccent-400"></span>
          {{ runningLabel }}
        </span>
        <TBaseButton variant="primary" size="sm" :rounded="true" :disabled="running" @click="scanAll">
          {{ t('library.scan_all') }}
        </TBaseButton>
        <TBaseButton variant="secondary" size="sm" :rounded="true" :disabled="running" @click="forceRescan">
          {{ t('library.force_rescan') }}
        </TBaseButton>
        <TBaseButton variant="secondary" size="sm" :rounded="true" :disabled="running || rebuilding" @click="rebuildAllCovers">
          {{ t('library.rebuild_covers') }}
        </TBaseButton>
      </div>
    </header>

    <!-- 4 列紧凑概览指标 -->
    <dl class="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div class="rounded-xl border border-main-200/80 bg-white px-4 py-3.5 dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
        <dt class="text-xs font-medium text-main-500 dark:text-light-600">{{ t('library.directories') }}</dt>
        <dd class="mt-1 text-xl font-semibold tabular-nums text-main-900 dark:text-light-50">{{ roots.length }}</dd>
      </div>
      <div class="rounded-xl border border-main-200/80 bg-white px-4 py-3.5 dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
        <dt class="text-xs font-medium text-main-500 dark:text-light-600">{{ t('library.status_ready') }}</dt>
        <dd class="mt-1 text-xl font-semibold tabular-nums"
            :class="counts.ready > 0 ? 'text-accent-600 dark:text-darkAccent-400' : 'text-main-900 dark:text-light-50'">
          {{ counts.ready }}
        </dd>
      </div>
      <div class="rounded-xl border border-main-200/80 bg-white px-4 py-3.5 dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
        <dt class="text-xs font-medium text-main-500 dark:text-light-600">{{ t('library.status_error') }}</dt>
        <dd class="mt-1 text-xl font-semibold tabular-nums"
            :class="counts.error > 0 ? 'text-red-600 dark:text-red-400' : 'text-main-900 dark:text-light-50'">
          {{ counts.error }}
        </dd>
      </div>
      <div class="rounded-xl border border-main-200/80 bg-white px-4 py-3.5 dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
        <dt class="text-xs font-medium text-main-500 dark:text-light-600">{{ t('library.status_missing') }}</dt>
        <dd class="mt-1 text-xl font-semibold tabular-nums"
            :class="counts.missing > 0 ? 'text-yellow-600 dark:text-yellow-400' : 'text-main-900 dark:text-light-50'">
          {{ counts.missing }}
        </dd>
      </div>
    </dl>

    <!-- 提示信息 -->
    <div v-if="message"
         class="mb-6 flex items-center justify-between gap-3 rounded-xl border border-accent-200 bg-accent-50/70 px-4 py-3 text-sm text-accent-800 dark:border-darkAccent-700/60 dark:bg-darkAccent-900/30 dark:text-darkAccent-200">
      <span class="min-w-0 flex-1 break-all">{{ message }}</span>
      <button type="button" class="shrink-0 text-accent-600 hover:text-accent-800 dark:text-darkAccent-300" @click="message = ''">
        <component :is="heroIcons['XMarkIcon']" class="h-4 w-4"/>
      </button>
    </div>

    <div class="space-y-6">
      <!-- 扫描目录卡片（整合新增输入框与目录列表） -->
      <section class="overflow-hidden rounded-xl border border-main-200/80 bg-white dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
        <div class="border-b border-main-100 px-6 py-4 dark:border-darkMain-300/40">
          <h2 class="text-base font-semibold text-main-900 dark:text-light-100">{{ t('library.directories') }}</h2>
          <p class="mt-0.5 text-xs leading-relaxed text-main-500 dark:text-light-600">
            {{ t('library.path_hint') }}
          </p>
        </div>

        <!-- 添加目录行 -->
        <div class="border-b border-main-100 bg-main-50/50 px-6 py-4 dark:border-darkMain-300/40 dark:bg-darkMain-700/30">
          <div class="flex flex-wrap items-end gap-2.5">
            <div class="min-w-60 flex-1">
              <TBaseInputGroup :label="t('library.add_directory')" :tooltip="t('library.path_hint_short')">
                <TBaseInput v-model="newPath"
                            placeholder="/volume1/manga"
                            @keyup.enter="addRoot"/>
              </TBaseInputGroup>
            </div>
            <TBaseButton variant="secondary" size="md" :rounded="true" :disabled="working" @click="openBrowse">
              {{ t('library.browse') }}
            </TBaseButton>
            <TBaseButton variant="primary" size="md" :rounded="true" :disabled="!newPath || working" @click="addRoot">
              {{ t('library.add') }}
            </TBaseButton>
          </div>
        </div>

        <!-- 目录列表 -->
        <div v-if="!roots.length" class="p-6">
          <p class="rounded-lg border border-dashed border-main-200 px-4 py-10 text-center text-sm text-main-400 dark:border-darkMain-300/50 dark:text-light-600">
            {{ t('library.no_directories') }}
          </p>
        </div>
        <ul v-else class="divide-y divide-main-100 dark:divide-darkMain-300/40">
          <li v-for="root in roots" :key="root.id"
              class="flex flex-wrap items-center justify-between gap-4 px-6 py-4 transition-colors hover:bg-main-50/40 dark:hover:bg-darkMain-500/30">
            <div class="flex min-w-0 flex-1 items-start gap-3">
              <div class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-50 text-accent-600 dark:bg-darkAccent-500/15 dark:text-darkAccent-400">
                <component :is="heroIcons['FolderIcon']" class="h-4 w-4"/>
              </div>
              <div class="min-w-0 flex-1">
                <p class="break-all font-mono text-sm font-medium text-main-900 dark:text-light-100">{{ root.path }}</p>
                <p class="mt-1 text-xs text-main-500 dark:text-light-600">
                  <template v-if="root.lastScanAt">
                    {{ t('library.last_scan') }}：{{ formatDate(root.lastScanAt) }} · {{ summarize(root.lastScanResult) }}
                  </template>
                  <template v-else>{{ t('library.never_scanned') }}</template>
                </p>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-3">
              <TBaseSwitch :model-value="root.autoScan" :label-left="t('library.auto_scan')"
                           @update:model-value="v => patchRoot(root, { autoScan: v })"/>
              <TBaseSwitch :model-value="root.enabled" :label-left="t('library.enabled')"
                           @update:model-value="v => patchRoot(root, { enabled: v })"/>
              <div class="flex items-center gap-1.5">
                <TBaseButton variant="secondary" size="xs" :rounded="true" :disabled="running"
                             @click="scanOne(root)">
                  {{ t('library.scan') }}
                </TBaseButton>
                <TBaseButton variant="secondary" size="xs" :rounded="true"
                             class="!border-red-200 !bg-red-50 !text-red-600 hover:!bg-red-100 dark:!border-red-500/40 dark:!bg-red-500/10 dark:!text-red-300 dark:hover:!bg-red-500/20"
                             @click="askRemoveRoot(root)">
                  {{ t('library.remove') }}
                </TBaseButton>
              </div>
            </div>
          </li>
        </ul>
      </section>

      <!-- 归档状态明细卡片 -->
      <section v-if="archives.length || filterStatus || archiveSearch"
               class="overflow-hidden rounded-xl border border-main-200/80 bg-white dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-main-100 px-6 py-4 dark:border-darkMain-300/40">
          <div>
            <h2 class="text-base font-semibold text-main-900 dark:text-light-100">{{ t('library.archives') }}</h2>
          </div>
          <span class="text-xs text-main-400 dark:text-light-600">
            {{ pagination.totalItems }} / {{ counts.total ?? pagination.totalItems }}
          </span>
        </div>

        <!-- 筛选工具栏：状态胶囊 + 路径搜索 -->
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-main-100 bg-main-50/50 px-6 py-3 dark:border-darkMain-300/40 dark:bg-darkMain-700/30">
          <div class="flex flex-wrap items-center gap-1.5" role="group" :aria-label="t('library.archive_status')">
            <button v-for="opt in statusOptions" :key="opt.value" type="button"
                    :class="[filterStatus === opt.value
                      ? 'bg-accent-500 text-white dark:bg-darkAccent-500'
                      : 'bg-white text-main-600 ring-1 ring-main-200/80 hover:text-main-900 dark:bg-darkMain-600 dark:text-light-400 dark:ring-darkMain-300/50 dark:hover:text-light-100',
                    'rounded-md px-2.5 py-1 text-xs font-medium transition-colors']"
                    @click="selectStatus(opt.value)">
              {{ opt.label }}
            </button>
          </div>
          <div class="flex min-w-56 flex-1 items-center gap-2 sm:max-w-sm">
            <div class="flex-1">
              <TBaseInput v-model="archiveSearch" :placeholder="t('library.archive_search_placeholder')"
                          iconLeft="MagnifyingGlassIcon"
                          @keyup.enter="onFilterChange"/>
            </div>
            <TBaseButton size="sm" variant="secondary" :rounded="true" :disabled="loading" @click="onFilterChange">
              {{ t('library.filter_apply') }}
            </TBaseButton>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full table-auto text-left text-sm">
            <thead class="border-b border-main-100 bg-main-50/40 text-xs uppercase text-main-400 dark:border-darkMain-300/40 dark:bg-darkMain-700/20 dark:text-light-600">
            <tr>
              <th class="py-2.5 pl-6 pr-4 font-medium">{{ t('library.archive_path') }}</th>
              <th class="whitespace-nowrap py-2.5 pr-4 font-medium">{{ t('library.archive_status') }}</th>
              <th class="whitespace-nowrap py-2.5 pr-6 text-right font-medium">{{ t('library.archive_pages') }}</th>
            </tr>
            </thead>
            <tbody class="divide-y divide-main-100 dark:divide-darkMain-300/40">
            <tr v-for="a in archives" :key="a.path"
                class="transition-colors hover:bg-main-50/50 dark:hover:bg-darkMain-500/40">
              <td class="max-w-0 break-all py-2.5 pl-6 pr-4 font-mono text-xs text-main-800 dark:text-light-200">{{ a.path }}</td>
              <td class="whitespace-nowrap py-2.5 pr-4">
                <span :class="statusClass(a.status)">{{ a.status }}</span>
                <span v-if="a.note" class="ml-2 text-xs text-main-400 dark:text-light-600">{{ a.note }}</span>
              </td>
              <td class="whitespace-nowrap py-2.5 pr-6 text-right text-xs tabular-nums text-main-600 dark:text-light-400">{{ a.pageCount ?? '-' }}</td>
            </tr>
            <tr v-if="!archives.length && !loading">
              <td colspan="3" class="px-6 py-8 text-center text-sm text-main-400 dark:text-light-600">
                {{ t('library.archive_empty') }}
              </td>
            </tr>
            </tbody>
          </table>
        </div>

        <!-- 分页底栏 -->
        <div v-if="pagination.totalPages > 1"
             class="flex flex-wrap items-center justify-between gap-3 border-t border-main-100 bg-main-50/50 px-6 py-3 text-sm dark:border-darkMain-300/40 dark:bg-darkMain-700/30">
          <p class="text-xs text-main-500 dark:text-light-600">
            {{ t('library.page_info', {
              page: pagination.page,
              totalPages: pagination.totalPages,
              totalItems: pagination.totalItems
            }) }}
          </p>
          <div class="flex items-center gap-2">
            <TBaseButton size="xs" variant="secondary" :rounded="true"
                         :disabled="pagination.page <= 1 || loading" @click="goPage(pagination.page - 1)">
              {{ t('library.prev_page') }}
            </TBaseButton>
            <span class="text-xs tabular-nums text-main-500 dark:text-light-400">
              {{ pagination.page }} / {{ pagination.totalPages }}
            </span>
            <TBaseButton size="xs" variant="secondary" :rounded="true"
                         :disabled="pagination.page >= pagination.totalPages || loading"
                         @click="goPage(pagination.page + 1)">
              {{ t('library.next_page') }}
            </TBaseButton>
          </div>
        </div>
      </section>
    </div>

    <!-- 服务端目录浏览弹窗 -->
    <TBaseModal :show="browseModal.open" size="md" @close="closeBrowseModal">
      <template #header>
        <div class="flex w-full items-center justify-between">
          <h3 class="text-base font-semibold text-main-900 dark:text-light-100">
            {{ t('library.browse_title') }}
          </h3>
          <button type="button"
                  class="rounded-md p-1 text-main-400 transition-colors hover:bg-main-100 hover:text-main-700 dark:text-light-600 dark:hover:bg-darkMain-600 dark:hover:text-light-100"
                  @click="closeBrowseModal">
            <component :is="heroIcons['XMarkIcon']" class="h-5 w-5"/>
          </button>
        </div>
      </template>
      <div class="mx-6 mb-6 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p class="min-w-0 flex-1 break-all rounded-lg border border-main-200/80 bg-main-50 px-3 py-2 font-mono text-xs text-main-700 dark:border-darkMain-300/50 dark:bg-darkMain-700 dark:text-light-300">
            {{ browseModal.current || '/' }}
          </p>
          <TBaseButton size="sm" variant="secondary" :rounded="true"
                       :disabled="browseModal.loading || browseModal.parent === null"
                       @click="browseTo(browseModal.parent)">
            {{ t('library.browse_up') }}
          </TBaseButton>
        </div>

        <div class="max-h-72 min-h-32 overflow-y-auto rounded-lg border border-main-200/80 bg-white dark:border-darkMain-300/50 dark:bg-darkMain-700/40">
          <p v-if="browseModal.loading" class="p-6 text-center text-sm text-main-400">
            {{ t('library.browse_loading') }}
          </p>
          <p v-else-if="!browseModal.directories.length" class="p-6 text-center text-sm text-main-400 dark:text-light-600">
            {{ t('library.browse_empty') }}
          </p>
          <ul v-else class="divide-y divide-main-100 dark:divide-darkMain-300/40">
            <li v-for="dir in browseModal.directories" :key="dir.path"
                class="group flex cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-sm text-main-700 transition-colors hover:bg-accent-50 dark:text-light-300 dark:hover:bg-darkMain-500/60"
                @click="browseTo(dir.path)">
              <span class="flex min-w-0 flex-1 items-center gap-2">
                <component :is="heroIcons['FolderIcon']" class="h-4 w-4 shrink-0 text-accent-500 dark:text-darkAccent-400"/>
                <span class="min-w-0 break-all group-hover:text-accent-800 dark:group-hover:text-light-100">{{ dir.name }}</span>
              </span>
              <component :is="heroIcons['ChevronRightIcon']"
                         class="h-4 w-4 shrink-0 text-main-300 transition-transform group-hover:translate-x-0.5 group-hover:text-accent-600 dark:text-darkMain-200 dark:group-hover:text-darkAccent-300"/>
            </li>
          </ul>
        </div>

        <div class="flex justify-end gap-2 pt-2">
          <TBaseButton size="sm" variant="secondary" :rounded="true" @click="closeBrowseModal">
            {{ t('library.cancel') }}
          </TBaseButton>
          <TBaseButton size="sm" variant="primary" :rounded="true"
                       :disabled="browseModal.loading || !browseModal.current"
                       @click="selectCurrentDir">
            {{ t('library.browse_select_current') }}
          </TBaseButton>
        </div>
      </div>
    </TBaseModal>

    <!-- 删除目录确认弹窗：两步确认 + 选择是否清理索引 -->
    <TBaseModal :show="removeModal.open" size="sm" @close="closeRemoveModal">
      <template #header>
        <div class="flex w-full items-center justify-between">
          <h3 class="text-base font-semibold text-main-900 dark:text-light-100">
            {{ t('library.remove_confirm_title') }}
          </h3>
          <button type="button"
                  class="rounded-md p-1 text-main-400 transition-colors hover:bg-main-100 hover:text-main-700 dark:text-light-600 dark:hover:bg-darkMain-600 dark:hover:text-light-100"
                  @click="closeRemoveModal">
            <component :is="heroIcons['XMarkIcon']" class="h-5 w-5"/>
          </button>
        </div>
      </template>
      <div class="mx-6 mb-6 space-y-4">
        <p class="break-all rounded-lg bg-main-50 px-3 py-2 font-mono text-xs text-main-700 dark:bg-darkMain-700 dark:text-light-300">
          {{ removeModal.root?.path }}
        </p>
        <p class="text-xs leading-relaxed text-main-500 dark:text-light-600">
          {{ t('library.remove_confirm_desc') }}
        </p>

        <div class="space-y-2">
          <label class="flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition-colors"
                 :class="removeModal.purge ? 'border-main-200 dark:border-darkMain-300/50' : 'border-accent-500 bg-accent-50/40 dark:border-darkAccent-400 dark:bg-darkAccent-500/10'">
            <input v-model="removeModal.purge" type="radio" :value="false" class="mt-0.5"/>
            <span>
              <span class="block text-sm font-medium text-main-800 dark:text-light-100">
                {{ t('library.remove_keep_data') }}
              </span>
              <span class="mt-0.5 block text-xs text-main-500 dark:text-light-600">
                {{ t('library.remove_keep_data_desc') }}
              </span>
            </span>
          </label>
          <label class="flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition-colors"
                 :class="removeModal.purge ? 'border-red-500 bg-red-50/40 dark:border-red-500/70 dark:bg-red-500/10' : 'border-main-200 dark:border-darkMain-300/50'">
            <input v-model="removeModal.purge" type="radio" :value="true" class="mt-0.5"/>
            <span>
              <span class="block text-sm font-medium text-main-800 dark:text-light-100">
                {{ t('library.remove_purge') }}
              </span>
              <span class="mt-0.5 block text-xs text-main-500 dark:text-light-600">
                {{ t('library.remove_purge_desc') }}
              </span>
            </span>
          </label>
        </div>

        <div class="flex justify-end gap-2 pt-2">
          <TBaseButton size="sm" variant="secondary" :rounded="true" :disabled="working" @click="closeRemoveModal">
            {{ t('library.cancel') }}
          </TBaseButton>
          <TBaseButton size="sm" :variant="removeModal.purge ? 'danger' : 'primary'" :rounded="true" :disabled="working" @click="confirmRemoveRoot">
            {{ t('library.remove_confirm') }}
          </TBaseButton>
        </div>
      </div>
    </TBaseModal>
  </div>
</template>

<script>
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue'
import { useTranslation } from 'i18next-vue'
import apiLibrary from '@/api/library.js'
import TBaseModal from '@/components/base/TBaseModal.vue'
import { pageTitle } from '@/global'
import { useMangaStore } from '@/stores/mangasStore'
import * as heroIcons from '@heroicons/vue/24/outline'

export default {
  components: { TBaseModal },
  setup () {
    const { t } = useTranslation()
    const mangasStore = useMangaStore()

    const roots = ref([])
    const archives = ref([])
    const counts = reactive({ ready: 0, error: 0, missing: 0, total: 0 })
    const running = ref(false)
    const runningInfo = ref(null)
    const rebuilding = ref(false)
    const loading = ref(false)

    const newPath = ref('')
    const working = ref(false)
    const message = ref('')

    // 归档筛选
    const filterStatus = ref('')
    const archiveSearch = ref('')
    const pagination = reactive({ page: 1, size: 50, totalItems: 0, totalPages: 1 })

    const statusOptions = computed(() => [
      { label: t('library.filter_all'), value: '' },
      { label: t('library.status_ready'), value: 'ready' },
      { label: t('library.status_error'), value: 'error' },
      { label: t('library.status_missing'), value: 'missing' }
    ])

    // 目录浏览弹窗
    const browseModal = reactive({
      open: false,
      loading: false,
      current: '',
      parent: null,
      directories: []
    })

    const runningLabel = computed(() => {
      const info = runningInfo.value
      if (!info) return t('library.scanning')
      const hasProgress = typeof info.total === 'number' && info.total > 0
      const done = typeof info.done === 'number' ? Math.min(info.done, info.total) : 0
      const progress = hasProgress ? ` ${done} / ${info.total}` : ''
      if (info.mode === 'rebuild-covers') {
        return `${t('library.rebuilding_progress')}${progress}`
      }
      if (info.mode === 'scan') {
        return hasProgress
          ? `${t('library.scanning_progress')}${progress}`
          : t('library.scanning')
      }
      return t('library.scanning')
    })

    // 删除确认
    const removeModal = reactive({ open: false, root: null, purge: false })

    let pollTimer = null

    async function refresh () {
      const wasRunning = running.value
      loading.value = true
      const res = await apiLibrary.getScanStatus({
        page: pagination.page,
        size: pagination.size,
        status: filterStatus.value,
        search: archiveSearch.value
      })
      loading.value = false
      if (!res.success) return
      const data = res.body
      roots.value = data.roots || []
      archives.value = data.archives || []
      counts.ready = data.counts?.ready || 0
      counts.error = data.counts?.error || 0
      counts.missing = data.counts?.missing || 0
      counts.total = data.counts?.total ?? 0
      runningInfo.value = (data.running && typeof data.running === 'object') ? data.running : null
      running.value = !!data.running

      if (data.pagination) {
        pagination.page = data.pagination.page || pagination.page
        pagination.size = data.pagination.size || pagination.size
        pagination.totalItems = data.pagination.totalItems ?? archives.value.length
        pagination.totalPages = data.pagination.totalPages || 1
      } else {
        pagination.totalItems = archives.value.length
        pagination.totalPages = 1
      }

      // 扫描刚完成时同步刷新书库 store，避免切回书架命中旧内存缓存
      if (wasRunning && !running.value) {
        mangasStore.fetchMangas()
      }

      if (running.value) {
        if (!pollTimer) {
          pollTimer = setInterval(refresh, 2000)
        }
      } else if (pollTimer) {
        clearInterval(pollTimer)
        pollTimer = null
      }
    }

    function selectStatus (val) {
      if (filterStatus.value === val) return
      filterStatus.value = val
      onFilterChange()
    }

    function onFilterChange () {
      pagination.page = 1
      refresh()
    }

    function goPage (page) {
      const target = Math.min(Math.max(1, page), Math.max(1, pagination.totalPages))
      if (target === pagination.page) return
      pagination.page = target
      refresh()
    }

    // ---- 目录浏览 ----
    async function browseTo (path) {
      browseModal.loading = true
      const res = await apiLibrary.browseDirs(path || '')
      browseModal.loading = false
      if (!res.success) {
        message.value = res.message || t('library.browse_failed')
        return
      }
      const data = res.body || {}
      browseModal.current = data.current || ''
      browseModal.parent = data.parent === undefined ? null : data.parent
      browseModal.directories = Array.isArray(data.directories) ? data.directories : []
    }

    async function openBrowse () {
      browseModal.open = true
      const start = (newPath.value || '').trim()
      await browseTo(start)
      if (!browseModal.current && start) await browseTo('')
    }

    function closeBrowseModal () {
      // 只关闭弹窗：保留 current/directories，避免 200ms 退场动画中内容先行塌陷
      browseModal.open = false
    }

    function selectCurrentDir () {
      if (browseModal.current) newPath.value = browseModal.current
      closeBrowseModal()
    }

    async function triggerScan (path) {
      const res = await apiLibrary.triggerScan(path)
      if (res.success) {
        running.value = true
        if (!pollTimer) pollTimer = setInterval(refresh, 2000)
        await refresh()
      } else if (res.message) {
        message.value = res.message
      }
    }

    async function addRoot () {
      if (!newPath.value) return
      const addedPath = newPath.value.trim()
      working.value = true
      message.value = ''
      const res = await apiLibrary.addScanRoot(addedPath)
      if (res.success) {
        message.value = t('library.added', { path: addedPath })
        newPath.value = ''
        await refresh()
        await triggerScan(addedPath)
      } else {
        message.value = res.message || t('library.add_failed')
      }
      working.value = false
    }

    async function patchRoot (root, patch) {
      const res = await apiLibrary.updateScanRoot(root.id, patch)
      if (res.success) {
        Object.assign(root, patch)
      } else {
        message.value = res.message || ''
      }
    }

    function askRemoveRoot (root) {
      removeModal.open = true
      removeModal.root = root
      removeModal.purge = false
    }

    function closeRemoveModal () {
      removeModal.open = false
    }

    async function confirmRemoveRoot () {
      const root = removeModal.root
      if (!root) return
      working.value = true
      const res = await apiLibrary.deleteScanRoot(root.id, removeModal.purge)
      working.value = false
      if (res.success) {
        message.value = t('library.removed', { path: root.path })
        closeRemoveModal()
        await refresh()
        mangasStore.fetchMangas()
      } else {
        message.value = res.message || t('library.remove_failed')
      }
    }

    async function scanAll () {
      message.value = ''
      const res = await apiLibrary.triggerScan()
      if (res.success) {
        message.value = t('library.scan_started')
        running.value = true
        await refresh()
      } else {
        message.value = res.message || ''
      }
    }

    async function forceRescan () {
      message.value = ''
      const res = await apiLibrary.triggerScan(null, true)
      if (res.success) {
        message.value = t('library.force_rescan_started')
        running.value = true
        await refresh()
      } else {
        message.value = res.message || ''
      }
    }

    async function rebuildAllCovers () {
      message.value = ''
      rebuilding.value = true
      const res = await apiLibrary.rebuildCovers(true)
      if (res.success) {
        message.value = t('library.rebuild_covers_started')
        running.value = true
        await refresh()
      } else {
        message.value = res.message || t('library.rebuild_covers_failed')
        rebuilding.value = false
        return
      }
      setTimeout(() => { rebuilding.value = false }, 3000)
    }

    async function scanOne (root) {
      message.value = ''
      const res = await apiLibrary.triggerScan(root.path)
      if (res.success) {
        message.value = t('library.scan_started')
        running.value = true
        await refresh()
      } else {
        message.value = res.message || ''
      }
    }

    function summarize (raw) {
      if (!raw) return ''
      try {
        const r = JSON.parse(raw)
        return `${t('library.imported')} ${r.imported ?? 0} / ${t('library.skipped')} ${r.skipped ?? 0} / ${t('library.failed')} ${r.failed ?? 0}`
      } catch (e) {
        return String(raw).slice(0, 80)
      }
    }

    function formatDate (d) {
      try {
        return new Date(d).toLocaleString()
      } catch (e) {
        return ''
      }
    }

    function statusClass (status) {
      const base = 'inline-flex items-center rounded px-2 py-0.5 text-xs font-medium '
      if (status === 'ready') return base + 'bg-accent-100 text-accent-800 dark:bg-darkAccent-500/20 dark:text-darkAccent-300'
      if (status === 'error') return base + 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300'
      return base + 'bg-yellow-100 text-yellow-800 dark:bg-yellow-500/20 dark:text-yellow-300'
    }

    onMounted(() => {
      document.title = t('navigation.library')
      pageTitle.value = t('navigation.library')
      refresh()
    })
    onUnmounted(() => {
      if (pollTimer) clearInterval(pollTimer)
    })

    return {
      t,
      heroIcons,
      roots,
      archives,
      counts,
      running,
      runningInfo,
      runningLabel,
      rebuilding,
      loading,
      newPath,
      working,
      message,
      filterStatus,
      archiveSearch,
      pagination,
      statusOptions,
      removeModal,
      browseModal,
      openBrowse,
      browseTo,
      closeBrowseModal,
      selectCurrentDir,
      selectStatus,
      triggerScan,
      onFilterChange,
      goPage,
      addRoot,
      patchRoot,
      askRemoveRoot,
      closeRemoveModal,
      confirmRemoveRoot,
      scanAll,
      forceRescan,
      rebuildAllCovers,
      scanOne,
      summarize,
      formatDate,
      statusClass
    }
  }
}
</script>
