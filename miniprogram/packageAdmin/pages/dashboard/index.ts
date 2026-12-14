import { BRAND } from '../../../config/index'
import { ensureLogin, setCachedUser, setPreviewAsCustomer } from '../../../utils/auth'
import { callApi, toastError } from '../../../utils/cloud'
import { getStatusBarHeight } from '../../../utils/ui'
import type { UserProfile } from '../../../types/models'

interface DashboardData {
  users: number
  students: number
  coaches: number
  classes: number
  packages: number
  todayBookings: number
  pendingBookings: number
  pendingCoachApplications: number
}

Page({
  data: {
    brand: BRAND,
    loading: true,
    needAuth: false,
    user: null as UserProfile | null,
    stats: {
      users: 0,
      students: 0,
      coaches: 0,
      classes: 0,
      packages: 0,
      todayBookings: 0,
      pendingBookings: 0,
      pendingCoachApplications: 0,
    } as DashboardData,
    statusHeight: 20,
  },

  onLoad() {
    this.setData({ statusHeight: getStatusBarHeight() })
  },

  onShow() {
    this.load()
  },

  async onPullDownRefresh() {
    await this.load()
    wx.stopPullDownRefresh()
  },

  async load() {
    const app = getApp<IAppOption>()
    let user = app.globalData.user
    if (!user) user = await ensureLogin()
    if (!user) {
      this.setData({ needAuth: true, loading: false })
      return
    }
    this.setData({ user, needAuth: false })

    if (user.role !== 'admin') {
      this.setData({ loading: false })
      return
    }

    try {
      const stats = await callApi<DashboardData>('admin.dashboard')
      this.setData({ stats })
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ loading: false })
    }
  },

  async onInit() {
    const confirmed = await new Promise<boolean>((resolve) => {
      wx.showModal({
        title: '初始化场馆数据',
        content: '将创建数据库集合，并把当前账号设为管理员，同时写入长训/私教课程和示例课包。已有数据不会被覆盖。',
        confirmText: '开始初始化',
        confirmColor: '#0EA5E9',
        success: (res) => resolve(res.confirm),
        fail: () => resolve(false),
      })
    })
    if (!confirmed) return

    wx.showLoading({ title: '初始化中…', mask: true })
    try {
      const res = await new Promise<{ code: number; data: any; message?: string }>((resolve, reject) => {
        wx.cloud.callFunction({
          name: 'init',
          data: {},
          success: (r) => resolve(r.result as { code: number; data: any; message?: string }),
          fail: reject,
        })
      })
      wx.hideLoading()
      if (res.code !== 0) {
        wx.showModal({ title: '初始化失败', content: res.message || '请稍后重试', showCancel: false })
        return
      }
      if (res.data && res.data.becameAdmin) {
        const app = getApp<IAppOption>()
        if (app.globalData.user) {
          const updated: UserProfile = { ...app.globalData.user, role: 'admin' }
          app.globalData.user = updated
          app.globalData.role = 'admin'
          setCachedUser(updated)
          this.setData({ user: updated })
        }
      }
      wx.showModal({
        title: '初始化完成',
        content: `已创建 ${res.data.created.length} 个集合，课程与课包已就绪。`,
        showCancel: false,
        confirmColor: '#0EA5E9',
      })
      this.load()
    } catch (err) {
      wx.hideLoading()
      toastError(err, '初始化失败，请确认 init 云函数已部署')
    }
  },

  goCoachApplications() {
    wx.navigateTo({ url: '/packageAdmin/pages/coaches/index?tab=applications' })
  },

  goCustomer() {
    setPreviewAsCustomer(true)
    wx.switchTab({ url: '/pages/home/index' })
  },

  goOrders() {
    wx.navigateTo({ url: '/packageAdmin/pages/orders/index' })
  },

  onGridTap(e: WechatMiniprogram.TouchEvent) {
    const url = e.currentTarget.dataset.url as string | undefined
    const label = (e.currentTarget.dataset.label as string) || '该功能'
    if (url) {
      wx.navigateTo({ url })
      return
    }
    wx.showToast({ title: `${label}将在后续版本开放`, icon: 'none' })
  },

  onComingSoon(e: WechatMiniprogram.TouchEvent) {
    const label = (e.currentTarget.dataset.label as string) || '该功能'
    wx.showToast({ title: `${label}将在 M2 开放`, icon: 'none' })
  },
})
