import { ensureLogin, goLogin, isPreviewingAsCustomer, routeByRole } from '../../utils/auth'
import { callApi, toastError } from '../../utils/cloud'
import { greeting, toCnDate, weekdayCn } from '../../utils/format'
import { BOOKING_STATUS_CLASS, BOOKING_STATUS_LABEL } from '../../utils/constants'
import { getStatusBarHeight, syncTabBar } from '../../utils/ui'
import type { Banner, Booking, Campaign, HomeSummary, LessonReminder, Role } from '../../types/models'

interface BookingVM extends Booking {
  dateCn: string
  weekday: string
  statusLabel: string
  statusClass: string
}

Page({
  data: {
    loading: true,
    needLogin: false,
    greeting: '',
    nickName: '',
    avatarUrl: '',
    role: 'customer' as Role,
    statusHeight: 20,
    banners: [] as Banner[],
    campaigns: [] as Campaign[],
    upcoming: [] as BookingVM[],
    lessonSummary: { activePackages: 0, remainLessons: 0 },
    reminders: [] as LessonReminder[],
  },

  onLoad() {
    this.setData({ statusHeight: getStatusBarHeight() })
  },

  onShow() {
    syncTabBar(this, 0)
    this.refresh()
  },

  async onPullDownRefresh() {
    await this.refresh()
    wx.stopPullDownRefresh()
  },

  async refresh() {
    const app = getApp<IAppOption>()
    let user = app.globalData.user
    if (!user) {
      user = await ensureLogin()
    }
    if (!user) {
      this.setData({ loading: false, needLogin: true })
      return
    }

    // 教练/管理员冷启动直接进工作台；从工作台点「顾客端」可预览顾客视图
    if (user.role !== 'customer' && !isPreviewingAsCustomer()) {
      routeByRole(user.role)
      return
    }

    this.setData({
      needLogin: false,
      nickName: user.nickName || '游泳爱好者',
      avatarUrl: user.avatarUrl,
      role: user.role,
      greeting: greeting(),
    })

    try {
      const data = await callApi<HomeSummary>('customer.home')
      this.setData({
        banners: data.banners || [],
        campaigns: data.campaigns || [],
        upcoming: (data.upcoming || []).map((item) => ({
          ...item,
          dateCn: toCnDate(item.date),
          weekday: weekdayCn(item.date),
          statusLabel: BOOKING_STATUS_LABEL[item.status],
          statusClass: BOOKING_STATUS_CLASS[item.status],
        })),
        lessonSummary: data.lessonSummary || { activePackages: 0, remainLessons: 0 },
        reminders: (data.lessonSummary && data.lessonSummary.reminders) || [],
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

  goCourses() {
    wx.switchTab({ url: '/pages/courses/index' })
  },

  goMine() {
    wx.switchTab({ url: '/pages/mine/index' })
  },

  goCoaches() {
    wx.navigateTo({ url: '/pages/coaches/index' })
  },

  onBookPrivate() {
    this.goCoaches()
  },

  onQuickTap(e: WechatMiniprogram.TouchEvent) {
    const key = e.currentTarget.dataset.key
    if (key === 'book') {
      this.onBookPrivate()
      return
    }
    if (key === 'schedule') {
      this.goSchedule()
      return
    }
    if (key === 'packages') {
      this.goMine()
      return
    }
    if (key === 'coaches') {
      this.goCoaches()
    }
  },

  onCampaignTap(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    if (!id) return
    wx.navigateTo({ url: `/pages/campaigns/detail?id=${id}` })
  },

  onBookingTap(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    if (!id) return
    wx.navigateTo({ url: `/pages/bookings/detail?id=${id}` })
  },
})
