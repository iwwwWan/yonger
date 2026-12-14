import { ensureLogin, setPreviewAsCustomer } from '../../../utils/auth'
import { callApi, toastError } from '../../../utils/cloud'
import { toCnDate, weekdayCn, todayStr } from '../../../utils/format'
import { BOOKING_STATUS_CLASS, BOOKING_STATUS_LABEL, COURSE_TYPE_LABEL } from '../../../utils/constants'
import { getStatusBarHeight } from '../../../utils/ui'
import type { Booking, UserProfile, WorkbenchData } from '../../../types/models'

interface BookingVM extends Booking {
  typeLabel: string
  statusLabel: string
  statusClass: string
}

Page({
  data: {
    loading: true,
    needAuth: false,
    user: null as UserProfile | null,
    todayText: '',
    coachName: '',
    coachTags: [] as string[],
    todayCount: 0,
    pendingCount: 0,
    reviewCount: 0,
    students: 0,
    todayBookings: [] as BookingVM[],
    needProfile: false,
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

    const today = todayStr()
    this.setData({
      user,
      needAuth: false,
      todayText: `${toCnDate(today)} ${weekdayCn(today)}`,
    })

    if (user.role !== 'coach' && user.role !== 'admin') {
      this.setData({ loading: false, needProfile: true })
      return
    }

    try {
      const data = await callApi<WorkbenchData>('coach.workbench')
      this.setData({
        coachName: data.coach ? data.coach.name : '',
        coachTags: data.coach ? data.coach.tags || [] : [],
        todayCount: data.todayCount || 0,
        pendingCount: data.pendingCount || 0,
        reviewCount: data.reviewCount || 0,
        students: data.students || 0,
        todayBookings: (data.todayBookings || []).map((item) => ({
          ...item,
          typeLabel: COURSE_TYPE_LABEL[item.type],
          statusLabel: BOOKING_STATUS_LABEL[item.status],
          statusClass: BOOKING_STATUS_CLASS[item.status],
        })),
        needProfile: Boolean(data.needProfile),
      })
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ loading: false })
    }
  },

  goApply() {
    wx.navigateTo({ url: '/pages/coach-apply/index' })
  },

  onStatTap(e: WechatMiniprogram.TouchEvent) {
    const key = e.currentTarget.dataset.key as string
    if (key === 'students') {
      wx.reLaunch({ url: '/packageCoach/pages/students/index' })
      return
    }
    if (key === 'pending') {
      wx.reLaunch({ url: '/packageCoach/pages/bookings/index?status=pending' })
      return
    }
    if (key === 'reviews') {
      wx.reLaunch({ url: '/packageCoach/pages/bookings/index?status=review' })
      return
    }
    wx.reLaunch({ url: '/packageCoach/pages/bookings/index' })
  },

  goBookingDetail(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    if (!id) return
    wx.navigateTo({ url: `/packageCoach/pages/booking-detail/index?id=${id}` })
  },

  goCustomer() {
    setPreviewAsCustomer(true)
    wx.switchTab({ url: '/pages/home/index' })
  },

  onComingSoon(e: WechatMiniprogram.TouchEvent) {
    const label = (e.currentTarget.dataset.label as string) || '该功能'
    wx.showToast({ title: `${label}即将开放`, icon: 'none' })
  },
})
