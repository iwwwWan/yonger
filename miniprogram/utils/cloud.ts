export interface ApiResult<T> {
  code: number
  data: T
  message?: string
}

export class ApiError extends Error {
  code: number

  constructor(code: number, message: string) {
    super(message)
    this.code = code
    this.name = 'ApiError'
  }
}

/**
 * 统一调用 api 云函数。
 * 云函数返回 { code, data, message }，code === 0 视为成功。
 */
export function callApi<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (!wx.cloud) {
      reject(new ApiError(-1, '当前微信版本过低，请升级后使用'))
      return
    }
    wx.cloud.callFunction({
      name: 'api',
      data: { action, payload },
      success: (res) => {
        const result = res.result as ApiResult<T> | undefined
        if (!result || typeof result.code !== 'number') {
          reject(new ApiError(-1, '服务返回异常，请稍后重试'))
          return
        }
        if (result.code === 0) {
          resolve(result.data)
          return
        }
        reject(new ApiError(result.code, result.message || '操作失败'))
      },
      fail: (err) => {
        console.error('[cloud] call api failed', action, err)
        reject(new ApiError(-1, '网络开小差了，请检查网络或云开发是否已部署'))
      },
    })
  })
}

export function toastError(err: unknown, fallback = '操作失败') {
  const message = err instanceof Error ? err.message : fallback
  wx.showToast({ title: message, icon: 'none', duration: 2200 })
}
