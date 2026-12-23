<template>
  <div class="container mx-auto px-4 pb-16 sm:px-6 lg:px-8">
    <!-- 顶部标题 + Tab 切换 -->
    <div
        class="sticky left-0 top-0 z-20 -mx-4 mb-8 rounded-b-lg border-b border-main-200/80 bg-white/85 px-4 pt-4 backdrop-blur-xl transition-all duration-100 dark:border-darkMain-300/40 dark:bg-darkMain-800/85 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <div class="mx-auto max-w-4xl">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h1 class="text-lg font-semibold text-main-900 dark:text-light-100">
            {{ t('navigation.settings') }}
          </h1>
          <!-- 窄屏：下拉选择 -->
          <div class="sm:hidden">
            <label for="settings-tabs" class="sr-only">{{ t('general.select_tab') }}</label>
            <select id="settings-tabs" :value="activeTab"
                    class="block w-full rounded-md border border-main-300 bg-white px-3 py-2 text-sm text-main-800 focus:border-accent-500 focus:outline-none dark:border-darkMain-600 dark:bg-darkMain-800 dark:text-light-200"
                    @change="switchTab($event.target.value)">
              <option v-for="tab in tabs" :key="tab.key" :value="tab.key">{{ t(tab.label) }}</option>
            </select>
          </div>
        </div>

        <!-- 宽屏：Tab 条 -->
        <nav class="mt-2 hidden border-b border-accent-200 dark:border-darkAccent-700 sm:block" aria-label="tabs">
          <div class="-mb-px flex space-x-8">
            <button v-for="tab in tabs" :key="tab.key" type="button"
                    :class="[activeTab === tab.key
                      ? 'border-accent-500 text-accent-600 dark:border-darkAccent-400 dark:text-darkAccent-400'
                      : 'border-transparent text-main-500 hover:border-accent-300 hover:text-main-700 dark:text-darkAccent-700 dark:hover:border-darkAccent-400 dark:hover:text-darkAccent-300',
                    'whitespace-nowrap border-b-2 px-1 py-3 text-sm font-medium transition-colors']"
                    :aria-current="activeTab === tab.key ? 'page' : undefined"
                    @click="switchTab(tab.key)">
              {{ t(tab.label) }}
            </button>
          </div>
        </nav>
      </div>
    </div>

    <!-- ================= Tab 1：常规设置 ================= -->
    <div v-if="activeTab === 'general'" class="mx-auto max-w-4xl space-y-6">

      <!-- 外观与语言 -->
      <section
          class="rounded-xl border border-main-200/80 bg-white p-5 dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
        <h2 class="text-base font-semibold text-main-900 dark:text-light-100">
          {{ t('settings.user_interface') }}
        </h2>
        <p class="mt-1 text-xs leading-relaxed text-main-500 dark:text-light-500">
          {{ t('settings.user_interface_desc') }}
        </p>

        <div class="mt-3 space-y-4">
          <TBaseSwitch v-model="UserInterfaceStore.isDarkTheme" :labelLeft="t('settings.dark_mode')" class="flex"/>

          <TBaseInputGroup :label="t('settings.language_interface')">
            <select v-model="UserInterfaceStore.userLanguage"
                    class="block w-full rounded-md border border-main-300 bg-white px-3 py-2 text-sm text-main-800 shadow-sm focus:border-accent-500 focus:outline-none focus:ring-accent-500 dark:border-darkMain-600 dark:bg-darkMain-800 dark:text-light-200"
                    @change="onLanguageChange">
              <option v-for="lang in languageOptions" :key="lang.code" :value="lang.code">
                {{ lang.name }} ({{ lang.code }})
              </option>
            </select>
          </TBaseInputGroup>
        </div>
      </section>

      <!-- 访问安全（沿用 settingsConfig.json 的 security 段保存逻辑） -->
      <section v-for="section in settingsConfig.sections" :key="section.id"
               class="rounded-xl border border-main-200/80 bg-white p-5 dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
        <h2 class="text-base font-semibold text-main-900 dark:text-light-100">{{ t(section.title) }}</h2>
        <p class="mt-1 text-xs leading-relaxed text-main-500 dark:text-light-500">{{ t(section.desc) }}</p>

        <form class="mt-3 space-y-4" @submit.prevent="savePreferences(section.id)">
          <div v-for="item in section.items" :key="item.preference">
            <TBaseInputGroup v-if="item.component === 'TBaseInput'" :label="t(item.label)"
                             :tooltip="item.help ? t(item.help) : null">
              <TBaseInput
                  v-model="bindings[`${section.preferencesRoot}.${item.preference}`]"
                  :type="item.type"
                  :name="item.name"/>
            </TBaseInputGroup>

            <TBaseSwitch v-else-if="item.component === 'TBaseSwitch'"
                         v-model="bindings[`${section.preferencesRoot}.${item.preference}`]"
                         :labelLeft="t(item.label)" class="flex"/>
          </div>

          <div class="pt-1">
            <TBaseButton :rounded="true" size="sm" variant="primary" type="submit"
                         :disabled="saving" :contentLoading="saving">
              {{ t('general.save') }}
            </TBaseButton>
          </div>
        </form>
      </section>

      <!-- 数据与备份（直接内嵌，不再用弹窗） -->
      <section
          class="rounded-xl border border-main-200/80 bg-white p-5 dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 class="text-base font-semibold text-main-900 dark:text-light-100">{{ t('settings.backup') }}</h2>
            <p class="mt-1 text-xs leading-relaxed text-main-500 dark:text-light-500">
              {{ t('settings.backup_desc') }}
            </p>
          </div>
          <TBaseButton :rounded="true" size="sm" variant="primary"
                       :disabled="backups.loading || backupRunning" :contentLoading="backupRunning"
                       @click="launchBackup">
            {{ backupRunning ? t('settings.backup_running') : t('settings.backup_now') }}
          </TBaseButton>
        </div>

        <div class="mt-4">
          <p v-if="backups.loading" class="text-sm text-main-400 dark:text-light-500">
            {{ t('general.loading') }}
          </p>
          <p v-else-if="!backups.data.length"
             class="rounded-md border border-dashed border-light-600/40 px-4 py-6 text-center text-sm text-main-400 dark:border-darkMain-600/60 dark:text-light-500">
            {{ t('settings.no_backups') }}
          </p>
          <div v-else class="overflow-x-auto">
            <table class="w-full table-auto text-left text-sm">
              <thead
                  class="border-b border-light-600/20 text-xs uppercase text-main-400 dark:border-darkMain-600/50 dark:text-light-500">
              <tr>
                <th class="py-2 pr-4 font-medium">{{ t('general.name') }}</th>
                <th class="py-2 pr-4 font-medium">{{ t('general.size') }}</th>
                <th class="py-2 pr-4 font-medium">{{ t('general.time') }}</th>
                <th class="py-2 text-right font-medium">{{ t('settings.actions') }}</th>
              </tr>
              </thead>
              <tbody class="divide-y divide-light-600/10 dark:divide-darkMain-700/30">
              <tr v-for="item in sortedBackups" :key="item.path || item.file">
                <td class="min-w-[14rem] break-all py-2 pr-4 font-mono text-xs text-main-800 dark:text-light-300">{{ item.file }}</td>
                <td class="whitespace-nowrap py-2 pr-4 text-main-600 dark:text-light-400">
                  {{ helpersUtils.formatBytes(item.size) }}
                </td>
                <td class="whitespace-nowrap py-2 pr-4 text-main-600 dark:text-light-400">
                  {{ helpersUtils.convertDateToLocale(item.timestamp) }}
                </td>
                <td class="whitespace-nowrap py-2 text-right">
                  <div class="flex items-center justify-end gap-2">
                    <TBaseButton :rounded="true" size="xs" variant="secondary"
                                 :disabled="restoring || downloadingFile === item.file"
                                 :contentLoading="downloadingFile === item.file"
                                 @click="downloadBackup(item)">
                      {{ t('settings.download') }}
                    </TBaseButton>
                    <TBaseButton :rounded="true" size="xs" variant="secondary"
                                 :disabled="restoring"
                                 @click="launchRestore(item)">
                      {{ t('settings.restore') }}
                    </TBaseButton>
                    <TBaseButton :rounded="true" size="xs" variant="secondary"
                                 class="!border-red-200 !bg-red-50 !text-red-600 hover:!bg-red-100 dark:!border-red-500/40 dark:!bg-red-500/10 dark:!text-red-300 dark:hover:!bg-red-500/20"
                                 :disabled="restoring || deletingFile === item.file"
                                 :contentLoading="deletingFile === item.file"
                                 @click="launchDelete(item)">
                      {{ deletingFile === item.file ? t('settings.deleting') : t('settings.delete') }}
                    </TBaseButton>
                  </div>
                </td>
              </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- 运行信息 -->
      <section
          class="rounded-xl border border-main-200/80 bg-white p-5 dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
        <h2 class="text-base font-semibold text-main-900 dark:text-light-100">{{ t('settings.runtime_info') }}</h2>
        <p class="mt-1 text-xs leading-relaxed text-main-500 dark:text-light-500">
          {{ t('settings.runtime_info_desc') }}
        </p>

        <dl class="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
          <div>
            <dt class="text-xs font-medium uppercase tracking-wide text-main-400 dark:text-light-500">
              {{ t('general.version') }}
            </dt>
            <dd class="mt-0.5 break-all text-sm text-main-800 dark:text-light-300">
              {{ system.version || '-' }}
            </dd>
          </div>
          <div>
            <dt class="text-xs font-medium uppercase tracking-wide text-main-400 dark:text-light-500">
              {{ t('settings.node_platform') }}
            </dt>
            <dd class="mt-0.5 break-all text-sm text-main-800 dark:text-light-300">
              {{ system.nodeversion || '-' }} / {{ system.platform || '-' }}
            </dd>
          </div>
          <div>
            <dt class="text-xs font-medium uppercase tracking-wide text-main-400 dark:text-light-500">
              {{ t('general.uptime') }}
            </dt>
            <dd class="mt-0.5 break-all text-sm text-main-800 dark:text-light-300">
              {{ uptimeLabel }}
            </dd>
          </div>
          <div>
            <dt class="text-xs font-medium uppercase tracking-wide text-main-400 dark:text-light-500">
              {{ t('settings.storage_path') }}
            </dt>
            <dd class="mt-0.5 break-all font-mono text-xs text-main-800 dark:text-light-300">
              {{ storagePath || '-' }}
            </dd>
          </div>
          <div class="sm:col-span-2">
            <dt class="text-xs font-medium uppercase tracking-wide text-main-400 dark:text-light-500">
              {{ t('settings.database_path') }}
            </dt>
            <dd class="mt-0.5 break-all font-mono text-xs text-main-800 dark:text-light-300">
              {{ databasePath || '-' }}
            </dd>
          </div>
        </dl>

        <!-- 后台定时任务：默认折叠，仅展开时按需拉取一次 -->
        <details class="mt-5 rounded-md border border-light-600/25 dark:border-darkMain-600/50" @toggle="onSchedulerToggle">
          <summary
              class="cursor-pointer select-none px-4 py-3 text-sm font-medium text-main-700 marker:text-main-400 dark:text-light-300">
            {{ t('settings.schedulers') }}
            <span class="ml-1 text-xs font-normal text-main-400 dark:text-light-500">
              ({{ t('settings.schedulers_expand_hint') }})
            </span>
          </summary>

          <div class="border-t border-light-600/20 px-4 py-3 dark:border-darkMain-600/50">
            <p class="mb-3 text-xs leading-relaxed text-main-500 dark:text-light-500">
              {{ t('settings.schedulers_desc') }}
            </p>

            <p v-if="schedulers.loading" class="text-sm text-main-400 dark:text-light-500">
              {{ t('general.loading') }}
            </p>
            <p v-else-if="!schedulers.items.length" class="text-sm text-main-400 dark:text-light-500">
              {{ t('settings.no_schedulers') }}
            </p>
            <ul v-else class="space-y-3">
              <li v-for="item in schedulers.items" :key="item.name"
                  class="flex flex-wrap items-start justify-between gap-3 rounded-md bg-main-50/60 px-3 py-2 dark:bg-darkMain-700/40">
                <div class="min-w-0 flex-1">
                  <p class="text-sm font-medium text-main-900 dark:text-light-100">{{ schedulerLabel(item) }}</p>
                  <p v-if="schedulerDesc(item)" class="mt-0.5 text-xs text-main-500 dark:text-light-500">
                    {{ schedulerDesc(item) }}
                  </p>
                  <p class="mt-0.5 text-xs text-main-500 dark:text-light-500">
                    {{ cronLabel(item.cronPattern) }}
                  </p>
                  <p class="mt-0.5 text-xs text-main-500 dark:text-light-500">
                    {{ t('settings.next_run') }}:
                    {{ item.nextRun ? helpersUtils.convertDateToLocale(item.nextRun) : '-' }}
                  </p>
                </div>
                <TBaseButton v-if="item.name === 'localScanScheduler'" :rounded="true" size="xs"
                             variant="secondary" :disabled="scanning" :contentLoading="scanning"
                             @click="runLocalScan">
                  {{ t('settings.run_scan_now') }}
                </TBaseButton>
              </li>
            </ul>
          </div>
        </details>
      </section>
    </div>

    <!-- ================= Tab 2：运行日志 ================= -->
    <div v-if="activeTab === 'logs'" class="mx-auto max-w-4xl space-y-4">
      <section
          class="rounded-xl border border-main-200/80 bg-white p-5 dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 class="text-base font-semibold text-main-900 dark:text-light-100">{{ t('general.logs') }}</h2>
            <p class="mt-1 text-xs leading-relaxed text-main-500 dark:text-light-500">
              {{ t('settings.logs_desc') }}
            </p>
          </div>
          <div class="flex flex-wrap items-end gap-2">
            <div class="w-36">
              <TBaseInputGroup :label="t('settings.log_level')">
                <select v-model="logLevel"
                        class="block w-full rounded-md border border-main-300 bg-white px-2 py-2 text-sm text-main-800 shadow-sm focus:border-accent-500 focus:outline-none focus:ring-accent-500 dark:border-darkMain-600 dark:bg-darkMain-800 dark:text-light-200">
                  <option value="ALL">{{ t('settings.log_level_all') }}</option>
                  <option value="INFO">INFO</option>
                  <option value="WARN">WARN</option>
                  <option value="ERROR">ERROR</option>
                </select>
              </TBaseInputGroup>
            </div>
            <TBaseButton :rounded="true" size="sm" variant="secondary"
                         :disabled="logs.loading" :contentLoading="logs.loading" @click="fetchLogs">
              {{ t('settings.refresh') }}
            </TBaseButton>
            <TBaseButton :rounded="true" size="sm" variant="secondary"
                         :disabled="logsDownloading" :contentLoading="logsDownloading" @click="downloadLogs">
              {{ t('settings.download_logs') }}
            </TBaseButton>
          </div>
        </div>

        <p v-if="!logs.loading && !filteredLogs.length"
           class="mt-4 rounded-md border border-dashed border-light-600/40 px-4 py-6 text-center text-sm text-main-400 dark:border-darkMain-600/60 dark:text-light-500">
          {{ t('settings.no_logs') }}
        </p>

        <div v-else class="mt-4 overflow-x-auto">
          <table class="w-full table-auto text-left">
            <thead
                class="border-b border-light-600/20 text-xs uppercase text-main-400 dark:border-darkMain-600/50 dark:text-light-500">
            <tr>
              <th class="whitespace-nowrap py-2 pr-4 font-medium">{{ t('general.timestamp') }}</th>
              <th class="whitespace-nowrap py-2 pr-4 font-medium">{{ t('general.level') }}</th>
              <th class="py-2 font-medium">{{ t('general.message') }}</th>
            </tr>
            </thead>
            <tbody class="divide-y divide-light-600/10 dark:divide-darkMain-700/30">
            <tr v-for="(row, index) in filteredLogs" :key="index">
              <td class="whitespace-nowrap py-2 pr-4 align-top font-mono text-xs text-main-500 dark:text-light-500">
                {{ helpersUtils.convertDateToLocale(row.time) }}
              </td>
              <td class="whitespace-nowrap py-2 pr-4 align-top font-mono text-xs">
                <span :class="getClassForLevel(row.level)">{{ row.level }}</span>
              </td>
              <td class="py-2 align-top font-mono text-xs" :class="getClassFontForLevel(row.level)">
                {{ row.msg }}
              </td>
            </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
