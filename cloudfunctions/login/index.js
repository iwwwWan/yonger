const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

async function ensureCollection(name) {
  try {
    await db.createCollection(name)
  } catch (err) {
    // 集合已存在时会报错，忽略即可
  }
}

exports.main = async () => {
  const { OPENID } = cloud.getWXContext()
  if (!OPENID) {
    return { code: 401, message: '无法获取微信身份，请重试' }
  }

  await ensureCollection('users')
  const users = db.collection('users')
  const found = await users.where({ openid: OPENID }).limit(1).get()

  let user
  if (found.data.length > 0) {
    user = found.data[0]
    await users.doc(user._id).update({ data: { lastLoginAt: db.serverDate() } })
  } else {
    const now = new Date()
    const doc = {
      openid: OPENID,
      role: 'customer',
      nickName: '',
      avatarUrl: '',
      phone: '',
      status: 'active',
      createdAt: now,
      lastLoginAt: now,
    }
    const added = await users.add({ data: doc })
    user = Object.assign({ _id: added._id }, doc)
  }

  if (user.status === 'disabled') {
    return { code: 403, message: '账号已被停用，请联系场馆' }
  }

  // 全新环境：还没有管理员时，首个登录用户自动成为管理员
  const admins = await users.where({ role: 'admin' }).limit(1).get()
  if (!admins.data.length) {
    const total = await users.count()
    if (total.total <= 1) {
      await users.doc(user._id).update({ data: { role: 'admin' } })
      user.role = 'admin'
    }
  }

  delete user.openid
  return { code: 0, data: { user } }
}
