const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

/* ==================== 基础工具 ==================== */

function ok(data) {
  return { code: 0, data: data === undefined ? null : data }
}

function fail(code, message) {
  return { code, message }
}

/** 云函数时区为 UTC，这里统一取北京时间当天 YYYY-MM-DD */
function todayStr() {
  return new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

function isCollectionMissing(err) {
  const msg = (err && (err.errMsg || err.message)) || ''
  return (err && err.errCode === -502005) || msg.indexOf('collection not exists') >= 0
}

async function safeGet(collection, options = {}) {
  const { where, orderBy, limit = 20, skip = 0 } = options
  try {
    let query = db.collection(collection)
    if (where && Object.keys(where).length) query = query.where(where)
    if (orderBy) query = query.orderBy(orderBy[0], orderBy[1])
    if (skip) query = query.skip(skip)
    const res = await query.limit(limit).get()
    return res.data
  } catch (err) {
    if (isCollectionMissing(err)) return []
    throw err
  }
}

async function safeCount(collection, where) {
  try {
    let query = db.collection(collection)
    if (where && Object.keys(where).length) query = query.where(where)
    const res = await query.count()
    return res.total
  } catch (err) {
    if (isCollectionMissing(err)) return 0
    throw err
  }
}

function uniq(arr) {
  return Array.from(new Set(arr.filter(Boolean)))
}

function addDays(dateStr, days) {
  const d = new Date(dateStr + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

function dateTimeTs(dateStr, timeStr) {
  return new Date(dateStr + 'T' + timeStr + ':00+08:00').getTime()
}

function eachDate(startDate, endDate) {
  const result = []
  const start = new Date(startDate + 'T00:00:00Z')
  const end = new Date(endDate + 'T00:00:00Z')
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return result
  const cursor = new Date(start.getTime())
  let guard = 0
  while (cursor.getTime() <= end.getTime() && guard < 120) {
    result.push(cursor.toISOString().slice(0, 10))
    cursor.setUTCDate(cursor.getUTCDate() + 1)
    guard += 1
  }
  return result
}

function makeOrderNo() {
  const now = new Date(Date.now() + 8 * 60 * 60 * 1000)
  const stamp = now.toISOString().replace(/[-T:.Z]/g, '').slice(0, 14)
  return 'SW' + stamp + String(Math.floor(Math.random() * 9000) + 1000)
}

function randomCode(len) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < len; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)]
  }
  return code
}

async function getUser(openid) {
  const users = await safeGet('users', { where: { openid }, limit: 1 })
  return users[0] || null
}

const ensuredCollections = new Set()

async function ensureCollection(name) {
  if (ensuredCollections.has(name)) return
  try {
    await db.createCollection(name)
  } catch (err) {
    // 已存在，忽略
  }
  ensuredCollections.add(name)
}

/** 写操作前自动补建依赖集合，避免新环境未初始化时报 502005 */
const ACTION_COLLECTIONS = {
  'customer.classes': ['classes', 'classEnrollments', 'courseTypes'],
  'customer.saveStudent': ['students'],
  'customer.redeemCoachInvite': ['coaches', 'inviteCodes', 'coachBlacklist'],
  'customer.coachApplication': ['coachApplications', 'coachBlacklist', 'coaches'],
  'customer.submitCoachApplication': ['coachApplications', 'coachBlacklist', 'coaches'],
  'customer.createPrivateBooking': ['bookings', 'slots', 'studentPackages'],
  'customer.createPrivateBookings': ['bookings', 'slots', 'studentPackages'],
  'customer.enrollClass': ['classEnrollments', 'bookings'],
  'customer.createOrder': ['orders'],
  'customer.cancelOrder': ['orders'],
  'customer.submitOrderPayment': ['orders'],
  'customer.cancelBooking': ['bookings'],
  'coach.bookings': ['bookings', 'slots', 'reviews'],
  'coach.confirmBooking': ['bookings'],
  'coach.batchConfirmBookings': ['bookings'],
  'coach.cancelBooking': ['bookings', 'slots'],
  'coach.completeBooking': ['bookings', 'studentPackages', 'reviews'],
  'coach.saveReview': ['reviews', 'bookings'],
  'admin.setUserRole': ['coaches', 'auditLogs', 'coachBlacklist'],
  'admin.createInvite': ['inviteCodes'],
  'admin.saveCoach': ['coaches', 'coachBlacklist'],
  'admin.coaches': ['coaches'],
  'admin.coachApplications': ['coachApplications'],
  'admin.reviewCoachApplication': ['coachApplications', 'coaches', 'users', 'auditLogs'],
  'admin.coachBlacklist': ['coachBlacklist'],
  'admin.blacklistCoachUser': ['coachBlacklist', 'coachApplications', 'coaches', 'users', 'auditLogs'],
  'admin.removeCoachBlacklist': ['coachBlacklist', 'auditLogs'],
  'admin.saveStudent': ['students'],
  'admin.grantPackage': ['studentPackages', 'auditLogs'],
  'admin.saveCourseType': ['courseTypes'],
  'admin.courseTypes': ['courseTypes'],
  'admin.ensureCourseTypes': ['courseTypes'],
  'admin.packages': ['packages', 'courseTypes'],
  'admin.savePackage': ['packages', 'courseTypes'],
  'admin.saveClass': ['classes', 'courseTypes', 'coaches'],
  'admin.classes': ['classes', 'classEnrollments', 'courseTypes'],
  'admin.classDetail': ['classes', 'classEnrollments', 'courseTypes'],
  'admin.enrollClass': ['classEnrollments', 'studentPackages'],
  'admin.createSlots': ['slots', 'coaches'],
  'admin.saveSlot': ['slots', 'coaches'],
  'admin.saveSettings': ['settings'],
  'admin.saveBanner': ['banners'],
  'admin.saveCampaign': ['campaigns'],
  'admin.confirmOrderPaid': ['orders', 'studentPackages', 'auditLogs'],
  'admin.cancelOrder': ['orders'],
  'admin.cancelBooking': ['bookings', 'slots'],
  'admin.rejectOrder': ['orders', 'auditLogs'],
}

async function ensureDefaultCourseTypes() {
  await ensureCollection('courseTypes')
  const longExists = await safeGet('courseTypes', { where: { type: 'long' }, limit: 1 })
  if (!longExists.length) {
    try {
      await db.collection('courseTypes').add({
        data: {
          name: '长训课',
          type: 'long',
          desc: '固定班级、固定教练，适合长期系统训练',
          sort: 1,
          status: 'active',
          createdAt: new Date(),
        },
      })
    } catch (err) {
      // 并发创建时忽略
      console.error('[api] create default long course type failed', err)
    }
  }
  const privateExists = await safeGet('courseTypes', { where: { type: 'private' }, limit: 1 })
  if (!privateExists.length) {
    try {
      await db.collection('courseTypes').add({
        data: {
          name: '私教课',
          type: 'private',
          desc: '一对一定制教学，时间灵活、进度可控',
          sort: 2,
          status: 'active',
          createdAt: new Date(),
        },
      })
    } catch (err) {
      // 并发创建时忽略
      console.error('[api] create default private course type failed', err)
    }
  }
}

/**
 * 列表里的课程类型名称可能是早期数据缺失，或课程类型改名后过期。
 * 这里以 courseTypes 当前名称优先，取不到时再回退到列表记录里的冗余字段。
 */
async function fillCourseTypeNames(list) {
  if (!list || !list.length) return list || []
  const types = await safeGet('courseTypes', { limit: 50 })
  const nameMap = {}
  types.forEach((t) => {
    nameMap[t._id] = t.name
  })
  return list.map((item) =>
    Object.assign({}, item, {
      courseTypeName: nameMap[item.courseTypeId] || item.courseTypeName || '',
    }),
  )
}

async function getCoachProfile(user) {
  const list = await safeGet('coaches', { where: { userId: user._id }, limit: 1 })
  return list[0] || null
}

const MS_DAY = 24 * 60 * 60 * 1000

