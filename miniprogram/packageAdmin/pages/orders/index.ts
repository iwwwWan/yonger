import { callApi, toastError } from '../../../utils/cloud'
import { formatPrice, toCnDate } from '../../../utils/format'
import { getStatusBarHeight } from '../../../utils/ui'
import type { Order } from '../../../types/models'

interface OrderVM extends Order {
  amountText: string
  createdText: string
  statusText: string
  statusClass: string
  canOperate: boolean
}

const STATUS_TABS = [
  { key: '', label: '全部' },
  { key: 'pending', label: '待付款' },
  { key: 'reviewing', label: '待审核' },
  { key: 'paid', label: '已通过' },
  { key: 'rejected', label: '未通过' },
  { key: 'cancelled', label: '已取消' },
]

const STATUS_MAP: Record<string, { label: string; cls: string }> = {
  pending: { label: '待付款', cls: 'tag-warn' },
  reviewing: { label: '待审核', cls: 'tag-warn' },
  paid: { label: '已通过', cls: 'tag-ok' },
  rejected: { label: '未通过', cls: 'tag-danger' },
  cancelled: { label: '已取消', cls: 'tag-gray' },
  refunded: { label: '已退款', cls: 'tag-gray' },
}

function showInput(title: string, placeholder: string): Promise<string | null> {
  return new Promise((resolve) => {
    ;(wx.showModal as any)({
      title,
      editable: true,
      placeholderText: placeholder,
      success: (res: any) => {
        if (res.confirm) resolve(String(res.content || '').trim())
        else resolve(null)
      },
      fail: () => resolve(null),
    })
  })
}

Page({
  data: {
    statusHeight: 20,
    loading: true,
    status: '',
    statusTabs: STATUS_TABS,
    list: [] as OrderVM[],
    total: 0,
    actingId: '',
  },

  onLoad() {
    this.setData({ statusHeight: getStatusBarHeight() })
    this.load()
  },

  async onPullDownRefresh() {
    await this.load()
    wx.stopPullDownRefresh()
  },

  async load() {
    try {
      const data = await callApi<{ list: Order[] }>('admin.orders', {
        status: this.data.status || undefined,
      })
      this.setData({
        list: (data.list || []).map((item) => {
          const status = STATUS_MAP[item.status] || { label: item.status, cls: 'tag-gray' }
          return {
            ...item,
            amountText: formatPrice(item.amount),
            createdText: item.createdAt ? toCnDate(String(item.createdAt).slice(0, 10)) : '',
            statusText: status.label,
            statusClass: status.cls,
            canOperate: item.status === 'pending' || item.status === 'reviewing',
          }
        }),
        total: (data.list || []).length,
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

  onStatusTap(e: WechatMiniprogram.TouchEvent) {
    const status = e.currentTarget.dataset.status as string
    if (status === this.data.status) return
    this.setData({ status, loading: true })
    this.load()
  },

  async onConfirmPaid(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    if (!id || this.data.actingId) return
    const confirmed = await new Promise<boolean>((resolve) => {
      wx.showModal({
        title: '确认收款',
        content: '确认已收到该订单款项？确认后会立即为学员开通课包。',
        confirmText: '确认收款',
        confirmColor: '#0EA5E9',
        success: (res) => resolve(res.confirm),
        fail: () => resolve(false),
      })
    })
    if (!confirmed) return
    this.setData({ actingId: id })
    try {
      await callApi('admin.confirmOrderPaid', { id })
      wx.showToast({ title: '已开通课包', icon: 'success' })
      this.load()
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ actingId: '' })
    }
  },

  async onReject(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    if (!id || this.data.actingId) return
    const reason = await showInput('审核不通过', '请填写不通过原因，例如付款未到账')
    if (reason === null) return
    if (!reason) {
      wx.showToast({ title: '请填写不通过原因', icon: 'none' })
      return
    }
    this.setData({ actingId: id })
    try {
      await callApi('admin.rejectOrder', { id, reason })
      wx.showToast({ title: '已驳回', icon: 'success' })
      this.load()
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ actingId: '' })
    }
  },
})
