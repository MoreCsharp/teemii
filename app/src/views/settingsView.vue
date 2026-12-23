<template>
  <div class="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
    <!-- 页面标题（直接位于画布上，去掉突兀的悬空顶栏白条） -->
    <header class="mb-8">
      <h1 class="text-2xl font-semibold tracking-tight text-main-900 dark:text-light-50">
        {{ t('navigation.settings') }}
      </h1>
      <p class="mt-1.5 text-sm text-main-500 dark:text-light-600">
        {{ t('settings.page_subtitle') }}
      </p>
    </header>

    <!-- 移动端 / 平板：横向分段胶囊导航 -->
    <nav class="mb-6 flex gap-1.5 overflow-x-auto pb-1 lg:hidden" aria-label="Settings sections">
      <button v-for="section in navSections" :key="section.key" type="button"
              :class="[activeTab === section.key
                ? 'bg-accent-500 text-white shadow-sm dark:bg-darkAccent-500'
                : 'bg-white text-main-600 ring-1 ring-main-200/80 hover:text-main-900 dark:bg-darkMain-600 dark:text-light-400 dark:ring-darkMain-300/50 dark:hover:text-light-100',
              'inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors']"
              @click="switchTab(section.key)">
        <component :is="section.icon" class="h-4 w-4 shrink-0"/>
        <span>{{ t(section.label) }}</span>
      </button>
    </nav>

    <!-- 桌面端：经典左导航 + 右专注内容双栏布局 -->
    <div class="lg:grid lg:grid-cols-[208px_minmax(0,1fr)] lg:items-start lg:gap-8">
      <!-- 左侧分组导航 -->
      <aside class="hidden lg:sticky lg:top-6 lg:block">
        <nav class="space-y-1" aria-label="Settings sections">
          <button v-for="section in navSections" :key="section.key" type="button"
                  :class="[activeTab === section.key
                    ? 'bg-white text-accent-600 shadow-sm ring-1 ring-main-200/80 dark:bg-darkMain-600 dark:text-darkAccent-400 dark:ring-darkMain-300/60'
                    : 'text-main-600 hover:bg-main-100/80 hover:text-main-900 dark:text-light-400 dark:hover:bg-darkMain-600/50 dark:hover:text-light-100',
                  'flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors']"
                  :aria-current="activeTab === section.key ? 'page' : undefined"
                  @click="switchTab(section.key)">
            <component :is="section.icon"
                       :class="[activeTab === section.key
                         ? 'text-accent-500 dark:text-darkAccent-400'
                         : 'text-main-400 dark:text-light-600',
                       'h-4 w-4 shrink-0']"/>
            <span class="truncate">{{ t(section.label) }}</span>
          </button>
        </nav>
      </aside>

      <!-- 右侧内容面板 -->
      <div class="min-w-0 space-y-6">
        <!-- ================= 面板 1：常规与安全 ================= -->
        <template v-if="activeTab === 'general'">
          <!-- 外观与语言（行式设置卡片：左标题说明，右紧凑控件） -->
          <section
              class="overflow-hidden rounded-xl border border-main-200/80 bg-white dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
            <div class="border-b border-main-100 px-6 py-4 dark:border-darkMain-300/40">
              <h2 class="text-base font-semibold text-main-900 dark:text-light-100">
                {{ t('settings.appearance_language') }}
              </h2>
              <p class="mt-0.5 text-xs text-main-500 dark:text-light-600">
                {{ t('settings.user_interface_desc') }}
              </p>
            </div>

            <div class="divide-y divide-main-100 dark:divide-darkMain-300/40">
              <!-- 深色模式 -->
              <div class="flex items-center justify-between gap-6 px-6 py-4">
                <div class="min-w-0">
                  <p class="text-sm font-medium text-main-800 dark:text-light-100">
                    {{ t('settings.dark_mode') }}
                  </p>
                  <p class="mt-0.5 text-xs text-main-500 dark:text-light-600">
                    {{ t('settings.dark_mode_desc') }}
                  </p>
                </div>
                <TBaseSwitch v-model="UserInterfaceStore.isDarkTheme" class="shrink-0"/>
              </div>

              <!-- 界面语言 -->
              <div class="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                <div class="min-w-0">
                  <label for="interface-language" class="block text-sm font-medium text-main-800 dark:text-light-100">
                    {{ t('settings.language_interface') }}
                  </label>
                  <p class="mt-0.5 text-xs text-main-500 dark:text-light-600">
                    {{ t('settings.language_interface_desc') }}
                  </p>
                </div>
                <select id="interface-language" v-model="UserInterfaceStore.userLanguage"
                        class="h-9 w-full shrink-0 rounded-md border border-main-200 bg-white px-3 text-sm text-main-800 focus:border-accent-500 focus:outline-none focus:ring-1 focus:ring-accent-500 dark:border-darkMain-300 dark:bg-darkMain-800 dark:text-light-200 sm:w-52"
                        @change="onLanguageChange">
                  <option v-for="lang in languageOptions" :key="lang.code" :value="lang.code">
                    {{ lang.name }} ({{ lang.code }})
                  </option>
                </select>
              </div>
            </div>
          </section>

          <!-- 访问安全（双列输入 + 行式开关 + 卡片底栏保存） -->
          <section v-for="section in settingsConfig.sections" :key="section.id"
                   class="overflow-hidden rounded-xl border border-main-200/80 bg-white dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
            <div class="border-b border-main-100 px-6 py-4 dark:border-darkMain-300/40">
              <h2 class="text-base font-semibold text-main-900 dark:text-light-100">{{ t(section.title) }}</h2>
              <p class="mt-0.5 text-xs text-main-500 dark:text-light-600">{{ t(section.desc) }}</p>
            </div>

            <form @submit.prevent="savePreferences(section.id)">
              <div class="space-y-5 px-6 py-5">
                <!-- 输入框项：桌面端 2 列并排，消除右半边空洞 -->
                <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <template v-for="item in section.items" :key="item.preference">
                    <TBaseInputGroup v-if="item.component === 'TBaseInput'" :label="t(item.label)"
                                     :tooltip="item.help ? t(item.help) : null">
                      <TBaseInput
                          v-model="bindings[`${section.preferencesRoot}.${item.preference}`]"
                          :type="item.type"
                          :name="item.name"/>
                    </TBaseInputGroup>
                  </template>
                </div>

                <!-- 开关项：左右对齐行式 -->
                <template v-for="item in section.items" :key="`sw-${item.preference}`">
                  <div v-if="item.component === 'TBaseSwitch'"
                       class="flex items-center justify-between gap-6 border-t border-main-100 pt-4 dark:border-darkMain-300/40">
                    <div class="min-w-0">
                      <p class="text-sm font-medium text-main-800 dark:text-light-100">
                        {{ t(item.label) }}
                      </p>
                      <p v-if="item.help" class="mt-0.5 text-xs text-main-500 dark:text-light-600">
                        {{ t(item.help) }}
                      </p>
                    </div>
                    <TBaseSwitch v-model="bindings[`${section.preferencesRoot}.${item.preference}`]" class="shrink-0"/>
                  </div>
                </template>
              </div>

              <div
                  class="flex items-center justify-end border-t border-main-100 bg-main-50/70 px-6 py-3 dark:border-darkMain-300/40 dark:bg-darkMain-700/40">
                <TBaseButton :rounded="true" size="sm" variant="primary" type="submit"
                             :disabled="saving" :contentLoading="saving">
                  {{ t('general.save') }}
                </TBaseButton>
              </div>
            </form>
          </section>
        </template>

        <!-- ================= 面板 2：数据与备份 ================= -->
        <section v-else-if="activeTab === 'backup'"
                 class="overflow-hidden rounded-xl border border-main-200/80 bg-white dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
          <div
              class="flex flex-wrap items-center justify-between gap-4 border-b border-main-100 px-6 py-4 dark:border-darkMain-300/40">
            <div>
              <h2 class="text-base font-semibold text-main-900 dark:text-light-100">{{ t('settings.data_backup') }}</h2>
              <p class="mt-0.5 text-xs text-main-500 dark:text-light-600">
                {{ t('settings.data_backup_desc') }}
              </p>
            </div>
            <TBaseButton :rounded="true" size="sm" variant="primary"
                         :disabled="backups.loading || backupRunning" :contentLoading="backupRunning"
                         @click="launchBackup">
              {{ backupRunning ? t('settings.backup_running') : t('settings.backup_now') }}
            </TBaseButton>
          </div>

          <div class="p-6">
            <p v-if="backups.loading" class="py-8 text-center text-sm text-main-400 dark:text-light-600">
              {{ t('general.loading') }}
            </p>
            <p v-else-if="!backups.data.length"
               class="rounded-lg border border-dashed border-main-200 px-4 py-10 text-center text-sm text-main-400 dark:border-darkMain-300/50 dark:text-light-600">
              {{ t('settings.no_backups') }}
            </p>
            <div v-else class="-mx-6 -my-6 overflow-x-auto">
              <table class="w-full table-auto text-left text-sm">
                <thead
                    class="border-b border-main-100 bg-main-50/60 text-xs uppercase text-main-400 dark:border-darkMain-300/40 dark:bg-darkMain-700/30 dark:text-light-600">
                <tr>
                  <th class="py-2.5 pl-6 pr-4 font-medium">{{ t('general.name') }}</th>
                  <th class="py-2.5 pr-4 font-medium">{{ t('general.size') }}</th>
                  <th class="py-2.5 pr-4 font-medium">{{ t('general.time') }}</th>
                  <th class="py-2.5 pl-2 pr-6 text-right font-medium">{{ t('settings.actions') }}</th>
                </tr>
                </thead>
                <tbody class="divide-y divide-main-100 dark:divide-darkMain-300/40">
                <tr v-for="item in sortedBackups" :key="item.path || item.file"
                    class="transition-colors hover:bg-main-50/50 dark:hover:bg-darkMain-500/40">
                  <td class="min-w-[13rem] break-all py-3 pl-6 pr-4 font-mono text-xs text-main-800 dark:text-light-200">
                    {{ item.file }}
                  </td>
                  <td class="whitespace-nowrap py-3 pr-4 text-xs text-main-600 dark:text-light-400">
                    {{ helpersUtils.formatBytes(item.size) }}
                  </td>
                  <td class="whitespace-nowrap py-3 pr-4 text-xs text-main-600 dark:text-light-400">
                    {{ helpersUtils.convertDateToLocale(item.timestamp) }}
                  </td>
                  <td class="whitespace-nowrap py-3 pl-2 pr-6 text-right">
                    <div class="flex items-center justify-end gap-1.5">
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

        <!-- ================= 面板 3：运行与任务 ================= -->
        <template v-else-if="activeTab === 'runtime'">
          <!-- 运行环境与数据路径 -->
          <section
              class="overflow-hidden rounded-xl border border-main-200/80 bg-white dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
            <div class="border-b border-main-100 px-6 py-4 dark:border-darkMain-300/40">
              <h2 class="text-base font-semibold text-main-900 dark:text-light-100">{{ t('settings.runtime_info') }}</h2>
              <p class="mt-0.5 text-xs text-main-500 dark:text-light-600">
                {{ t('settings.runtime_info_desc') }}
              </p>
            </div>

            <!-- 3 列关键环境指标 -->
            <dl class="grid grid-cols-1 divide-y divide-main-100 sm:grid-cols-3 sm:divide-x sm:divide-y-0 dark:divide-darkMain-300/40">
              <div class="px-6 py-4">
                <dt class="text-xs font-medium text-main-400 dark:text-light-600">{{ t('general.version') }}</dt>
                <dd class="mt-1 text-sm font-semibold text-main-900 dark:text-light-100">
                  {{ system.version || '-' }}
                </dd>
              </div>
              <div class="px-6 py-4">
                <dt class="text-xs font-medium text-main-400 dark:text-light-600">{{ t('settings.node_platform') }}</dt>
                <dd class="mt-1 text-sm font-semibold text-main-900 dark:text-light-100">
                  {{ system.nodeversion || '-' }} · {{ system.platform || '-' }}
                </dd>
              </div>
              <div class="px-6 py-4">
                <dt class="text-xs font-medium text-main-400 dark:text-light-600">{{ t('general.uptime') }}</dt>
                <dd class="mt-1 text-sm font-semibold text-main-900 dark:text-light-100">
                  {{ uptimeLabel }}
                </dd>
              </div>
            </dl>

            <!-- 路径核对区 -->
            <dl class="divide-y divide-main-100 border-t border-main-100 dark:divide-darkMain-300/40 dark:border-darkMain-300/40">
              <div class="flex flex-col gap-1 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <dt class="shrink-0 text-xs font-medium text-main-500 dark:text-light-600">
                  {{ t('settings.storage_path') }}
                </dt>
                <dd class="break-all font-mono text-xs text-main-800 dark:text-light-200 sm:text-right">
                  {{ storagePath || '-' }}
                </dd>
              </div>
              <div class="flex flex-col gap-1 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <dt class="shrink-0 text-xs font-medium text-main-500 dark:text-light-600">
                  {{ t('settings.database_path') }}
                </dt>
                <dd class="break-all font-mono text-xs text-main-800 dark:text-light-200 sm:text-right">
                  {{ databasePath || '-' }}
                </dd>
              </div>
            </dl>
          </section>

          <!-- 后台定时任务（直接展示，按需拉取） -->
          <section
              class="overflow-hidden rounded-xl border border-main-200/80 bg-white dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
            <div class="border-b border-main-100 px-6 py-4 dark:border-darkMain-300/40">
              <h2 class="text-base font-semibold text-main-900 dark:text-light-100">{{ t('settings.schedulers') }}</h2>
              <p class="mt-0.5 text-xs text-main-500 dark:text-light-600">
                {{ t('settings.schedulers_desc') }}
              </p>
            </div>

            <div v-if="schedulers.loading" class="px-6 py-8 text-center text-sm text-main-400 dark:text-light-600">
              {{ t('general.loading') }}
            </div>
            <div v-else-if="!schedulers.items.length"
                 class="px-6 py-8 text-center text-sm text-main-400 dark:text-light-600">
              {{ t('settings.no_schedulers') }}
            </div>
            <ul v-else class="divide-y divide-main-100 dark:divide-darkMain-300/40">
              <li v-for="item in schedulers.items" :key="item.name"
                  class="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <p class="text-sm font-medium text-main-900 dark:text-light-100">{{ schedulerLabel(item) }}</p>
                    <span
                        class="inline-flex items-center rounded-md bg-accent-50 px-2 py-0.5 text-[11px] font-medium text-accent-700 dark:bg-darkAccent-500/15 dark:text-darkAccent-300">
                      {{ cronLabel(item.cronPattern) }}
                    </span>
                  </div>
                  <p v-if="schedulerDesc(item)" class="mt-1 text-xs text-main-500 dark:text-light-600">
                    {{ schedulerDesc(item) }}
                  </p>
                  <p class="mt-1 text-[11px] text-main-400 dark:text-light-600">
                    {{ t('settings.next_run') }}：{{ item.nextRun ? helpersUtils.convertDateToLocale(item.nextRun) : '-' }}
                  </p>
                </div>
                <TBaseButton v-if="item.name === 'localScanScheduler'" :rounded="true" size="xs"
                             variant="secondary" :disabled="scanning" :contentLoading="scanning"
                             @click="runLocalScan">
                  {{ t('settings.run_scan_now') }}
                </TBaseButton>
              </li>
            </ul>
          </section>
        </template>

        <!-- ================= 面板 4：运行日志 ================= -->
        <section v-else-if="activeTab === 'logs'"
                 class="overflow-hidden rounded-xl border border-main-200/80 bg-white dark:border-darkMain-300/50 dark:bg-darkMain-600/80">
          <div
              class="flex flex-wrap items-center justify-between gap-3 border-b border-main-100 px-6 py-4 dark:border-darkMain-300/40">
            <div>
              <h2 class="text-base font-semibold text-main-900 dark:text-light-100">{{ t('general.logs') }}</h2>
              <p class="mt-0.5 text-xs text-main-500 dark:text-light-600">
                {{ t('settings.logs_desc') }}
              </p>
            </div>
            <div class="flex items-center gap-2">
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

          <!-- 级别胶囊筛选条 -->
          <div
              class="flex flex-wrap items-center justify-between gap-3 border-b border-main-100 bg-main-50/50 px-6 py-2.5 dark:border-darkMain-300/40 dark:bg-darkMain-700/30">
            <div class="flex flex-wrap items-center gap-1.5" role="group" :aria-label="t('settings.log_level')">
              <button v-for="lv in logLevelOptions" :key="lv.value" type="button"
                      :class="[logLevel === lv.value
                        ? 'bg-accent-500 text-white dark:bg-darkAccent-500'
                        : 'bg-white text-main-600 ring-1 ring-main-200/80 hover:text-main-900 dark:bg-darkMain-600 dark:text-light-400 dark:ring-darkMain-300/50 dark:hover:text-light-100',
                      'rounded-md px-2.5 py-1 text-xs font-medium transition-colors']"
                      @click="logLevel = lv.value">
                {{ lv.label }}
              </button>
            </div>
            <span class="text-xs text-main-400 dark:text-light-600">
              {{ filteredLogs.length }} / {{ logs.data.length }}
            </span>
          </div>

          <div v-if="logs.loading && !logsLoaded" class="px-6 py-10 text-center text-sm text-main-400 dark:text-light-600">
            {{ t('general.loading') }}
          </div>
          <div v-else-if="!filteredLogs.length" class="p-6">
            <p class="rounded-lg border border-dashed border-main-200 px-4 py-10 text-center text-sm text-main-400 dark:border-darkMain-300/50 dark:text-light-600">
              {{ t('settings.no_logs') }}
            </p>
          </div>
          <div v-else class="max-h-[620px] overflow-auto">
            <table class="w-full table-auto text-left">
              <thead
                  class="sticky top-0 border-b border-main-100 bg-main-50/95 text-xs uppercase text-main-400 backdrop-blur-sm dark:border-darkMain-300/40 dark:bg-darkMain-700/95 dark:text-light-600">
              <tr>
                <th class="whitespace-nowrap py-2.5 pl-6 pr-4 font-medium">{{ t('general.timestamp') }}</th>
                <th class="whitespace-nowrap py-2.5 pr-4 font-medium">{{ t('general.level') }}</th>
                <th class="py-2.5 pr-6 font-medium">{{ t('general.message') }}</th>
              </tr>
              </thead>
              <tbody class="divide-y divide-main-100 dark:divide-darkMain-300/30">
              <tr v-for="(row, index) in filteredLogs" :key="index"
                  class="hover:bg-main-50/50 dark:hover:bg-darkMain-500/30">
                <td class="whitespace-nowrap py-2 pl-6 pr-4 align-top font-mono text-xs text-main-400 dark:text-light-600">
                  {{ helpersUtils.convertDateToLocale(row.time) }}
                </td>
                <td class="whitespace-nowrap py-2 pr-4 align-top font-mono text-xs">
                  <span :class="getClassForLevel(row.level)">{{ row.level }}</span>
                </td>
                <td class="break-words py-2 pr-6 align-top font-mono text-xs" :class="getClassFontForLevel(row.level)">
                  {{ row.msg }}
                </td>
              </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<script setup>