// eslint-disable-next-line no-undef
import { useTranslation } from 'i18next-vue'
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import libraryAPI from '@/api/library'
import { useNotificationStore } from '@/stores/notificationsStore'
import helpersUtils from '@/utils/helpers.js'
import settingsConfig from '@/views/settings/settingsConfig.json'
import TBaseInput from '@/components/base/TBaseInput.vue'
import TBaseSwitch from '@/components/base/TBaseSwitch.vue'
import TBaseInputGroup from '@/components/base/TBaseInputGroup.vue'
import TBaseButton from '@/components/base/TBaseButton.vue'
import { backendSys, pageTitle } from '@/global'
import { useDialogStore } from '@/stores/dialogsStore.js'
import { useUserInterfaceStore } from '@/stores/userInterfaceStore.js'
import cronstrue from 'cronstrue'
// 注册 zh_CN 语言包（副作用导入：将 zh_CN 挂到 cronstrue.locales 上）
import 'cronstrue/locales/zh_CN.js'
import i18next from 'i18next'

const { t } = useTranslation()
const dialogStore = useDialogStore()
const notificationsStore = useNotificationStore()
const UserInterfaceStore = useUserInterfaceStore()

const tabs = [
  { key: 'general', label: 'general.preferences' },
  { key: 'logs', label: 'general.logs' }
]

