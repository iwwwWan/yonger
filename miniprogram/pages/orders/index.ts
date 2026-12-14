import { callApi, toastError } from '../../utils/cloud'
import { formatPrice, toCnDate } from '../../utils/format'
import { getStatusBarHeight } from '../../utils/ui'
import type { Order } from '../../types/models'

interface OrderVM extends Order {
  amountText: string
  createdText: string
  statusText: string
  statusClass: string
}

const STATUS_MAP: Record<string, { label: string; cls: string }> = {
  pending: { label: '待付款', cls: 'tag-warn' },
  reviewing: { label: '待审核', cls: 'tag-warn' },
  paid: { label: '已通过', cls: 'tag-ok' },
  rejected: { label: '未通过', cls: 'tag-danger' },
  cancelled: { label: '已取消', cls: 'tag-gray' },
  refunded: { label: '已退款', cls: 'tag-gray' },
}

Page({
  data: {
    statusHeight: 20,
    loading: true,
    list: [] as OrderVM[],
  },

  onLoad() {
    this.setData({ statusHeight: getStatusBarHeight() })
  },

  onShow() {
    this.load()
  },

  async load() {
    try {
      const data = await callApi<{ list: Order[] }>('customer.myOrders')
      this.setData({
        list: (data.list || []).map((item) => {
          const status = STATUS_MAP[item.status] || { label: item.status, cls: 'tag-gray' }
          return {
            ...item,
            amountText: formatPrice(item.amount),
            createdText: item.createdAt ? toCnDate(String(item.createdAt).slice(0, 10)) : '',
            statusText: status.label,
            statusClass: status.cls,
          }
        }),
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

  goDetail(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    if (!id) return
    wx.navigateTo({ url: `/pages/orders/detail?id=${id}` })
  },
})
