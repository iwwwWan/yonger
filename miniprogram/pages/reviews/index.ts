import { callApi, toastError } from '../../utils/cloud'
import { toCnDate } from '../../utils/format'
import { getStatusBarHeight } from '../../utils/ui'
import type { Review } from '../../types/models'

interface ReviewVM extends Review {
  dateText: string
  tagsText: string
  stars: number[]
}

Page({
  data: {
    statusHeight: 20,
    loading: true,
    list: [] as ReviewVM[],
  },

  onLoad() {
    this.setData({ statusHeight: getStatusBarHeight() })
  },

  onShow() {
    this.load()
  },

  async load() {
    try {
      const data = await callApi<{ list: Review[] }>('customer.myReviews')
      this.setData({
        list: (data.list || []).map((item) => ({
          ...item,
          dateText: item.date ? `${toCnDate(item.date)} ${item.start || ''}` : toCnDate(String(item.createdAt || '').slice(0, 10)),
          tagsText: (item.tags || []).join(' · '),
          stars: [1, 2, 3, 4, 5],
        })),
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
    wx.navigateTo({ url: `/pages/bookings/detail?id=${id}` })
  },
})