const activeTab = ref('general')

// 语言下拉用干净的原生 select，这里按 code 排序便于查找
const languageOptions = computed(() => {
  return [...(UserInterfaceStore.languages || [])].sort((a, b) => a.name.localeCompare(b.name))
})

// ---- 运行信息 ----
const storagePath = ref('')
const databasePath = ref('')

const system = computed(() => {
  const s = backendSys?.value?.system || {}
  return {
    version: s.appVersion || '',
    nodeversion: s.nodeversion || '',
    platform: s.platform || '',
    startTime: s.startTime || null
  }
})

const uptimeLabel = computed(() => {
  if (!system.value.startTime) return '-'
  return helpersUtils.convertUptimeToHumanReadable(system.value.startTime) || '-'
})

// ---- 偏好设置 ----
const userPreferences = reactive({ data: {} })
const bindings = reactive({})
const saving = ref(false)

const createBindings = () => {
  settingsConfig.sections.forEach(section => {
    section.items.forEach(item => {
      const prefPath = `${section.preferencesRoot}.${item.preference}`
      bindings[prefPath] = userPreferences.data[section.preferencesRoot]?.[item.preference] ?? ''
    })
  })
}

async function fetchPreferences () {
  const response = await libraryAPI.getUserPreferences()

  if (response.success) {
    userPreferences.data = response.body.body?.preferences || {}
    storagePath.value = response.body.body?.storagePath || ''
    databasePath.value = response.body.body?.databasePath || ''
    createBindings()
  }
}

