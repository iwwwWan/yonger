import { ensureLogin } from '../../../utils/auth'
import { callApi, toastError } from '../../../utils/cloud'
import { toCnDate, toDateStr, weekdayCn } from '../../../utils/format'
import { BOOKING_STATUS_CLASS, BOOKING_STATUS_LABEL, COURSE_TYPE_LABEL } from '../../../utils/constants'
import { getStatusBarHeight } from '../../../utils/ui'
import type { Booking, Slot } from '../../../types/models'

interface BookingVM extends Booking {
  initial: string
  dateText: string
  weekday: string
  typeLabel: string
  statusLabel: string
  statusClass: string
  checked: boolean
  canConfirm: boolean
  canCancel: boolean
}

interface StudentOption {
  _id: string
  name: string
}

interface BookingDay {
  date: string
  dateText: string
  weekday: string
  list: BookingVM[]
}

interface SlotVM extends Slot {
  dateText: string
  weekday: string
  statusLabel: string
  statusClass: string
}

interface SlotDay {
  date: string
  dateText: string
  weekday: string
  list: SlotVM[]
}

const STATUS_TABS = [
  { key: '', label: '全部' },
  { key: 'pending', label: '待确认' },
  { key: 'confirmed', label: '已确认' },
  { key: 'completed', label: '已完成' },
  { key: 'review', label: '待写课评' },
]

const TYPE_TABS = [
  { key: '', label: '全部' },
  { key: 'private', label: '私教' },
  { key: 'long', label: '长训' },
]

const ALL_STUDENT = '全部学员'

function groupSlotByDate(list: SlotVM[]): SlotDay[] {
  const days: SlotDay[] = []
  const map: Record<string, number> = {}
  list.forEach((item) => {
    if (map[item.date] === undefined) {
      map[item.date] = days.length
      days.push({
        date: item.date,
        dateText: toCnDate(item.date),
        weekday: weekdayCn(item.date),
        list: [],
      })
    }
    days[map[item.date]].list.push(item)
  })
  return days
}

function groupByDate(list: BookingVM[]): BookingDay[] {
  const days: BookingDay[] = []
  const map: Record<string, number> = {}
  list.forEach((item) => {
    if (map[item.date] === undefined) {
      map[item.date] = days.length
      days.push({
        date: item.date,
        dateText: toCnDate(item.date),
        weekday: weekdayCn(item.date),
        list: [],
      })
    }
    days[map[item.date]].list.push(item)
  })
  return days
}

