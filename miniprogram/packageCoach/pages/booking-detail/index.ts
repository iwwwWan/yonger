import { callApi, toastError } from '../../../utils/cloud'
import { toCnDate, weekdayCn } from '../../../utils/format'
import { BOOKING_STATUS_CLASS, BOOKING_STATUS_LABEL, COURSE_TYPE_LABEL } from '../../../utils/constants'
import { getStatusBarHeight } from '../../../utils/ui'
import type { Booking, Review } from '../../../types/models'

Page({
  data: {
    statusHeight: 20,
    loading: true,
    acting: false,
    id: '',
    studentInitial: '',
    booking: null as Booking | null,
    review: null as Review | null,
    coachName: '',
    dateText: '',
    weekday: '',
    typeLabel: '',
    statusLabel: '',
    statusClass: '',
    canConfirm: false,
    canComplete: false,
    canCancel: false,
    canReview: false,
    reviewTagsText: '',
  },

  onLoad(options: Record<string, string>) {
    this.setData({ statusHeight: getStatusBarHeight(), id: options.id || '' })
  },

  onShow() {
    this.load()
  },

  async load() {
    try {
      const data = await callApi<{ booking: Booking; review: Review | null; coachName: string }>(
        'coach.bookingDetail',
        { id: this.data.id },
      )
      const booking = data.booking
      this.setData({
        booking,
        review: data.review,
        coachName: data.coachName,
        studentInitial: booking.studentName ? booking.studentName.slice(0, 1) : '?',
        dateText: toCnDate(booking.date),
        weekday: weekdayCn(booking.date),
        typeLabel: COURSE_TYPE_LABEL[booking.type],
        statusLabel: BOOKING_STATUS_LABEL[booking.status],
        statusClass: BOOKING_STATUS_CLASS[booking.status],
        canConfirm: booking.status === 'pending',
        canComplete: booking.status === 'confirmed',
        canCancel: ['pending', 'confirmed'].includes(booking.status),
        canReview: ['confirmed', 'completed'].includes(booking.status),
        reviewTagsText: data.review && data.review.tags ? data.review.tags.join(' · ') : '',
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

  async onConfirm() {
    if (this.data.acting) return
    this.setData({ acting: true })
    try {
      await callApi('coach.confirmBooking', { id: this.data.id })
      wx.showToast({ title: '已确认', icon: 'success' })
      await this.load()
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ acting: false })
    }
  },

  async onCancelBooking() {
    if (this.data.acting || !this.data.booking) return
    const booking = this.data.booking
    const confirmed = await new Promise<boolean>((resolve) => {
      wx.showModal({
        title: '取消预约',
        content: `取消 ${booking.studentName} 的本次预约后，会释放时段且不扣课时。确定取消吗？`,
        confirmText: '确定取消',
        confirmColor: '#EF4444',
        success: (res) => resolve(res.confirm),
        fail: () => resolve(false),
      })
    })
    if (!confirmed) return
    this.setData({ acting: true })
    try {
      await callApi('coach.cancelBooking', { id: this.data.id })
      wx.showToast({ title: '已取消', icon: 'success' })
      await this.load()
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ acting: false })
    }
  },

  async onComplete() {
    if (this.data.acting || !this.data.booking) return
    if (!this.data.review) {
      wx.showToast({ title: '请先完成本节课评，再核销', icon: 'none' })
      return
    }
    const booking = this.data.booking
    const confirmed = await new Promise<boolean>((resolve) => {
      wx.showModal({
        title: '确认核销',
        content: `将为 ${booking.studentName} 核销 1 节课时，操作后不可撤销。`,
        confirmText: '确认核销',
        confirmColor: '#0EA5E9',
        success: (res) => resolve(res.confirm),
        fail: () => resolve(false),
      })
    })
    if (!confirmed) return

    this.setData({ acting: true })
    try {
      const res = await callApi<{ remainLessons: number }>('coach.completeBooking', {
        id: this.data.id,
      })
      wx.showToast({ title: `已核销，剩 ${res.remainLessons} 节`, icon: 'none' })
      await this.load()
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ acting: false })
    }
  },

  goReview() {
    const booking = this.data.booking
    if (!booking) return
    wx.navigateTo({
      url: `/packageCoach/pages/review-edit/index?bookingId=${booking._id}&studentName=${encodeURIComponent(
        booking.studentName,
      )}&dateText=${encodeURIComponent(this.data.dateText)}`,
    })
  },
})
