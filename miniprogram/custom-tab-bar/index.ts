interface TabItem {
  pagePath: string
  text: string
  icon: string
}

Component({
  options: {
    addGlobalClass: true,
  },
  data: {
    selected: 0,
    list: [
      { pagePath: '/pages/home/index', text: '首页', icon: 'icon-home' },
      { pagePath: '/pages/schedule/index', text: '课表', icon: 'icon-calendar' },
      { pagePath: '/pages/courses/index', text: '课程', icon: 'icon-course' },
      { pagePath: '/pages/mine/index', text: '我的', icon: 'icon-account' },
    ] as TabItem[],
  },
  lifetimes: {
    attached() {
      const pages = getCurrentPages()
      const current = pages[pages.length - 1]
      const route = current ? '/' + current.route : ''
      const index = this.data.list.findIndex((item) => item.pagePath === route)
      if (index >= 0) this.setData({ selected: index })
    },
  },
  methods: {
    onTap(e: WechatMiniprogram.TouchEvent) {
      const index = Number(e.currentTarget.dataset.index)
      const item = this.data.list[index]
      if (!item || index === this.data.selected) return
      wx.switchTab({ url: item.pagePath })
    },
  },
})
