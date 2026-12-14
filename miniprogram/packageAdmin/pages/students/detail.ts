import { callApi, toastError } from '../../../utils/cloud'
import { daysUntil, formatPrice, toCnDate, todayStr } from '../../../utils/format'
import { getStatusBarHeight } from '../../../utils/ui'
import { BOOKING_STATUS_LABEL } from '../../../utils/constants'
import type { Booking, PackageItem, Student, StudentPackage } from '../../../types/models'

interface PackageVM extends StudentPackage {
  expireText: string
  statusLabel: string
  statusClass: string
  priceText: string
}

interface BookingVM extends Booking {
  dateText: string
  typeText: string
  statusText: string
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
    totalRemain: 0,
    showGrant: false,
    granting: false,
    packageOptions: [] as PackageItem[],
    packageNames: [] as string[],
    packageIndex: -1,
    grantDate: '',
    today: '',
  },

  onLoad(options: Record<string, string>) {
    const id = options.id || ''
    this.setData({
      statusHeight: getStatusBarHeight(),
      id,
      grantDate: todayStr(),
      today: todayStr(),
    })
    this.load()
    this.loadPackages()
  },

  async load() {
    if (!this.data.id) return
    try {
      const data = await callApi<{
        student: Student
        packages: StudentPackage[]
        bookings: Booking[]
      }>('admin.studentDetail', { id: this.data.id })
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
      this.setData({
        student,
        initial: student.name ? student.name.slice(0, 1) : '?',
        genderText: student.gender === 'male' ? '男' : student.gender === 'female' ? '女' : '未填',
        packages,
        bookings: (data.bookings || []).map((item) => ({
          ...item,
          dateText: toCnDate(item.date),
          typeText: item.type === 'private' ? '私教课' : '长训课',
          statusText: BOOKING_STATUS_LABEL[item.status] || item.status,
        })),
        totalRemain: packages
          .filter((p) => p.status === 'active')
          .reduce((sum, p) => sum + p.remainLessons, 0),
      })
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ loading: false })
    }
  },

  async loadPackages() {
    try {
      const data = await callApi<{ list: PackageItem[]; courseTypes: unknown[] }>('admin.packages')
      const list = data.list || []
      this.setData({
        packageOptions: list,
        packageNames: list.map((item) => `${item.name}（${item.lessons}节 / ¥${formatPrice(item.price)}）`),
      })
    } catch (err) {
      console.error(err)
    }
  },

  onBack() {
    wx.navigateBack()
  },

  openGrant() {
    if (!this.data.packageOptions.length) {
      wx.showToast({ title: '请先在课包管理里创建课包', icon: 'none' })
      return
    }
    this.setData({ showGrant: true })
  },

  closeGrant() {
    this.setData({ showGrant: false })
  },

  onPackageChange(e: WechatMiniprogram.PickerChange) {
    this.setData({ packageIndex: Number(e.detail.value) })
  },

  onDateChange(e: WechatMiniprogram.PickerChange) {
    this.setData({ grantDate: e.detail.value as string })
  },

  async onGrant() {
    if (this.data.granting) return
    const index = this.data.packageIndex
    if (index < 0) {
      wx.showToast({ title: '请选择课包', icon: 'none' })
      return
    }
    const pkg = this.data.packageOptions[index]
    this.setData({ granting: true })
    try {
      await callApi('admin.grantPackage', {
        studentId: this.data.id,
        packageId: pkg._id,
        startDate: this.data.grantDate,
      })
      wx.showToast({ title: '开课成功', icon: 'success' })
      this.setData({ showGrant: false, packageIndex: -1 })
      this.load()
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ granting: false })
    }
  },

  onComingSoon() {
    wx.showToast({ title: '课评记录即将开放', icon: 'none' })
  },
})