function displaySaveNotification (section, success) {
  notificationsStore.showNotification({
    title: `${t('navigation.settings')} ${success ? t('settings.saved') : t('settings.save_failed')}: ${t(section.title)}`,
    message: success
      ? t('settings.settings_saved')
      : t('settings.settings_not_saved'),
    type: success ? 'success' : 'error'
  })
}

/**
 * 保存指定分组的偏好项（逻辑沿用旧版：逐项 postUserPreferenceValue）。
 */
async function savePreferences (sectionToSave = null) {
  const sectionsToProcess = sectionToSave
    ? settingsConfig.sections.filter(section => section.id === sectionToSave)
    : settingsConfig.sections

  saving.value = true

  for (const section of sectionsToProcess) {
    let success = true
    const preferencesToSave = []

    for (const item of section.items) {
      const prefPath = `${section.preferencesRoot}.${item.preference}`
      const value = bindings[prefPath]
      if (value === undefined) continue
      preferencesToSave.push({ key: 'preferences.' + prefPath, value, secret: item.secure ?? false })
    }

    for (const pref of preferencesToSave) {
      const response = await libraryAPI.postUserPreferenceValue(pref.key, pref.value, pref.secret)
      if (!response.success) {
        success = false
        break
      }
    }

    displaySaveNotification(section, success)
    if (!success) break
  }

  saving.value = false

  // 重新拉取，确保界面与落盘值一致
  await fetchPreferences()
}

