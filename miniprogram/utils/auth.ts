import type { Role, UserProfile } from '../types/models'

const USER_CACHE_KEY = 'swim_user'
const PREVIEW_KEY = 'swim_preview_customer'

interface LoginResult {
  user: UserProfile
}

export function getCachedUser(): UserProfile | null {
  const cached = wx.getStorageSync(USER_CACHE_KEY) as UserProfile | undefined
  if (!cached || !cached._id) return null
  return cached
}

export function setCachedUser(user: UserProfile) {
  wx.setStorageSync(USER_CACHE_KEY, user)
}

export function clearCachedUser() {
  wx.removeStorageSync(USER_CACHE_KEY)
}

/**
 * 调用 login 云函数，拿到/创建当前微信用户。
 * 云函数通过 getWXContext 识别 openid，无需前端传 code。
 */
export async function login(): Promise<UserProfile> {
  const res = await new Promise<{ code: number; data: LoginResult; message?: string }>(
    (resolve, reject) => {
      wx.cloud.callFunction({
        name: 'login',
        data: {},
        success: (r) => resolve(r.result as { code: number; data: LoginResult; message?: string }),
        fail: reject,
      })
    },
  )
  if (!res || res.code !== 0) {
    throw new Error((res && res.message) || '登录失败，请确认云开发已部署')
  }
  const user = res.data.user
  setCachedUser(user)
  const app = getApp<IAppOption>()
  app.globalData.user = user
  app.globalData.role = user.role
  return user
}

/**
 * 全局去重的登录：多个页面同时调用只发一次请求。
 */
export function ensureLogin(): Promise<UserProfile | null> {
  const app = getApp<IAppOption>()
  if (app.globalData.user) return Promise.resolve(app.globalData.user)
  if (app.globalData.loginPromise) return app.globalData.loginPromise
  const promise = login()
    .then((user) => user as UserProfile | null)
    .catch((err) => {
      console.error('[auth] login failed', err)
      return null
    })
    .finally(() => {
      app.globalData.loginPromise = undefined
    })
  app.globalData.loginPromise = promise
  return promise
}

/** 强制重新拉取当前用户与角色（管理员审批后刷新用） */
export async function refreshLogin(): Promise<UserProfile | null> {
  const app = getApp<IAppOption>()
  app.globalData.user = undefined
  return ensureLogin()
}

/** 是否处于「顾客端预览」模式（教练/管理员切到顾客视图） */
export function isPreviewingAsCustomer(): boolean {
  return Boolean(wx.getStorageSync(PREVIEW_KEY))
}

export function setPreviewAsCustomer(value: boolean) {
  if (value) wx.setStorageSync(PREVIEW_KEY, true)
  else wx.removeStorageSync(PREVIEW_KEY)
}

/** 根据角色进入对应的首页 */
export function routeByRole(role: Role) {
  if (role === 'coach') {
    wx.reLaunch({ url: '/packageCoach/pages/workbench/index' })
    return
  }
  if (role === 'admin') {
    wx.reLaunch({ url: '/packageAdmin/pages/dashboard/index' })
    return
  }
  wx.switchTab({ url: '/pages/home/index' })
}

/** 未登录时跳转登录页 */
export function goLogin() {
  wx.reLaunch({ url: '/pages/login/index' })
}

export function requireUser(): UserProfile | null {
  const app = getApp<IAppOption>()
  const user = app.globalData.user || getCachedUser()
  if (!user) {
    goLogin()
    return null
  }
  return user
}
