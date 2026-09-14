<template>
  <div class="container mx-auto overflow-y-visible">
    <!-- 顶部：概览 + 操作 -->
    <div
        class="sticky left-0 top-0 z-20 mx-auto mb-8 rounded-b-lg bg-white/80 px-8 pb-4 backdrop-blur-xl transition-all duration-100 dark:bg-darkMain-800/80">
      <div class="flex flex-wrap items-start justify-between gap-4 pt-4">
        <div>
          <p class="text-base dark:text-light-50">{{ t('navigation.library') }}</p>
          <p class="text-xs tracking-tight dark:text-light-600">
            <b>{{ roots.length }}</b> {{ t('library.directories') }}
            · <b>{{ counts.ready }}</b> {{ t('library.status_ready') }}
            · <b>{{ counts.error }}</b> {{ t('library.status_error') }}
            · <b>{{ counts.missing }}</b> {{ t('library.status_missing') }}
          </p>
        </div>
        <div class="flex items-center gap-3">
          <span v-if="running" class="animate-pulse text-xs text-accent-600">{{ t('library.scanning') }}</span>
          <TBaseButton variant="primary" size="sm" :rounded="true" :disabled="running" @click="scanAll">
            {{ t('library.scan_all') }}
          </TBaseButton>
        </div>
      </div>
    </div>

    <div class="px-4 sm:px-0">
      <!-- 提示信息 -->
      <div v-if="message"
           class="mb-4 rounded-md border-l-4 border-accent-500 bg-accent-50/50 p-3 text-sm dark:bg-darkMain-700/40">
        {{ message }}
      </div>

      <!-- 新增目录 -->
      <div class="mb-8">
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

        <p v-if="!roots.length" class="text-sm text-main-400 dark:text-light-600">
          {{ t('library.no_directories') }}
        </p>

        <div v-for="root in roots" :key="root.id"
             class="mb-2 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-light-600/20 p-4 dark:border-darkMain-600/40">
          <div class="min-w-0 flex-1">
            <p class="break-all text-sm font-medium text-main-900 dark:text-light-100">{{ root.path }}</p>
            <p class="text-xs text-main-400 dark:text-light-600">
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
            <TBaseButton variant="secondary" size="sm" :rounded="true" @click="removeRoot(root)">
              {{ t('library.remove') }}
            </TBaseButton>
          </div>
        </div>
      </div>

      <!-- 归档状态 -->
      <div v-if="archives.length">
        <h3 class="mb-3 text-lg font-bold text-main-900 dark:text-light-100">{{ t('library.archives') }}</h3>
        <table class="w-full table-auto text-sm">
          <thead class="border-b border-light-600/20 text-left text-xs uppercase text-main-400 dark:border-darkMain-600/40 dark:text-light-500">
          <tr>
            <th class="py-2">{{ t('library.archive_path') }}</th>
            <th class="py-2">{{ t('library.archive_status') }}</th>
            <th class="py-2">{{ t('library.archive_pages') }}</th>
          </tr>
          </thead>
          <tbody class="divide-y divide-light-600/10 dark:divide-darkMain-700/20">
          <tr v-for="a in archives" :key="a.path">
            <td class="max-w-0 break-all py-2 pr-4 text-main-700 dark:text-light-300">{{ a.path }}</td>
            <td class="py-2">
              <span :class="statusClass(a.status)">{{ a.status }}</span>
              <span v-if="a.note" class="ml-2 text-xs text-main-400">{{ a.note }}</span>
            </td>
            <td class="py-2 text-main-700 dark:text-light-300">{{ a.pageCount ?? '-' }}</td>
          </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<script>
import { ref, reactive, onMounted, onUnmounted, computed } from 'vue'
import { useTranslation } from 'i18next-vue'
import apiLibrary from '@/api/library.js'

export default {
  setup () {
    const { t } = useTranslation()

    const roots = ref([])
    const archives = ref([])
    const counts = reactive({ ready: 0, error: 0, missing: 0 })
    const running = ref(false)

    const newPath = ref('')
    const working = ref(false)
    const message = ref('')

    let pollTimer = null

    async function refresh () {
      const res = await apiLibrary.getScanStatus()
      if (!res.success) return
      const data = res.body
      roots.value = data.roots || []
      archives.value = data.archives || []
      counts.ready = data.counts?.ready || 0
      counts.error = data.counts?.error || 0
      counts.missing = data.counts?.missing || 0
      running.value = !!data.running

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

    async function addRoot () {
      if (!newPath.value) return
      working.value = true
      message.value = ''
      const res = await apiLibrary.addScanRoot(newPath.value.trim())
      if (res.success) {
        message.value = t('library.added', { path: newPath.value.trim() })
        newPath.value = ''
        await refresh()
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

    async function removeRoot (root) {
      const res = await apiLibrary.deleteScanRoot(root.id)
      if (res.success) {
        message.value = t('library.removed', { path: root.path })
        await refresh()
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
      roots,
      archives,
      counts,
      running,
      newPath,
      working,
      message,
      addRoot,
      patchRoot,
      removeRoot,
      scanAll,
      scanOne,
      summarize,
      formatDate,
      statusClass
    }
  }
}
</script>