// ---- 备份 ----
const backups = reactive({ data: [], loading: false })
const backupRunning = ref(false)
const restoring = ref(false)
const downloadingFile = ref('')
const deletingFile = ref('')

// 按时间倒序（最新的在最上面）
const sortedBackups = computed(() => {
  return [...backups.data].sort((a, b) => {
    const ta = new Date(a.timestamp).getTime() || 0
    const tb = new Date(b.timestamp).getTime() || 0
    return tb - ta
  })
})

async function fetchBackups () {
  backups.loading = true
  const response = await libraryAPI.fetchBackups()
  backups.loading = false

  if (response.success) {
    backups.data = Array.isArray(response.body) ? response.body : []
  } else {
    notificationsStore.showNotification({
      title: t('settings.backup'),
      message: t('settings.backup_fetch_error'),
      type: 'error'
    })
  }
}

async function launchBackup () {
  backupRunning.value = true
  const response = await libraryAPI.doBackup()

  if (response.success) {
    notificationsStore.showNotification({
      title: t('settings.backup'),
      message: t('settings.backup_launched'),
      type: 'success'
    })
    // 备份完成后刷新列表
    await fetchBackups()
  } else {
    notificationsStore.showNotification({
      title: t('settings.backup'),
      message: response.message || t('settings.backup_launched_error'),
      type: 'error'
    })
  }

  backupRunning.value = false
}

