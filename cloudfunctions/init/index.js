const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

const COLLECTIONS = [
  'users',
  'students',
  'coaches',
  'coachApplications',
  'coachBlacklist',
  'courseTypes',
  'packages',
  'studentPackages',
  'classes',
  'classEnrollments',
  'slots',
  'bookings',
  'reviews',
  'banners',
  'campaigns',
  'settings',
  'inviteCodes',
  'auditLogs',
  'orders',
]

async function ensureCollections() {
  const results = await Promise.all(
    COLLECTIONS.map(async (name) => {
      try {
        await db.createCollection(name)
        return name
      } catch (err) {
        // 已存在，忽略
        return null
      }
    }),
  )
  return results.filter(Boolean)
}

async function count(name) {
  try {
    const res = await db.collection(name).count()
    return res.total
  } catch (err) {
    return 0
  }
}

async function seedCourseTypes() {
  if ((await count('courseTypes')) > 0) return false
  const now = new Date()
  await db.collection('courseTypes').add({
    data: [
      {
        name: '长训课',
        type: 'long',
        desc: '固定班级、固定教练，适合长期系统训练',
        sort: 1,
        status: 'active',
        createdAt: now,
      },
      {
        name: '私教课',
        type: 'private',
        desc: '一对一定制教学，时间灵活、进度可控',
        sort: 2,
        status: 'active',
        createdAt: now,
      },
    ],
  })
  return true
}

async function seedPackages() {
  if ((await count('packages')) > 0) return false
  const now = new Date()
  const types = await db.collection('courseTypes').get()
  const longType = types.data.find((t) => t.type === 'long')
  const privateType = types.data.find((t) => t.type === 'private')
  if (!longType || !privateType) return false

  const list = [
    {
      courseTypeId: longType._id,
      courseTypeName: longType.name,
      name: '长训 12 次卡',
      lessons: 12,
      price: 198000,
      validDays: 180,
      sort: 1,
    },
    {
      courseTypeId: longType._id,
      courseTypeName: longType.name,
      name: '长训 24 次卡',
      lessons: 24,
      price: 358000,
      validDays: 365,
      sort: 2,
    },
    {
      courseTypeId: privateType._id,
      courseTypeName: privateType.name,
      name: '私教 10 次卡',
      lessons: 10,
      price: 300000,
      validDays: 180,
      sort: 3,
    },
    {
      courseTypeId: privateType._id,
      courseTypeName: privateType.name,
      name: '私教 20 次卡',
      lessons: 20,
      price: 560000,
      validDays: 365,
      sort: 4,
    },
  ]
  await db.collection('packages').add({
    data: list.map((item) => Object.assign({ status: 'active', createdAt: now }, item)),
  })
  return true
}

async function seedSettings() {
  if ((await count('settings')) > 0) return false
  await db.collection('settings').add({
    data: {
      key: 'rules',
      cancelHours: 24,
      lowLessonThreshold: 3,
      expireWarnDays: 30,
      brandName: '蓝鳍游泳馆',
      updatedAt: new Date(),
    },
  })
  return true
}

async function seedCampaigns() {
  if ((await count('campaigns')) > 0) return false
  const now = new Date()
  const startAt = now.toISOString().slice(0, 10)
  const end = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000)
  await db.collection('campaigns').add({
    data: {
      title: '欢迎来到蓝鳍游泳馆',
      cover: '',
      summary: '新学员到店可领取体验课一节，详情咨询前台。',
      content: '新学员到店可领取体验课一节，详情咨询前台。',
      startAt,
      endAt: end.toISOString().slice(0, 10),
      status: 'active',
      createdAt: now,
    },
  })
  return true
}

exports.main = async () => {
  const { OPENID } = cloud.getWXContext()
  if (!OPENID) return { code: 401, message: '请在小程序内调用初始化' }

  const created = await ensureCollections()

  const users = db.collection('users')
  const found = await users.where({ openid: OPENID }).limit(1).get()
  if (!found.data.length) {
    return { code: 401, message: '请先在小程序里完成一次登录，再执行初始化' }
  }
  const user = found.data[0]

  let becameAdmin = false
  const adminCount = await count('users')
  const admins = await users.where({ role: 'admin' }).limit(1).get()
  if (!admins.data.length) {
    await users.doc(user._id).update({ data: { role: 'admin' } })
    becameAdmin = true
  }

  const seeded = {
    courseTypes: await seedCourseTypes(),
    packages: await seedPackages(),
    settings: await seedSettings(),
    campaigns: await seedCampaigns(),
  }

  return {
    code: 0,
    data: {
      created,
      becameAdmin,
      role: becameAdmin ? 'admin' : user.role,
      seeded,
      collectionCount: COLLECTIONS.length,
      userCount: adminCount,
    },
  }
}
