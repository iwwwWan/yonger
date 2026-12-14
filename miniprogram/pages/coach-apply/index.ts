import { refreshLogin, routeByRole } from '../../utils/auth'
import { callApi, toastError } from '../../utils/cloud'
import { getStatusBarHeight } from '../../utils/ui'
import type { CoachApplication, CoachBlacklist, Role, UserProfile } from '../../types/models'

interface ApplyProfile {
  _id: string
  name: string
  phone: string
  avatar: string
  tags: string[]
  intro: string
  years: number
  status: string
}

interface ApplyResult {
  role: Role
  isCoach: boolean
  profile: ApplyProfile | null
  application: CoachApplication | null
  blacklist: CoachBlacklist | null
}

interface ApplyForm {
  name: string
  phone: string
  years: string
  tagsText: string
  intro: string
}

function emptyForm(): ApplyForm {
  return { name: '', phone: '', years: '', tagsText: '', intro: '' }
}

Page({
  data: {
    statusHeight: 20,
    loading: true,
    needLogin: false,
    user: null as UserProfile | null,
    isCoach: false,
    profile: null as ApplyProfile | null,
    profileTagsText: '',
    application: null as CoachApplication | null,
    blacklist: null as CoachBlacklist | null,
    showForm: false,
    form: emptyForm(),
    submitting: false,
  },

  onLoad() {
    this.setData({ statusHeight: getStatusBarHeight() })
  },

  onShow() {
    this.load()
  },

  async onPullDownRefresh() {
    await this.load()
    wx.stopPullDownRefresh()
  },

  async load() {
    this.setData({ loading: true })
    const user = await refreshLogin()
    if (!user) {
      this.setData({ needLogin: true, loading: false, showForm: false })
      return
    }
    this.setData({ user, needLogin: false })
    await this.fetch()
  },

  async fetch() {
    const user = this.data.user
    if (!user) return
    try {
      const data = await callApi<ApplyResult>('customer.coachApplication')
      const application = data.application || null
      const profile = data.profile || null
      const blacklist = data.blacklist || null
      const isCoach = Boolean(data.isCoach)
      const source = (application || profile || {}) as Partial<ApplyProfile>
      this.setData({
        isCoach,
        profile,
        profileTagsText: profile ? (profile.tags || []).join('、') : '',
        application,
        blacklist,
        showForm: !blacklist && data.role !== 'admin' && !(isCoach && profile),
        form: {
          name: source.name || user.nickName || '',
          phone: source.phone || user.phone || '',
          years: source.years ? String(source.years) : '',
          tagsText: (source.tags || []).join('、'),
          intro: source.intro || '',
        },
      })
    } catch (err) {
      toastError(err)
      if (this.data.user && this.data.user.role === 'customer') {
        this.setData({ showForm: true })
      }
    } finally {
      this.setData({ loading: false })
    }
  },

  onFieldInput(e: WechatMiniprogram.Input) {
    const field = e.currentTarget.dataset.field as string
    this.setData({ [`form.${field}`]: e.detail.value })
  },

  async onSubmit() {
    if (this.data.submitting || this.data.blacklist) return
    const form = this.data.form
    const name = form.name.trim()
    if (!name) {
      wx.showToast({ title: '请填写教练姓名', icon: 'none' })
      return
    }
    const tags = form.tagsText
      .split(/[,，、\s]+/)
      .map((tag) => tag.trim())
      .filter(Boolean)
      .slice(0, 6)

    this.setData({ submitting: true })
    try {
      await callApi('customer.submitCoachApplication', {
        name,
        phone: form.phone.trim(),
        years: Number(form.years) || 0,
        tags,
        intro: form.intro.trim(),
      })
      wx.showToast({ title: '已提交，等待审批', icon: 'success' })
      await this.fetch()
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ submitting: false })
    }
  },

  goLogin() {
    wx.reLaunch({ url: '/pages/login/index' })
  },

  goCoach() {
    routeByRole('coach')
  },

  goAdmin() {
    routeByRole('admin')
  },

  onBack() {
    wx.navigateBack({
      fail: () => {
        wx.switchTab({ url: '/pages/mine/index' })
      },
    })
  },
})
