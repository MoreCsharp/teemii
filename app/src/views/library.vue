<template>
  <div class="container mx-auto overflow-y-visible">
    <!-- 顶部：概览 + 操作 -->
    <div
        class="sticky left-0 top-0 z-20 mx-auto mb-8 rounded-b-lg border-b border-main-200/80 bg-white/85 px-8 pb-4 backdrop-blur-xl transition-all duration-100 dark:border-darkMain-300/40 dark:bg-darkMain-800/85">
      <div class="flex flex-wrap items-start justify-between gap-4 pt-4">
        <div>
          <h1 class="text-lg font-semibold text-main-900 dark:text-light-100">{{ t('navigation.library') }}</h1>
          <p class="mt-1 text-xs tracking-tight text-main-500 dark:text-light-600">
            <b>{{ roots.length }}</b> {{ t('library.directories') }}
            · <b>{{ counts.ready }}</b> {{ t('library.status_ready') }}
            · <b>{{ counts.error }}</b> {{ t('library.status_error') }}
            · <b>{{ counts.missing }}</b> {{ t('library.status_missing') }}
            · <b>{{ counts.total ?? 0 }}</b> {{ t('library.status_total') }}
          </p>
        </div>
        <div class="flex items-center gap-3">
          <span v-if="running" class="animate-pulse text-xs text-accent-600">{{ runningLabel }}</span>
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
      </div>
    </div>

    <div class="px-4 pb-16 sm:px-0">
      <!-- 提示信息 -->
      <div v-if="message"
           class="mb-5 rounded-lg border border-accent-200 bg-accent-50/70 px-4 py-2.5 text-sm text-accent-800 dark:border-darkAccent-700/60 dark:bg-darkAccent-900/30 dark:text-darkAccent-200">
        {{ message }}
      </div>

      <!-- 新增目录 -->
      <div class="mb-8 rounded-xl border border-main-200/80 bg-white p-5 dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
        <!-- items-end 让按钮与输入框底对齐；说明文字必须放在这个 flex 行之外，
             否则左列被撑高，按钮会跟着对齐到文字底部，导致按钮和输入框错位 -->
        <div class="flex flex-wrap items-end gap-3">
          <div class="min-w-72 flex-1">
            <TBaseInputGroup :label="t('library.add_directory')" :tooltip="t('library.path_hint_short')">
              <TBaseInput v-model="newPath"
                          placeholder="/volume1/manga"
                          @keyup.enter="addRoot"/>
            </TBaseInputGroup>
          </div>
          <TBaseButton variant="secondary" :disabled="working" @click="openBrowse">
            {{ t('library.browse') }}
          </TBaseButton>
          <TBaseButton variant="primary" :disabled="!newPath || working" @click="addRoot">
            {{ t('library.add') }}
          </TBaseButton>
        </div>
        <!-- 长文案常显：daisyUI tooltip 宽度上限 20rem，长文本折行会溢出背景框 -->
        <p class="mt-2 text-xs leading-relaxed text-main-400 dark:text-light-600">
          {{ t('library.path_hint') }}
        </p>
      </div>

      <!-- 目录列表 -->
      <div class="mb-10">
        <h3 class="mb-3 text-lg font-bold text-main-900 dark:text-light-100">{{ t('library.directories') }}</h3>

        <p v-if="!roots.length" class="rounded-xl border border-dashed border-main-200 bg-white/60 px-4 py-6 text-center text-sm text-main-400 dark:border-darkMain-300/50 dark:bg-darkMain-600/40 dark:text-light-600">
          {{ t('library.no_directories') }}
        </p>

        <div v-for="root in roots" :key="root.id"
             class="mb-3 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-main-200/80 bg-white p-5 dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
          <div class="min-w-0 flex-1">
            <p class="break-all text-sm font-medium text-main-900 dark:text-light-100">{{ root.path }}</p>
            <p class="mt-1 text-xs text-main-400 dark:text-light-600">
              <template v-if="root.lastScanAt">
                {{ t('library.last_scan') }}: {{ formatDate(root.lastScanAt) }} —
                {{ summarize(root.lastScanResult) }}
              </template>
              <template v-else>{{ t('library.never_scanned') }}</template>
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-4">
            <TBaseSwitch :model-value="root.autoScan" :label-left="t('library.auto_scan')"
                         @update:model-value="v => patchRoot(root, { autoScan: v })"/>
            <TBaseSwitch :model-value="root.enabled" :label-left="t('library.enabled')"
                         @update:model-value="v => patchRoot(root, { enabled: v })"/>
            <TBaseButton variant="secondary" size="sm" :rounded="true" :disabled="running"
                         @click="scanOne(root)">
              {{ t('library.scan') }}
            </TBaseButton>
            <TBaseButton variant="secondary" size="sm" :rounded="true" @click="askRemoveRoot(root)">
              {{ t('library.remove') }}
            </TBaseButton>
          </div>
        </div>
      </div>

      <!-- 归档状态 -->
      <div v-if="archives.length || filterStatus || archiveSearch">
        <h3 class="mb-3 text-lg font-bold text-main-900 dark:text-light-100">{{ t('library.archives') }}</h3>

        <div class="rounded-xl border border-main-200/80 bg-white p-5 dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
        <!-- 筛选：状态 + 路径搜索 -->
        <div class="mb-4 flex flex-wrap items-end gap-3">
          <div class="w-44">
            <TBaseInputGroup :label="t('library.archive_status')">
              <select v-model="filterStatus" @change="onFilterChange"
                      class="block w-full rounded-md border border-main-300 bg-white px-3 py-2 text-sm text-main-900 shadow-sm focus:border-accent-500 focus:outline-none focus:ring-accent-500 dark:border-darkMain-600 dark:bg-darkMain-800 dark:text-light-200">
                <option v-for="opt in statusOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
              </select>
            </TBaseInputGroup>
          </div>
          <div class="min-w-64 flex-1">
            <TBaseInputGroup :label="t('library.archive_search')">
              <TBaseInput v-model="archiveSearch" :placeholder="t('library.archive_search_placeholder')"
                          iconLeft="MagnifyingGlassIcon"
                          @keyup.enter="onFilterChange"/>
            </TBaseInputGroup>
          </div>
          <TBaseButton size="sm" variant="secondary" :rounded="true" :disabled="loading" @click="onFilterChange">
            {{ t('library.filter_apply') }}
          </TBaseButton>
        </div>

        <table class="w-full table-auto text-sm">
          <thead class="border-b border-main-200/80 text-left text-xs uppercase text-main-400 dark:border-darkMain-300/50 dark:text-light-500">
          <tr>
            <th class="py-2 font-medium">{{ t('library.archive_path') }}</th>
            <th class="py-2 font-medium">{{ t('library.archive_status') }}</th>
            <th class="py-2 font-medium">{{ t('library.archive_pages') }}</th>
          </tr>
          </thead>
          <tbody class="divide-y divide-main-100 dark:divide-darkMain-300/40">
          <tr v-for="a in archives" :key="a.path" class="transition-colors hover:bg-main-50/60 dark:hover:bg-darkMain-500/40">
            <td class="max-w-0 break-all py-2.5 pr-4 text-main-700 dark:text-light-300">{{ a.path }}</td>
            <td class="py-2.5">
              <span :class="statusClass(a.status)">{{ a.status }}</span>
              <span v-if="a.note" class="ml-2 text-xs text-main-400">{{ a.note }}</span>
            </td>
            <td class="py-2.5 text-main-700 dark:text-light-300">{{ a.pageCount ?? '-' }}</td>
          </tr>
          <tr v-if="!archives.length && !loading">
            <td colspan="3" class="py-6 text-center text-sm text-main-400 dark:text-light-600">
              {{ t('library.archive_empty') }}
            </td>
          </tr>
          </tbody>
        </table>
        </div>

        <!-- 分页控件（对接后端 pagination） -->
        <div v-if="pagination.totalPages > 1"
             class="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
          <p class="text-xs text-main-400 dark:text-light-600">
            {{ t('library.page_info', {
              page: pagination.page,
              totalPages: pagination.totalPages,
              totalItems: pagination.totalItems
            }) }}
          </p>
          <div class="flex items-center gap-2">
            <TBaseButton size="sm" variant="secondary" :rounded="true"
                         :disabled="pagination.page <= 1 || loading" @click="goPage(pagination.page - 1)">
              {{ t('library.prev_page') }}
            </TBaseButton>
            <span class="text-xs text-main-500 dark:text-light-400">
              {{ pagination.page }} / {{ pagination.totalPages }}
            </span>
            <TBaseButton size="sm" variant="secondary" :rounded="true"
                         :disabled="pagination.page >= pagination.totalPages || loading"
                         @click="goPage(pagination.page + 1)">
              {{ t('library.next_page') }}
            </TBaseButton>
          </div>
        </div>
      </div>
    </div>

    <!-- 服务端目录浏览弹窗 -->
    <TBaseModal :show="browseModal.open" size="md" @close="closeBrowseModal">
      <template #header>
        <div class="flex w-full items-center justify-between">
          <h3 class="text-sm font-medium uppercase tracking-widest text-main-400 dark:text-darkLight-50">
            {{ t('library.browse_title') }}
          </h3>
          <component :is="heroIcons['XMarkIcon']"
                     class="h-6 w-6 cursor-pointer text-main-500 dark:text-darkAccent-400"
                     @click="closeBrowseModal"/>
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
          <h3 class="text-sm font-medium uppercase tracking-widest text-main-400 dark:text-darkLight-50">
            {{ t('library.remove_confirm_title') }}
          </h3>
          <component :is="heroIcons['XMarkIcon']"
                     class="h-6 w-6 cursor-pointer text-main-500 dark:text-darkAccent-400"
                     @click="closeRemoveModal"/>
        </div>
      </template>
      <div class="mx-6 mb-6 space-y-4">
        <p class="break-all text-sm text-main-700 dark:text-light-300">{{ removeModal.root?.path }}</p>
        <p class="text-xs text-main-400 dark:text-light-600">
          {{ t('library.remove_confirm_desc') }}
        </p>

        <div class="space-y-2">
          <label class="flex cursor-pointer items-start gap-2 rounded-md border p-3"
                 :class="removeModal.purge ? 'border-main-200 dark:border-darkMain-600' : 'border-accent-500'">
            <input v-model="removeModal.purge" type="radio" :value="false" class="mt-1"/>
            <span>
              <span class="block text-sm font-medium text-main-800 dark:text-light-200">
                {{ t('library.remove_keep_data') }}
              </span>
              <span class="block text-xs text-main-400 dark:text-light-600">
                {{ t('library.remove_keep_data_desc') }}
              </span>
            </span>
          </label>
          <label class="flex cursor-pointer items-start gap-2 rounded-md border p-3"
                 :class="removeModal.purge ? 'border-red-500' : 'border-main-200 dark:border-darkMain-600'">
            <input v-model="removeModal.purge" type="radio" :value="true" class="mt-1"/>
            <span>
              <span class="block text-sm font-medium text-main-800 dark:text-light-200">
                {{ t('library.remove_purge') }}
              </span>
              <span class="block text-xs text-main-400 dark:text-light-600">
                {{ t('library.remove_purge_desc') }}
              </span>
            </span>
          </label>
        </div>

        <div class="flex justify-end gap-2 pt-2">
          <TBaseButton size="sm" variant="secondary" :rounded="true" :disabled="working" @click="closeRemoveModal">
            {{ t('library.cancel') }}
          </TBaseButton>
          <TBaseButton size="sm" variant="primary" :rounded="true" :disabled="working" @click="confirmRemoveRoot">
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
import * as heroIcons from '@heroicons/vue/24/outline'

