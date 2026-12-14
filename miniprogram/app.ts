import { CLOUD_ENV } from './config/index'

App<IAppOption>({
  globalData: {
    cloudReady: false,
    user: null,
    role: 'customer',
  },
  onLaunch() {
    if (!wx.cloud) {
      console.error('当前基础库版本过低，请使用 2.2.3 及以上版本')
      return
    }
    wx.cloud.init({
      traceUser: true,
      ...(CLOUD_ENV ? { env: CLOUD_ENV } : {}),
    })
    this.globalData.cloudReady = true
  },
})
