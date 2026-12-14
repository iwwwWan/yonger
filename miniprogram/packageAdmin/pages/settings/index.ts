import { callApi, toastError } from '../../../utils/cloud'
import { getStatusBarHeight } from '../../../utils/ui'

interface Rules {
  cancelHours: number
  lowLessonThreshold: number
  expireWarnDays: number
}

Page({
  data: {
    statusHeight: 20,
    loading: true,
    saving: false,
    form: {
      cancelHours: '24',
      lowLessonThreshold: '3',
      expireWarnDays: '30',
    },
    loaded: false,
  },

  onLoad() {
    this.setData({ statusHeight: getStatusBarHeight() })
    this.load()
  },

  async load() {
    try {
      const data = await callApi<{ rules: Rules | null }>('admin.settings')
      if (data.rules) {
        this.setData({
          form: {
            cancelHours: String(data.rules.cancelHours != null ? data.rules.cancelHours : 24),
            lowLessonThreshold: String(data.rules.lowLessonThreshold != null ? data.rules.lowLessonThreshold : 3),
            expireWarnDays: String(data.rules.expireWarnDays != null ? data.rules.expireWarnDays : 30),
          },
          loaded: true,
        })
      }
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ loading: false })
    }
  },

  onBack() {
    wx.navigateBack()
  },

  onFieldInput(e: WechatMiniprogram.Input) {
    const field = e.currentTarget.dataset.field as string
    this.setData({ [`form.${field}`]: e.detail.value })
  },

  async onSave() {
    if (this.data.saving) return
    this.setData({ saving: true })
    try {
      await callApi('admin.saveSettings', {
        cancelHours: Number(this.data.form.cancelHours) || 0,
        lowLessonThreshold: Number(this.data.form.lowLessonThreshold) || 0,
        expireWarnDays: Number(this.data.form.expireWarnDays) || 0,
      })
      wx.showToast({ title: '已保存', icon: 'success' })
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ saving: false })
    }
  },
})
