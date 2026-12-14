import { callApi, toastError } from '../../utils/cloud'
import { toCnDate, weekdayCn } from '../../utils/format'
import { getStatusBarHeight } from '../../utils/ui'
import type { Coach, Slot } from '../../types/models'

interface SlotVM extends Slot {
  timeText: string
}

interface SlotDay {
  date: string
  dateText: string
  weekday: string
  slots: SlotVM[]
}

function groupByDate(list: Slot[]): SlotDay[] {
  const days: SlotDay[] = []
  const indexMap: Record<string, number> = {}
  list.forEach((slot) => {
    if (indexMap[slot.date] === undefined) {
      indexMap[slot.date] = days.length
      days.push({
        date: slot.date,
        dateText: toCnDate(slot.date),
        weekday: weekdayCn(slot.date),
        slots: [],
      })
    }
    days[indexMap[slot.date]].slots.push({
      ...slot,
      timeText: `${slot.start}-${slot.end}`,
    })
  })
  return days
}

Page({
  data: {
    statusHeight: 20,
    loading: true,
    id: '',
    coach: null as Coach | null,
    initial: '',
    tagsText: '',
    days: [] as SlotDay[],
    fromDate: '',
    toDate: '',
  },

  onLoad(options: Record<string, string>) {
    const id = options.id || ''
    this.setData({ statusHeight: getStatusBarHeight(), id })
    this.load()
    this.loadSlots()
  },

  async load() {
    try {
      const data = await callApi<{ coach: Coach }>('customer.coachDetail', { id: this.data.id })
      this.setData({
        coach: data.coach,
        initial: data.coach.name ? data.coach.name.slice(0, 1) : '?',
        tagsText: (data.coach.tags || []).join(' · '),
      })
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ loading: false })
    }
  },

  async loadSlots() {
    try {
      const data = await callApi<{ list: Slot[]; from: string; to: string }>('customer.slots', {
        coachId: this.data.id,
        days: 14,
      })
      this.setData({
        days: groupByDate(data.list || []),
        fromDate: data.from,
        toDate: data.to,
      })
    } catch (err) {
      console.error(err)
    }
  },

  onBack() {
    wx.navigateBack()
  },

  onSlotTap(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    wx.navigateTo({
      url: `/pages/booking/private?coachId=${this.data.id}&slotId=${id}`,
    })
  },
})