export default {
  components: { TBaseModal },
  setup () {
    const { t } = useTranslation()

    const roots = ref([])
    const archives = ref([])
    const counts = reactive({ ready: 0, error: 0, missing: 0, total: 0 })
    const running = ref(false)
    // 服务端 running 对象：null 或 { mode, startedAt, rootPath?, total?, done? }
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

      // 扫描进行中就持续轮询
      if (running.value) {
        if (!pollTimer) {
          pollTimer = setInterval(refresh, 2000)
        }
      } else if (pollTimer) {
        clearInterval(pollTimer)
        pollTimer = null
      }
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
      // 仅在重新打开时刷新目录数据；直接 browseTo(start) 让旧内容保留到新数据返回，
      // 避免打开瞬间先塌陷成空列表，关闭时也不清空以配合退场动画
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
        // 添加成功后自动扫描该目录，免去手动再点一次扫描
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
      // 同理：只关闭弹窗，不清空 root，避免退场动画时路径文字闪空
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
      // 重建完成后自动解除按钮禁用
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
      const base = 'rounded px-2 py-0.5 text-xs font-medium '
      if (status === 'ready') return base + 'bg-accent-100 text-accent-800'
      if (status === 'error') return base + 'bg-red-100 text-red-800'
      return base + 'bg-yellow-100 text-yellow-800'
    }

    onMounted(refresh)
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