// eslint-disable-next-line no-undef
import { useTranslation } from 'i18next-vue'
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import {
  AdjustmentsHorizontalIcon,
  ArchiveBoxIcon,
  ServerStackIcon,
  DocumentTextIcon
} from '@heroicons/vue/24/outline'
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
import 'cronstrue/locales/zh_CN.js'
import i18next from 'i18next'

const { t } = useTranslation()
const dialogStore = useDialogStore()
const notificationsStore = useNotificationStore()
const UserInterfaceStore = useUserInterfaceStore()

const navSections = [
  { key: 'general', label: 'settings.nav_general', icon: AdjustmentsHorizontalIcon },
  { key: 'backup', label: 'settings.nav_backup', icon: ArchiveBoxIcon },
  { key: 'runtime', label: 'settings.nav_runtime', icon: ServerStackIcon },
  { key: 'logs', label: 'general.logs', icon: DocumentTextIcon }
]

const activeTab = ref('general')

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
  await fetchPreferences()
}

// ---- 备份 ----
const backups = reactive({ data: [], loading: false })
const backupsLoaded = ref(false)
const backupRunning = ref(false)
const restoring = ref(false)
const downloadingFile = ref('')
const deletingFile = ref('')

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
    backupsLoaded.value = true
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

// ---- 定时任务（切到运行面板时按需拉取，无轮询） ----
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

