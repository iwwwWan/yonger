import { callApi, toastError } from '../../utils/cloud'
import { formatPrice } from '../../utils/format'
import { getStatusBarHeight, syncTabBar } from '../../utils/ui'
import type { CourseTypeItem, PackageItem } from '../../types/models'

interface CourseTypeVM extends CourseTypeItem {
  active: boolean
}

interface PackageVM extends PackageItem {
  priceText: string
  unitPrice: string
}

Page({
  data: {
    loading: true,
    activeTypeId: '',
    courseTypes: [] as CourseTypeVM[],
    allPackages: [] as PackageVM[],
    packages: [] as PackageVM[],
    statusHeight: 20,
  },

  onLoad() {
    this.setData({ statusHeight: getStatusBarHeight() })
    this.load()
  },

  onShow() {
    syncTabBar(this, 2)
  },

  async load() {
    try {
      const data = await callApi<{ courseTypes: CourseTypeItem[]; packages: PackageItem[] }>(
        'customer.courseCatalog',
      )
      const courseTypes = (data.courseTypes || []).map((item, index) => ({
        ...item,
        active: index === 0,
      }))
      const allPackages = (data.packages || []).map((item) => ({
        ...item,
        priceText: formatPrice(item.price),
        unitPrice: item.lessons > 0 ? formatPrice(Math.round(item.price / item.lessons)) : '0',
      }))
      const activeTypeId = courseTypes[0] ? courseTypes[0]._id : ''
      this.setData({
        courseTypes,
        allPackages,
        activeTypeId,
        packages: allPackages.filter((p) => p.courseTypeId === activeTypeId),
      })
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ loading: false })
    }
  },

  switchType(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    if (id === this.data.activeTypeId) return
    this.setData({
      activeTypeId: id,
      courseTypes: this.data.courseTypes.map((item) => ({ ...item, active: item._id === id })),
      packages: this.data.allPackages.filter((p) => p.courseTypeId === id),
    })
  },

  onBuyTap(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    if (!id) return
    wx.navigateTo({ url: `/pages/packages/buy?packageId=${id}` })
  },

  onCoachesTap() {
    wx.navigateTo({ url: '/pages/coaches/index' })
  },

  onClassesTap() {
    wx.navigateTo({ url: '/pages/classes/index' })
  },
})
