import { ROLE_LABEL } from '../../../config/index'
import { callApi, toastError } from '../../../utils/cloud'
import { getStatusBarHeight } from '../../../utils/ui'
import type { Coach, CoachApplication, CoachBlacklist } from '../../../types/models'

type TabKey = 'coaches' | 'applications' | 'blacklist'

interface CoachVM extends Coach {
  initial: string
  tagsText: string
}

interface ApplicationVM extends CoachApplication {
  initial: string
  tagsText: string
  statusText: string
  statusClass: string
}

interface BlacklistVM extends CoachBlacklist {
  statusClass: string
  limitText: string
}

interface UserVM {
  _id: string
  nickName: string
  phone?: string
  role: 'customer' | 'coach' | 'admin'
  initial: string
  displayName: string
  roleText: string
}

interface CoachForm {
  id: string
  userId: string
  name: string
  phone: string
  years: string
  tagsText: string
  intro: string
  sort: string
  status: 'active' | 'inactive'
}

function emptyForm(): CoachForm {
  return {
    id: '',
    userId: '',
    name: '',
    phone: '',
    years: '',
    tagsText: '',
    intro: '',
    sort: '100',
    status: 'active',
  }
}

const APPLICATION_STATUS: Record<string, { text: string; cls: string }> = {
  pending: { text: '待审批', cls: 'tag-warn' },
  approved: { text: '已通过', cls: 'tag-ok' },
  rejected: { text: '已拒绝', cls: 'tag-danger' },
}

function showInput(title: string, placeholder: string): Promise<string | null> {
  return new Promise((resolve) => {
    ;(wx.showModal as any)({
      title,
      editable: true,
      placeholderText: placeholder,
      success: (res: any) => {
        if (res.confirm) resolve(String(res.content || '').trim())
        else resolve(null)
      },
      fail: () => resolve(null),
    })
  })
}

function chooseDays(): Promise<number | null> {
  return new Promise((resolve) => {
    wx.showActionSheet({
      itemList: ['7 天', '30 天', '90 天', '永久', '自定义天数'],
      success: async (res) => {
        const presets = [7, 30, 90, 0]
        if (res.tapIndex < presets.length) {
          resolve(presets[res.tapIndex])
          return
        }
        const text = await showInput('自定义拉黑天数', '请输入 1-3650 天')
        const days = Number(text)
        resolve(Number.isFinite(days) && days > 0 ? Math.min(3650, days) : null)
      },
      fail: () => resolve(null),
    })
  })
}

