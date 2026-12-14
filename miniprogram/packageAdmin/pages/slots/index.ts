import { callApi, toastError } from '../../../utils/cloud'
import { toCnDate, toDateStr, weekdayCn } from '../../../utils/format'
import { getStatusBarHeight } from '../../../utils/ui'
import type { Coach, Slot } from '../../../types/models'

interface SlotVM extends Slot {
  dateText: string
  weekday: string
  statusLabel: string
  statusClass: string
}

const WEEKDAY_NAMES = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const ALL_COACH = '全部教练'

interface WeekdayChip {
  name: string
  value: number
  on: boolean
}

interface TimeRange {
  id: number
  start: string
  end: string
}

let rangeSeq = 0

function newTimeRange(start = '18:00', end = '19:00'): TimeRange {
  rangeSeq += 1
  return { id: rangeSeq, start, end }
}

function addHour(time: string): string {
  const [hour, minute] = time.split(':').map(Number)
  const total = ((Number(hour) || 0) * 60 + (Number(minute) || 0) + 60) % (24 * 60)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

interface EditForm {
  id: string
  coachId: string
  coachName: string
  date: string
  start: string
  end: string
  capacity: string
  status: 'open' | 'closed'
  booked: number
}

function buildWeekdayChips(selected: number[]): WeekdayChip[] {
  return WEEKDAY_NAMES.map((name, index) => ({
    name,
    value: index + 1,
    on: selected.includes(index + 1),
  }))
}

function emptyEditForm(): EditForm {
  return {
    id: '',
    coachId: '',
    coachName: '',
    date: '',
    start: '18:00',
    end: '19:00',
    capacity: '1',
    status: 'open',
    booked: 0,
  }
}

Page({
  data: {
    statusHeight: 20,
    loading: true,
    list: [] as SlotVM[],
    coaches: [] as Coach[],
    coachNames: [ALL_COACH] as string[],
    coachIndex: 0,
    filterCoachId: '',
    filterDate: '',
    showSheet: false,
    saving: false,
    weekdayNames: WEEKDAY_NAMES,
    weekdayChips: buildWeekdayChips([1, 3, 5]),
    form: {
      coachId: '',
      coachName: '',
      startDate: '',
      endDate: '',
      weekdays: [1, 3, 5] as number[],
      timeRanges: [newTimeRange()] as TimeRange[],
      capacity: '1',
    },
    coachPickerIndex: -1,
    formCoachNames: [] as string[],
    showEdit: false,
    editSaving: false,
    editCoachIndex: -1,
    editForm: emptyEditForm(),
  },

  onLoad() {
    const today = toDateStr(new Date())
    const later = toDateStr(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000))
    this.setData({
      statusHeight: getStatusBarHeight(),
      filterDate: today,
      'form.startDate': today,
      'form.endDate': later,
    })
    this.loadCoaches()
    this.load()
  },

  async onPullDownRefresh() {
    await this.load()
    wx.stopPullDownRefresh()
  },

  async loadCoaches() {
    try {
      const data = await callApi<{ list: Coach[] }>('admin.coaches')
      const coaches = data.list || []
      this.setData({
        coaches,
        coachNames: [ALL_COACH, ...coaches.map((c) => c.name)],
        formCoachNames: coaches.map((c) => c.name),
      })
    } catch (err) {
      console.error(err)
    }
  },

  async load() {
    try {
      const data = await callApi<{ list: Slot[] }>('admin.slots', {
        date: this.data.filterDate,
        coachId: this.data.filterCoachId || undefined,
      })
      this.setData({
        list: (data.list || []).map((item) => {
          const closed = item.status === 'closed'
          return {
            ...item,
            dateText: toCnDate(item.date),
            weekday: weekdayCn(item.date),
            statusLabel: closed ? '已关闭' : item.booked > 0 ? `已约 ${item.booked}` : '可预约',
            statusClass: closed ? 'tag-gray' : item.booked > 0 ? 'tag-warn' : 'tag-ok',
          }
        }),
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

  onFilterDateChange(e: WechatMiniprogram.PickerChange) {
    this.setData({ filterDate: e.detail.value as string, loading: true })
    this.load()
  },

  onFilterCoachChange(e: WechatMiniprogram.PickerChange) {
    const index = Number(e.detail.value)
    const coach = this.data.coaches[index - 1]
    this.setData({
      coachIndex: index,
      filterCoachId: coach ? coach._id : '',
      loading: true,
    })
    this.load()
  },

  openCreate() {
    if (!this.data.coaches.length) {
      wx.showToast({ title: '请先添加教练', icon: 'none' })
      return
    }
    this.setData({ showSheet: true })
  },

  closeSheet() {
    this.setData({ showSheet: false })
  },

  onCoachChange(e: WechatMiniprogram.PickerChange) {
    const index = Number(e.detail.value)
    const coach = this.data.coaches[index]
    if (!coach) return
    this.setData({ coachPickerIndex: index, 'form.coachId': coach._id, 'form.coachName': coach.name })
  },

  onFieldInput(e: WechatMiniprogram.Input) {
    const field = e.currentTarget.dataset.field as string
    this.setData({ [`form.${field}`]: e.detail.value })
  },

  onStartDateChange(e: WechatMiniprogram.PickerChange) {
    this.setData({ 'form.startDate': e.detail.value as string })
  },

  onEndDateChange(e: WechatMiniprogram.PickerChange) {
    this.setData({ 'form.endDate': e.detail.value as string })
  },

  onTimeRangeChange(e: WechatMiniprogram.PickerChange) {
    const index = Number(e.currentTarget.dataset.index)
    const field = e.currentTarget.dataset.field as 'start' | 'end'
    this.setData({ [`form.timeRanges[${index}].${field}`]: e.detail.value })
  },

  onAddTimeRange() {
    const ranges = this.data.form.timeRanges
    const last = ranges[ranges.length - 1]
    const start = last && last.end ? last.end : '18:00'
    this.setData({ 'form.timeRanges': ranges.concat(newTimeRange(start, addHour(start))) })
  },

  onRemoveTimeRange(e: WechatMiniprogram.TouchEvent) {
    const index = Number(e.currentTarget.dataset.index)
    const ranges = this.data.form.timeRanges
    if (ranges.length <= 1) return
    this.setData({ 'form.timeRanges': ranges.filter((_item, i) => i !== index) })
  },

  onWeekdayTap(e: WechatMiniprogram.TouchEvent) {
    const weekday = Number(e.currentTarget.dataset.weekday)
    const chips = this.data.weekdayChips.map((chip) =>
      chip.value === weekday ? { ...chip, on: !chip.on } : chip,
    )
    const weekdays = chips.filter((chip) => chip.on).map((chip) => chip.value)
    this.setData({ weekdayChips: chips, 'form.weekdays': weekdays })
  },

  async onCreate() {
    if (this.data.saving) return
    const form = this.data.form
    if (!form.coachId) {
      wx.showToast({ title: '请选择教练', icon: 'none' })
      return
    }
    if (!form.weekdays.length) {
      wx.showToast({ title: '请选择星期', icon: 'none' })
      return
    }
    const ranges = form.timeRanges
    if (!ranges.length) {
      wx.showToast({ title: '请至少添加一个时间段', icon: 'none' })
      return
    }
    for (const range of ranges) {
      if (!range.start || !range.end) {
        wx.showToast({ title: '请填写完整的时间段', icon: 'none' })
        return
      }
      if (range.start >= range.end) {
        wx.showToast({ title: '结束时间需晚于开始时间', icon: 'none' })
        return
      }
    }
    const sortedRanges = ranges.slice().sort((a, b) => a.start.localeCompare(b.start))
    for (let i = 1; i < sortedRanges.length; i += 1) {
      if (sortedRanges[i - 1].end > sortedRanges[i].start) {
        wx.showToast({ title: '时间段之间不能重叠', icon: 'none' })
        return
      }
    }

    this.setData({ saving: true })
    try {
      const res = await callApi<{ created: number; skipped: number }>('admin.createSlots', {
        coachId: form.coachId,
        startDate: form.startDate,
        endDate: form.endDate,
        weekdays: form.weekdays,
        timeRanges: ranges.map((item) => ({ start: item.start, end: item.end })),
        capacity: Number(form.capacity) || 1,
      })
      wx.showToast({
        title: `生成 ${res.created} 个时段${res.skipped ? `，跳过 ${res.skipped}` : ''}`,
        icon: 'none',
      })
      this.setData({ showSheet: false })
      this.load()
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ saving: false })
    }
  },

  openEdit(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    const item = this.data.list.find((slot) => slot._id === id)
    if (!item) return
    const editCoachIndex = this.data.coaches.findIndex((c) => c._id === item.coachId)
    this.setData({
      showEdit: true,
      editCoachIndex,
      editForm: {
        id: item._id,
        coachId: item.coachId,
        coachName: item.coachName,
        date: item.date,
        start: item.start,
        end: item.end,
        capacity: String(item.capacity),
        status: item.status === 'closed' ? 'closed' : 'open',
        booked: Number(item.booked) || 0,
      },
    })
  },

  closeEdit() {
    this.setData({ showEdit: false })
  },

  onEditCoachChange(e: WechatMiniprogram.PickerChange) {
    const index = Number(e.detail.value)
    const coach = this.data.coaches[index]
    if (!coach) return
    this.setData({
      editCoachIndex: index,
      'editForm.coachId': coach._id,
      'editForm.coachName': coach.name,
    })
  },

  onEditDateChange(e: WechatMiniprogram.PickerChange) {
    this.setData({ 'editForm.date': e.detail.value as string })
  },

  onEditTimeChange(e: WechatMiniprogram.PickerChange) {
    const field = e.currentTarget.dataset.field as 'start' | 'end'
    this.setData({ [`editForm.${field}`]: e.detail.value })
  },

  onEditCapacityInput(e: WechatMiniprogram.Input) {
    this.setData({ 'editForm.capacity': e.detail.value })
  },

  onEditStatusTap(e: WechatMiniprogram.TouchEvent) {
    this.setData({ 'editForm.status': e.currentTarget.dataset.status as 'open' | 'closed' })
  },

  async onSaveEdit() {
    if (this.data.editSaving) return
    const form = this.data.editForm
    if (!form.coachId) {
      wx.showToast({ title: '请选择教练', icon: 'none' })
      return
    }
    if (!form.date) {
      wx.showToast({ title: '请选择日期', icon: 'none' })
      return
    }
    if (form.start >= form.end) {
      wx.showToast({ title: '结束时间需晚于开始时间', icon: 'none' })
      return
    }
    const capacity = Number(form.capacity) || 1
    if (capacity < form.booked) {
      wx.showToast({ title: '容量不能小于已预约人数', icon: 'none' })
      return
    }

    const original = this.data.list.find((slot) => slot._id === form.id)
    const changed =
      !!original &&
      (original.coachId !== form.coachId ||
        original.date !== form.date ||
        original.start !== form.start ||
        original.end !== form.end)
    if (changed && form.booked > 0) {
      const confirmed = await new Promise<boolean>((resolve) => {
        wx.showModal({
          title: '修改已有预约的时段',
          content: `该时段已有 ${form.booked} 个预约，修改时间后请自行通知学员。确定继续吗？`,
          success: (res) => resolve(res.confirm),
          fail: () => resolve(false),
        })
      })
      if (!confirmed) return
    }

    this.setData({ editSaving: true })
    try {
      await callApi('admin.saveSlot', {
        id: form.id,
        coachId: form.coachId,
        date: form.date,
        start: form.start,
        end: form.end,
        capacity,
        status: form.status,
      })
      wx.showToast({ title: '已保存', icon: 'success' })
      this.setData({ showEdit: false })
      this.load()
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ editSaving: false })
    }
  },

  async onDelete(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    const confirmed = await new Promise<boolean>((resolve) => {
      wx.showModal({
        title: '删除时段',
        content: '确定删除这个可约时段吗？',
        confirmColor: '#EF4444',
        success: (res) => resolve(res.confirm),
        fail: () => resolve(false),
      })
    })
    if (!confirmed) return
    try {
      await callApi('admin.deleteSlot', { id })
      wx.showToast({ title: '已删除', icon: 'success' })
      this.load()
    } catch (err) {
      toastError(err)
    }
  },
})