Page({
  data: {
    statusHeight: 20,
    loading: true,
    needProfile: false,
    date: '',
    scope: 'day',
    status: '',
    statusTabs: STATUS_TABS,
    type: '',
    typeTabs: TYPE_TABS,
    students: [] as StudentOption[],
    studentNames: [ALL_STUDENT] as string[],
    studentIndex: 0,
    studentId: '',
    days: [] as BookingDay[],
    slotDays: [] as SlotDay[],
    slotCount: 0,
    total: 0,
    selectMode: false,
    selectedIds: [] as string[],
    selectedCount: 0,
    selectableCount: 0,
    allSelected: false,
    confirming: false,
    actingId: '',
  },

  onLoad(options: Record<string, string>) {
    this.setData({
      statusHeight: getStatusBarHeight(),
      date: toDateStr(new Date()),
      status: options.status || '',
    })
  },

  onShow() {
    this.load()
  },

  async onPullDownRefresh() {
    await this.load()
    wx.stopPullDownRefresh()
  },

  async load() {
    const user = await ensureLogin()
    if (!user) {
      this.setData({ loading: false })
      return
    }
    try {
      const data = await callApi<{
        needProfile: boolean
        list: Booking[]
        students: StudentOption[]
        slots: Slot[]
        from: string
        to: string
      }>('coach.bookings', {
        date: this.data.date,
        scope: this.data.scope,
        status: this.data.status && this.data.status !== 'review' ? this.data.status : undefined,
        needsReview: this.data.status === 'review' ? true : undefined,
        type: this.data.type || undefined,
        studentId: this.data.studentId || undefined,
      })
      const students = data.students || []
      let studentIndex = 0
      let studentId = ''
      if (this.data.studentId) {
        const index = students.findIndex((item) => item._id === this.data.studentId)
        if (index >= 0) {
          studentIndex = index + 1
          studentId = this.data.studentId
        }
      }
      if (this.data.studentId && !studentId && !data.needProfile) {
        this.setData({ studentId: '', studentIndex: 0 })
        await this.load()
        return
      }
      const list: BookingVM[] = (data.list || []).map((item) => {
        const canConfirm = item.status === 'pending'
        return {
          ...item,
          initial: item.studentName ? item.studentName.slice(0, 1) : '?',
          dateText: toCnDate(item.date),
          weekday: weekdayCn(item.date),
          typeLabel: COURSE_TYPE_LABEL[item.type],
          statusLabel: BOOKING_STATUS_LABEL[item.status],
          statusClass: BOOKING_STATUS_CLASS[item.status],
          checked: false,
          canConfirm,
          canCancel: ['pending', 'confirmed'].includes(item.status),
        }
      })
      const slotList: SlotVM[] = (data.slots || []).map((item) => {
        const closed = item.status === 'closed'
        const full = Number(item.booked) >= Number(item.capacity)
        const partial = Number(item.booked) > 0
        return {
          ...item,
          dateText: toCnDate(item.date),
          weekday: weekdayCn(item.date),
          statusLabel: closed ? '已关闭' : full ? '已约满' : partial ? '部分可约' : '可约',
          statusClass: closed ? 'slot-closed' : full ? 'slot-full' : partial ? 'slot-part' : 'slot-open',
        }
      })
      this.setData({
        needProfile: Boolean(data.needProfile),
        students,
        studentNames: [ALL_STUDENT, ...students.map((item) => item.name)],
        studentIndex,
        studentId,
        days: groupByDate(list),
        slotDays: groupSlotByDate(slotList),
        slotCount: slotList.length,
        total: list.length,
        selectedIds: [],
        selectedCount: 0,
        selectableCount: list.filter((item) => item.canConfirm).length,
        allSelected: false,
      })
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ loading: false })
    }
  },

  applySelection(ids: string[]) {
    const selected = new Set(ids)
    let selectableCount = 0
    const days = this.data.days.map((day) => ({
      ...day,
      list: day.list.map((booking) => {
        if (booking.canConfirm) selectableCount += 1
        return { ...booking, checked: selected.has(booking._id) }
      }),
    }))
    this.setData({
      days,
      selectedIds: ids,
      selectedCount: ids.length,
      selectableCount,
      allSelected: selectableCount > 0 && ids.length >= selectableCount,
    })
  },

  resetFiltersAndSelection() {
    this.setData({
      studentId: '',
      studentIndex: 0,
      selectedIds: [],
      selectedCount: 0,
      allSelected: false,
    })
  },

  shiftDay(e: WechatMiniprogram.TouchEvent) {
    const delta = Number(e.currentTarget.dataset.delta)
    const base = new Date(`${this.data.date}T00:00:00`)
    base.setDate(base.getDate() + delta)
    this.resetFiltersAndSelection()
    this.setData({ date: toDateStr(base), loading: true })
    this.load()
  },

  goToday() {
    this.resetFiltersAndSelection()
    this.setData({ date: toDateStr(new Date()), loading: true })
    this.load()
  },

  onDateChange(e: WechatMiniprogram.PickerChange) {
    this.resetFiltersAndSelection()
    this.setData({ date: e.detail.value as string, loading: true })
    this.load()
  },

  switchScope(e: WechatMiniprogram.TouchEvent) {
    const scope = e.currentTarget.dataset.scope as string
    if (scope === this.data.scope) return
    this.resetFiltersAndSelection()
    this.setData({ scope, loading: true })
    this.load()
  },

  onStatusTap(e: WechatMiniprogram.TouchEvent) {
    const status = e.currentTarget.dataset.status as string
    if (status === this.data.status) return
    this.resetFiltersAndSelection()
    this.setData({
      status,
      selectMode: status === 'pending' ? this.data.selectMode : false,
      loading: true,
    })
    this.load()
  },

  onTypeTap(e: WechatMiniprogram.TouchEvent) {
    const type = e.currentTarget.dataset.type as string
    if (type === this.data.type) return
    this.resetFiltersAndSelection()
    this.setData({ type, loading: true })
    this.load()
  },

  onStudentChange(e: WechatMiniprogram.PickerChange) {
    const index = Number(e.detail.value)
    const student = this.data.students[index - 1]
    this.applySelection([])
    this.setData({
      studentIndex: index,
      studentId: student ? student._id : '',
      loading: true,
    })
    this.load()
  },

  toggleSelectMode() {
    if (this.data.selectMode) {
      this.applySelection([])
      this.setData({ selectMode: false })
      return
    }
    this.resetFiltersAndSelection()
    this.setData({ selectMode: true, status: 'pending', loading: true })
    this.load()
  },

  toggleSelectAll() {
    if (this.data.allSelected) {
      this.applySelection([])
      return
    }
    const ids: string[] = []
    this.data.days.forEach((day) => {
      day.list.forEach((booking) => {
        if (booking.canConfirm) ids.push(booking._id)
      })
    })
    this.applySelection(ids)
  },

  onCardTap(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    if (!id) return
    if (!this.data.selectMode) {
      wx.navigateTo({ url: `/packageCoach/pages/booking-detail/index?id=${id}` })
      return
    }
    const target =
      this.data.days.reduce<BookingVM | null>(
        (found, day) => found || day.list.find((booking) => booking._id === id) || null,
        null,
      )
    if (!target || !target.canConfirm) {
      wx.showToast({ title: '仅待确认课程可批量确认', icon: 'none' })
      return
    }
    const exists = this.data.selectedIds.includes(id)
    const ids = exists
      ? this.data.selectedIds.filter((item) => item !== id)
      : [...this.data.selectedIds, id]
    this.applySelection(ids)
  },

  async onBatchConfirm() {
    const ids = this.data.selectedIds
    if (!ids.length || this.data.confirming) return
    const confirmed = await new Promise<boolean>((resolve) => {
      wx.showModal({
        title: '批量确认课程',
        content: `将把选中的 ${ids.length} 节课标记为已确认，学员会看到确认结果。`,
        confirmText: '批量确认',
        confirmColor: '#0EA5E9',
        success: (res) => resolve(res.confirm),
        fail: () => resolve(false),
      })
    })
    if (!confirmed) return
    this.setData({ confirming: true })
    try {
      const res = await callApi<{ count: number }>('coach.batchConfirmBookings', { ids })
      wx.showToast({ title: `已确认 ${res.count} 节`, icon: 'success' })
      this.applySelection([])
      this.setData({ selectMode: false })
      await this.load()
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ confirming: false })
    }
  },

  async onCancelBooking(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    if (!id || this.data.actingId) return
    const confirmed = await new Promise<boolean>((resolve) => {
      wx.showModal({
        title: '取消预约',
        content: '取消后会释放该时段，且不扣课时。确定取消吗？',
        confirmText: '确定取消',
        confirmColor: '#EF4444',
        success: (res) => resolve(res.confirm),
        fail: () => resolve(false),
      })
    })
    if (!confirmed) return
    this.setData({ actingId: id })
    try {
      await callApi('coach.cancelBooking', { id })
      wx.showToast({ title: '已取消', icon: 'success' })
      await this.load()
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ actingId: '' })
    }
  },

  goRedeem() {
    wx.reLaunch({ url: '/packageCoach/pages/mine/index' })
  },
})
