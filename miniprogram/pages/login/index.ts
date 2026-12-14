import { BRAND, CLOUD_ENV } from '../../config/index'
import { ensureLogin, routeByRole } from '../../utils/auth'
import { getStatusBarHeight } from '../../utils/ui'

Page({
  data: {
    brand: BRAND,
    loading: false,
    error: '',
    statusHeight: 20,
  },

  onLoad() {
    this.setData({ statusHeight: getStatusBarHeight() })
  },

  async onLogin() {
    if (this.data.loading) return
    if (!CLOUD_ENV) {
      this.setData({
        error:
          '尚未配置云开发环境。请先在微信开发者工具开通云开发，把环境 ID 填入 miniprogram/config/index.ts，再重新编译。',
      })
      return
    }
    this.setData({ loading: true, error: '' })
    try {
      const user = await ensureLogin()
      if (!user) {
        this.setData({ error: '登录失败，请检查云开发环境与云函数是否已部署' })
        return
      }
      routeByRole(user.role)
    } catch (err) {
      this.setData({ error: err instanceof Error ? err.message : '登录失败，请重试' })
    } finally {
      this.setData({ loading: false })
    }
  },

  onCustomerTap() {
    wx.switchTab({ url: '/pages/home/index' })
  },
})
