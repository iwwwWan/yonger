import { callApi, toastError } from '../../utils/cloud'
import { formatPrice, toCnDate } from '../../utils/format'
import { getStatusBarHeight } from '../../utils/ui'
import type { Order } from '../../types/models'

const STATUS_MAP: Record<string, { label: string; cls: string; desc: string }> = {
  pending: { label: '待付款', cls: 'tag-warn', desc: '请联系前台或教练完成线下付款，付款后点击「我已线下付款」提交审核' },
  reviewing: { label: '待审核', cls: 'tag-warn', desc: '场馆正在核对付款，审核通过后课时自动到账' },
  paid: { label: '已通过', cls: 'tag-ok', desc: '审核通过，课时已到账' },
  rejected: { label: '未通过', cls: 'tag-danger', desc: '场馆审核未通过，请联系场馆确认付款信息' },
  cancelled: { label: '已取消', cls: 'tag-gray', desc: '订单已取消' },
  refunded: { label: '已退款', cls: 'tag-gray', desc: '订单已退款' },
}

Page({
  data: {
    statusHeight: 20,
    loading: true,
    cancelling: false,
    submitting: false,
    id: '',
    order: null as Order | null,
    amountText: '',
    createdText: '',
    paidText: '',
    statusLabel: '',
    statusClass: '',
    statusDesc: '',
    canCancel: false,
    canSubmitPayment: false,
  },

  onLoad(options: Record<string, string>) {
    this.setData({ statusHeight: getStatusBarHeight(), id: options.id || '' })
  },

  onShow() {
    this.load()
  },

  async load() {
    try {
      const data = await callApi<{ order: Order }>('customer.orderDetail', { id: this.data.id })
      const order = data.order
      const status = STATUS_MAP[order.status] || { label: order.status, cls: 'tag-gray', desc: '' }
      this.setData({
        order,
        amountText: formatPrice(order.amount),
        createdText: order.createdAt ? toCnDate(String(order.createdAt).slice(0, 10)) : '',
        paidText: order.paidAt ? toCnDate(String(order.paidAt).slice(0, 10)) : '',
        statusLabel: status.label,
        statusClass: status.cls,
        statusDesc: status.desc,
        canCancel: order.status === 'pending',
        canSubmitPayment: order.status === 'pending',
      })
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ loading: false })
    }
  },

  onBack() {
    wx.navigateBack()
  },

  onContact() {
    const order = this.data.order
    let title = '完成付款'
    let content = '请到前台或联系教练付款。支付时请提供订单号，方便快速核销。\n\n前台电话：400-000-0000'
    if (order && order.status === 'reviewing') {
      title = '付款审核中'
      content = '付款信息已提交，场馆正在核对。审核通过后课包会自动开通，请耐心等待。\n\n前台电话：400-000-0000'
    } else if (order && order.status === 'rejected') {
      title = '审核未通过'
      content = `${order.rejectReason || '场馆未通过本次付款审核'}。\n\n请核对付款信息或联系前台处理。\n前台电话：400-000-0000`
    }
    wx.showModal({
      title,
      content,
      showCancel: false,
      confirmColor: '#0EA5E9',
    })
  },

  onCopyOrderNo() {
    const order = this.data.order
    if (!order) return
    wx.setClipboardData({ data: order.orderNo })
  },

  async onSubmitPayment() {
    if (this.data.submitting) return
    const confirmed = await new Promise<boolean>((resolve) => {
      wx.showModal({
        title: '提交付款审核',
        content: '确认已完成线下付款？提交后场馆会核对付款信息，审核通过后课包自动开通。',
        confirmText: '已付款',
        confirmColor: '#0EA5E9',
        success: (res) => resolve(res.confirm),
        fail: () => resolve(false),
      })
    })
    if (!confirmed) return
    this.setData({ submitting: true })
    try {
      await callApi('customer.submitOrderPayment', { id: this.data.id })
      wx.showToast({ title: '已提交审核', icon: 'success' })
      this.load()
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ submitting: false })
    }
  },

  async onCancel() {
    if (this.data.cancelling) return
    const confirmed = await new Promise<boolean>((resolve) => {
      wx.showModal({
        title: '取消订单',
        content: '确定取消这个待支付订单吗？',
        confirmColor: '#EF4444',
        success: (res) => resolve(res.confirm),
        fail: () => resolve(false),
      })
    })
    if (!confirmed) return
    this.setData({ cancelling: true })
    try {
      await callApi('customer.cancelOrder', { id: this.data.id })
      wx.showToast({ title: '已取消', icon: 'success' })
      this.load()
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ cancelling: false })
    }
  },

  goOrders() {
    wx.navigateBack()
  },
})
