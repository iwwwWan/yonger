import { callApi, toastError } from '../../utils/cloud'
import { formatPrice } from '../../utils/format'
import { getStatusBarHeight } from '../../utils/ui'
import type { Student } from '../../types/models'

interface PackageInfo {
  _id: string
  name: string
  lessons: number
  price: number
  validDays: number
  courseTypeName: string
}

interface StudentVM extends Student {
  initial: string
  privateRemain: number
  longRemain: number
}

Page({
  data: {
    statusHeight: 20,
    loading: true,
    submitting: false,
    packageId: '',
    pkg: null as PackageInfo | null,
    priceText: '',
    students: [] as StudentVM[],
    selectedStudentId: '',
    canSubmit: false,
  },

  onLoad(options: Record<string, string>) {
    this.setData({ statusHeight: getStatusBarHeight(), packageId: options.packageId || '' })
    this.load()
  },

  async load() {
    try {
      const [catalog, studentRes] = await Promise.all([
        callApi<{ packages: PackageInfo[] }>('customer.courseCatalog'),
        callApi<{ list: (Student & { privateRemain: number; longRemain: number })[] }>(
          'customer.studentOptions',
        ),
      ])
      const pkg = (catalog.packages || []).find((p) => p._id === this.data.packageId) || null
      const students: StudentVM[] = (studentRes.list || []).map((s) => ({
        ...s,
        initial: s.name ? s.name.slice(0, 1) : '?',
        privateRemain: Number(s.privateRemain) || 0,
        longRemain: Number(s.longRemain) || 0,
      }))
      const first = students[0]
      this.setData({
        pkg,
        priceText: pkg ? formatPrice(pkg.price) : '',
        students,
        selectedStudentId: first ? first._id : '',
      })
      this.refreshState()
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ loading: false })
    }
  },

  refreshState() {
    this.setData({
      canSubmit: Boolean(this.data.pkg && this.data.selectedStudentId),
    })
  },

  onStudentTap(e: WechatMiniprogram.TouchEvent) {
    this.setData({ selectedStudentId: e.currentTarget.dataset.id as string })
    this.refreshState()
  },

  onBack() {
    wx.navigateBack()
  },

  goMine() {
    wx.switchTab({ url: '/pages/mine/index' })
  },

  async onSubmit() {
    if (this.data.submitting) return
    if (!this.data.selectedStudentId) {
      wx.showToast({ title: '请先添加学员', icon: 'none' })
      return
    }
    this.setData({ submitting: true })
    try {
      const res = await callApi<{ id: string; orderNo: string }>('customer.createOrder', {
        studentId: this.data.selectedStudentId,
        packageId: this.data.packageId,
      })
      wx.showToast({ title: '下单成功', icon: 'success' })
      setTimeout(() => {
        wx.redirectTo({ url: `/pages/orders/detail?id=${res.id}` })
      }, 500)
    } catch (err) {
      toastError(err)
      this.setData({ submitting: false })
    }
  },
})