async function downloadBackup (backupItem) {
  downloadingFile.value = backupItem.file
  try {
    const response = await libraryAPI.downloadBackup({ path: backupItem.path })

    if (response.status === 200) {
      const blob = new Blob([response.data], { type: 'application/octet-stream' })
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = backupItem.file
      link.click()
      URL.revokeObjectURL(link.href)
    } else {
      notificationsStore.showNotification({
        title: t('settings.backup'),
        message: t('settings.backup_download_error'),
        type: 'error'
      })
    }
  } catch (e) {
    notificationsStore.showNotification({
      title: t('settings.backup'),
      message: t('settings.backup_download_error'),
      type: 'error'
    })
  }
  downloadingFile.value = ''
}

async function launchRestore (backupItem) {
  const payload = {
    title: t('settings.restore_backup'),
    message: t('settings.restore_backup_desc'),
    yesLabel: t('general.yes'),
    noLabel: t('general.no'),
    variant: 'danger',
    hideNoButton: false
  }

  const go = await dialogStore.openDialog(payload)
  if (!go) return

  restoring.value = true
  const response = await libraryAPI.doRestore(backupItem)
  restoring.value = false

  if (response.success) {
    notificationsStore.showNotification({
      title: t('settings.restore'),
      message: t('settings.restore_launched'),
      type: 'success'
    })
  } else {
    notificationsStore.showNotification({
      title: t('settings.restore'),
      message: response.message || t('settings.restore_launched_error'),
      type: 'error'
    })
  }
}

