import { callApi, toastError } from '../../../utils/cloud'
import { toDateStr, toCnDate } from '../../../utils/format'
import { getStatusBarHeight } from '../../../utils/ui'
import type { ClassItem, ClassSchedule, Coach, CourseTypeItem } from '../../../types/models'

interface ClassVM extends ClassItem {
  schedulesText: string
  timeText: string
  statusLabel: string
  statusClass: string
}

interface ClassForm {
  id: string
  name: string
  courseTypeId: string
  courseTypeName: string
  coachId: string
  coachName: string
  capacity: string
  startDate: string
  endDate: string
  note: string
  status: 'active' | 'inactive'
  schedules: ClassSchedule[]
}

const WEEKDAY_NAMES = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

function addDays(date: Date, days: number): string {
  const next = new Date(date.getTime() + days * 24 * 60 * 60 * 1000)
  return toDateStr(next)
}

function emptyForm(): ClassForm {
  const today = new Date()
  return {
    id: '',
    name: '',
    courseTypeId: '',
    courseTypeName: '',
    coachId: '',
    coachName: '',
    capacity: '10',
    startDate: toDateStr(today),
    endDate: addDays(today, 90),
    note: '',
    status: 'active',
    schedules: [{ weekday: 1, start: '18:00', end: '19:00' }],
  }
}

function weekdayText(weekday: number): string {
  return WEEKDAY_NAMES[weekday - 1] || ''
}

