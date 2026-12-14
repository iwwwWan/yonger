import { callApi, toastError } from '../../../utils/cloud'
import { getStatusBarHeight } from '../../../utils/ui'
import type { Review } from '../../../types/models'

const TAG_OPTIONS = [
  '动作标准',
  '换气进步',
  '体能提升',
  '专注力好',
  '打腿有力',
  '节奏感好',
  '需加强换气',
  '需加强打腿',
]

interface TagOption {
  label: string
  on: boolean
}

function buildTags(selected: string[]): TagOption[] {
  return TAG_OPTIONS.map((label) => ({ label, on: selected.includes(label) }))
}

Page({
  data: {
    statusHeight: 20,
    loading: true,
    saving: false,
    bookingId: '',
    studentName: '',
    studentInitial: '',
    dateText: '',
    rating: 5,
    content: '',
    tags: [] as TagOption[],
    stars: [1, 2, 3, 4, 5],
  },

  onLoad(options: Record<string, string>) {
    this.setData({
      statusHeight: getStatusBarHeight(),
      bookingId: options.bookingId || '',
      studentName: decodeURIComponent(options.studentName || ''),
      studentInitial: decodeURIComponent(options.studentName || '').slice(0, 1),
      dateText: decodeURIComponent(options.dateText || ''),
      tags: buildTags([]),
    })
    this.load()
  },

  async load() {
    try {
      const data = await callApi<{ review: Review | null }>('coach.reviewDetail', {
        bookingId: this.data.bookingId,
      })
      if (data.review) {
        this.setData({
          rating: data.review.rating || 5,
          content: data.review.content || '',
          tags: buildTags(data.review.tags || []),
        })
      }
    } catch (err) {
      console.error(err)
    } finally {
      this.setData({ loading: false })
    }
  },

  onBack() {
    wx.navigateBack()
  },

  onStarTap(e: WechatMiniprogram.TouchEvent) {
    this.setData({ rating: Number(e.currentTarget.dataset.value) })
  },

  onTagTap(e: WechatMiniprogram.TouchEvent) {
    const label = e.currentTarget.dataset.label as string
    this.setData({
      tags: this.data.tags.map((tag) => (tag.label === label ? { ...tag, on: !tag.on } : tag)),
    })
  },

  onContentInput(e: WechatMiniprogram.Input) {
    this.setData({ content: e.detail.value })
  },

  async onSave() {
    if (this.data.saving) return
    const content = this.data.content.trim()
    if (!content) {
      wx.showToast({ title: '请填写课评内容', icon: 'none' })
      return
    }
    this.setData({ saving: true })
    try {
      await callApi('coach.saveReview', {
        bookingId: this.data.bookingId,
        content,
        rating: this.data.rating,
        tags: this.data.tags.filter((t) => t.on).map((t) => t.label),
      })
      wx.showToast({ title: '课评已保存', icon: 'success' })
      setTimeout(() => wx.navigateBack(), 500)
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ saving: false })
    }
  },
})
