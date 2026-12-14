import { callApi, toastError } from '../../../utils/cloud'
import { daysUntil, formatPrice, toCnDate } from '../../../utils/format'
import { BOOKING_STATUS_CLASS, BOOKING_STATUS_LABEL } from '../../../utils/constants'
import { getStatusBarHeight } from '../../../utils/ui'
import type { Booking, Review, Student, StudentPackage } from '../../../types/models'

interface PackageVM extends StudentPackage {
  expireText: string
  statusLabel: string
  statusClass: string
  priceText: string
}

interface BookingVM extends Booking {
  dateText: string
  statusLabel: string
  statusClass: string
}

interface ReviewVM extends Review {
  dateText: string
  tagsText: string
}

Page({
  data: {
    statusHeight: 20,
    loading: true,
    id: '',
    student: null as Student | null,
    initial: '',
    genderText: '',
    packages: [] as PackageVM[],
    bookings: [] as BookingVM[],
    reviews: [] as ReviewVM[],
    totalRemain: 0,
    needRenew: false,
  },

  onLoad(options: Record<string, string>) {
    this.setData({ statusHeight: getStatusBarHeight(), id: options.id || '' })
  },

  onShow() {
    this.load()
  },

  async load() {
    try {
      const data = await callApi<{
        student: Student
        packages: StudentPackage[]
        bookings: Booking[]
        reviews: Review[]
      }>('coach.studentDetail', { id: this.data.id })
      const student = data.student
      const packages: PackageVM[] = (data.packages || []).map((item) => {
        const days = daysUntil(item.expireDate)
        let statusLabel = '使用中'
        let statusClass = 'tag-ok'
        if (item.status === 'expired' || days < 0) {
          statusLabel = '已过期'
          statusClass = 'tag-gray'
        } else if (item.remainLessons <= 0) {
          statusLabel = '已用完'
          statusClass = 'tag-gray'
        }
        return {
          ...item,
          expireText: toCnDate(item.expireDate),
          statusLabel,
          statusClass,
          priceText: formatPrice(Number(item.price) || 0),
        }
      })
      const totalRemain = packages
        .filter((p) => p.status === 'active')
        .reduce((sum, p) => sum + p.remainLessons, 0)
      this.setData({
        student,
        initial: student.name ? student.name.slice(0, 1) : '?',
        genderText: student.gender === 'male' ? '男' : student.gender === 'female' ? '女' : '未填',
        packages,
        bookings: (data.bookings || []).map((item) => ({
          ...item,
          dateText: toCnDate(item.date),
          statusLabel: BOOKING_STATUS_LABEL[item.status],
          statusClass: BOOKING_STATUS_CLASS[item.status],
        })),
        reviews: (data.reviews || []).map((item) => ({
          ...item,
          dateText: toCnDate(String(item.createdAt || '').slice(0, 10)),
          tagsText: (item.tags || []).join(' · '),
        })),
        totalRemain,
        needRenew: totalRemain <= 3,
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

  goBooking(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    if (!id) return
    wx.navigateTo({ url: `/packageCoach/pages/booking-detail/index?id=${id}` })
  },

  onContact() {
    wx.showModal({
      title: '续费提醒',
      content: `当前剩余 ${this.data.totalRemain} 节课时。请提醒家长联系前台续费，管理员开课包后自动同步。`,
      showCancel: false,
      confirmColor: '#0EA5E9',
    })
  },
})
