/**
 * 自定义导航需要自己处理状态栏高度。
 * 页面根节点用 style="--status-top: {{statusHeight}}px" 注入 CSS 变量。
 */
export function getStatusBarHeight(): number {
  const app = getApp<IAppOption>()
  if (app.globalData.statusBarHeight) return app.globalData.statusBarHeight
  try {
    const wxAny = wx as any
    const info = wxAny.getWindowInfo ? wxAny.getWindowInfo() : wx.getSystemInfoSync()
    const height = info.statusBarHeight || 20
    app.globalData.statusBarHeight = height
    return height
  } catch (err) {
    return 20
  }
}

interface TabBarInstance {
  setData(data: Record<string, unknown>): void
}

interface TabBarPage {
  getTabBar?: () => TabBarInstance | null | undefined
}

/**
 * 同步自定义 tabBar 的选中态。tab 页在 onShow 里调用即可，
 * 非 tab 页或低版本没有 getTabBar 时会自动跳过。
 */
export function syncTabBar(page: unknown, selected: number): void {
  const target = page as TabBarPage
  if (typeof target.getTabBar !== 'function') return
  const tabBar = target.getTabBar()
  if (tabBar) tabBar.setData({ selected })
}
