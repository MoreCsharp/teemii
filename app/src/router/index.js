import { createWebHistory, createRouter } from 'vue-router'
import Home from '../views/home.vue'
import Library from '../views/library.vue'
import Mangas from '../views/mangas.vue'
import Manga from '../views/manga.vue'
import Chapter from '../views/chapter.vue'
import ActivityView from '../views/activity.vue'
import settingsView from '../views/settingsView.vue'
import loginView from '../views/login.vue'
import NotFound from '@/views/NotFound.vue'
import { backendSys } from '@/global.js'
import apiLibrary from './../api/library.js'
import { useAuthStore } from '@/stores/authStore.js'

const routes = [
  {
    path: '/',
    name: 'Home',
    component: Home
  },
  {
    path: '/library',
    name: 'Library',
    component: Library
  },
  {
    path: '/mangas',
    name: 'Mangas',
    component: Mangas
  },
  {
    path: '/mangas/:id/:page',
    component: Manga,
    name: 'Manga',
    props: true
  },
  {
    path: '/activity/:tab?',
    component: ActivityView,
    name: 'Activity',
    props: true
  },
  {
    path: '/chapters/:id/:page',
    component: Chapter,
    name: 'Chapter',
    props: true,
    meta: { layout: 'empty' }
  },
  {
    path: '/wizard',
    redirect: '/'
  },
  {
    path: '/settings',
    component: settingsView,
    name: 'settingsView',
    props: true
  },
  {
    path: '/login',
    component: loginView,
    name: 'login',
    meta: { layout: 'empty' },
    props: true
  },
  {
    path: '/:pathMatch(.*)*',
    component: NotFound,
    name: 'NotFound',
    props: true
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

/**
 * Handles global navigation based on system status and user authentication.
 * This function is called before every route change.
 */
router.beforeEach(async (to, from, next) => {
  try {
    // 拉取系统状态（填充版本号/运行时长等元信息）
    await refreshSystemStatus()

    // 检查是否开启了访问鉴权
    if (!await checkAndHandleUserAuthentication(to, next)) return

    next()
  } catch (error) {
    console.error('Error during route resolution:', error)
    next()
  }
})

/**
 * Fetches system runtime metadata from /api/v1/setup.
 */
async function refreshSystemStatus () {
  const systemStatusResponse = await apiLibrary.getSystemStatus()

  if (systemStatusResponse.success) {
    backendSys.value = systemStatusResponse.body
  } else {
    console.error('Failed to get system status:', systemStatusResponse.statusText)
  }
}

/**
 * Checks and handles user authentication. Redirects to log in if needed.
 * @param {Object} to - The target route object.
 * @param {Function} next - The next method to resolve the navigation.
 * @returns {Promise<boolean>} - Returns true if the navigation should proceed.
 */
async function checkAndHandleUserAuthentication (to, next) {
  if (to.path !== '/login') {
    const userPrefResponse = await apiLibrary.getUserPreferences()

    if (userPrefResponse.success) {
      const preferences = userPrefResponse.body?.body?.preferences || {}
      const securityEnabled = preferences?.security?.enable
      const isLoggedIn = useAuthStore().isLoggedIn

      if (securityEnabled && !isLoggedIn) {
        next('/login')
        return false
      }
    } else if (userPrefResponse.code === 401 || userPrefResponse.code === 403) {
      // force logout if user is not authenticated
      next('/login')
      return false
    }
  }

  return true
}

export default router
