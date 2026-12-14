import { callApi, toastError } from '../../utils/cloud'
import { toCnDate, weekdayCn } from '../../utils/format'
import { BOOKING_STATUS_CLASS, BOOKING_STATUS_LABEL, COURSE_TYPE_LABEL } from '../../utils/constants'
import { getStatusBarHeight } from '../../utils/ui'
import type { Booking, Review } from '../../types/models'

interface ReviewVM extends Review {
  dateText: string
}

Page({
  data: {
    statusHeight: 20,
    loading: true,
    cancelling: false,
    id: '',
    booking: null as Booking | null,
    dateText: '',
    statusLabel: '',
    statusClass: '',
    typeLabel: '',
    reviews: [] as ReviewVM[],
    canCancel: false,
  },

  onLoad(options: Record<string, string>) {
    this.setData({ statusHeight: getStatusBarHeight(), id: options.id || '' })
    this.load()
  },

  async load() {
    try {
      const data = await callApi<{ booking: Booking; reviews: Review[] }>('customer.bookingDetail', {
        id: this.data.id,
      })
      const booking = data.booking
      this.setData({
        booking,
        dateText: `${toCnDate(booking.date)} ${weekdayCn(booking.date)}`,
        statusLabel: BOOKING_STATUS_LABEL[booking.status],
        statusClass: BOOKING_STATUS_CLASS[booking.status],
        typeLabel: COURSE_TYPE_LABEL[booking.type],
        reviews: (data.reviews || []).map((item) => ({
          ...item,
          dateText: toCnDate(String(item.createdAt || '').slice(0, 10)),
        })),
        canCancel: ['pending', 'confirmed'].includes(booking.status),
      })
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ loading: false })
    }
  },

  onBack() {
    wx.navigateBack()
  },

  goSchedule() {
    wx.switchTab({ url: '/pages/schedule/index' })
  },

  async onCancel() {
    if (this.data.cancelling) return
    const confirmed = await new Promise<boolean>((resolve) => {
      wx.showModal({
        title: '取消预约',
        content: '取消后该时段会释放给其他学员，确定取消吗？',
        confirmText: '确定取消',
        confirmColor: '#EF4444',
        success: (res) => resolve(res.confirm),
        fail: () => resolve(false),
      })
    })
    if (!confirmed) return

    this.setData({ cancelling: true })
    try {
      await callApi('customer.cancelBooking', { id: this.data.id })
      wx.showToast({ title: '已取消', icon: 'success' })
      this.load()
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ cancelling: false })
    }
  },
})
