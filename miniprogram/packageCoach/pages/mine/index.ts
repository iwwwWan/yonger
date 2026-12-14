import { ensureLogin, setPreviewAsCustomer } from '../../../utils/auth'
import { callApi, toastError } from '../../../utils/cloud'
import { getStatusBarHeight } from '../../../utils/ui'
import type { UserProfile, WorkbenchData } from '../../../types/models'

Page({
  data: {
    statusHeight: 20,
    loading: true,
    user: null as UserProfile | null,
    coachName: '',
    coachInitial: '',
    coachTags: [] as string[],
    todayCount: 0,
    pendingCount: 0,
    reviewCount: 0,
    students: 0,
    needProfile: false,
  },

  onLoad() {
    this.setData({ statusHeight: getStatusBarHeight() })
  },

  onShow() {
    this.load()
  },

  async load() {
    const user = await ensureLogin()
    if (!user) {
      this.setData({ loading: false })
      return
    }
    this.setData({ user })
    try {
      const data = await callApi<WorkbenchData>('coach.workbench')
      this.setData({
        coachName: data.coach ? data.coach.name : user.nickName || '教练',
        coachInitial: (data.coach ? data.coach.name : user.nickName || '教').slice(0, 1),
        coachTags: data.coach ? data.coach.tags || [] : [],
        todayCount: data.todayCount || 0,
        pendingCount: data.pendingCount || 0,
        reviewCount: data.reviewCount || 0,
        students: data.students || 0,
        needProfile: Boolean(data.needProfile),
      })
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ loading: false })
    }
  },

  goApply() {
    wx.navigateTo({ url: '/pages/coach-apply/index' })
  },

  goCustomer() {
    setPreviewAsCustomer(true)
    wx.switchTab({ url: '/pages/home/index' })
  },

  onContact() {
    wx.showModal({
      title: '联系场馆',
      content: '前台电话：400-000-0000\n如遇排课问题请联系管理员',
      showCancel: false,
      confirmColor: '#0EA5E9',
    })
  },
})
