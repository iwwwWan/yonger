Component({
  options: {
    addGlobalClass: true,
  },
  properties: {
    show: {
      type: Boolean,
      value: false,
    },
    title: {
      type: String,
      value: '',
    },
  },
  data: {
    panelStyle: '',
  },
  lifetimes: {
    attached() {
      const handler = (res: { height: number }) => {
        const height = res && res.height ? res.height : 0
        this.setData({
          panelStyle: height > 0 ? `bottom: ${height}px; max-height: 46vh;` : '',
        })
      }
      ;(this as any).keyboardHandler = handler
      if (wx.onKeyboardHeightChange) {
        wx.onKeyboardHeightChange(handler)
      }
    },
    detached() {
      const handler = (this as any).keyboardHandler
      if (handler && wx.offKeyboardHeightChange) {
        wx.offKeyboardHeightChange(handler)
      }
    },
  },
  methods: {
    onClose() {
      this.triggerEvent('close')
    },
    noop() {},
  },
})
