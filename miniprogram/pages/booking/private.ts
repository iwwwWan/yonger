import { callApi, toastError } from '../../utils/cloud'
import { toCnDate, weekdayCn } from '../../utils/format'
import { getStatusBarHeight } from '../../utils/ui'
import type { Coach, Slot, Student } from '../../types/models'

interface StudentVM extends Student {
  initial: string
  privateRemain: number
}

interface SlotVM extends Slot {
  timeText: string
  on: boolean
}

interface SlotDay {
  date: string
  dateText: string
  weekday: string
  slots: SlotVM[]
}

function groupByDate(list: Slot[], preselectedIds: string[]): SlotDay[] {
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
      on: preselectedIds.includes(slot._id),
    })
  })
  return days
}

Page({
  data: {
    statusHeight: 20,
    loading: true,
    submitting: false,
    coachId: '',
    preselectedSlotId: '',
    coach: null as Coach | null,
    coachInitial: '',
    students: [] as StudentVM[],
    selectedStudentId: '',
    days: [] as SlotDay[],
    selectedSlotIds: [] as string[],
    selectedCount: 0,
    selectedText: '',
    submitHint: '',
    remainLessons: 0,
    canSubmit: false,
  },

  onLoad(options: Record<string, string>) {
    this.setData({
      statusHeight: getStatusBarHeight(),
      coachId: options.coachId || '',
      preselectedSlotId: options.slotId || '',
    })
    this.load()
  },

  async load() {
    try {
      const [coachRes, studentRes, slotRes] = await Promise.all([
        callApi<{ coach: Coach }>('customer.coachDetail', { id: this.data.coachId }),
        callApi<{ list: (Student & { privateRemain: number })[] }>('customer.studentOptions'),
        callApi<{ list: Slot[] }>('customer.slots', { coachId: this.data.coachId, days: 14 }),
      ])
      const students: StudentVM[] = (studentRes.list || []).map((item) => ({
        ...item,
        initial: item.name ? item.name.slice(0, 1) : '?',
        privateRemain: Number(item.privateRemain) || 0,
      }))
      const firstUsable = students.find((s) => s.privateRemain > 0) || students[0]
      const selectedStudentId = firstUsable ? firstUsable._id : ''
      const days = groupByDate(
        slotRes.list || [],
        this.data.preselectedSlotId ? [this.data.preselectedSlotId] : [],
      )
      this.setData({
        coach: coachRes.coach,
        coachInitial: coachRes.coach.name ? coachRes.coach.name.slice(0, 1) : '?',
        students,
        selectedStudentId,
        days,
      })
      this.refreshState()
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ loading: false })
    }
  },

  getSelectedSlots(): SlotVM[] {
    return this.data.days.reduce<SlotVM[]>((acc, day) => acc.concat(day.slots.filter((s) => s.on)), [])
  },

  refreshState() {
    const student = this.data.students.find((s) => s._id === this.data.selectedStudentId)
    const remainLessons = student ? student.privateRemain : 0
    const selected = this.getSelectedSlots()
    const overLimit = selected.length > remainLessons
    let selectedText = '请选择时段'
    if (selected.length === 1) {
      selectedText = `${toCnDate(selected[0].date)} ${selected[0].start}-${selected[0].end}`
    } else if (selected.length > 1) {
      selectedText = `已选 ${selected.length} 个时段`
    }
    let submitHint = '请先选择学员'
    if (student) {
      if (remainLessons <= 0) submitHint = '该学员没有可用私教课时'
      else if (selected.length > remainLessons) submitHint = `已超出剩余 ${remainLessons} 节课时`
      else submitHint = `剩余私教 ${remainLessons} 节 · 可多选 14 天内时段`
    }
    this.setData({
      selectedSlotIds: selected.map((s) => s._id),
      selectedCount: selected.length,
      selectedText,
      submitHint,
      remainLessons,
      canSubmit: Boolean(student && remainLessons > 0 && selected.length > 0 && !overLimit),
    })
  },

  onStudentTap(e: WechatMiniprogram.TouchEvent) {
    this.setData({ selectedStudentId: e.currentTarget.dataset.id as string })
    this.refreshState()
  },

  onSlotTap(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    if (!id || this.data.loading) return
    const student = this.data.students.find((s) => s._id === this.data.selectedStudentId)
    const selected = this.getSelectedSlots()
    const current = selected.find((s) => s._id === id)
    if (!current && student && selected.length >= student.privateRemain) {
      wx.showToast({ title: `最多选择 ${student.privateRemain} 个时段`, icon: 'none' })
      return
    }
    const days = this.data.days.map((day) => ({
      ...day,
      slots: day.slots.map((slot) => (slot._id === id ? { ...slot, on: !slot.on } : slot)),
    }))
    this.setData({ days })
    this.refreshState()
  },

  onClearSlots() {
    const days = this.data.days.map((day) => ({
      ...day,
      slots: day.slots.map((slot) => ({ ...slot, on: false })),
    }))
    this.setData({ days })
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
    if (!this.data.selectedSlotIds.length) {
      wx.showToast({ title: '请选择上课时段', icon: 'none' })
      return
    }
    const student = this.data.students.find((s) => s._id === this.data.selectedStudentId)
    if (!student || student.privateRemain <= 0) {
      wx.showToast({ title: '该学员没有可用私教课时', icon: 'none' })
      return
    }
    if (this.data.selectedSlotIds.length > student.privateRemain) {
      wx.showToast({ title: `该学员只剩 ${student.privateRemain} 节课时`, icon: 'none' })
      return
    }

    this.setData({ submitting: true })
    let success = false
    try {
      const slotIds = this.data.selectedSlotIds
      const res = await callApi<{ ids: string[]; count: number }>('customer.createPrivateBookings', {
        slotIds,
        studentId: this.data.selectedStudentId,
      })
      success = true
      wx.showToast({ title: `已提交 ${res.count || slotIds.length} 个预约`, icon: 'success' })
      setTimeout(() => {
        if (slotIds.length === 1 && res.ids && res.ids[0]) {
          wx.redirectTo({ url: `/pages/bookings/detail?id=${res.ids[0]}` })
          return
        }
        wx.switchTab({ url: '/pages/schedule/index' })
      }, 600)
    } catch (err) {
      toastError(err)
      this.load()
    } finally {
      if (!success) this.setData({ submitting: false })
    }
  },
})
