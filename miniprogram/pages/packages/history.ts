import { callApi, toastError } from '../../utils/cloud'
import { daysUntil, formatPrice, toCnDate } from '../../utils/format'
import { getStatusBarHeight } from '../../utils/ui'
import type { StudentPackage } from '../../types/models'

interface PackageVM extends StudentPackage {
  priceText: string
  expireText: string
  purchasedText: string
  statusText: string
  statusClass: string
}

Page({
  data: {
    statusHeight: 20,
    loading: true,
    list: [] as PackageVM[],
    totalSpent: 0,
  },

  onLoad() {
    this.setData({ statusHeight: getStatusBarHeight() })
  },

  onShow() {
    this.load()
  },

  async load() {
    try {
      const data = await callApi<{ list: StudentPackage[] }>('customer.packageHistory')
      const list: PackageVM[] = (data.list || []).map((item) => {
        const days = daysUntil(item.expireDate)
        let statusText = '使用中'
        let statusClass = 'tag-ok'
        if (item.status === 'expired' || days < 0) {
          statusText = '已过期'
          statusClass = 'tag-gray'
        } else if (item.remainLessons <= 0) {
          statusText = '已用完'
          statusClass = 'tag-gray'
        }
        return {
          ...item,
          priceText: formatPrice(Number(item.price) || 0),
          expireText: toCnDate(item.expireDate),
          purchasedText: item.purchasedAt ? toCnDate(String(item.purchasedAt).slice(0, 10)) : '—',
          statusText,
          statusClass,
        }
      })
      this.setData({
        list,
        totalSpent: list.reduce((sum, item) => sum + (Number(item.price) || 0), 0) / 100,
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
})
