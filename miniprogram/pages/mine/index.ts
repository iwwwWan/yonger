import { ROLE_LABEL } from '../../config/index'
import { ensureLogin, goLogin, setCachedUser, setPreviewAsCustomer } from '../../utils/auth'
import { callApi, toastError } from '../../utils/cloud'
import { daysUntil, toCnDate } from '../../utils/format'
import { getStatusBarHeight, syncTabBar } from '../../utils/ui'
import type { Student, StudentPackage, UserProfile } from '../../types/models'

interface StudentVM extends Student {
  initial: string
}

interface PackageVM extends StudentPackage {
  expireText: string
  remainPercent: number
  statusLabel: string
  statusClass: string
}

function showInput(title: string, placeholder: string, content = ''): Promise<string | null> {
  return new Promise((resolve) => {
    ;(wx.showModal as any)({
      title,
      editable: true,
      placeholderText: placeholder,
      content,
      success: (res: any) => {
        if (res.confirm) resolve(String(res.content || '').trim())
        else resolve(null)
      },
      fail: () => resolve(null),
    })
  })
}

Page({
  data: {
    loading: true,
    needLogin: false,
    refreshing: false,
    user: null as UserProfile | null,
    roleLabel: '',
    students: [] as StudentVM[],
    packages: [] as PackageVM[],
    totalRemain: 0,
    statusHeight: 20,
    navScrolled: false,
  },

  onLoad() {
    this.setData({ statusHeight: getStatusBarHeight() })
  },

  onShow() {
    syncTabBar(this, 3)
    this.load()
  },

  onMineScroll(e: WechatMiniprogram.ScrollViewScroll) {
    const scrolled = e.detail.scrollTop > 20
    if (scrolled !== this.data.navScrolled) this.setData({ navScrolled: scrolled })
  },

  async onRefresherRefresh() {
    // scroll-view 下拉刷新：强制重新拉取角色，管理员在控制台改完 role 后下拉即可生效
    if (this.data.refreshing) return
    this.setData({ refreshing: true })
    getApp<IAppOption>().globalData.user = undefined
    await this.load()
    this.setData({ refreshing: false })
  },

  async load() {
    const app = getApp<IAppOption>()
    let user = app.globalData.user
    if (!user) user = await ensureLogin()
    if (!user) {
      this.setData({ needLogin: true, loading: false })
      return
    }

    this.setData({
      needLogin: false,
      user,
      roleLabel: ROLE_LABEL[user.role] || '学员家长',
    })

    try {
      const [studentRes, packageRes] = await Promise.all([
        callApi<{ list: Student[] }>('customer.students'),
        callApi<{ list: StudentPackage[] }>('customer.myPackages'),
      ])
      const packages: PackageVM[] = (packageRes.list || []).map((item) => {
        const days = daysUntil(item.expireDate)
        const total = item.totalLessons || 1
        const remainPercent = Math.max(0, Math.min(100, Math.round((item.remainLessons / total) * 100)))
        let statusLabel = '使用中'
        let statusClass = 'tag-ok'
        if (item.status === 'expired' || days < 0) {
          statusLabel = '已过期'
          statusClass = 'tag-gray'
        } else if (item.remainLessons <= 0) {
          statusLabel = '已用完'
          statusClass = 'tag-gray'
        } else if (days <= 30) {
          statusLabel = `${days} 天后到期`
          statusClass = 'tag-warn'
        }
        return {
          ...item,
          expireText: toCnDate(item.expireDate),
          remainPercent,
          statusLabel,
          statusClass,
        }
      })
      this.setData({
        students: (studentRes.list || []).map((item) => ({
          ...item,
          initial: item.name ? item.name.slice(0, 1) : '?',
        })),
        packages,
        totalRemain: packages
          .filter((p) => p.status === 'active' && p.remainLessons > 0)
          .reduce((sum, p) => sum + p.remainLessons, 0),
      })
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ loading: false })
    }
  },

  goLoginPage() {
    goLogin()
  },

  goSchedule() {
    wx.switchTab({ url: '/pages/schedule/index' })
  },

  async onEditNickname() {
    if (!this.data.user) {
      goLogin()
      return
    }
    const current = this.data.user.nickName
    const nickName = await showInput('修改昵称', '请输入昵称', current)
    if (!nickName) return
    try {
      const user = await callApi<UserProfile>('customer.updateProfile', { nickName })
      const app = getApp<IAppOption>()
      app.globalData.user = user
      setCachedUser(user)
      this.setData({ user })
      wx.showToast({ title: '已更新', icon: 'success' })
    } catch (err) {
      toastError(err)
    }
  },

  async onAddStudent() {
    const name = await showInput('添加学员', '请输入学员姓名')
    if (!name) return
    try {
      await callApi('customer.saveStudent', { name })
      wx.showToast({ title: '已添加', icon: 'success' })
      this.load()
    } catch (err) {
      toastError(err)
    }
  },

  onCoachApply() {
    wx.navigateTo({ url: '/pages/coach-apply/index' })
  },

  goCoach() {
    setPreviewAsCustomer(false)
    wx.reLaunch({ url: '/packageCoach/pages/workbench/index' })
  },

  goAdmin() {
    setPreviewAsCustomer(false)
    wx.reLaunch({ url: '/packageAdmin/pages/dashboard/index' })
  },

  goOrders() {
    wx.navigateTo({ url: '/pages/orders/index' })
  },

  goReviews() {
    wx.navigateTo({ url: '/pages/reviews/index' })
  },

  goPackageHistory() {
    wx.navigateTo({ url: '/pages/packages/history' })
  },

  onComingSoon(e: WechatMiniprogram.TouchEvent) {
    const label = (e.currentTarget.dataset.label as string) || '该功能'
    wx.showToast({ title: `${label}即将开放`, icon: 'none' })
  },

  onContact() {
    wx.showModal({
      title: '联系场馆',
      content: '前台电话：400-000-0000\n营业时间：09:00 - 21:00',
      showCancel: false,
      confirmText: '知道了',
      confirmColor: '#0EA5E9',
    })
  },

  onPackageTap(e: WechatMiniprogram.TouchEvent) {
    const name = e.currentTarget.dataset.name as string
    wx.showModal({
      title: name,
      content: '课包明细与续费记录即将开放，可先联系前台或教练办理续费。',
      showCancel: false,
      confirmColor: '#0EA5E9',
    })
  },
})
