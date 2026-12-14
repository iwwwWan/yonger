import { BRAND } from '../../config/index'

Component({
  options: {
    addGlobalClass: true,
  },
  properties: {
    text: {
      type: String,
      value: '',
    },
    size: {
      type: Number,
      value: 32,
    },
    appName: {
      type: String,
      value: BRAND.name,
    },
  },
  data: {
    scrolled: false,
  },
  lifetimes: {
    attached() {
      this.start()
    },
    detached() {
      this.stop()
    },
  },
  pageLifetimes: {
    show() {
      this.start()
    },
    hide() {
      this.stop()
    },
  },
  methods: {
    start() {
      const self = this as any
      if (self._timer) return
      this.check()
      self._timer = setInterval(() => this.check(), 160)
    },
    stop() {
      const self = this as any
      if (self._timer) {
        clearInterval(self._timer)
        self._timer = null
      }
    },
    check() {
      const query = wx.createSelectorQuery()
      query.selectViewport().scrollOffset((res: any) => {
        const top = res && res.scrollTop ? Number(res.scrollTop) : 0
        const scrolled = top > 12
        if (scrolled !== this.data.scrolled) this.setData({ scrolled })
      })
      query.exec()
    },
  },
})