async function launchDelete (backupItem) {
  const payload = {
    title: t('settings.delete_backup'),
    message: t('settings.delete_backup_desc', { file: backupItem.file }),
    yesLabel: t('settings.delete'),
    noLabel: t('general.no'),
    variant: 'danger',
    hideNoButton: false
  }

  const go = await dialogStore.openDialog(payload)
  if (!go) return

  deletingFile.value = backupItem.file
  const response = await libraryAPI.deleteBackup({ path: backupItem.path })
  deletingFile.value = ''

  if (response.success) {
    notificationsStore.showNotification({
      title: t('settings.delete_backup'),
      message: t('settings.backup_deleted'),
      type: 'success'
    })
    await fetchBackups()
  } else {
    notificationsStore.showNotification({
      title: t('settings.delete_backup'),
      message: response.message || t('settings.backup_delete_error'),
      type: 'error'
    })
  }
}

// ---- 定时任务（按需拉取，无轮询） ----
const schedulers = reactive({ items: [], loading: false })
const scanning = ref(false)
const schedulersFetched = ref(false)

async function fetchSchedulers () {
  schedulers.loading = true
  const response = await libraryAPI.getSettings()
  schedulers.loading = false

  if (response.success) {
    const body = response.body || {}
    const list = Array.isArray(body) ? body : Object.values(body)
    schedulers.items = list.filter(item => item && item.name)
    schedulersFetched.value = true
  }
}

function onSchedulerToggle (event) {
  // 只在展开时拉取一次，避免无意义的定时轮询
  if (event.target?.open && !schedulersFetched.value) {
    fetchSchedulers()
  }
}

// 已知调度器 -> i18n 文案 key（未知调度器回落显示原始 name）
const SCHEDULER_LABELS = {
  maintenanceScheduler: 'settings.scheduler_maintenance',
  computeReadingScheduler: 'settings.scheduler_compute_reading',
  localScanScheduler: 'settings.scheduler_local_scan'
}

const SCHEDULER_DESCS = {
  maintenanceScheduler: 'settings.scheduler_maintenance_desc',
  computeReadingScheduler: 'settings.scheduler_compute_reading_desc',
  localScanScheduler: 'settings.scheduler_local_scan_desc'
}

function schedulerLabel (item) {
  const key = SCHEDULER_LABELS[item?.name]
  return key ? t(key) : (item?.name || '-')
}

function schedulerDesc (item) {
  const key = SCHEDULER_DESCS[item?.name]
  return key ? t(key) : ''
}

// 当前界面语言：跟随 i18next 实际生效语言，切换时驱动 cron 文案即时刷新
const currentLanguage = ref(i18next.language || UserInterfaceStore.userLanguage || 'en')
const handleLanguageChanged = (lng) => { currentLanguage.value = lng }
i18next.on('languageChanged', handleLanguageChanged)
onBeforeUnmount(() => {
  i18next.off('languageChanged', handleLanguageChanged)
})

const isChineseLocale = computed(() => String(currentLanguage.value || '').toLowerCase().startsWith('zh'))