/** 云端统一输出北京时间日期，避免前端处理 Date 序列化差异 */
function dateText(value) {
  if (!value) return ''
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Date(date.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

/** 只返回仍在生效的黑名单记录，永久封禁的 until 为空 */
async function getActiveCoachBlacklist(userId) {
  if (!userId) return null
  const list = await safeGet('coachBlacklist', {
    where: { userId, status: 'active' },
    limit: 20,
  })
  const now = Date.now()
  return (
    list.find((item) => {
      if (!item.until) return true
      const until = new Date(item.until).getTime()
      return Number.isFinite(until) && until > now
    }) || null
  )
}

function coachBlacklistView(record) {
  if (!record) return null
  const untilMs = record.until ? new Date(record.until).getTime() : 0
  const expired = Boolean(untilMs && untilMs <= Date.now())
  let statusText = '生效中'
  if (record.status === 'removed') statusText = '已解除'
  else if (expired) statusText = '已到期'
  return {
    _id: record._id,
    userId: record.userId,
    name: record.name || '',
    phone: record.phone || '',
    reason: record.reason || '',
    until: record.until || null,
    untilText: untilMs ? dateText(record.until) : '永久',
    daysLeft: untilMs ? Math.max(0, Math.ceil((untilMs - Date.now()) / MS_DAY)) : -1,
    status: record.status,
    statusText,
    createdAtText: dateText(record.createdAt),
  }
}

/**
 * 核销一节课：booking -> completed，同时事务扣减 1 节课时。
 * 只有 pending / confirmed 状态可以核销，防止重复扣课。
 */
async function completeBookingCore(bookingId, operatorId) {
  return db.runTransaction(async (transaction) => {
    const bookingRes = await transaction.collection('bookings').doc(bookingId).get()
    const booking = bookingRes.data
    if (!booking) throw new Error('约课记录不存在')
    if (!['pending', 'confirmed'].includes(booking.status)) {
      throw new Error('当前状态不能核销')
    }
    if (!booking.studentPackageId) {
      throw new Error('该课程没有关联课时包，无法扣课')
    }
    const pkgRes = await transaction.collection('studentPackages').doc(booking.studentPackageId).get()
    const pkg = pkgRes.data
    if (!pkg) throw new Error('课时包不存在')
    if (Number(pkg.remainLessons) <= 0) throw new Error('剩余课时不足，请先续费')

    await transaction.collection('studentPackages').doc(pkg._id).update({
      data: {
        remainLessons: Number(pkg.remainLessons) - 1,
        usedLessons: Number(pkg.usedLessons || 0) + 1,
        updatedAt: new Date(),
      },
    })
    await transaction.collection('bookings').doc(bookingId).update({
      data: {
        status: 'completed',
        completedAt: new Date(),
        completedBy: operatorId,
      },
    })
    return { remainLessons: Number(pkg.remainLessons) - 1 }
  })
}

/**
 * 教练 / 管理员取消预约：释放私教时段容量，不扣课时。
 * 已完成的课程不可在这里取消（需要先走退款 / 纠错流程）。
 */
async function cancelBookingCore(bookingId, operatorId, operatorRole) {
  return db.runTransaction(async (transaction) => {
    const fresh = await transaction.collection('bookings').doc(bookingId).get()
    const booking = fresh.data
    if (!booking) throw new Error('约课记录不存在')
    if (!['pending', 'confirmed'].includes(booking.status)) {
      throw new Error('当前状态不能取消')
    }
    await transaction.collection('bookings').doc(bookingId).update({
      data: {
        status: 'cancelled',
        cancelledAt: new Date(),
        cancelledBy: operatorId,
        cancelledByRole: operatorRole,
      },
    })
    if (booking.source === 'slot' && booking.slotId) {
      const slotRes = await transaction.collection('slots').doc(booking.slotId).get()
      if (slotRes.data) {
        await transaction.collection('slots').doc(booking.slotId).update({
          data: { booked: Math.max(0, Number(slotRes.data.booked) - 1) },
        })
      }
    }
    return { id: bookingId }
  })
}

async function myStudentIds(user) {
  const students = await safeGet('students', {
    where: { userId: user._id, status: 'active' },
    limit: 50,
  })
  return students.map((s) => s._id)
}

async function sumRemainLessons(studentIds) {
  if (!studentIds.length) return { activePackages: 0, remainLessons: 0, reminders: [] }
  const packages = await safeGet('studentPackages', {
    where: { studentId: _.in(studentIds), status: 'active' },
    limit: 100,
  })
  const settingsList = await safeGet('settings', { where: { key: 'rules' }, limit: 1 })
  const rules = settingsList[0] || {}
  const lowThreshold = Number(rules.lowLessonThreshold) || 3
  const warnDays = Number(rules.expireWarnDays) || 30
  const remainLessons = packages.reduce((sum, p) => sum + (Number(p.remainLessons) || 0), 0)
  const reminders = packages
    .filter((p) => {
      const days = Math.ceil(
        (new Date(p.expireDate + 'T23:59:59+08:00').getTime() - Date.now()) / 86400000,
      )
      return Number(p.remainLessons) <= lowThreshold || days <= warnDays
    })
    .map((p) => ({
      _id: p._id,
      studentName: p.studentName,
      packageName: p.packageName,
      remainLessons: Number(p.remainLessons) || 0,
      expireDate: p.expireDate,
      daysLeft: Math.ceil(
        (new Date(p.expireDate + 'T23:59:59+08:00').getTime() - Date.now()) / 86400000,
      ),
    }))
  return { activePackages: packages.length, remainLessons, reminders }
}

/* ==================== 业务处理 ==================== */

const handlers = {
  /* ---------- 顾客端 ---------- */

  'customer.updateProfile': async ({ user, payload }) => {
    const data = {}
    if (typeof payload.nickName === 'string') data.nickName = payload.nickName.trim().slice(0, 20)
    if (typeof payload.avatarUrl === 'string') data.avatarUrl = payload.avatarUrl
    if (typeof payload.phone === 'string') data.phone = payload.phone.trim().slice(0, 20)
    if (Object.keys(data).length) {
      await db.collection('users').doc(user._id).update({ data })
    }
    return Object.assign({}, user, data, { openid: undefined })
  },

  'customer.home': async ({ user }) => {
    const today = todayStr()
    const studentIds = await myStudentIds(user)

    const banners = await safeGet('banners', {
      where: { status: 'active' },
      orderBy: ['sort', 'asc'],
      limit: 5,
    })

    const campaigns = await safeGet('campaigns', {
      where: { status: 'active', endAt: _.gte(today) },
      orderBy: ['startAt', 'desc'],
      limit: 3,
    })

    let upcoming = []
    if (studentIds.length) {
      upcoming = await safeGet('bookings', {
        where: {
          studentId: _.in(studentIds),
          date: _.gte(today),
          status: _.in(['pending', 'confirmed']),
        },
        orderBy: ['date', 'asc'],
        limit: 5,
      })
    }

    const lessonSummary = await sumRemainLessons(studentIds)
    return { banners, campaigns, upcoming, lessonSummary }
  },

  'customer.myBookings': async ({ user, payload }) => {
    const studentIds = await myStudentIds(user)
    if (!studentIds.length) return { list: [] }
    const today = todayStr()
    const scope = payload.scope === 'history' ? 'history' : 'upcoming'
    const where = { studentId: _.in(studentIds) }
    if (scope === 'upcoming') {
      where.date = _.gte(today)
      where.status = _.in(['pending', 'confirmed'])
    } else {
      where.status = _.in(['completed', 'cancelled', 'no_show'])
    }
    const list = await safeGet('bookings', {
      where,
      orderBy: ['date', scope === 'upcoming' ? 'asc' : 'desc'],
      limit: 50,
    })
    return { list }
  },

  'customer.myPackages': async ({ user }) => {
    const studentIds = await myStudentIds(user)
    if (!studentIds.length) return { list: [] }
    const list = await safeGet('studentPackages', {
      where: { studentId: _.in(studentIds) },
      orderBy: ['expireDate', 'asc'],
      limit: 50,
    })
    return { list }
  },

  'customer.students': async ({ user }) => {
    const list = await safeGet('students', {
      where: { userId: user._id, status: 'active' },
      orderBy: ['createdAt', 'desc'],
      limit: 50,
    })
    return { list }
  },

  'customer.saveStudent': async ({ user, payload }) => {
    const name = String(payload.name || '').trim()
    if (!name) throw new Error('请填写学员姓名')
    const base = {
      name: name.slice(0, 20),
      gender: ['male', 'female'].includes(payload.gender) ? payload.gender : 'unknown',
      birthday: payload.birthday || '',
      level: String(payload.level || '').slice(0, 20),
      guardianPhone: String(payload.guardianPhone || '').slice(0, 20),
      note: String(payload.note || '').slice(0, 200),
      status: 'active',
      updatedAt: new Date(),
    }
    if (payload.id) {
      const existing = await safeGet('students', { where: { _id: payload.id }, limit: 1 })
      if (!existing.length || existing[0].userId !== user._id) throw new Error('学员不存在')
      await db.collection('students').doc(payload.id).update({ data: base })
      return { id: payload.id }
    }
    const added = await db.collection('students').add({
      data: Object.assign({ userId: user._id, createdAt: new Date() }, base),
    })
    return { id: added._id }
  },

  'customer.archiveStudent': async ({ user, payload }) => {
    const existing = await safeGet('students', { where: { _id: payload.id }, limit: 1 })
    if (!existing.length || existing[0].userId !== user._id) throw new Error('学员不存在')
    await db.collection('students').doc(payload.id).update({ data: { status: 'archived' } })
    return null
  },

  'customer.courseCatalog': async () => {
    await ensureDefaultCourseTypes()
    const courseTypes = await safeGet('courseTypes', {
      where: { status: 'active' },
      orderBy: ['sort', 'asc'],
      limit: 20,
    })
    const packages = await safeGet('packages', {
      where: { status: 'active' },
      orderBy: ['sort', 'asc'],
      limit: 50,
    })
    return { courseTypes, packages }
  },

  'customer.coaches': async () => {
    const list = await safeGet('coaches', {
      where: { status: 'active' },
      orderBy: ['sort', 'asc'],
      limit: 50,
    })
    return { list }
  },

  'customer.marketing': async () => {
    const today = todayStr()
    const banners = await safeGet('banners', {
      where: { status: 'active' },
      orderBy: ['sort', 'asc'],
      limit: 5,
    })
    const campaigns = await safeGet('campaigns', {
      where: { status: 'active', endAt: _.gte(today) },
      orderBy: ['startAt', 'desc'],
      limit: 20,
    })
    return { banners, campaigns }
  },



  /* ---------- 顾客端：订单 ---------- */
  'customer.createOrder': async ({ user, payload }) => {
    const studentId = payload.studentId
    const packageId = payload.packageId
    if (!studentId || !packageId) throw new Error('请选择学员和课包')

    const students = await safeGet('students', {
      where: { _id: studentId, userId: user._id, status: 'active' },
      limit: 1,
    })
    if (!students.length) throw new Error('学员不存在')
    const packages = await safeGet('packages', {
      where: { _id: packageId, status: 'active' },
      limit: 1,
    })
    if (!packages.length) throw new Error('课包已下架')
    const pkg = packages[0]
    const types = await safeGet('courseTypes', { where: { _id: pkg.courseTypeId }, limit: 1 })
    const courseType = types.length ? types[0].type : 'private'

    const orderNo = makeOrderNo()
    const now = new Date()
    const added = await db.collection('orders').add({
      data: {
        orderNo,
        userId: user._id,
        studentId,
        studentName: students[0].name,
        packageId,
        packageName: pkg.name,
        courseType,
        lessons: Number(pkg.lessons) || 0,
        validDays: Number(pkg.validDays) || 365,
        amount: Number(pkg.price) || 0,
        status: 'pending',
        payMethod: 'offline',
        remark: '',
        createdAt: now,
      },
    })
    return { id: added._id, orderNo }
  },

  'customer.myOrders': async ({ user }) => {
    const list = await safeGet('orders', {
      where: { userId: user._id },
      orderBy: ['createdAt', 'desc'],
      limit: 50,
    })
    return { list }
  },

  'customer.orderDetail': async ({ user, payload }) => {
    const list = await safeGet('orders', { where: { _id: payload.id }, limit: 1 })
    if (!list.length) throw new Error('订单不存在')
    if (list[0].userId !== user._id) throw new Error('没有权限查看该订单')
    return { order: list[0] }
  },

  'customer.submitOrderPayment': async ({ user, payload }) => {
    const list = await safeGet('orders', { where: { _id: payload.id }, limit: 1 })
    if (!list.length) throw new Error('订单不存在')
    const order = list[0]
    if (order.userId !== user._id) throw new Error('没有权限操作该订单')
    if (order.status !== 'pending') throw new Error('当前订单不需要提交付款')
    await db.collection('orders').doc(order._id).update({
      data: {
        status: 'reviewing',
        payMethod: 'offline',
        paymentSubmittedAt: new Date(),
        updatedAt: new Date(),
      },
    })
    return { id: order._id, status: 'reviewing' }
  },

  'customer.cancelOrder': async ({ user, payload }) => {
    const list = await safeGet('orders', { where: { _id: payload.id }, limit: 1 })
    if (!list.length) throw new Error('订单不存在')
    const order = list[0]
    if (order.userId !== user._id) throw new Error('没有权限操作该订单')
    if (order.status !== 'pending') throw new Error('当前状态不能取消')
    await db.collection('orders').doc(order._id).update({
      data: { status: 'cancelled', cancelledAt: new Date() },
    })
    return { id: order._id }
  },

  /**
   * 微信支付预留接口。
   * 接入商户号后在这里调用 cloud.cloudPay.unifiedOrder，返回支付参数。
   */
  'customer.payOrder': async () => {
    return {
      enabled: false,
      message: '微信支付尚未开通，请联系前台或教练完成付款',
    }
  },

  /* ---------- 管理端：订单 ---------- */
  'admin.orders': async ({ payload }) => {
    const where = {}
    if (payload.status) where.status = payload.status
    const list = await safeGet('orders', { where, orderBy: ['createdAt', 'desc'], limit: 200 })
    return { list }
  },

  'admin.confirmOrderPaid': async ({ user, payload }) => {
    const list = await safeGet('orders', { where: { _id: payload.id }, limit: 1 })
    if (!list.length) throw new Error('订单不存在')
    const order = list[0]
    if (!['pending', 'reviewing'].includes(order.status)) {
      throw new Error('该订单当前状态不能审核通过')
    }

    const startDate = todayStr()
    const expireDate = addDays(startDate, Number(order.validDays) || 365)
    const now = new Date()
    const result = await db.runTransaction(async (transaction) => {
      const fresh = await transaction.collection('orders').doc(order._id).get()
      if (!fresh.data || !['pending', 'reviewing'].includes(fresh.data.status)) {
        throw new Error('订单状态已变更，请刷新')
      }
      const pkgAdded = await transaction.collection('studentPackages').add({
        data: {
          studentId: order.studentId,
          studentName: order.studentName,
          packageId: order.packageId,
          packageName: order.packageName,
          courseType: order.courseType,
          totalLessons: Number(order.lessons) || 0,
          usedLessons: 0,
          remainLessons: Number(order.lessons) || 0,
          startDate,
          expireDate,
          price: Number(order.amount) || 0,
          status: 'active',
          recordedBy: user._id,
          orderId: order._id,
          purchasedAt: now,
          createdAt: now,
        },
      })
      await transaction.collection('orders').doc(order._id).update({
        data: {
          status: 'paid',
          paidAt: now,
          paidBy: user._id,
          reviewedAt: now,
          reviewedBy: user._id,
          packageRecordId: pkgAdded._id || pkgAdded.id,
        },
      })
      return { packageRecordId: pkgAdded._id || pkgAdded.id }
    })

    await db.collection('auditLogs').add({
      data: {
        operator: user._id,
        action: 'confirmOrderPaid',
        target: order._id,
        detail: { orderNo: order.orderNo, amount: order.amount },
        createdAt: now,
      },
    })
    return result
  },

  'admin.cancelOrder': async ({ user, payload }) => {
    const list = await safeGet('orders', { where: { _id: payload.id }, limit: 1 })
    if (!list.length) throw new Error('订单不存在')
    if (!['pending', 'reviewing'].includes(list[0].status)) throw new Error('当前状态不能取消')
    await db.collection('orders').doc(payload.id).update({
      data: { status: 'cancelled', cancelledAt: new Date(), cancelledBy: user._id },
    })
    return { id: payload.id }
  },

  'admin.rejectOrder': async ({ user, payload }) => {
    const list = await safeGet('orders', { where: { _id: payload.id }, limit: 1 })
    if (!list.length) throw new Error('订单不存在')
    const order = list[0]
    if (!['pending', 'reviewing'].includes(order.status)) throw new Error('当前状态不能驳回')
    const reason = String(payload.reason || '').trim().slice(0, 100)
    const now = new Date()
    await db.collection('orders').doc(order._id).update({
      data: {
        status: 'rejected',
        rejectReason: reason || '场馆审核未通过',
        reviewedAt: now,
        reviewedBy: user._id,
        updatedAt: now,
      },
    })
    await db.collection('auditLogs').add({
      data: {
        operator: user._id,
        action: 'rejectOrder',
        target: order._id,
        detail: { orderNo: order.orderNo, reason },
        createdAt: now,
      },
    })
    return { id: order._id, status: 'rejected' }
  },

  /* ---------- 顾客端：教练与时段 ---------- */

  'customer.coachDetail': async ({ payload }) => {
    const coaches = await safeGet('coaches', {
      where: { _id: payload.id, status: 'active' },
      limit: 1,
    })
    if (!coaches.length) throw new Error('教练不存在或已停用')
    return { coach: coaches[0] }
  },

  'customer.slots': async ({ payload }) => {
    const from = payload.fromDate && payload.fromDate >= todayStr() ? payload.fromDate : todayStr()
    const days = Math.min(30, Math.max(1, Number(payload.days) || 14))
    const to = addDays(from, days - 1)
    const where = {
      status: 'open',
      date: _.gte(from).and(_.lte(to)),
    }
    if (payload.coachId) where.coachId = payload.coachId
    const list = await safeGet('slots', { where, orderBy: ['date', 'asc'], limit: 300 })
    const available = list
      .filter((s) => Number(s.booked) < Number(s.capacity))
      .sort((a, b) => {
        if (a.date === b.date) return String(a.start).localeCompare(String(b.start))
        return String(a.date).localeCompare(String(b.date))
      })
    return { list: available, from, to }
  },

  /* ---------- 顾客端：学员可选课包 ---------- */

  'customer.studentOptions': async ({ user }) => {
    const students = await safeGet('students', {
      where: { userId: user._id, status: 'active' },
      orderBy: ['createdAt', 'desc'],
      limit: 50,
    })
    const ids = students.map((s) => s._id)
    let packages = []
    let reserved = []
    if (ids.length) {
      ;[packages, reserved] = await Promise.all([
        safeGet('studentPackages', {
          where: { studentId: _.in(ids), status: 'active' },
          limit: 300,
        }),
        safeGet('bookings', {
          where: {
            studentId: _.in(ids),
            type: 'private',
            status: _.in(['pending', 'confirmed']),
          },
          limit: 300,
        }),
      ])
    }
    const today = todayStr()
    return {
      list: students.map((s) => {
        const mine = packages.filter(
          (p) => p.studentId === s._id && p.expireDate >= today && Number(p.remainLessons) > 0,
        )
        const sumBy = (type) =>
          mine
            .filter((p) => p.courseType === type)
            .reduce((total, p) => total + (Number(p.remainLessons) || 0), 0)
        const reservedCount = reserved.filter((b) => b.studentId === s._id).length
        return Object.assign({}, s, {
          privateRemain: Math.max(0, sumBy('private') - reservedCount),
          longRemain: sumBy('long'),
        })
      }),
    }
  },

  /* ---------- 顾客端：私教约课 ---------- */

  'customer.createPrivateBooking': async ({ user, payload }) => {
    const slotId = payload.slotId
    const studentId = payload.studentId
    if (!slotId || !studentId) throw new Error('请选择学员和时段')

    const students = await safeGet('students', {
      where: { _id: studentId, userId: user._id, status: 'active' },
      limit: 1,
    })
    if (!students.length) throw new Error('学员不存在')
    const student = students[0]

    const slots = await safeGet('slots', { where: { _id: slotId }, limit: 1 })
    if (!slots.length) throw new Error('时段不存在')
    const slot = slots[0]
    if (slot.status !== 'open') throw new Error('该时段已关闭')
    const today = todayStr()
    if (slot.date < today) throw new Error('不能预约过去的时段')
    if (slot.date > addDays(today, 13)) throw new Error('只能预约未来 14 天内的时段')

    const packages = await safeGet('studentPackages', {
      where: { studentId, courseType: 'private', status: 'active' },
      limit: 20,
    })
    const usable = packages
      .filter((p) => Number(p.remainLessons) > 0 && p.expireDate >= today)
      .sort((a, b) => String(a.expireDate).localeCompare(String(b.expireDate)))[0]
    if (!usable) throw new Error('该学员没有可用的私教课时，请先联系前台购买课包')

    const duplicated = await safeGet('bookings', {
      where: {
        slotId,
        studentId,
        status: _.in(['pending', 'confirmed']),
      },
      limit: 1,
    })
    if (duplicated.length) throw new Error('该学员已经预约过这个时段')

    const bookingData = {
      type: 'private',
      source: 'slot',
      slotId,
      studentId,
      studentName: student.name,
      coachId: slot.coachId,
      coachName: slot.coachName,
      date: slot.date,
      start: slot.start,
      end: slot.end,
      status: 'pending',
      studentPackageId: usable._id,
      createdAt: new Date(),
    }

    const result = await db.runTransaction(async (transaction) => {
      const fresh = await transaction.collection('slots').doc(slotId).get()
      const freshSlot = fresh.data
      if (!freshSlot || freshSlot.status !== 'open') throw new Error('该时段已关闭')
      if (Number(freshSlot.booked) >= Number(freshSlot.capacity)) throw new Error('该时段已约满')
      await transaction.collection('slots').doc(slotId).update({
        data: { booked: Number(freshSlot.booked) + 1 },
      })
      const added = await transaction.collection('bookings').add({ data: bookingData })
      return { id: added._id || added.id }
    })

    return { id: result.id }
  },

  'customer.createPrivateBookings': async ({ user, payload }) => {
    const studentId = payload.studentId
    const slotIds = uniq(Array.isArray(payload.slotIds) ? payload.slotIds : [])
    if (!studentId || !slotIds.length) throw new Error('请选择学员和时段')
    if (slotIds.length > 20) throw new Error('一次最多预约 20 个时段')

    const students = await safeGet('students', {
      where: { _id: studentId, userId: user._id, status: 'active' },
      limit: 1,
    })
    if (!students.length) throw new Error('学员不存在')
    const student = students[0]

    const slots = await safeGet('slots', { where: { _id: _.in(slotIds) }, limit: 50 })
    if (slots.length !== slotIds.length) throw new Error('部分时段不存在，请刷新后重试')

    const today = todayStr()
    const maxDate = addDays(today, 13)
    slots.forEach((slot) => {
      const label = `${slot.date} ${slot.start}-${slot.end}`
      if (slot.status !== 'open') throw new Error(`${label} 已关闭`)
      if (slot.date < today) throw new Error('不能预约过去的时段')
      if (slot.date > maxDate) throw new Error('只能预约未来 14 天内的时段')
      if (Number(slot.booked) >= Number(slot.capacity)) throw new Error(`${label} 已约满`)
    })

    const sortedSlots = slots
      .slice()
      .sort((a, b) =>
        a.date === b.date
          ? String(a.start).localeCompare(String(b.start))
          : String(a.date).localeCompare(String(b.date)),
      )
    for (let i = 1; i < sortedSlots.length; i += 1) {
      const prev = sortedSlots[i - 1]
      const current = sortedSlots[i]
      if (prev.date === current.date && String(prev.end) > String(current.start)) {
        throw new Error('所选时段有重叠，请重新选择')
      }
    }

    const packages = await safeGet('studentPackages', {
      where: { studentId, courseType: 'private', status: 'active' },
      limit: 20,
    })
    const usablePackages = packages
      .filter((p) => Number(p.remainLessons) > 0 && p.expireDate >= today)
      .sort((a, b) => String(a.expireDate).localeCompare(String(b.expireDate)))
    const totalRemain = usablePackages.reduce((sum, p) => sum + (Number(p.remainLessons) || 0), 0)
    if (!usablePackages.length) throw new Error('该学员没有可用的私教课时，请先联系前台购买课包')
    const bookedCount = await safeCount('bookings', {
      studentId,
      type: 'private',
      status: _.in(['pending', 'confirmed']),
    })
    const availableLessons = totalRemain - bookedCount
    if (availableLessons < slotIds.length) {
      throw new Error(`该学员当前可约 ${Math.max(0, availableLessons)} 节，无法一次预约 ${slotIds.length} 个时段`)
    }

    // 一个订单可能跨多个课包，按到期时间从早到晚分配课时
    const allocations = []
    let packageCursor = 0
    let packageUsed = 0
    for (let i = 0; i < slotIds.length; i += 1) {
      while (
        packageCursor < usablePackages.length &&
        packageUsed >= (Number(usablePackages[packageCursor].remainLessons) || 0)
      ) {
        packageCursor += 1
        packageUsed = 0
      }
      const pkg = usablePackages[packageCursor]
      if (!pkg) throw new Error('可用课时不足，请刷新后重试')
      allocations.push(pkg._id)
      packageUsed += 1
    }

    const duplicated = await safeGet('bookings', {
      where: {
        studentId,
        slotId: _.in(slotIds),
        status: _.in(['pending', 'confirmed']),
      },
      limit: 50,
    })
    if (duplicated.length) throw new Error('部分时段已经预约，请刷新后重试')

    const slotMap = {}
    slots.forEach((slot) => {
      slotMap[slot._id] = slot
    })
    const now = new Date()
    const result = await db.runTransaction(async (transaction) => {
      const ids = []
      for (let index = 0; index < slotIds.length; index += 1) {
        const slotId = slotIds[index]
        const fresh = await transaction.collection('slots').doc(slotId).get()
        const freshSlot = fresh.data
        if (!freshSlot || freshSlot.status !== 'open') throw new Error('部分时段已关闭，请刷新')
        if (Number(freshSlot.booked) >= Number(freshSlot.capacity)) {
          throw new Error('部分时段已约满，请刷新')
        }
        await transaction.collection('slots').doc(slotId).update({
          data: { booked: Number(freshSlot.booked) + 1 },
        })
        const slot = slotMap[slotId]
        const added = await transaction.collection('bookings').add({
          data: {
            type: 'private',
            source: 'slot',
            slotId,
            studentId,
            studentName: student.name,
            coachId: slot.coachId,
            coachName: slot.coachName,
            date: slot.date,
            start: slot.start,
            end: slot.end,
            status: 'pending',
            studentPackageId: allocations[index],
            createdAt: now,
          },
        })
        ids.push(added._id || added.id)
      }
      return { ids, count: ids.length }
    })
    return result
  },

  /* ---------- 顾客端：长训班 ---------- */

  'customer.classes': async () => {
    const list = await safeGet('classes', {
      where: { status: 'active' },
      orderBy: ['createdAt', 'desc'],
      limit: 50,
    })
    const ids = list.map((c) => c._id)
    let enrolledMap = {}
    if (ids.length) {
      const enrollments = await safeGet('classEnrollments', {
        where: { classId: _.in(ids), status: 'active' },
        limit: 1000,
      })
      enrolledMap = enrollments.reduce((acc, e) => {
        acc[e.classId] = (acc[e.classId] || 0) + 1
        return acc
      }, {})
    }
    return {
      list: await fillCourseTypeNames(
        list.map((c) => Object.assign({}, c, { enrolled: enrolledMap[c._id] || 0 })),
      ),
    }
  },

  'customer.enrollClass': async ({ user, payload }) => {
    const classId = payload.classId
    const studentId = payload.studentId
    if (!classId || !studentId) throw new Error('请选择学员')

    const students = await safeGet('students', {
      where: { _id: studentId, userId: user._id, status: 'active' },
      limit: 1,
    })
    if (!students.length) throw new Error('学员不存在')
    const student = students[0]

    const classes = await safeGet('classes', { where: { _id: classId }, limit: 1 })
    if (!classes.length) throw new Error('班级不存在')
    const cls = classes[0]
    if (cls.status !== 'active') throw new Error('班级已停用')

    const duplicated = await safeGet('classEnrollments', {
      where: { classId, studentId, status: 'active' },
      limit: 1,
    })
    if (duplicated.length) throw new Error('该学员已经报名这个班级')

    const enrolled = await safeCount('classEnrollments', { classId, status: 'active' })
    if (enrolled >= (Number(cls.capacity) || 10)) throw new Error('班级名额已满')

    const today = todayStr()
    const packages = await safeGet('studentPackages', {
      where: { studentId, courseType: 'long', status: 'active' },
      limit: 20,
    })
    const usable = packages
      .filter((p) => Number(p.remainLessons) > 0 && p.expireDate >= today)
      .sort((a, b) => String(a.expireDate).localeCompare(String(b.expireDate)))[0]
    if (!usable) throw new Error('该学员没有可用的长训课时，请先联系前台购买课包')

    const now = new Date()
    const enrollment = await db.collection('classEnrollments').add({
      data: {
        classId,
        className: cls.name,
        studentId,
        studentName: student.name,
        studentPackageId: usable._id,
        status: 'active',
        createdBy: user._id,
        createdAt: now,
      },
    })

    // 生成未来 4 周的课次，便于课表展示与教练核销
    const schedules = cls.schedules || []
    const start = cls.startDate && cls.startDate > today ? cls.startDate : today
    const dates = eachDate(start, addDays(today, 28))
    const bookings = []
    for (const date of dates) {
      const wd = new Date(date + 'T00:00:00Z').getUTCDay() || 7
      const schedule = schedules.find((s) => Number(s.weekday) === wd)
      if (schedule) {
        bookings.push({
          type: 'long',
          source: 'class',
          classId,
          studentId,
          studentName: student.name,
          coachId: cls.coachId,
          coachName: cls.coachName,
          date,
          start: schedule.start,
          end: schedule.end,
          status: 'confirmed',
          studentPackageId: usable._id,
          createdAt: now,
        })
      }
    }
    if (bookings.length) {
      await db.collection('bookings').add({ data: bookings.slice(0, 12) })
    }

    return { id: enrollment._id, bookingCount: Math.min(bookings.length, 12) }
  },

  /* ---------- 顾客端：约课详情与取消 ---------- */

  'customer.bookingDetail': async ({ user, payload }) => {
    const bookings = await safeGet('bookings', { where: { _id: payload.id }, limit: 1 })
    if (!bookings.length) throw new Error('约课记录不存在')
    const booking = bookings[0]
    const students = await safeGet('students', {
      where: { _id: booking.studentId, userId: user._id },
      limit: 1,
    })
    if (!students.length) throw new Error('没有权限查看该记录')

    const reviews = await safeGet('reviews', {
      where: { bookingId: booking._id },
      orderBy: ['createdAt', 'desc'],
      limit: 5,
    })
    return { booking, reviews }
  },

  'customer.cancelBooking': async ({ user, payload }) => {
    const bookings = await safeGet('bookings', { where: { _id: payload.id }, limit: 1 })
    if (!bookings.length) throw new Error('约课记录不存在')
    const booking = bookings[0]

    const students = await safeGet('students', {
      where: { _id: booking.studentId, userId: user._id },
      limit: 1,
    })
    if (!students.length) throw new Error('没有权限操作该记录')
    if (!['pending', 'confirmed'].includes(booking.status)) throw new Error('当前状态不能取消')

    const settingsList = await safeGet('settings', { where: { key: 'rules' }, limit: 1 })
    const cancelHours = settingsList.length ? Number(settingsList[0].cancelHours) || 0 : 24
    const startTs = dateTimeTs(booking.date, booking.start)
    if (Date.now() + cancelHours * 3600 * 1000 > startTs) {
      throw new Error(`开课前 ${cancelHours} 小时内不能自行取消，请联系场馆`)
    }

    await db.runTransaction(async (transaction) => {
      const fresh = await transaction.collection('bookings').doc(booking._id).get()
      if (!fresh.data || !['pending', 'confirmed'].includes(fresh.data.status)) {
        throw new Error('当前状态不能取消')
      }
      await transaction.collection('bookings').doc(booking._id).update({
        data: { status: 'cancelled', cancelledAt: new Date(), cancelledBy: user._id },
      })
      if (fresh.data.source === 'slot' && fresh.data.slotId) {
        const slotRes = await transaction.collection('slots').doc(fresh.data.slotId).get()
        if (slotRes.data) {
          await transaction.collection('slots').doc(fresh.data.slotId).update({
            data: { booked: Math.max(0, Number(slotRes.data.booked) - 1) },
          })
        }
      }
    })

    return { id: booking._id }
  },

  'customer.campaignDetail': async ({ payload }) => {
    const list = await safeGet('campaigns', { where: { _id: payload.id }, limit: 1 })
    if (!list.length) throw new Error('活动不存在')
    return { campaign: list[0] }
  },


  'customer.myReviews': async ({ user, payload }) => {
    const ids = await myStudentIds(user)
    if (!ids.length) return { list: [] }
    const where = { studentId: _.in(ids) }
    if (payload.studentId && ids.includes(payload.studentId)) where.studentId = payload.studentId
    const reviews = await safeGet('reviews', {
      where,
      orderBy: ['createdAt', 'desc'],
      limit: 50,
    })
    const bookingIds = uniq(reviews.map((r) => r.bookingId))
    let bookingMap = {}
    if (bookingIds.length) {
      const bookings = await safeGet('bookings', {
        where: { _id: _.in(bookingIds) },
        limit: 100,
      })
      bookingMap = bookings.reduce((acc, b) => {
        acc[b._id] = b
        return acc
      }, {})
    }
    return {
      list: reviews.map((r) => {
        const booking = bookingMap[r.bookingId] || {}
        return Object.assign({}, r, {
          date: r.date || booking.date || '',
          start: r.start || booking.start || '',
          end: r.end || booking.end || '',
        })
      }),
    }
  },

  'customer.packageHistory': async ({ user, payload }) => {
    const ids = await myStudentIds(user)
    if (!ids.length) return { list: [] }
    const where = { studentId: _.in(ids) }
    if (payload.studentId && ids.includes(payload.studentId)) where.studentId = payload.studentId
    const list = await safeGet('studentPackages', {
      where,
      orderBy: ['createdAt', 'desc'],
      limit: 100,
    })
    return { list }
  },

  /* ---------- 管理端：营销 ---------- */
  'admin.banners': async () => {
    const list = await safeGet('banners', { orderBy: ['sort', 'asc'], limit: 100 })
    return { list }
  },

  'admin.saveBanner': async ({ payload }) => {
    const image = String(payload.image || '')
    if (!image) throw new Error('请上传轮播图片')
    const data = {
      title: String(payload.title || '').slice(0, 40),
      image,
      link: String(payload.link || '').slice(0, 200),
      sort: Number(payload.sort) || 100,
      status: payload.status === 'inactive' ? 'inactive' : 'active',
      startAt: payload.startAt || todayStr(),
      endAt: payload.endAt || addDays(todayStr(), 365),
      updatedAt: new Date(),
    }
    if (payload.id) {
      await db.collection('banners').doc(payload.id).update({ data })
      return { id: payload.id }
    }
    const added = await db.collection('banners').add({
      data: Object.assign({ createdAt: new Date() }, data),
    })
    return { id: added._id }
  },

  'admin.deleteBanner': async ({ payload }) => {
    await db.collection('banners').doc(payload.id).remove()
    return null
  },

  'admin.campaigns': async () => {
    const list = await safeGet('campaigns', { orderBy: ['createdAt', 'desc'], limit: 100 })
    return { list }
  },

  'admin.saveCampaign': async ({ payload }) => {
    const title = String(payload.title || '').trim()
    if (!title) throw new Error('请填写活动标题')
    const data = {
      title: title.slice(0, 60),
      cover: String(payload.cover || ''),
      summary: String(payload.summary || '').slice(0, 120),
      content: String(payload.content || '').slice(0, 2000),
      startAt: payload.startAt || todayStr(),
      endAt: payload.endAt || addDays(todayStr(), 30),
      status: payload.status === 'inactive' ? 'inactive' : 'active',
      updatedAt: new Date(),
    }
    if (payload.id) {
      await db.collection('campaigns').doc(payload.id).update({ data })
      return { id: payload.id }
    }
    const added = await db.collection('campaigns').add({
      data: Object.assign({ createdAt: new Date() }, data),
    })
    return { id: added._id }
  },

  'admin.deleteCampaign': async ({ payload }) => {
    await db.collection('campaigns').doc(payload.id).remove()
    return null
  },

  /* ---------- 教练端 ---------- */

  'coach.workbench': async ({ user }) => {
    const today = todayStr()
    const profiles = await safeGet('coaches', { where: { userId: user._id }, limit: 1 })
    const profile = profiles[0]
    if (!profile) {
      return {
        needProfile: true,
        todayCount: 0,
        pendingCount: 0,
        reviewCount: 0,
        students: 0,
        todayBookings: [],
      }
    }

    const todayBookings = await safeGet('bookings', {
      where: {
        coachId: profile._id,
        date: today,
        status: _.in(['confirmed', 'completed']),
      },
      orderBy: ['start', 'asc'],
      limit: 20,
    })
    const pendingCount = await safeCount('bookings', { coachId: profile._id, status: 'pending' })

    const recentForReview = await safeGet('bookings', {
      where: { coachId: profile._id, status: _.in(['confirmed', 'completed']) },
      orderBy: ['date', 'desc'],
      limit: 50,
    })
    let reviewCount = 0
    if (recentForReview.length) {
      const reviewed = await safeGet('reviews', {
        where: { bookingId: _.in(recentForReview.map((b) => b._id)) },
        limit: 100,
      })
      const reviewedIds = new Set(reviewed.map((r) => r.bookingId))
      reviewCount = recentForReview.filter((b) => !reviewedIds.has(b._id)).length
    }

    const allBookings = await safeGet('bookings', { where: { coachId: profile._id }, limit: 100 })
    const students = uniq(allBookings.map((b) => b.studentId)).length

    return {
      needProfile: false,
      coach: profile,
      todayCount: todayBookings.length,
      pendingCount,
      reviewCount,
      students,
      todayBookings,
    }
  },


  'coach.bookings': async ({ user, payload }) => {
    const profile = await getCoachProfile(user)
    if (!profile) return { needProfile: true, list: [], students: [], slots: [], from: '', to: '' }

    const date = payload.date || todayStr()
    const scope = payload.scope === 'week' ? 'week' : 'day'
    let from = date
    let to = date
    if (scope === 'week') {
      const day = new Date(date + 'T00:00:00Z')
      const wd = day.getUTCDay() === 0 ? 7 : day.getUTCDay()
      from = addDays(date, 1 - wd)
      to = addDays(from, 6)
    }
    const where = {
      coachId: profile._id,
      date: _.gte(from).and(_.lte(to)),
    }
    if (payload.status) where.status = payload.status
    if (payload.type === 'private' || payload.type === 'long') where.type = payload.type
    const list = await safeGet('bookings', {
      where,
      orderBy: ['date', 'asc'],
      limit: 300,
    })
    list.sort((a, b) => {
      if (a.date === b.date) return String(a.start).localeCompare(String(b.start))
      return String(a.date).localeCompare(String(b.date))
    })

    // 学员筛选选项来自「当前日期 + 状态 + 课程类型」下的全部预约，
    // 这样选中某个学员后，选项不会随筛选结果消失。
    const studentMap = {}
    list.forEach((item) => {
      if (item.studentId && !studentMap[item.studentId]) {
        studentMap[item.studentId] = {
          _id: item.studentId,
          name: item.studentName || '学员',
        }
      }
    })
    const students = Object.values(studentMap).sort((a, b) => a.name.localeCompare(b.name))

    let result = list
    if (payload.studentId) {
      result = result.filter((b) => b.studentId === payload.studentId)
    }
    if (payload.needsReview) {
      if (result.length) {
        const reviewed = await safeGet('reviews', {
          where: { bookingId: _.in(result.map((b) => b._id)) },
          limit: 300,
        })
        const reviewedIds = new Set(reviewed.map((r) => r.bookingId))
        result = result.filter(
          (b) => ['confirmed', 'completed'].includes(b.status) && !reviewedIds.has(b._id),
        )
      } else {
        result = []
      }
    }

    const slots = await safeGet('slots', {
      where: {
        coachId: profile._id,
        date: _.gte(from).and(_.lte(to)),
      },
      orderBy: ['date', 'asc'],
      limit: 300,
    })
    slots.sort((a, b) => {
      if (a.date === b.date) return String(a.start).localeCompare(String(b.start))
      return String(a.date).localeCompare(String(b.date))
    })
    return { needProfile: false, list: result, students, slots, from, to }
  },

  'coach.bookingDetail': async ({ user, payload }) => {
    const profile = await getCoachProfile(user)
    if (!profile) throw new Error('请先完成教练认证')
    const bookings = await safeGet('bookings', { where: { _id: payload.id }, limit: 1 })
    if (!bookings.length) throw new Error('约课记录不存在')
    if (bookings[0].coachId !== profile._id) throw new Error('只能查看自己的课程')
    const reviews = await safeGet('reviews', { where: { bookingId: payload.id }, limit: 1 })
    return { booking: bookings[0], review: reviews[0] || null, coachName: profile.name }
  },

  'coach.confirmBooking': async ({ user, payload }) => {
    const profile = await getCoachProfile(user)
    if (!profile) throw new Error('请先完成教练认证')
    const bookings = await safeGet('bookings', { where: { _id: payload.id }, limit: 1 })
    if (!bookings.length) throw new Error('约课记录不存在')
    const booking = bookings[0]
    if (booking.coachId !== profile._id) throw new Error('只能操作自己的课程')
    if (booking.status !== 'pending') throw new Error('当前状态不能确认')
    await db.collection('bookings').doc(booking._id).update({
      data: { status: 'confirmed', confirmedAt: new Date() },
    })
    return { id: booking._id }
  },

  'coach.batchConfirmBookings': async ({ user, payload }) => {
    const profile = await getCoachProfile(user)
    if (!profile) throw new Error('请先完成教练认证')
    const ids = uniq(Array.isArray(payload.ids) ? payload.ids.map((id) => String(id)) : [])
    if (!ids.length) throw new Error('请选择要确认的课程')
    if (ids.length > 100) throw new Error('一次最多确认 100 节课，请分批操作')
    const bookings = await safeGet('bookings', { where: { _id: _.in(ids) }, limit: 100 })
    if (bookings.length !== ids.length) throw new Error('部分课程不存在，请刷新后重试')
    if (bookings.some((b) => b.coachId !== profile._id)) throw new Error('只能确认自己的课程')
    if (bookings.some((b) => b.status !== 'pending')) {
      throw new Error('只能确认待确认状态的课程，请刷新后重试')
    }
    const now = new Date()
    const res = await db
      .collection('bookings')
      .where({ _id: _.in(ids), coachId: profile._id, status: 'pending' })
      .update({ data: { status: 'confirmed', confirmedAt: now } })
    const updated = res.stats ? res.stats.updated : ids.length
    return { count: updated }
  },

  'coach.cancelBooking': async ({ user, payload }) => {
    const profile = await getCoachProfile(user)
    if (!profile) throw new Error('请先完成教练认证')
    const bookings = await safeGet('bookings', { where: { _id: payload.id }, limit: 1 })
    if (!bookings.length) throw new Error('约课记录不存在')
    if (bookings[0].coachId !== profile._id) throw new Error('只能操作自己的课程')
    return cancelBookingCore(payload.id, user._id, 'coach')
  },

  'coach.completeBooking': async ({ user, payload }) => {
    const profile = await getCoachProfile(user)
    if (!profile) throw new Error('请先完成教练认证')
    const bookings = await safeGet('bookings', { where: { _id: payload.id }, limit: 1 })
    if (!bookings.length) throw new Error('约课记录不存在')
    if (bookings[0].coachId !== profile._id) throw new Error('只能操作自己的课程')
    const reviews = await safeGet('reviews', { where: { bookingId: payload.id }, limit: 1 })
    if (!reviews.length) throw new Error('请先完成本节课评，再核销扣课')
    return completeBookingCore(payload.id, user._id)
  },

  'coach.saveReview': async ({ user, payload }) => {
    const profile = await getCoachProfile(user)
    if (!profile) throw new Error('请先完成教练认证')
    const content = String(payload.content || '').trim()
    if (!content) throw new Error('请填写课评内容')
    if (content.length > 500) throw new Error('课评不能超过 500 字')

    const bookings = await safeGet('bookings', { where: { _id: payload.bookingId }, limit: 1 })
    if (!bookings.length) throw new Error('约课记录不存在')
    const booking = bookings[0]
    if (booking.coachId !== profile._id) throw new Error('只能评价自己的课程')
    if (!['confirmed', 'completed'].includes(booking.status)) {
      throw new Error('课程尚未开始，不能写课评')
    }

    const data = {
      bookingId: booking._id,
      studentId: booking.studentId,
      studentName: booking.studentName,
      coachId: profile._id,
      coachName: profile.name,
      date: booking.date,
      start: booking.start,
      end: booking.end,
      content,
      rating: Math.min(5, Math.max(1, Number(payload.rating) || 5)),
      tags: Array.isArray(payload.tags) ? payload.tags.slice(0, 6) : [],
      updatedAt: new Date(),
    }
    const existing = await safeGet('reviews', { where: { bookingId: booking._id }, limit: 1 })
    let id
    if (existing.length) {
      id = existing[0]._id
      await db.collection('reviews').doc(id).update({ data })
    } else {
      const added = await db.collection('reviews').add({
        data: Object.assign({ createdAt: new Date() }, data),
      })
      id = added._id
    }
    await db.collection('bookings').doc(booking._id).update({ data: { reviewed: true } })
    return { id }
  },

  'coach.reviewDetail': async ({ user, payload }) => {
    const profile = await getCoachProfile(user)
    if (!profile) throw new Error('请先完成教练认证')
    const list = await safeGet('reviews', {
      where: { bookingId: payload.bookingId },
      limit: 1,
    })
    return { review: list[0] || null, coachName: profile.name }
  },

  'coach.students': async ({ user }) => {
    const profile = await getCoachProfile(user)
    if (!profile) return { needProfile: true, list: [] }

    const bookings = await safeGet('bookings', { where: { coachId: profile._id }, limit: 1000 })
    const studentIds = uniq(bookings.map((b) => b.studentId))
    if (!studentIds.length) return { needProfile: false, list: [] }

    const students = await safeGet('students', { where: { _id: _.in(studentIds) }, limit: 100 })
    const packages = await safeGet('studentPackages', {
      where: { studentId: _.in(studentIds) },
      limit: 500,
    })
    const settingsList = await safeGet('settings', { where: { key: 'rules' }, limit: 1 })
    const rules = settingsList[0] || {}
    const lowThreshold = Number(rules.lowLessonThreshold) || 3
    const warnDays = Number(rules.expireWarnDays) || 30
    const today = todayStr()

    const list = students.map((student) => {
      const active = packages.filter(
        (p) => p.studentId === student._id && p.status === 'active',
      )
      const remainLessons = active.reduce((sum, p) => sum + (Number(p.remainLessons) || 0), 0)
      const nextExpire = active
        .map((p) => p.expireDate)
        .filter(Boolean)
        .sort()[0] || ''
      const lessons = bookings.filter(
        (b) => b.studentId === student._id && b.status === 'completed',
      )
      const lastLessonDate = lessons.map((b) => b.date).sort().pop() || ''
      const daysLeft = nextExpire
        ? Math.ceil((new Date(nextExpire + 'T23:59:59+08:00').getTime() - Date.now()) / 86400000)
        : 9999
      return Object.assign({}, student, {
        remainLessons,
        packageCount: active.length,
        nextExpire,
        lastLessonDate,
        needRenew:
          remainLessons <= lowThreshold ||
          (nextExpire && nextExpire >= today && daysLeft <= warnDays) ||
          (nextExpire && nextExpire < today),
        daysLeft,
      })
    })
    list.sort((a, b) => {
      if (a.needRenew !== b.needRenew) return a.needRenew ? -1 : 1
      return a.name.localeCompare(b.name)
    })
    return { needProfile: false, list }
  },

  'coach.studentDetail': async ({ user, payload }) => {
    const profile = await getCoachProfile(user)
    if (!profile) throw new Error('请先完成教练认证')
    const students = await safeGet('students', { where: { _id: payload.id }, limit: 1 })
    if (!students.length) throw new Error('学员不存在')

    const packages = await safeGet('studentPackages', {
      where: { studentId: payload.id },
      orderBy: ['createdAt', 'desc'],
      limit: 50,
    })
    const bookings = await safeGet('bookings', {
      where: { coachId: profile._id, studentId: payload.id },
      orderBy: ['date', 'desc'],
      limit: 20,
    })
    const reviews = await safeGet('reviews', {
      where: { coachId: profile._id, studentId: payload.id },
      orderBy: ['createdAt', 'desc'],
      limit: 10,
    })
    return { student: students[0], packages, bookings, reviews }
  },

  'customer.coachApplication': async ({ user }) => {
    const profiles = await safeGet('coaches', { where: { userId: user._id }, limit: 1 })
    const profile = profiles[0] || null
    const applications = await safeGet('coachApplications', {
      where: { userId: user._id },
      orderBy: ['createdAt', 'desc'],
      limit: 1,
    })
    const application = applications[0] || null
    const blacklist = await getActiveCoachBlacklist(user._id)
    return {
      role: user.role,
      isCoach: user.role === 'coach' || user.role === 'admin',
      profile: profile
        ? {
            _id: profile._id,
            name: profile.name || '',
            phone: profile.phone || '',
            avatar: profile.avatar || '',
            tags: profile.tags || [],
            intro: profile.intro || '',
            years: Number(profile.years) || 0,
            status: profile.status || 'active',
          }
        : null,
      application: application
        ? {
            _id: application._id,
            name: application.name || '',
            phone: application.phone || '',
            avatar: application.avatar || '',
            years: Number(application.years) || 0,
            tags: application.tags || [],
            intro: application.intro || '',
            status: application.status || 'pending',
            rejectReason: application.rejectReason || '',
            createdAtText: dateText(application.createdAt),
            updatedAtText: dateText(application.updatedAt),
          }
        : null,
      blacklist: coachBlacklistView(blacklist),
    }
  },

  'customer.submitCoachApplication': async ({ user, payload }) => {
    if (user.role === 'admin') throw new Error('管理员无需申请教练')
    const name = String(payload.name || '').trim()
    if (!name) throw new Error('请填写教练姓名')
    const phone = String(payload.phone || '').trim().slice(0, 20)
    const years = Math.max(0, Math.min(60, Number(payload.years) || 0))
    const intro = String(payload.intro || '').trim().slice(0, 300)
    const tags = Array.isArray(payload.tags)
      ? uniq(payload.tags.map((tag) => String(tag).trim().slice(0, 12))).slice(0, 6)
      : []

    const blacklist = await getActiveCoachBlacklist(user._id)
    if (blacklist) {
      const untilText = blacklist.until ? dateText(blacklist.until) : '永久'
      throw new Error(`您已被列入教练黑名单（${untilText}），暂时无法申请`)
    }

    const profiles = await safeGet('coaches', { where: { userId: user._id }, limit: 1 })
    if (profiles.length && user.role === 'coach' && profiles[0].status !== 'inactive') {
      throw new Error('您已是认证教练')
    }

    const existing = await safeGet('coachApplications', {
      where: { userId: user._id },
      orderBy: ['createdAt', 'desc'],
      limit: 1,
    })
    const now = new Date()
    const data = {
      name: name.slice(0, 20),
      phone,
      avatar: user.avatarUrl || '',
      years,
      tags,
      intro,
      status: 'pending',
      rejectReason: '',
      updatedAt: now,
    }
    let id
    if (existing.length) {
      id = existing[0]._id
      await db.collection('coachApplications').doc(id).update({ data })
    } else {
      const added = await db.collection('coachApplications').add({
        data: Object.assign({ userId: user._id, createdAt: now }, data),
      })
      id = added._id
    }
    return { id, status: 'pending' }
  },

  'customer.redeemCoachInvite': async ({ user, payload }) => {
    const blacklist = await getActiveCoachBlacklist(user._id)
    if (blacklist) {
      const untilText = blacklist.until ? dateText(blacklist.until) : '永久'
      throw new Error(`您已被列入教练黑名单（${untilText}），暂时无法认证`)
    }
    const code = String(payload.code || '').trim().toUpperCase()
    if (!code) throw new Error('请输入邀请码')
    const invites = await safeGet('inviteCodes', {
      where: { code, status: 'active' },
      limit: 1,
    })
    const invite = invites[0]
    if (!invite) throw new Error('邀请码无效或已被使用')
    if (invite.role !== 'coach') throw new Error('该邀请码不可用于教练认证')

    const name = String(payload.name || user.nickName || '教练').slice(0, 20)
    const now = new Date()
    // 管理员认证教练时保留管理员身份，避免被降级
    if (user.role !== 'admin') {
      await db.collection('users').doc(user._id).update({ data: { role: 'coach', updatedAt: now } })
    }

    const existingProfiles = await safeGet('coaches', { where: { userId: user._id }, limit: 1 })
    let coachId
    if (existingProfiles.length) {
      coachId = existingProfiles[0]._id
      await db.collection('coaches').doc(coachId).update({
        data: { name, status: 'active', updatedAt: now },
      })
    } else {
      const added = await db.collection('coaches').add({
        data: {
          userId: user._id,
          name,
          avatar: user.avatarUrl || '',
          tags: [],
          intro: '',
          years: 0,
          sort: 100,
          status: 'active',
          createdAt: now,
        },
      })
      coachId = added._id
    }

    await db.collection('inviteCodes').doc(invite._id).update({
      data: { status: 'used', usedBy: user._id, usedAt: now },
    })

    return { role: user.role === 'admin' ? 'admin' : 'coach', coachId, name }
  },


  /* ---------- 管理端：教练 ---------- */
  'admin.coaches': async ({ payload }) => {
    const where = {}
    if (payload.keyword) {
      where.name = db.RegExp({ regexp: String(payload.keyword).trim(), options: 'i' })
    }
    const list = await safeGet('coaches', { where, orderBy: ['sort', 'asc'], limit: 100 })
    return { list }
  },

  'admin.saveCoach': async ({ payload }) => {
    const name = String(payload.name || '').trim()
    if (!name) throw new Error('请填写教练姓名')
    const data = {
      name: name.slice(0, 20),
      avatar: String(payload.avatar || ''),
      phone: String(payload.phone || '').trim().slice(0, 20),
      tags: Array.isArray(payload.tags) ? payload.tags.slice(0, 6) : [],
      intro: String(payload.intro || '').slice(0, 300),
      years: Number(payload.years) || 0,
      sort: Number(payload.sort) || 100,
      status: payload.status === 'inactive' ? 'inactive' : 'active',
      updatedAt: new Date(),
    }
    if (payload.id) {
      if (data.status === 'active') {
        const existing = await safeGet('coaches', { where: { _id: payload.id }, limit: 1 })
        if (existing.length && existing[0].userId) {
          const blacklist = await getActiveCoachBlacklist(existing[0].userId)
          if (blacklist) throw new Error('该教练仍在黑名单中，不能设为在职')
        }
      }
      await db.collection('coaches').doc(payload.id).update({ data })
      return { id: payload.id }
    }
    const added = await db.collection('coaches').add({
      data: Object.assign({ userId: payload.userId || '', createdAt: new Date() }, data),
    })
    return { id: added._id }
  },

  'admin.coachApplications': async ({ payload }) => {
    const where = {}
    const status = payload.status
    if (['pending', 'approved', 'rejected'].includes(status)) where.status = status
    const list = await safeGet('coachApplications', {
      where,
      orderBy: ['createdAt', 'desc'],
      limit: 100,
    })
    const pendingCount = await safeCount('coachApplications', { status: 'pending' })
    return {
      list: list.map((item) =>
        Object.assign({}, item, {
          years: Number(item.years) || 0,
          tags: item.tags || [],
          createdText: dateText(item.createdAt),
          reviewedText: dateText(item.reviewedAt),
        }),
      ),
      pendingCount,
    }
  },

  'admin.reviewCoachApplication': async ({ user, payload }) => {
    const apps = await safeGet('coachApplications', { where: { _id: payload.id }, limit: 1 })
    if (!apps.length) throw new Error('申请不存在')
    const application = apps[0]
    if (application.status !== 'pending') throw new Error('该申请已处理')

    const users = await safeGet('users', { where: { _id: application.userId }, limit: 1 })
    if (!users.length) throw new Error('申请人不存在')
    const target = users[0]
    const now = new Date()

    if (payload.approve !== true) {
      const reason = String(payload.reason || '').trim().slice(0, 100)
      await db.collection('coachApplications').doc(application._id).update({
        data: {
          status: 'rejected',
          rejectReason: reason || '未通过审核',
          reviewedAt: now,
          reviewedBy: user._id,
          updatedAt: now,
        },
      })
      await db.collection('auditLogs').add({
        data: {
          operator: user._id,
          action: 'rejectCoachApplication',
          target: target._id,
          detail: { applicationId: application._id, reason },
          createdAt: now,
        },
      })
      return { status: 'rejected' }
    }

    if (target.status === 'disabled') throw new Error('该账号已停用，不能通过申请')
    const blacklist = await getActiveCoachBlacklist(target._id)
    if (blacklist) throw new Error('该用户已被列入教练黑名单，不能通过申请')

    const profiles = await safeGet('coaches', { where: { userId: target._id }, limit: 1 })
    const profileData = {
      userId: target._id,
      name: String(application.name || target.nickName || '教练').slice(0, 20),
      avatar: application.avatar || target.avatarUrl || '',
      phone: application.phone || target.phone || '',
      tags: Array.isArray(application.tags) ? application.tags.slice(0, 6) : [],
      intro: String(application.intro || '').slice(0, 300),
      years: Number(application.years) || 0,
      status: 'active',
      updatedAt: now,
    }
    let coachId
    if (profiles.length) {
      coachId = profiles[0]._id
      profileData.sort = Number(profiles[0].sort) || 100
      await db.collection('coaches').doc(coachId).update({ data: profileData })
    } else {
      const added = await db.collection('coaches').add({
        data: Object.assign({ sort: 100, createdAt: now }, profileData),
      })
      coachId = added._id
    }

    const userUpdate = { updatedAt: now }
    if (target.role !== 'admin') userUpdate.role = 'coach'
    if (!target.phone && application.phone) userUpdate.phone = application.phone
    if (!target.nickName && application.name) userUpdate.nickName = application.name
    if (Object.keys(userUpdate).length > 1) {
      await db.collection('users').doc(target._id).update({ data: userUpdate })
    }
    await db.collection('coachApplications').doc(application._id).update({
      data: {
        status: 'approved',
        rejectReason: '',
        reviewedAt: now,
        reviewedBy: user._id,
        updatedAt: now,
      },
    })
    await db.collection('auditLogs').add({
      data: {
        operator: user._id,
        action: 'approveCoachApplication',
        target: target._id,
        detail: { applicationId: application._id, coachId },
        createdAt: now,
      },
    })
    return { status: 'approved', role: target.role === 'admin' ? 'admin' : 'coach', coachId }
  },

  'admin.coachBlacklist': async () => {
    const list = await safeGet('coachBlacklist', { orderBy: ['createdAt', 'desc'], limit: 100 })
    return { list: list.map(coachBlacklistView).filter(Boolean) }
  },

  'admin.blacklistCoachUser': async ({ user, payload }) => {
    const users = await safeGet('users', { where: { _id: payload.userId }, limit: 1 })
    if (!users.length) throw new Error('用户不存在')
    const target = users[0]
    if (target.role === 'admin') throw new Error('不能拉黑管理员')

    const days = Math.max(0, Math.min(3650, Number(payload.days) || 0))
    const now = new Date()
    const until = days > 0 ? new Date(now.getTime() + days * MS_DAY) : null
    const reason = String(payload.reason || '').trim().slice(0, 200)
    const latestApps = await safeGet('coachApplications', {
      where: { userId: target._id },
      orderBy: ['createdAt', 'desc'],
      limit: 1,
    })
    const latestApp = latestApps[0] || null
    const existing = await safeGet('coachBlacklist', {
      where: { userId: target._id, status: 'active' },
      limit: 1,
    })
    const data = {
      userId: target._id,
      name: target.nickName || (latestApp && latestApp.name) || '',
      phone: target.phone || (latestApp && latestApp.phone) || '',
      reason,
      until,
      status: 'active',
      updatedAt: now,
      updatedBy: user._id,
    }
    let id
    if (existing.length) {
      id = existing[0]._id
      await db.collection('coachBlacklist').doc(id).update({ data })
    } else {
      const added = await db.collection('coachBlacklist').add({
        data: Object.assign({ createdAt: now, createdBy: user._id }, data),
      })
      id = added._id
    }

    const pendingApps = await safeGet('coachApplications', {
      where: { userId: target._id, status: 'pending' },
      limit: 20,
    })
    for (const app of pendingApps) {
      await db.collection('coachApplications').doc(app._id).update({
        data: {
          status: 'rejected',
          rejectReason: '管理员已将账号加入教练黑名单',
          reviewedAt: now,
          reviewedBy: user._id,
          updatedAt: now,
        },
      })
    }

    const profiles = await safeGet('coaches', { where: { userId: target._id }, limit: 1 })
    if (profiles.length) {
      await db.collection('coaches').doc(profiles[0]._id).update({
        data: { status: 'inactive', updatedAt: now },
      })
    }
    if (target.role === 'coach') {
      await db.collection('users').doc(target._id).update({ data: { role: 'customer', updatedAt: now } })
    }

    await db.collection('auditLogs').add({
      data: {
        operator: user._id,
        action: 'blacklistCoachUser',
        target: target._id,
        detail: { days, reason, until: dateText(until) },
        createdAt: now,
      },
    })
    return {
      id,
      untilText: until ? dateText(until) : '永久',
      demoted: target.role === 'coach',
    }
  },

  'admin.removeCoachBlacklist': async ({ user, payload }) => {
    const list = await safeGet('coachBlacklist', { where: { _id: payload.id }, limit: 1 })
    if (!list.length) throw new Error('黑名单记录不存在')
    const now = new Date()
    await db.collection('coachBlacklist').doc(payload.id).update({
      data: { status: 'removed', removedAt: now, removedBy: user._id, updatedAt: now },
    })
    await db.collection('auditLogs').add({
      data: {
        operator: user._id,
        action: 'removeCoachBlacklist',
        target: list[0].userId,
        detail: { blacklistId: payload.id },
        createdAt: now,
      },
    })
    return { id: payload.id, status: 'removed' }
  },

  /* ---------- 管理端：学员 ---------- */
  'admin.students': async ({ payload }) => {
    const where = {}
    if (payload.keyword) {
      where.name = db.RegExp({ regexp: String(payload.keyword).trim(), options: 'i' })
    }
    if (payload.status) where.status = payload.status
    const list = await safeGet('students', { where, orderBy: ['createdAt', 'desc'], limit: 100 })
    const ids = list.map((s) => s._id)
    let packageMap = {}
    if (ids.length) {
      const packages = await safeGet('studentPackages', {
        where: { studentId: _.in(ids), status: 'active' },
        limit: 500,
      })
      packageMap = packages.reduce((acc, p) => {
        if (!acc[p.studentId]) acc[p.studentId] = { remain: 0, packages: 0 }
        acc[p.studentId].remain += Number(p.remainLessons) || 0
        acc[p.studentId].packages += 1
        return acc
      }, {})
    }
    return {
      list: list.map((s) => {
        const stat = packageMap[s._id] || { remain: 0, packages: 0 }
        return Object.assign({}, s, {
          remainLessons: stat.remain,
          packageCount: stat.packages,
        })
      }),
    }
  },

  'admin.saveStudent': async ({ user, payload }) => {
    const name = String(payload.name || '').trim()
    if (!name) throw new Error('请填写学员姓名')
    const data = {
      name: name.slice(0, 20),
      gender: ['male', 'female'].includes(payload.gender) ? payload.gender : 'unknown',
      birthday: String(payload.birthday || ''),
      level: String(payload.level || '').slice(0, 20),
      guardianPhone: String(payload.guardianPhone || '').slice(0, 20),
      note: String(payload.note || '').slice(0, 200),
      status: payload.status === 'archived' ? 'archived' : 'active',
      updatedAt: new Date(),
    }
    if (payload.id) {
      await db.collection('students').doc(payload.id).update({ data })
      return { id: payload.id }
    }
    const added = await db.collection('students').add({
      data: Object.assign(
        { userId: payload.userId || '', createdBy: user._id, createdAt: new Date() },
        data,
      ),
    })
    return { id: added._id }
  },

  'admin.studentDetail': async ({ payload }) => {
    const students = await safeGet('students', { where: { _id: payload.id }, limit: 1 })
    if (!students.length) throw new Error('学员不存在')
    const packages = await safeGet('studentPackages', {
      where: { studentId: payload.id },
      orderBy: ['createdAt', 'desc'],
      limit: 50,
    })
    const bookings = await safeGet('bookings', {
      where: { studentId: payload.id },
      orderBy: ['date', 'desc'],
      limit: 10,
    })
    return { student: students[0], packages, bookings }
  },

  'admin.grantPackage': async ({ user, payload }) => {
    const studentId = payload.studentId
    const packageId = payload.packageId
    if (!studentId || !packageId) throw new Error('请选择学员和课包')
    const students = await safeGet('students', { where: { _id: studentId }, limit: 1 })
    if (!students.length) throw new Error('学员不存在')
    const packages = await safeGet('packages', { where: { _id: packageId }, limit: 1 })
    if (!packages.length) throw new Error('课包不存在')
    const pkg = packages[0]
    const types = await safeGet('courseTypes', { where: { _id: pkg.courseTypeId }, limit: 1 })
    const courseType = types.length ? types[0].type : 'private'
    const startDate = payload.startDate || todayStr()
    const expireDate = addDays(startDate, Number(pkg.validDays) || 365)
    const lessons = Number(pkg.lessons) || 0
    const now = new Date()
    const added = await db.collection('studentPackages').add({
      data: {
        studentId,
        studentName: students[0].name,
        packageId,
        packageName: pkg.name,
        courseType,
        totalLessons: lessons,
        usedLessons: 0,
        remainLessons: lessons,
        startDate,
        expireDate,
        price: Number(pkg.price) || 0,
        status: 'active',
        recordedBy: user._id,
        purchasedAt: now,
        createdAt: now,
      },
    })
    await db.collection('auditLogs').add({
      data: {
        operator: user._id,
        action: 'grantPackage',
        target: studentId,
        detail: { packageId, packageName: pkg.name, lessons },
        createdAt: now,
      },
    })
    return { id: added._id }
  },

  'admin.studentPackages': async ({ payload }) => {
    const list = await safeGet('studentPackages', {
      where: { studentId: payload.studentId },
      orderBy: ['createdAt', 'desc'],
      limit: 50,
    })
    return { list }
  },

  /* ---------- 管理端：课程与课包 ---------- */
  'admin.courseTypes': async () => {
    await ensureDefaultCourseTypes()
    const list = await safeGet('courseTypes', { orderBy: ['sort', 'asc'], limit: 50 })
    return { list }
  },

  'admin.ensureCourseTypes': async () => {
    if (!(await safeCount('courseTypes'))) {
      await ensureDefaultCourseTypes()
    }
    let list = await safeGet('courseTypes', { orderBy: ['sort', 'asc'], limit: 50 })
    if (!list.length) {
      await ensureDefaultCourseTypes()
      list = await safeGet('courseTypes', { orderBy: ['sort', 'asc'], limit: 50 })
    }
    return { list }
  },

  'admin.saveCourseType': async ({ payload }) => {
    const name = String(payload.name || '').trim()
    if (!name) throw new Error('请填写课程名称')
    const data = {
      name: name.slice(0, 20),
      type: payload.type === 'long' ? 'long' : 'private',
      desc: String(payload.desc || '').slice(0, 100),
      sort: Number(payload.sort) || 100,
      status: payload.status === 'inactive' ? 'inactive' : 'active',
      updatedAt: new Date(),
    }
    if (payload.id) {
      await db.collection('courseTypes').doc(payload.id).update({ data })
      return { id: payload.id }
    }
    const added = await db.collection('courseTypes').add({
      data: Object.assign({ createdAt: new Date() }, data),
    })
    return { id: added._id }
  },

  'admin.packages': async () => {
    await ensureDefaultCourseTypes()
    const list = await safeGet('packages', { orderBy: ['sort', 'asc'], limit: 100 })
    const types = await safeGet('courseTypes', { limit: 50 })
    const typeMap = {}
    types.forEach((t) => {
      typeMap[t._id] = t.name
    })
    return {
      list: list.map((item) =>
        Object.assign({}, item, { courseTypeName: item.courseTypeName || typeMap[item.courseTypeId] || '' }),
      ),
      courseTypes: types,
    }
  },

  'admin.savePackage': async ({ payload }) => {
    const name = String(payload.name || '').trim()
    const courseTypeId = payload.courseTypeId
    if (!name) throw new Error('请填写课包名称')
    if (!courseTypeId) throw new Error('请选择课程类型')
    const types = await safeGet('courseTypes', { where: { _id: courseTypeId }, limit: 1 })
    if (!types.length) throw new Error('课程类型不存在')
    const data = {
      courseTypeId,
      courseTypeName: types[0].name,
      name: name.slice(0, 30),
      lessons: Math.max(1, Number(payload.lessons) || 1),
      price: Math.max(0, Math.round(Number(payload.price) || 0)),
      validDays: Math.max(1, Number(payload.validDays) || 365),
      sort: Number(payload.sort) || 100,
      status: payload.status === 'inactive' ? 'inactive' : 'active',
      updatedAt: new Date(),
    }
    if (payload.id) {
      await db.collection('packages').doc(payload.id).update({ data })
      return { id: payload.id }
    }
    const added = await db.collection('packages').add({
      data: Object.assign({ createdAt: new Date() }, data),
    })
    return { id: added._id }
  },

  /* ---------- 管理端：长训班级 ---------- */
  'admin.classes': async () => {
    const list = await safeGet('classes', { orderBy: ['createdAt', 'desc'], limit: 100 })
    const ids = list.map((c) => c._id)
    let enrolledMap = {}
    if (ids.length) {
      const enrollments = await safeGet('classEnrollments', {
        where: { classId: _.in(ids), status: 'active' },
        limit: 1000,
      })
      enrolledMap = enrollments.reduce((acc, e) => {
        acc[e.classId] = (acc[e.classId] || 0) + 1
        return acc
      }, {})
    }
    return {
      list: await fillCourseTypeNames(
        list.map((c) => Object.assign({}, c, { enrolled: enrolledMap[c._id] || 0 })),
      ),
    }
  },

  'admin.saveClass': async ({ payload }) => {
    const name = String(payload.name || '').trim()
    if (!name) throw new Error('请填写班级名称')
    if (!payload.courseTypeId) throw new Error('请选择课程类型')
    if (!payload.coachId) throw new Error('请选择教练')
    const schedules = (Array.isArray(payload.schedules) ? payload.schedules : [])
      .filter((s) => s && s.weekday && s.start && s.end)
      .map((s) => ({ weekday: Number(s.weekday), start: s.start, end: s.end }))
    if (!schedules.length) throw new Error('请至少添加一个上课时段')

    const types = await safeGet('courseTypes', { where: { _id: payload.courseTypeId }, limit: 1 })
    if (!types.length) throw new Error('课程类型不存在')
    const coaches = await safeGet('coaches', { where: { _id: payload.coachId }, limit: 1 })
    if (!coaches.length) throw new Error('教练不存在')

    const data = {
      name: name.slice(0, 30),
      courseTypeId: payload.courseTypeId,
      courseTypeName: types[0].name,
      coachId: payload.coachId,
      coachName: coaches[0].name,
      schedules,
      capacity: Math.max(1, Number(payload.capacity) || 10),
      startDate: payload.startDate || todayStr(),
      endDate: payload.endDate || addDays(todayStr(), 90),
      note: String(payload.note || '').slice(0, 200),
      status: payload.status === 'inactive' ? 'inactive' : 'active',
      updatedAt: new Date(),
    }
    if (payload.id) {
      await db.collection('classes').doc(payload.id).update({ data })
      return { id: payload.id }
    }
    const added = await db.collection('classes').add({
      data: Object.assign({ createdAt: new Date() }, data),
    })
    return { id: added._id }
  },

  'admin.classDetail': async ({ payload }) => {
    const classes = await safeGet('classes', { where: { _id: payload.id }, limit: 1 })
    if (!classes.length) throw new Error('班级不存在')
    const enrollments = await safeGet('classEnrollments', {
      where: { classId: payload.id, status: 'active' },
      orderBy: ['createdAt', 'desc'],
      limit: 100,
    })
    return { item: (await fillCourseTypeNames(classes))[0], enrollments }
  },

  'admin.enrollClass': async ({ user, payload }) => {
    const classId = payload.classId
    const studentId = payload.studentId
    if (!classId || !studentId) throw new Error('请选择班级和学员')
    const classes = await safeGet('classes', { where: { _id: classId }, limit: 1 })
    if (!classes.length) throw new Error('班级不存在')
    const cls = classes[0]
    if (cls.status !== 'active') throw new Error('班级已停用')
    const students = await safeGet('students', { where: { _id: studentId }, limit: 1 })
    if (!students.length) throw new Error('学员不存在')

    const existed = await safeGet('classEnrollments', {
      where: { classId, studentId, status: 'active' },
      limit: 1,
    })
    if (existed.length) throw new Error('该学员已报名此班级')

    const enrolled = await safeCount('classEnrollments', { classId, status: 'active' })
    if (enrolled >= (Number(cls.capacity) || 10)) throw new Error('班级名额已满')

    const packages = await safeGet('studentPackages', {
      where: { studentId, courseType: 'long', status: 'active' },
      orderBy: ['createdAt', 'desc'],
      limit: 1,
    })
    const now = new Date()
    const added = await db.collection('classEnrollments').add({
      data: {
        classId,
        className: cls.name,
        studentId,
        studentName: students[0].name,
        studentPackageId: packages.length ? packages[0]._id : '',
        status: 'active',
        createdBy: user._id,
        createdAt: now,
      },
    })
    return { id: added._id }
  },

  /* ---------- 管理端：私教时段 ---------- */
  'admin.slots': async ({ payload }) => {
    const where = {}
    if (payload.date) where.date = payload.date
    if (payload.coachId) where.coachId = payload.coachId
    if (payload.fromDate) where.date = _.gte(payload.fromDate)
    const list = await safeGet('slots', { where, orderBy: ['date', 'asc'], limit: 200 })
    list.sort((a, b) => {
      if (a.date === b.date) return String(a.start).localeCompare(String(b.start))
      return String(a.date).localeCompare(String(b.date))
    })
    return { list }
  },

  'admin.createSlots': async ({ user, payload }) => {
    const coachId = payload.coachId
    const startDate = payload.startDate
    const endDate = payload.endDate
    const weekdays = Array.isArray(payload.weekdays) ? payload.weekdays.map(Number) : []
    if (!coachId) throw new Error('请选择教练')
    if (!startDate || !endDate) throw new Error('请选择日期范围')
    if (!weekdays.length) throw new Error('请选择星期')

    const rawRanges = Array.isArray(payload.timeRanges)
      ? payload.timeRanges
      : [{ start: payload.start, end: payload.end }]
    const timeRanges = rawRanges
      .map((item) => ({
        start: String((item && item.start) || ''),
        end: String((item && item.end) || ''),
      }))
      .filter((item) => item.start || item.end)
    if (!timeRanges.length) throw new Error('请填写时间段')
    if (timeRanges.length > 20) throw new Error('一次最多配置 20 个时间段')

    const timePattern = /^\d{2}:\d{2}$/
    timeRanges.forEach((item) => {
      if (!timePattern.test(item.start) || !timePattern.test(item.end)) {
        throw new Error('时间段格式不正确')
      }
      if (item.start >= item.end) throw new Error('结束时间需要晚于开始时间')
    })
    const sortedRanges = timeRanges
      .slice()
      .sort((a, b) => String(a.start).localeCompare(String(b.start)))
    for (let i = 1; i < sortedRanges.length; i += 1) {
      if (sortedRanges[i - 1].end > sortedRanges[i].start) {
        throw new Error('配置的时间段之间不能重叠')
      }
    }

    const coaches = await safeGet('coaches', { where: { _id: coachId }, limit: 1 })
    if (!coaches.length) throw new Error('教练不存在')

    const allDates = eachDate(startDate, endDate)
    if (!allDates.length) throw new Error('日期范围不合法')
    if (allDates.length > 90) throw new Error('一次最多生成 90 天内的时段')

    const dates = allDates.filter((date) => {
      const d = new Date(date + 'T00:00:00Z')
      const wd = d.getUTCDay() === 0 ? 7 : d.getUTCDay()
      return weekdays.includes(wd)
    })
    if (!dates.length) return { created: 0, skipped: 0 }

    const existing = await safeGet('slots', {
      where: {
        coachId,
        date: _.gte(startDate).and(_.lte(endDate)),
      },
      limit: 1000,
    })
    const existingKeys = new Set(existing.map((s) => `${s.date}|${s.start}|${s.end}`))

    const capacity = Math.max(1, Number(payload.capacity) || 1)
    const now = new Date()
    const toCreate = []
    let skipped = 0
    dates.forEach((date) => {
      timeRanges.forEach((range) => {
        const key = `${date}|${range.start}|${range.end}`
        if (existingKeys.has(key)) {
          skipped += 1
          return
        }
        toCreate.push({
          coachId,
          coachName: coaches[0].name,
          date,
          start: range.start,
          end: range.end,
          capacity,
          booked: 0,
          status: 'open',
          createdBy: user._id,
          createdAt: now,
        })
      })
    })

    if (toCreate.length > 500) throw new Error('一次最多生成 500 个时段，请缩短日期范围')
    if (!toCreate.length) return { created: 0, skipped }

    // 云数据库批量写入按批提交，避免单次数据过大
    for (let i = 0; i < toCreate.length; i += 50) {
      await db.collection('slots').add({ data: toCreate.slice(i, i + 50) })
    }
    return { created: toCreate.length, skipped }
  },

  'admin.deleteSlot': async ({ payload }) => {
    const slots = await safeGet('slots', { where: { _id: payload.id }, limit: 1 })
    if (!slots.length) throw new Error('时段不存在')
    if (Number(slots[0].booked) > 0) throw new Error('该时段已有预约，不能删除')
    await db.collection('slots').doc(payload.id).remove()
    return null
  },

  'admin.saveSlot': async ({ payload }) => {
    if (!payload.id) throw new Error('缺少时段信息')
    const slots = await safeGet('slots', { where: { _id: payload.id }, limit: 1 })
    if (!slots.length) throw new Error('时段不存在')
    const slot = slots[0]

    const coachId = payload.coachId || slot.coachId
    const date = payload.date || slot.date
    const start = payload.start || slot.start
    const end = payload.end || slot.end
    if (!date || !start || !end) throw new Error('请填写日期和时间')
    if (start >= end) throw new Error('结束时间需要晚于开始时间')

    const coaches = await safeGet('coaches', { where: { _id: coachId }, limit: 1 })
    if (!coaches.length) throw new Error('教练不存在')

    const booked = Number(slot.booked) || 0
    const capacity = Math.max(1, Number(payload.capacity) || 1)
    if (capacity < booked) throw new Error('容量不能小于已预约人数')

    const duplicated = await safeGet('slots', {
      where: { coachId, date, start, end, _id: _.neq(payload.id) },
      limit: 1,
    })
    if (duplicated.length) throw new Error('该教练已有相同时间段的时段')

    await db.collection('slots').doc(payload.id).update({
      data: {
        coachId,
        coachName: coaches[0].name,
        date,
        start,
        end,
        capacity,
        status: payload.status === 'closed' ? 'closed' : 'open',
        updatedAt: new Date(),
      },
    })
    return { id: payload.id }
  },

  /* ---------- 管理端：设置 ---------- */
  'admin.settings': async () => {
    const list = await safeGet('settings', { where: { key: 'rules' }, limit: 1 })
    return { rules: list[0] || null }
  },

  'admin.saveSettings': async ({ payload }) => {
    const list = await safeGet('settings', { where: { key: 'rules' }, limit: 1 })
    const data = {
      cancelHours: Math.max(0, Number(payload.cancelHours) || 0),
      lowLessonThreshold: Math.max(0, Number(payload.lowLessonThreshold) || 0),
      expireWarnDays: Math.max(0, Number(payload.expireWarnDays) || 0),
      updatedAt: new Date(),
    }
    if (list.length) {
      await db.collection('settings').doc(list[0]._id).update({ data })
      return { id: list[0]._id }
    }
    const added = await db.collection('settings').add({
      data: Object.assign({ key: 'rules' }, data),
    })
    return { id: added._id }
  },


  /* ---------- 管理端：约课核销 ---------- */
  'admin.bookings': async ({ payload }) => {
    const where = {}
    if (payload.date) where.date = payload.date
    if (payload.status) where.status = payload.status
    if (payload.coachId) where.coachId = payload.coachId
    if (payload.fromDate) where.date = _.gte(payload.fromDate)
    const list = await safeGet('bookings', { where, orderBy: ['date', 'desc'], limit: 300 })
    list.sort((a, b) => {
      if (a.date === b.date) return String(a.start).localeCompare(String(b.start))
      return String(b.date).localeCompare(String(a.date))
    })
    return { list }
  },

  'admin.completeBooking': async ({ user, payload }) => {
    return completeBookingCore(payload.id, user._id)
  },

  'admin.cancelBooking': async ({ user, payload }) => {
    const bookings = await safeGet('bookings', { where: { _id: payload.id }, limit: 1 })
    if (!bookings.length) throw new Error('约课记录不存在')
    return cancelBookingCore(payload.id, user._id, 'admin')
  },

  /* ---------- 管理端 ---------- */

  'admin.dashboard': async () => {
    const today = todayStr()
    const [
      users,
      students,
      coaches,
      classes,
      packages,
      todayBookings,
      pendingBookings,
      pendingCoachApplications,
    ] = await Promise.all([
      safeCount('users'),
      safeCount('students', { status: 'active' }),
      safeCount('coaches', { status: 'active' }),
      safeCount('classes', { status: 'active' }),
      safeCount('packages', { status: 'active' }),
      safeCount('bookings', { date: today, status: _.in(['pending', 'confirmed', 'completed']) }),
      safeCount('bookings', { status: 'pending' }),
      safeCount('coachApplications', { status: 'pending' }),
    ])
    return {
      users,
      students,
      coaches,
      classes,
      packages,
      todayBookings,
      pendingBookings,
      pendingCoachApplications,
    }
  },

  'admin.users': async ({ payload }) => {
    let list = []
    const keyword = String(payload.keyword || '').trim()
    if (keyword) {
      const reg = db.RegExp({ regexp: keyword, options: 'i' })
      const [byName, byPhone] = await Promise.all([
        safeGet('users', { where: { nickName: reg }, limit: 50 }),
        safeGet('users', { where: { phone: reg }, limit: 50 }),
      ])
      const map = {}
      byName.concat(byPhone).forEach((item) => {
        map[item._id] = item
      })
      list = Object.values(map)
    } else {
      const where = payload.role ? { role: payload.role } : {}
      list = await safeGet('users', {
        where,
        orderBy: ['createdAt', 'desc'],
        limit: 50,
      })
    }
    if (payload.nonAdmin) list = list.filter((item) => item.role !== 'admin')
    list.sort(
      (a, b) =>
        new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime(),
    )
    return { list: list.slice(0, 50).map((u) => Object.assign({}, u, { openid: undefined })) }
  },

  'admin.setUserRole': async ({ user, payload }) => {
    const targetId = payload.userId
    const role = payload.role
    if (!['customer', 'coach', 'admin'].includes(role)) throw new Error('角色不合法')
    const targets = await safeGet('users', { where: { _id: targetId }, limit: 1 })
    if (!targets.length) throw new Error('用户不存在')
    if (role === 'coach') {
      const blacklist = await getActiveCoachBlacklist(targetId)
      if (blacklist) throw new Error('该用户已被列入教练黑名单，不能设为教练')
    }

    const now = new Date()
    await db.collection('users').doc(targetId).update({ data: { role, updatedAt: now } })

    if (role === 'coach') {
      const profiles = await safeGet('coaches', { where: { userId: targetId }, limit: 1 })
      const name = String(payload.name || targets[0].nickName || '教练').slice(0, 20)
      if (profiles.length) {
        await db.collection('coaches').doc(profiles[0]._id).update({
          data: { name, status: 'active', updatedAt: now },
        })
      } else {
        await db.collection('coaches').add({
          data: {
            userId: targetId,
            name,
            avatar: targets[0].avatarUrl || '',
            tags: [],
            intro: '',
            years: 0,
            sort: 100,
            status: 'active',
            createdAt: now,
          },
        })
      }
    }

    await db.collection('auditLogs').add({
      data: {
        operator: user._id,
        action: 'setUserRole',
        target: targetId,
        detail: { role, name: payload.name || '' },
        createdAt: now,
      },
    })
    return { userId: targetId, role }
  },

  'admin.createInvite': async ({ user, payload }) => {
    const role = payload.role === 'admin' ? 'admin' : 'coach'
    let code = randomCode(6)
    for (let i = 0; i < 3; i += 1) {
      const exists = await safeGet('inviteCodes', { where: { code, status: 'active' }, limit: 1 })
      if (!exists.length) break
      code = randomCode(6)
    }
    const now = new Date()
    const added = await db.collection('inviteCodes').add({
      data: { code, role, status: 'active', createdBy: user._id, createdAt: now },
    })
    return { id: added._id, code, role }
  },
}

/* ==================== 角色守卫 ==================== */
const ACCESS = {
  customer: ['customer', 'coach', 'admin'],
  coach: ['coach', 'admin'],
  admin: ['admin'],
}

exports.main = async (event) => {
  const { action, payload = {} } = event || {}
  const { OPENID } = cloud.getWXContext()
  if (!OPENID) return fail(401, '未登录')

  const handler = handlers[action]
  if (!handler) return fail(404, `未知操作：${action}`)

  const user = await getUser(OPENID)
  if (!user) return fail(401, '请先登录')
  if (user.status === 'disabled') return fail(403, '账号已被停用，请联系场馆')

  const prefix = String(action).split('.')[0]
  const allowed = ACCESS[prefix] || []
  if (!allowed.includes(user.role)) return fail(403, '没有权限执行该操作')

  const ensureList = ACTION_COLLECTIONS[action]
  if (ensureList && ensureList.length) {
    await Promise.all(ensureList.map((name) => ensureCollection(name)))
  }

  try {
    const data = await handler({ user, payload, openid: OPENID })
    return ok(data)
  } catch (err) {
    console.error('[api]', action, err)
    return fail(500, (err && err.message) || '服务器开小差了，请稍后再试')
  }
}