const logLevelOptions = computed(() => [
  { value: 'ALL', label: t('settings.log_level_all') },
  { value: 'INFO', label: 'INFO' },
  { value: 'WARN', label: 'WARN' },
  { value: 'ERROR', label: 'ERROR' }
])

const filteredLogs = computed(() => {
  if (logLevel.value === 'ALL') return logs.data
  return logs.data.filter(row => String(row.level || '').toUpperCase() === logLevel.value)
})

function getClassForLevel (level) {
  switch (String(level || '').toUpperCase()) {
    case 'INFO':
      return 'inline-flex items-center rounded bg-blue-100 px-1.5 py-0.5 text-[11px] font-medium text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'
    case 'ERROR':
      return 'inline-flex items-center rounded bg-red-100 px-1.5 py-0.5 text-[11px] font-medium text-red-700 dark:bg-red-500/20 dark:text-red-300'
    case 'WARN':
      return 'inline-flex items-center rounded bg-yellow-100 px-1.5 py-0.5 text-[11px] font-medium text-yellow-800 dark:bg-yellow-500/20 dark:text-yellow-300'
    default:
      return 'inline-flex items-center rounded bg-main-100 px-1.5 py-0.5 text-[11px] font-medium text-main-600 dark:bg-darkMain-500 dark:text-light-400'
  }
}

function getClassFontForLevel (level) {
  switch (String(level || '').toUpperCase()) {
    case 'INFO':
      return 'text-main-700 dark:text-light-200'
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

// ---- 导航切换（按需加载） ----
function switchTab (key) {
  if (activeTab.value === key) return
  activeTab.value = key
  if (key === 'backup' && !backupsLoaded.value) {
    fetchBackups()
  } else if (key === 'runtime' && !schedulersFetched.value) {
    fetchSchedulers()
  } else if (key === 'logs' && !logsLoaded.value) {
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
})
</script>
