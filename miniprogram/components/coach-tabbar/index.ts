const ROUTES: Record<string, string> = {
  workbench: '/packageCoach/pages/workbench/index',
  bookings: '/packageCoach/pages/bookings/index',
  students: '/packageCoach/pages/students/index',
  mine: '/packageCoach/pages/mine/index',
}

Component({
  options: {
    addGlobalClass: true,
  },
  properties: {
    current: {
      type: String,
      value: 'workbench',
    },
  },
  methods: {
    onTap(e: WechatMiniprogram.TouchEvent) {
      const key = e.currentTarget.dataset.key as string
      if (!key || key === this.data.current) return
      const url = ROUTES[key]
      if (url) {
        wx.reLaunch({ url })
      }
    },
  },
})
