import { ensureLogin } from '../../../utils/auth'
import { callApi, toastError } from '../../../utils/cloud'
import { toCnDate } from '../../../utils/format'
import { getStatusBarHeight } from '../../../utils/ui'
import type { Student } from '../../../types/models'

interface StudentVM extends Student {
  initial: string
  remainLessons: number
  packageCount: number
  nextExpire: string
  expireText: string
  lastLessonDate: string
  lastLessonText: string
  needRenew: boolean
  daysLeft: number
  warnText: string
}

Page({
  data: {
    statusHeight: 20,
    loading: true,
    needProfile: false,
    list: [] as StudentVM[],
    total: 0,
    renewCount: 0,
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
    const user = await ensureLogin()
    if (!user) {
      this.setData({ loading: false })
      return
    }
    try {
      const data = await callApi<{ needProfile: boolean; list: any[] }>('coach.students')
      const list: StudentVM[] = (data.list || []).map((item: any) => {
        const nextExpire = item.nextExpire || ''
        const daysLeft = Number(item.daysLeft) || 0
        let warnText = ''
        if (!nextExpire) {
          warnText = '暂无有效课包'
        } else if (daysLeft < 0) {
          warnText = '课包已过期'
        } else if (daysLeft <= 30) {
          warnText = `${daysLeft} 天后到期`
        }
        return {
          ...item,
          initial: item.name ? item.name.slice(0, 1) : '?',
          remainLessons: Number(item.remainLessons) || 0,
          packageCount: Number(item.packageCount) || 0,
          nextExpire,
          expireText: nextExpire ? toCnDate(nextExpire) : '—',
          lastLessonDate: item.lastLessonDate || '',
          lastLessonText: item.lastLessonDate ? toCnDate(item.lastLessonDate) : '暂无',
          needRenew: Boolean(item.needRenew),
          daysLeft,
          warnText,
        }
      })
      this.setData({
        needProfile: Boolean(data.needProfile),
        list,
        total: list.length,
        renewCount: list.filter((s) => s.needRenew).length,
      })
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ loading: false })
    }
  },

  goDetail(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    if (!id) return
    wx.navigateTo({ url: `/packageCoach/pages/student-detail/index?id=${id}` })
  },

  goMine() {
    wx.reLaunch({ url: '/packageCoach/pages/mine/index' })
  },
})
