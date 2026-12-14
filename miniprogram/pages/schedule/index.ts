import { ensureLogin, goLogin } from '../../utils/auth'
import { callApi, toastError } from '../../utils/cloud'
import { toCnDate, weekdayCn } from '../../utils/format'
import { BOOKING_STATUS_CLASS, BOOKING_STATUS_LABEL, COURSE_TYPE_LABEL } from '../../utils/constants'
import { getStatusBarHeight, syncTabBar } from '../../utils/ui'
import type { Booking } from '../../types/models'

interface BookingVM extends Booking {
  initial: string
  dateCn: string
  weekday: string
  typeLabel: string
  statusLabel: string
  statusClass: string
}

Page({
  data: {
    scope: 'upcoming',
    loading: true,
    needLogin: false,
    list: [] as BookingVM[],
    statusHeight: 20,
  },

  onLoad() {
    this.setData({ statusHeight: getStatusBarHeight() })
  },

  onShow() {
    syncTabBar(this, 1)
    this.load()
  },

  async onPullDownRefresh() {
    await this.load()
    wx.stopPullDownRefresh()
  },

  switchScope(e: WechatMiniprogram.TouchEvent) {
    const scope = e.currentTarget.dataset.scope as string
    if (scope === this.data.scope) return
    this.setData({ scope, loading: true, list: [] })
    this.load()
  },

  async load() {
    const app = getApp<IAppOption>()
    let user = app.globalData.user
    if (!user) user = await ensureLogin()
    if (!user) {
      this.setData({ needLogin: true, loading: false, list: [] })
      return
    }

    this.setData({ needLogin: false })
    try {
      const data = await callApi<{ list: Booking[] }>('customer.myBookings', {
        scope: this.data.scope,
      })
      this.setData({
        list: (data.list || []).map((item) => ({
          ...item,
          initial: item.studentName ? item.studentName.slice(0, 1) : '?',
          dateCn: toCnDate(item.date),
          weekday: weekdayCn(item.date),
          typeLabel: COURSE_TYPE_LABEL[item.type],
          statusLabel: BOOKING_STATUS_LABEL[item.status],
          statusClass: BOOKING_STATUS_CLASS[item.status],
        })),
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

  onBookingTap(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    if (!id) return
    wx.navigateTo({ url: `/pages/bookings/detail?id=${id}` })
  },
})
