import { callApi, toastError } from '../../../utils/cloud'
import { getStatusBarHeight } from '../../../utils/ui'
import type { Student } from '../../../types/models'

interface StudentVM extends Student {
  initial: string
  genderText: string
  remainLessons: number
  packageCount: number
}

interface StudentForm {
  id: string
  name: string
  gender: 'male' | 'female' | 'unknown'
  birthday: string
  level: string
  guardianPhone: string
  note: string
}

function emptyForm(): StudentForm {
  return {
    id: '',
    name: '',
    gender: 'unknown',
    birthday: '',
    level: '',
    guardianPhone: '',
    note: '',
  }
}

Page({
  data: {
    statusHeight: 20,
    loading: true,
    keyword: '',
    list: [] as StudentVM[],
    showSheet: false,
    saving: false,
    form: emptyForm(),
  },

  onLoad() {
    this.setData({ statusHeight: getStatusBarHeight() })
    this.load()
  },

  onShow() {
    // 从详情页返回时刷新余课
    if (!this.data.loading) this.load()
  },

  async onPullDownRefresh() {
    await this.load()
    wx.stopPullDownRefresh()
  },

  async load() {
    try {
      const data = await callApi<{ list: Student[] }>('admin.students', {
        keyword: this.data.keyword,
      })
      this.setData({
        list: (data.list || []).map((item) => ({
          ...item,
          initial: item.name ? item.name.slice(0, 1) : '?',
          genderText: item.gender === 'male' ? '男' : item.gender === 'female' ? '女' : '未填',
          remainLessons: Number((item as any).remainLessons) || 0,
          packageCount: Number((item as any).packageCount) || 0,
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

  onKeywordInput(e: WechatMiniprogram.Input) {
    this.setData({ keyword: e.detail.value })
  },

  onSearch() {
    this.setData({ loading: true })
    this.load()
  },

  openCreate() {
    this.setData({ showSheet: true, form: emptyForm() })
  },

  closeSheet() {
    this.setData({ showSheet: false })
  },

  onFieldInput(e: WechatMiniprogram.Input) {
    const field = e.currentTarget.dataset.field as string
    this.setData({ [`form.${field}`]: e.detail.value })
  },

  onGenderTap(e: WechatMiniprogram.TouchEvent) {
    this.setData({ 'form.gender': e.currentTarget.dataset.gender as StudentForm['gender'] })
  },

  onBirthdayChange(e: WechatMiniprogram.PickerChange) {
    this.setData({ 'form.birthday': e.detail.value as string })
  },

  async onSave() {
    if (this.data.saving) return
    const form = this.data.form
    if (!form.name.trim()) {
      wx.showToast({ title: '请填写学员姓名', icon: 'none' })
      return
    }
    this.setData({ saving: true })
    try {
      await callApi('admin.saveStudent', {
        id: form.id || undefined,
        name: form.name.trim(),
        gender: form.gender,
        birthday: form.birthday,
        level: form.level.trim(),
        guardianPhone: form.guardianPhone.trim(),
        note: form.note.trim(),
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

  goDetail(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    wx.navigateTo({ url: `/packageAdmin/pages/students/detail?id=${id}` })
  },
})
