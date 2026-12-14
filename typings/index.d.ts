/// <reference path="./types/index.d.ts" />

import type { UserProfile } from '../miniprogram/types/models'

declare global {
  interface IAppOption {
    globalData: {
      userInfo?: WechatMiniprogram.UserInfo
      user?: UserProfile | null
      role?: 'customer' | 'coach' | 'admin'
      cloudReady: boolean
      statusBarHeight?: number
      loginPromise?: Promise<UserProfile | null>
    }
  }
}

export {}