Page({
  data: {
    statusHeight: 20,
    loading: true,
    list: [] as ClassVM[],
    courseTypes: [] as CourseTypeItem[],
    courseTypeNames: [] as string[],
    coaches: [] as Coach[],
    coachNames: [] as string[],
    weekdayNames: WEEKDAY_NAMES,
    showSheet: false,
    saving: false,
    form: emptyForm(),
    typeIndex: -1,
    coachIndex: -1,
  },

  onLoad() {
    this.setData({ statusHeight: getStatusBarHeight() })
    this.load()
    this.loadOptions()
  },

  async onPullDownRefresh() {
    await this.load()
    wx.stopPullDownRefresh()
  },

  async load() {
    try {
      const data = await callApi<{ list: ClassItem[] }>('admin.classes')
      this.setData({
        list: (data.list || []).map((item) => ({
          ...item,
          courseTypeName: item.courseTypeName || '未分类',
          schedulesText: (item.schedules || [])
            .map((s) => `${weekdayText(s.weekday)} ${s.start}-${s.end}`)
            .join(' / '),
          timeText: `${toCnDate(item.startDate)} 至 ${toCnDate(item.endDate)}`,
          statusLabel: item.status === 'active' ? '招生中' : '已停用',
          statusClass: item.status === 'active' ? 'tag-ok' : 'tag-gray',
        })),
      })
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ loading: false })
    }
  },

  async loadOptions() {
    try {
      const [typeRes, coachRes] = await Promise.all([
        callApi<{ list: CourseTypeItem[] }>('admin.courseTypes'),
        callApi<{ list: Coach[] }>('admin.coaches'),
      ])
      const allTypes = typeRes.list || []
      // 长训班级只挂长训类课程；历史数据缺少 type 时回退到全部类型
      const longTypes = allTypes.filter((item) => item.type === 'long')
      const courseTypes = longTypes.length ? longTypes : allTypes
      this.setData({
        courseTypes,
        courseTypeNames: courseTypes.map((item) => item.name),
        coaches: coachRes.list || [],
        coachNames: (coachRes.list || []).map((item) => item.name),
      })
    } catch (err) {
      console.error(err)
    }
  },

  onBack() {
    wx.navigateBack()
  },

  openCreate() {
    if (!this.data.courseTypes.length) {
      wx.showToast({ title: '课程类型加载中，请稍后再试', icon: 'none' })
      this.loadOptions()
      return
    }
    const form = emptyForm()
    const firstType = this.data.courseTypes[0]
    if (firstType) {
      form.courseTypeId = firstType._id
      form.courseTypeName = firstType.name
    }
    this.setData({
      showSheet: true,
      form,
      typeIndex: firstType ? 0 : -1,
      coachIndex: -1,
    })
  },

  openEdit(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    const item = this.data.list.find((c) => c._id === id)
    if (!item) return
    const typeIndex = this.data.courseTypes.findIndex((t) => t._id === item.courseTypeId)
    const coachIndex = this.data.coaches.findIndex((c) => c._id === item.coachId)
    this.setData({
      showSheet: true,
      typeIndex,
      coachIndex,
      form: {
        id: item._id,
        name: item.name,
        courseTypeId: item.courseTypeId,
        courseTypeName: item.courseTypeName,
        coachId: item.coachId,
        coachName: item.coachName,
        capacity: String(item.capacity),
        startDate: item.startDate,
        endDate: item.endDate,
        note: item.note || '',
        status: item.status === 'inactive' ? 'inactive' : 'active',
        schedules: (item.schedules || []).map((s) => ({ ...s })),
      },
    })
  },

  closeSheet() {
    this.setData({ showSheet: false })
  },

  onFieldInput(e: WechatMiniprogram.Input) {
    const field = e.currentTarget.dataset.field as string
    this.setData({ [`form.${field}`]: e.detail.value })
  },

  onTypeChange(e: WechatMiniprogram.PickerChange) {
    const index = Number(e.detail.value)
    const type = this.data.courseTypes[index]
    if (!type) return
    this.setData({
      typeIndex: index,
      'form.courseTypeId': type._id,
      'form.courseTypeName': type.name,
    })
  },

  onCoachChange(e: WechatMiniprogram.PickerChange) {
    const index = Number(e.detail.value)
    const coach = this.data.coaches[index]
    if (!coach) return
    this.setData({
      coachIndex: index,
      'form.coachId': coach._id,
      'form.coachName': coach.name,
    })
  },

  onStartDateChange(e: WechatMiniprogram.PickerChange) {
    this.setData({ 'form.startDate': e.detail.value as string })
  },

  onEndDateChange(e: WechatMiniprogram.PickerChange) {
    this.setData({ 'form.endDate': e.detail.value as string })
  },

  onStatusTap(e: WechatMiniprogram.TouchEvent) {
    this.setData({ 'form.status': e.currentTarget.dataset.status as 'active' | 'inactive' })
  },

  onWeekdayChange(e: WechatMiniprogram.PickerChange) {
    const index = Number(e.currentTarget.dataset.index)
    const weekday = Number(e.detail.value) + 1
    this.setData({ [`form.schedules[${index}].weekday`]: weekday })
  },

  onTimeChange(e: WechatMiniprogram.PickerChange) {
    const index = Number(e.currentTarget.dataset.index)
    const field = e.currentTarget.dataset.field as 'start' | 'end'
    this.setData({ [`form.schedules[${index}].${field}`]: e.detail.value })
  },

  addSchedule() {
    this.setData({
      'form.schedules': [...this.data.form.schedules, { weekday: 1, start: '18:00', end: '19:00' }],
    })
  },

  removeSchedule(e: WechatMiniprogram.TouchEvent) {
    const index = Number(e.currentTarget.dataset.index)
    const schedules = this.data.form.schedules.filter((_, i) => i !== index)
    this.setData({ 'form.schedules': schedules })
  },

  async onSave() {
    if (this.data.saving) return
    const form = this.data.form
    if (!form.name.trim()) {
      wx.showToast({ title: '请填写班级名称', icon: 'none' })
      return
    }
    if (!form.courseTypeId || !form.coachId) {
      wx.showToast({ title: '请选择课程和教练', icon: 'none' })
      return
    }
    if (!form.schedules.length) {
      wx.showToast({ title: '请添加上课时段', icon: 'none' })
      return
    }
    for (const s of form.schedules) {
      if (s.start >= s.end) {
        wx.showToast({ title: '结束时间需晚于开始时间', icon: 'none' })
        return
      }
    }

    this.setData({ saving: true })
    try {
      await callApi('admin.saveClass', {
        id: form.id || undefined,
        name: form.name.trim(),
        courseTypeId: form.courseTypeId,
        coachId: form.coachId,
        capacity: Number(form.capacity) || 10,
        startDate: form.startDate,
        endDate: form.endDate,
        note: form.note.trim(),
        status: form.status,
        schedules: form.schedules,
      })
      wx.showToast({ title: '已保存', icon: 'success' })
      this.setData({ showSheet: false })
      this.load()
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ saving: false })
    }
  },
})
