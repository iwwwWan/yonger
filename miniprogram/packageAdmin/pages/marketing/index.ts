import { callApi, toastError } from '../../../utils/cloud'
import { toCnDate, toDateStr } from '../../../utils/format'
import { getStatusBarHeight } from '../../../utils/ui'

interface Banner {
  _id: string
  title: string
  image: string
  link?: string
  sort: number
  startAt: string
  endAt: string
  status: 'active' | 'inactive'
}

interface Campaign {
  _id: string
  title: string
  cover?: string
  summary: string
  content?: string
  startAt: string
  endAt: string
  status: 'active' | 'inactive'
}

interface BannerVM extends Banner {
  statusText: string
  statusClass: string
  dateText: string
}

interface CampaignVM extends Campaign {
  statusText: string
  statusClass: string
  dateText: string
}

interface BannerForm {
  id: string
  title: string
  image: string
  link: string
  sort: string
  startAt: string
  endAt: string
  status: 'active' | 'inactive'
}

interface CampaignForm {
  id: string
  title: string
  cover: string
  summary: string
  content: string
  startAt: string
  endAt: string
  status: 'active' | 'inactive'
}

function emptyBanner(): BannerForm {
  const today = toDateStr(new Date())
  const end = toDateStr(new Date(Date.now() + 365 * 86400000))
  return { id: '', title: '', image: '', link: '', sort: '100', startAt: today, endAt: end, status: 'active' }
}

function emptyCampaign(): CampaignForm {
  const today = toDateStr(new Date())
  const end = toDateStr(new Date(Date.now() + 30 * 86400000))
  return { id: '', title: '', cover: '', summary: '', content: '', startAt: today, endAt: end, status: 'active' }
}

