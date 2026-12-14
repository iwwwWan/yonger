import { callApi, toastError } from '../../utils/cloud'
import { toCnDate } from '../../utils/format'
import { getStatusBarHeight } from '../../utils/ui'
import type { ClassItem, Student } from '../../types/models'

interface StudentVM extends Student {
  initial: string
  longRemain: number
}

const WEEKDAY_NAMES = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

function weekdayText(weekday: number): string {
  return WEEKDAY_NAMES[weekday - 1] || ''
}

Page({
  data: {
    statusHeight: 20,
    loading: true,
    submitting: false,
    classId: '',
    item: null as ClassItem | null,
    schedulesText: '',
    dateText: '',
    students: [] as StudentVM[],
    selectedStudentId: '',
    canSubmit: false,
  },

  onLoad(options: Record<string, string>) {
    this.setData({ statusHeight: getStatusBarHeight(), classId: options.classId || '' })
    this.load()
  },

  async load() {
    try {
      const [classRes, studentRes] = await Promise.all([
        callApi<{ list: ClassItem[] }>('customer.classes'),
        callApi<{ list: (Student & { longRemain: number })[] }>('customer.studentOptions'),
      ])
      const item = (classRes.list || []).find((c) => c._id === this.data.classId) || null
      const students: StudentVM[] = (studentRes.list || []).map((s) => ({
        ...s,
        initial: s.name ? s.name.slice(0, 1) : '?',
        longRemain: Number(s.longRemain) || 0,
      }))
      const firstUsable = students.find((s) => s.longRemain > 0) || students[0]
      this.setData({
        item,
        schedulesText: item
          ? (item.schedules || [])
              .map((s) => `${weekdayText(s.weekday)} ${s.start}-${s.end}`)
              .join(' / ')
          : '',
        dateText: item ? `${toCnDate(item.startDate)} 至 ${toCnDate(item.endDate)}` : '',
        students,
        selectedStudentId: firstUsable ? firstUsable._id : '',
      })
      this.refreshState()
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ loading: false })
    }
  },

  refreshState() {
    const student = this.data.students.find((s) => s._id === this.data.selectedStudentId)
    this.setData({ canSubmit: Boolean(student && student.longRemain > 0 && this.data.item) })
  },

  onStudentTap(e: WechatMiniprogram.TouchEvent) {
    this.setData({ selectedStudentId: e.currentTarget.dataset.id as string })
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
    const student = this.data.students.find((s) => s._id === this.data.selectedStudentId)
    if (!student) {
      wx.showToast({ title: '请先添加学员', icon: 'none' })
      return
    }
    if (student.longRemain <= 0) {
      wx.showToast({ title: '该学员没有可用长训课时', icon: 'none' })
      return
    }

    this.setData({ submitting: true })
    let success = false
    try {
      const res = await callApi<{ id: string; bookingCount: number }>('customer.enrollClass', {
        classId: this.data.classId,
        studentId: student._id,
      })
      success = true
      wx.showModal({
        title: '报名成功',
        content: `已为 ${student.name} 报名，并生成 ${res.bookingCount} 节近期课次。可在「课表」查看。`,
        showCancel: false,
        confirmText: '去看课表',
        confirmColor: '#0EA5E9',
        success: () => {
          wx.switchTab({ url: '/pages/schedule/index' })
        },
      })
    } catch (err) {
      toastError(err)
    } finally {
      if (!success) this.setData({ submitting: false })
    }
  },
})