function cronLabel (pattern) {
  if (!pattern) return '-'
  try {
    if (isChineseLocale.value) {
      return cronstrue.toString(pattern, { locale: 'zh_CN' })
    }
    return cronstrue.toString(pattern, { locale: 'en' })
  } catch (e) {
    return pattern
  }
}

async function runLocalScan () {
  scanning.value = true
  const res = await libraryAPI.triggerScan()
  scanning.value = false

  if (res.success) {
    notificationsStore.showNotification({
      title: t('settings.job_on_demand'),
      message: t('settings.local_scan_triggered'),
      type: 'success'
    })
    // 刷新一次，更新 lastRun / nextRun
    await fetchSchedulers()
  } else {
    notificationsStore.showNotification({
      title: t('settings.job_on_demand'),
      message: res.message || t('settings.job_not_found_desc'),
      type: 'error'
    })
  }
}

// ---- 日志 ----
const logs = reactive({ data: [], loading: false })
const logsLoaded = ref(false)
const logsDownloading = ref(false)
const logLevel = ref('ALL')

const filteredLogs = computed(() => {
  if (logLevel.value === 'ALL') return logs.data
  return logs.data.filter(row => String(row.level || '').toUpperCase() === logLevel.value)
})

function getClassForLevel (level) {
  switch (String(level || '').toUpperCase()) {
    case 'INFO':
      return 'inline-flex items-center rounded-sm bg-blue-100 px-1.5 text-xs text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'
    case 'ERROR':
      return 'inline-flex items-center rounded-sm bg-red-100 px-1.5 text-xs text-red-700 dark:bg-red-500/20 dark:text-red-300'
    case 'WARN':
      return 'inline-flex items-center rounded-sm bg-yellow-100 px-1.5 text-xs text-yellow-800 dark:bg-yellow-500/20 dark:text-yellow-300'
    default:
      return 'inline-flex items-center rounded-sm bg-main-100 px-1.5 text-xs text-main-600 dark:bg-darkMain-600 dark:text-light-400'
  }
}

function getClassFontForLevel (level) {
  switch (String(level || '').toUpperCase()) {
    case 'INFO':
      return 'text-blue-700 dark:text-blue-300'
    case 'ERROR':
      return 'text-red-700 dark:text-red-300'
    case 'WARN':
      return 'text-yellow-800 dark:text-yellow-300'
    default:
      return 'text-main-600 dark:text-light-300'
  }
}

async function fetchLogs () {
  logs.loading = true
  const response = await libraryAPI.getLogs()
  logs.loading = false

  if (response.success) {
    logs.data = Array.isArray(response.body) ? response.body : []
    logsLoaded.value = true
  }
}

async function downloadLogs () {
  logsDownloading.value = true
  const response = await libraryAPI.getLogsDownload()
  logsDownloading.value = false

  if (response.success) {
    const blob = new Blob([response.body], { type: 'text/plain' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = 'logs.txt'
    link.click()
    URL.revokeObjectURL(link.href)
  } else {
    notificationsStore.showNotification({
      title: t('general.logs'),
      message: response.message || t('settings.logs_download_error'),
      type: 'error'
    })
  }
}

// ---- Tab 切换 ----
function switchTab (key) {
  if (activeTab.value === key) return
  activeTab.value = key
  // 切到日志 Tab 时才拉日志，减少首屏请求
  if (key === 'logs' && !logsLoaded.value) {
    fetchLogs()
  }
}

function onLanguageChange () {
  i18next.changeLanguage(UserInterfaceStore.userLanguage)
  document.title = t('navigation.settings')
  pageTitle.value = t('navigation.settings')
}

defineOptions({
  name: 'settingsView',
  inheritAttrs: false,
  customOptions: {}
})

onMounted(() => {
  document.title = t('navigation.settings')
  pageTitle.value = t('navigation.settings')
  fetchPreferences()
  fetchBackups()
})
</script>
