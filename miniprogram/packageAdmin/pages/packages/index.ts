import { callApi, toastError } from '../../../utils/cloud'
import { formatPrice } from '../../../utils/format'
import { getStatusBarHeight } from '../../../utils/ui'
import type { CourseTypeItem, PackageItem } from '../../../types/models'

interface PackageVM extends PackageItem {
  priceText: string
  unitText: string
  statusLabel: string
  statusClass: string
}

interface PackageForm {
  id: string
  name: string
  courseTypeId: string
  courseTypeName: string
  lessons: string
  priceYuan: string
  validDays: string
  sort: string
  status: 'active' | 'inactive'
}

function emptyForm(): PackageForm {
  return {
    id: '',
    name: '',
    courseTypeId: '',
    courseTypeName: '',
    lessons: '',
    priceYuan: '',
    validDays: '365',
    sort: '100',
    status: 'active',
  }
}

Page({
  data: {
    statusHeight: 20,
    loading: true,
    list: [] as PackageVM[],
    courseTypes: [] as CourseTypeItem[],
    courseTypeNames: [] as string[],
    showSheet: false,
    saving: false,
    ensuring: false,
    form: emptyForm(),
    typeIndex: -1,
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
      const data = await callApi<{ list: PackageItem[]; courseTypes: CourseTypeItem[] }>(
        'admin.packages',
      )
      this.setData({
        list: (data.list || []).map((item) => ({
          ...item,
          priceText: formatPrice(item.price),
          unitText: item.lessons > 0 ? formatPrice(Math.round(item.price / item.lessons)) : '0',
          statusLabel: item.status === 'active' ? '在售' : '下架',
          statusClass: item.status === 'active' ? 'tag-ok' : 'tag-gray',
        })),
        courseTypes: data.courseTypes || [],
        courseTypeNames: (data.courseTypes || []).map((item) => item.name),
      })
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ loading: false })
    }
  },

  async onEnsureTypes() {
    if (this.data.ensuring) return
    this.setData({ ensuring: true })
    try {
      const data = await callApi<{ list: CourseTypeItem[] }>('admin.ensureCourseTypes')
      const courseTypes = data.list || []
      this.setData({
        courseTypes,
        courseTypeNames: courseTypes.map((item) => item.name),
      })
      if (!courseTypes.length) {
        wx.showToast({ title: '初始化失败，请检查 courseTypes 集合权限', icon: 'none' })
        return
      }
      if (!this.data.form.courseTypeId && courseTypes[0]) {
        this.setData({
          typeIndex: 0,
          'form.courseTypeId': courseTypes[0]._id,
          'form.courseTypeName': courseTypes[0].name,
        })
      }
      wx.showToast({ title: '已初始化课程类型', icon: 'success' })
    } catch (err) {
      toastError(err)
    } finally {
      this.setData({ ensuring: false })
    }
  },

  onBack() {
    wx.navigateBack()
  },

  openCreate() {
    this.setData({ showSheet: true, form: emptyForm(), typeIndex: -1 })
    if (!this.data.courseTypes.length) this.onEnsureTypes()
  },

  openEdit(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string
    const item = this.data.list.find((p) => p._id === id)
    if (!item) return
    const typeIndex = this.data.courseTypes.findIndex((t) => t._id === item.courseTypeId)
    this.setData({
      showSheet: true,
      typeIndex,
      form: {
        id: item._id,
        name: item.name,
        courseTypeId: item.courseTypeId,
        courseTypeName: item.courseTypeName || '',
        lessons: String(item.lessons),
        priceYuan: formatPrice(item.price),
        validDays: String(item.validDays),
        sort: String(item.sort || 100),
        status: item.status === 'inactive' ? 'inactive' : 'active',
      },
    })
  },

  closeSheet() {
    this.setData({ showSheet: false })
  },

  onFieldInput(e: WechatMiniprogram.Input) {
    const field = e.currentTarget.dataset.field as string
    this.setData({ [`form.${field}`]: e.detail.value })
  },

  onTypeChange(e: WechatMiniprogram.PickerChange) {
    const index = Number(e.detail.value)
    const type = this.data.courseTypes[index]
    if (!type) return
    this.setData({
      typeIndex: index,
      'form.courseTypeId': type._id,
      'form.courseTypeName': type.name,
    })
  },

  onStatusTap(e: WechatMiniprogram.TouchEvent) {
    this.setData({ 'form.status': e.currentTarget.dataset.status as 'active' | 'inactive' })
  },

  async onSave() {
    if (this.data.saving) return
    const form = this.data.form
    if (!form.name.trim()) {
      wx.showToast({ title: '请填写课包名称', icon: 'none' })
      return
    }
    if (!form.courseTypeId) {
      wx.showToast({ title: '请选择课程类型', icon: 'none' })
      return
    }
    const lessons = Number(form.lessons)
    if (!lessons || lessons <= 0) {
      wx.showToast({ title: '请填写有效课时数', icon: 'none' })
      return
    }
    const price = Math.round(Number(form.priceYuan) * 100)
    if (!price || price < 0) {
      wx.showToast({ title: '请填写有效价格', icon: 'none' })
      return
    }

    this.setData({ saving: true })
    try {
      await callApi('admin.savePackage', {
        id: form.id || undefined,
        name: form.name.trim(),
        courseTypeId: form.courseTypeId,
        lessons,
        price,
        validDays: Number(form.validDays) || 365,
        sort: Number(form.sort) || 100,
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
})
