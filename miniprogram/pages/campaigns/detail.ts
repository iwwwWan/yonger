import { callApi, toastError } from '../../utils/cloud'
import { toCnDate } from '../../utils/format'
import { getStatusBarHeight } from '../../utils/ui'

interface Campaign {
  _id: string
  title: string
  cover?: string
  summary: string
  content?: string
  startAt: string
  endAt: string
}

Page({
  data: {
    statusHeight: 20,
    loading: true,
    id: '',
    campaign: null as Campaign | null,
    dateText: '',
  },

  onLoad(options: Record<string, string>) {
    this.setData({ statusHeight: getStatusBarHeight(), id: options.id || '' })
    this.load()
  },

  async load() {
    try {
      const data = await callApi<{ campaign: Campaign }>('customer.campaignDetail', {
        id: this.data.id,
      })
      this.setData({
        campaign: data.campaign,
        dateText: `${toCnDate(data.campaign.startAt)} - ${toCnDate(data.campaign.endAt)}`,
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
