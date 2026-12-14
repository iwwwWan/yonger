import { callApi, toastError } from '../../../utils/cloud'
import { toCnDate, toDateStr, weekdayCn } from '../../../utils/format'
import { BOOKING_STATUS_CLASS, BOOKING_STATUS_LABEL, COURSE_TYPE_LABEL } from '../../../utils/constants'
import { getStatusBarHeight } from '../../../utils/ui'
import type { Booking, Coach } from '../../../types/models'

interface BookingVM extends Booking {
  initial: string
  dateText: string
  weekday: string
  typeLabel: string
  statusLabel: string
  statusClass: string
  canOperate: boolean
}

const STATUS_TABS = [
  { key: '', label: '全部' },
  { key: 'pending', label: '待确认' },
  { key: 'confirmed', label: '已确认' },
  { key: 'completed', label: '已完成' },
  { key: 'cancelled', label: '已取消' },
]

const ALL_COACH = '全部教练'

Page({
  data: {
    statusHeight: 20,
    loading: true,
    date: '',
    status: '',
    statusTabs: STATUS_TABS,
    coaches: [] as Coach[],
    coachNames: [ALL_COACH] as string[],
    coachIndex: 0,
    coachId: '',
    list: [] as BookingVM[],
    total: 0,
    actingId: '',
  },

  onLoad() {
    this.setData({
      statusHeight: getStatusBarHeight(),
      date: toDateStr(new Date()),
    })
    this.loadCoaches()
    this.load()
  },

  async loadCoaches() {
    try {
      const data = await callApi<{ list: Coach[] }>('admin.coaches')
      const coaches = data.list || []
      this.setData({
        coaches,
        coachNames: [ALL_COACH, ...coaches.map((c) => c.name)],
      })
    } catch (err) {
      console.error(err)
    }
  },

  async load() {
    try {
      const data = await callApi<{ list: Booking[] }>('admin.bookings', {
        date: this.data.date,
        status: this.data.status || undefined,
        coachId: this.data.coachId || undefined,
      })
      this.setData({
        list: (data.list || []).map((item) => ({
          ...item,
          initial: item.studentName ? item.studentName.slice(0, 1) : '?',
          dateText: toCnDate(item.date),
          weekday: weekdayCn(item.date),
          typeLabel: COURSE_TYPE_LABEL[item.type],
          statusLabel: BOOKING_STATUS_LABEL[item.status],
          statusClass: BOOKING_STATUS_CLASS[item.status],
          canOperate: ['pending', 'confirmed'].includes(item.status),
        })),
        total: (data.list || []).length,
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

  onDateChange(e: WechatMiniprogram.PickerChange) {
    this.setData({ date: e.detail.value as string, loading: true })
    this.load()
  },

  onStatusTap(e: WechatMiniprogram.TouchEvent) {
    const status = e.currentTarget.dataset.status as string
    if (status === this.data.status) return
    this.setData({ status, loading: true })
    this.load()
  },

  onCoachChange(e: WechatMiniprogram.PickerChange) {
    const index = Number(e.detail.value)
    const coach = this.data.coaches[index - 1]
    this.setData({
      coachIndex: index,
      coachId: coach ? coach._id : '',
      loading: true,
    })
    this.load()
  },

  async onComplete(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    if (!id || this.data.actingId) return
    const confirmed = await new Promise<boolean>((resolve) => {
      wx.showModal({
        title: '确认核销',
        content: '将为该课程核销 1 节课时，操作后不可撤销。',
        confirmText: '确认核销',
        confirmColor: '#0EA5E9',
        success: (res) => resolve(res.confirm),
        fail: () => resolve(false),
      })
    })
    if (!confirmed) return
    this.setData({ actingId: id })
    try {
      const res = await callApi<{ remainLessons: number }>('admin.completeBooking', { id })
      wx.showToast({ title: `已核销，剩 ${res.remainLessons} 节`, icon: 'none' })
      this.load()
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ actingId: '' })
    }
  },

  async onCancel(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    if (!id || this.data.actingId) return
    const confirmed = await new Promise<boolean>((resolve) => {
      wx.showModal({
        title: '取消预约',
        content: '取消后释放时段，且不扣课时。确定取消吗？',
        confirmText: '确定取消',
        confirmColor: '#EF4444',
        success: (res) => resolve(res.confirm),
        fail: () => resolve(false),
      })
    })
    if (!confirmed) return
    this.setData({ actingId: id })
    try {
      await callApi('admin.cancelBooking', { id })
      wx.showToast({ title: '已取消', icon: 'success' })
      this.load()
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ actingId: '' })
    }
  },
})
