import { callApi, toastError } from '../../utils/cloud'
import { getStatusBarHeight } from '../../utils/ui'
import type { Coach } from '../../types/models'

interface CoachVM extends Coach {
  initial: string
  tagsText: string
}

Page({
  data: {
    statusHeight: 20,
    loading: true,
    list: [] as CoachVM[],
  },

  onLoad() {
    this.setData({ statusHeight: getStatusBarHeight() })
    this.load()
  },

  async onPullDownRefresh() {
    await this.load()
    wx.stopPullDownRefresh()
  },

  async load() {
    try {
      const data = await callApi<{ list: Coach[] }>('customer.coaches')
      this.setData({
        list: (data.list || []).map((item) => ({
          ...item,
          initial: item.name ? item.name.slice(0, 1) : '?',
          tagsText: (item.tags || []).join(' · '),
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

  goDetail(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    wx.navigateTo({ url: `/pages/coaches/detail?id=${id}` })
  },
})