Page({
  data: {
    statusHeight: 20,
    tab: 'banners',
    loading: true,
    banners: [] as BannerVM[],
    campaigns: [] as CampaignVM[],
    showSheet: false,
    formType: 'banner',
    saving: false,
    bannerForm: emptyBanner(),
    campaignForm: emptyCampaign(),
    today: '',
  },

  onLoad() {
    this.setData({ statusHeight: getStatusBarHeight(), today: toDateStr(new Date()) })
    this.load()
  },

  async onPullDownRefresh() {
    await this.load()
    wx.stopPullDownRefresh()
  },

  async load() {
    try {
      const [bannerRes, campaignRes] = await Promise.all([
        callApi<{ list: Banner[] }>('admin.banners'),
        callApi<{ list: Campaign[] }>('admin.campaigns'),
      ])
      this.setData({
        banners: (bannerRes.list || []).map((item) => ({
          ...item,
          statusText: item.status === 'active' ? '展示中' : '已隐藏',
          statusClass: item.status === 'active' ? 'tag-ok' : 'tag-gray',
          dateText: `${toCnDate(item.startAt)} - ${toCnDate(item.endAt)}`,
        })),
        campaigns: (campaignRes.list || []).map((item) => ({
          ...item,
          statusText: item.status === 'active' ? '进行中' : '已下线',
          statusClass: item.status === 'active' ? 'tag-ok' : 'tag-gray',
          dateText: `${toCnDate(item.startAt)} - ${toCnDate(item.endAt)}`,
        })),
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

  switchTab(e: WechatMiniprogram.TouchEvent) {
    this.setData({ tab: e.currentTarget.dataset.tab as string })
  },

  onAdd() {
    if (this.data.tab === 'banners') {
      this.setData({ showSheet: true, formType: 'banner', bannerForm: emptyBanner() })
      return
    }
    this.setData({ showSheet: true, formType: 'campaign', campaignForm: emptyCampaign() })
  },

  openBanner(e: WechatMiniprogram.TouchEvent) {
    const id = (e.currentTarget.dataset.id as string) || ''
    if (!id) {
      this.setData({ showSheet: true, formType: 'banner', bannerForm: emptyBanner() })
      return
    }
    const item = this.data.banners.find((b) => b._id === id)
    if (!item) return
    this.setData({
      showSheet: true,
      formType: 'banner',
      bannerForm: {
        id: item._id,
        title: item.title,
        image: item.image,
        link: item.link || '',
        sort: String(item.sort || 100),
        startAt: item.startAt,
        endAt: item.endAt,
        status: item.status,
      },
    })
  },

  openCampaign(e: WechatMiniprogram.TouchEvent) {
    const id = (e.currentTarget.dataset.id as string) || ''
    if (!id) {
      this.setData({ showSheet: true, formType: 'campaign', campaignForm: emptyCampaign() })
      return
    }
    const item = this.data.campaigns.find((c) => c._id === id)
    if (!item) return
    this.setData({
      showSheet: true,
      formType: 'campaign',
      campaignForm: {
        id: item._id,
        title: item.title,
        cover: item.cover || '',
        summary: item.summary || '',
        content: item.content || '',
        startAt: item.startAt,
        endAt: item.endAt,
        status: item.status,
      },
    })
  },

  closeSheet() {
    this.setData({ showSheet: false })
  },

  onFieldInput(e: WechatMiniprogram.Input) {
    const form = e.currentTarget.dataset.form as string
    const field = e.currentTarget.dataset.field as string
    this.setData({ [`${form}.${field}`]: e.detail.value })
  },

  onStatusTap(e: WechatMiniprogram.TouchEvent) {
    const form = e.currentTarget.dataset.form as string
    this.setData({ [`${form}.status`]: e.currentTarget.dataset.status as 'active' | 'inactive' })
  },

  onDateChange(e: WechatMiniprogram.PickerChange) {
    const form = e.currentTarget.dataset.form as string
    const field = e.currentTarget.dataset.field as string
    this.setData({ [`${form}.${field}`]: e.detail.value })
  },

  chooseImage(e: WechatMiniprogram.TouchEvent) {
    const form = e.currentTarget.dataset.form as string
    const field = e.currentTarget.dataset.field as string
    const wxAny = wx as any
    wxAny.chooseMedia({
      count: 1,
      mediaType: ['image'],
      success: (res: any) => {
        const tempFilePath = res.tempFiles && res.tempFiles[0] ? res.tempFiles[0].tempFilePath : ''
        if (!tempFilePath) return
        wx.showLoading({ title: '上传中…' })
        wx.cloud.uploadFile({
          cloudPath: `marketing/${Date.now()}-${Math.floor(Math.random() * 10000)}.jpg`,
          filePath: tempFilePath,
          success: (uploadRes) => {
            wx.hideLoading()
            this.setData({ [`${form}.${field}`]: uploadRes.fileID })
          },
          fail: () => {
            wx.hideLoading()
            wx.showToast({ title: '图片上传失败', icon: 'none' })
          },
        })
      },
    })
  },

  async saveBanner() {
    if (this.data.saving) return
    const form = this.data.bannerForm
    if (!form.image) {
      wx.showToast({ title: '请上传轮播图片', icon: 'none' })
      return
    }
    this.setData({ saving: true })
    try {
      await callApi('admin.saveBanner', {
        id: form.id || undefined,
        title: form.title,
        image: form.image,
        link: form.link,
        sort: Number(form.sort) || 100,
        startAt: form.startAt,
        endAt: form.endAt,
        status: form.status,
      })
      wx.showToast({ title: '已保存', icon: 'success' })
      this.setData({ showSheet: false })
      this.load()
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ saving: false })
    }
  },

  async saveCampaign() {
    if (this.data.saving) return
    const form = this.data.campaignForm
    if (!form.title.trim()) {
      wx.showToast({ title: '请填写活动标题', icon: 'none' })
      return
    }
    this.setData({ saving: true })
    try {
      await callApi('admin.saveCampaign', {
        id: form.id || undefined,
        title: form.title,
        cover: form.cover,
        summary: form.summary,
        content: form.content,
        startAt: form.startAt,
        endAt: form.endAt,
        status: form.status,
      })
      wx.showToast({ title: '已保存', icon: 'success' })
      this.setData({ showSheet: false })
      this.load()
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ saving: false })
    }
  },

  async onDelete(e: WechatMiniprogram.TouchEvent) {
    const type = e.currentTarget.dataset.type as string
    const id = e.currentTarget.dataset.id as string
    const confirmed = await new Promise<boolean>((resolve) => {
      wx.showModal({
        title: '删除确认',
        content: '删除后不可恢复，确定删除吗？',
        confirmColor: '#EF4444',
        success: (res) => resolve(res.confirm),
        fail: () => resolve(false),
      })
    })
    if (!confirmed) return
    try {
      await callApi(type === 'banner' ? 'admin.deleteBanner' : 'admin.deleteCampaign', { id })
      wx.showToast({ title: '已删除', icon: 'success' })
      this.load()
    } catch (err) {
      toastError(err)
    }
  },
})
