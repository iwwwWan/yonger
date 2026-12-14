import { callApi, toastError } from '../../utils/cloud'
import { toCnDate } from '../../utils/format'
import { getStatusBarHeight } from '../../utils/ui'
import type { ClassItem } from '../../types/models'

interface ClassVM extends ClassItem {
  schedulesText: string
  dateText: string
  statusLabel: string
  statusClass: string
}

const WEEKDAY_NAMES = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

function weekdayText(weekday: number): string {
  return WEEKDAY_NAMES[weekday - 1] || ''
}

Page({
  data: {
    statusHeight: 20,
    loading: true,
    list: [] as ClassVM[],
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
      const data = await callApi<{ list: ClassItem[] }>('customer.classes')
      this.setData({
        list: (data.list || []).map((item) => ({
          ...item,
          courseTypeName: item.courseTypeName || '未分类',
          schedulesText: (item.schedules || [])
            .map((s) => `${weekdayText(s.weekday)} ${s.start}-${s.end}`)
            .join(' / '),
          dateText: `${toCnDate(item.startDate)} 至 ${toCnDate(item.endDate)}`,
          statusLabel: '招生中',
          statusClass: 'tag-ok',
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

  goEnroll(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    wx.navigateTo({ url: `/pages/booking/long?classId=${id}` })
  },
})