Page({
  data: {
    statusHeight: 20,
    loading: true,
    tab: 'coaches' as TabKey,
    keyword: '',
    list: [] as CoachVM[],
    applications: [] as ApplicationVM[],
    blacklist: [] as BlacklistVM[],
    pendingCount: 0,
    showSheet: false,
    saving: false,
    form: emptyForm(),
    showUserSheet: false,
    userLoading: false,
    userKeyword: '',
    userList: [] as UserVM[],
  },

  onLoad(options: Record<string, string | undefined>) {
    const tab = options.tab === 'applications' || options.tab === 'blacklist' ? options.tab : 'coaches'
    this.setData({ statusHeight: getStatusBarHeight(), tab })
    this.load()
  },

  async onPullDownRefresh() {
    await this.load()
    wx.stopPullDownRefresh()
  },

  async load() {
    this.setData({ loading: true })
    try {
      const tab = this.data.tab
      if (tab === 'coaches') {
        const [data, appData] = await Promise.all([
          callApi<{ list: Coach[] }>('admin.coaches', { keyword: this.data.keyword }),
          callApi<{ pendingCount: number }>('admin.coachApplications', { status: 'pending' }),
        ])
        this.setData({
          list: (data.list || []).map((item) => ({
            ...item,
            tags: item.tags || [],
            initial: item.name ? item.name.slice(0, 1) : '?',
            tagsText: (item.tags || []).join('、'),
          })),
          pendingCount: appData.pendingCount || 0,
        })
      } else if (tab === 'applications') {
        const data = await callApi<{ list: CoachApplication[]; pendingCount: number }>(
          'admin.coachApplications',
        )
        const applications = (data.list || [])
          .map((item) => {
            const status = APPLICATION_STATUS[item.status] || { text: item.status, cls: 'tag-gray' }
            return {
              ...item,
              initial: item.name ? item.name.slice(0, 1) : '?',
              tagsText: (item.tags || []).join('、'),
              statusText: status.text,
              statusClass: status.cls,
            } as ApplicationVM
          })
          .sort((a, b) => {
            if (a.status !== b.status) return a.status === 'pending' ? -1 : 1
            return String(b.createdText || '').localeCompare(String(a.createdText || ''))
          })
        this.setData({ applications, pendingCount: data.pendingCount || 0 })
      } else {
        const [data, appData] = await Promise.all([
          callApi<{ list: CoachBlacklist[] }>('admin.coachBlacklist'),
          callApi<{ pendingCount: number }>('admin.coachApplications', { status: 'pending' }),
        ])
        const blacklist = (data.list || []).map((item) => {
          let limitText = item.untilText || '永久'
          if (item.statusText === '生效中' && item.untilText !== '永久' && item.daysLeft >= 0) {
            limitText = `${item.untilText}（剩余 ${item.daysLeft} 天）`
          }
          return {
            ...item,
            statusClass:
              item.status === 'active' && item.statusText === '生效中' ? 'tag-danger' : 'tag-gray',
            limitText,
          } as BlacklistVM
        })
        this.setData({ blacklist, pendingCount: appData.pendingCount || 0 })
      }
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ loading: false })
    }
  },

  onTab(e: WechatMiniprogram.TouchEvent) {
    const tab = e.currentTarget.dataset.tab as TabKey
    if (!tab || tab === this.data.tab) return
    this.setData({ tab })
    this.load()
  },

  onBack() {
    wx.navigateBack()
  },

  onKeywordInput(e: WechatMiniprogram.Input) {
    this.setData({ keyword: e.detail.value })
  },

  onSearch() {
    this.load()
  },

  openCreate() {
    this.setData({ showSheet: true, form: emptyForm() })
  },

  openEdit(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    const coach = this.data.list.find((item) => item._id === id)
    if (!coach) return
    this.setData({
      showSheet: true,
      form: {
        id: coach._id,
        userId: coach.userId || '',
        name: coach.name,
        phone: coach.phone || '',
        years: String(coach.years || ''),
        tagsText: (coach.tags || []).join('、'),
        intro: coach.intro || '',
        sort: String(coach.sort || 100),
        status: coach.status === 'inactive' ? 'inactive' : 'active',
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

  onStatusTap(e: WechatMiniprogram.TouchEvent) {
    this.setData({ 'form.status': e.currentTarget.dataset.status as 'active' | 'inactive' })
  },

  async onSave() {
    if (this.data.saving) return
    const form = this.data.form
    if (!form.name.trim()) {
      wx.showToast({ title: '请填写教练姓名', icon: 'none' })
      return
    }
    const tags = form.tagsText
      .split(/[,，、\s]+/)
      .map((tag) => tag.trim())
      .filter(Boolean)
      .slice(0, 6)

    this.setData({ saving: true })
    try {
      await callApi('admin.saveCoach', {
        id: form.id || undefined,
        name: form.name.trim(),
        phone: form.phone.trim(),
        years: Number(form.years) || 0,
        tags,
        intro: form.intro.trim(),
        sort: Number(form.sort) || 100,
        status: form.status,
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

  async startBlacklist(userId: string, name: string) {
    if (!userId) {
      wx.showToast({ title: '该教练未绑定微信账号，无法拉黑', icon: 'none' })
      return
    }
    const days = await chooseDays()
    if (days === null) return
    const reason = await showInput('加入教练黑名单', `拉黑 ${name || '该用户'} 的原因`)
    if (reason === null) return
    wx.showLoading({ title: '处理中…', mask: true })
    try {
      const res = await callApi<{ untilText: string; demoted: boolean }>('admin.blacklistCoachUser', {
        userId,
        days,
        reason,
      })
      wx.hideLoading()
      wx.showToast({ title: `已拉黑至 ${res.untilText}`, icon: 'none' })
      this.setData({ showSheet: false, showUserSheet: false })
      this.load()
    } catch (err) {
      wx.hideLoading()
      toastError(err)
    }
  },

  onBlacklistCoach() {
    const form = this.data.form
    this.startBlacklist(form.userId, form.name)
  },

  async onApprove(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    if (!id) return
    const confirmed = await new Promise<boolean>((resolve) => {
      wx.showModal({
        title: '通过教练申请',
        content: '通过后该用户将获得教练权限，并出现在教练列表中。',
        confirmText: '通过',
        confirmColor: '#0EA5E9',
        success: (res) => resolve(res.confirm),
        fail: () => resolve(false),
      })
    })
    if (!confirmed) return
    wx.showLoading({ title: '审批中…', mask: true })
    try {
      await callApi('admin.reviewCoachApplication', { id, approve: true })
      wx.hideLoading()
      wx.showToast({ title: '已通过', icon: 'success' })
      this.load()
    } catch (err) {
      wx.hideLoading()
      toastError(err)
    }
  },

  async onReject(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    if (!id) return
    const reason = await showInput('拒绝申请', '请填写拒绝原因')
    if (reason === null) return
    if (!reason) {
      wx.showToast({ title: '请填写拒绝原因', icon: 'none' })
      return
    }
    wx.showLoading({ title: '处理中…', mask: true })
    try {
      await callApi('admin.reviewCoachApplication', { id, approve: false, reason })
      wx.hideLoading()
      wx.showToast({ title: '已拒绝', icon: 'success' })
      this.load()
    } catch (err) {
      wx.hideLoading()
      toastError(err)
    }
  },

  openUserSheet() {
    this.setData({ showUserSheet: true, userKeyword: '', userList: [] })
    this.loadUsers()
  },

  closeUserSheet() {
    this.setData({ showUserSheet: false })
  },

  onUserKeywordInput(e: WechatMiniprogram.Input) {
    this.setData({ userKeyword: e.detail.value })
  },

  onUserSearch() {
    this.loadUsers()
  },

  async loadUsers() {
    this.setData({ userLoading: true })
    try {
      const data = await callApi<{ list: UserVM[] }>('admin.users', {
        keyword: this.data.userKeyword.trim(),
        nonAdmin: true,
      })
      this.setData({
        userList: (data.list || [])
          .filter((item) => item.role !== 'admin')
          .map((item) => {
            const displayName = item.nickName || '微信用户'
            return Object.assign({}, item, {
              displayName,
              initial: displayName.slice(0, 1),
              roleText: ROLE_LABEL[item.role] || item.role,
            })
          }),
      })
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ userLoading: false })
    }
  },

  onPickUser(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    const user = this.data.userList.find((item) => item._id === id)
    if (!user) return
    this.setData({ showUserSheet: false })
    this.startBlacklist(user._id, user.displayName)
  },

  async onRemoveBlacklist(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    if (!id) return
    const confirmed = await new Promise<boolean>((resolve) => {
      wx.showModal({
        title: '解除拉黑',
        content: '解除后该用户可以重新提交教练申请。',
        confirmText: '解除',
        confirmColor: '#0EA5E9',
        success: (res) => resolve(res.confirm),
        fail: () => resolve(false),
      })
    })
    if (!confirmed) return
    wx.showLoading({ title: '处理中…', mask: true })
    try {
      await callApi('admin.removeCoachBlacklist', { id })
      wx.hideLoading()
      wx.showToast({ title: '已解除', icon: 'success' })
      this.load()
    } catch (err) {
      wx.hideLoading()
      toastError(err)
    }
  },
})
