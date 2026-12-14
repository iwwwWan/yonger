/**
 * 全局配置
 * 部署前请把 CLOUD_ENV 改成微信云开发控制台里的「环境 ID」。
 * 环境 ID 形如：swim-prod-1g2h3i4j5k6l
 */
export const CLOUD_ENV = 'cloud1-d0gf22dg6f28aa997'

export const BRAND = {
  name: '蓝鳍游泳馆',
  slogan: '专业教学 · 快乐畅游',
  /** 品牌主色，与 app.scss 中的 --brand 保持一致 */
  color: '#0EA5E9',
}

export const ROLE_LABEL: Record<string, string> = {
  customer: '学员家长',
  coach: '教练',
  admin: '管理员',
}

/** 业务规则默认值，后续由 settings 集合覆盖 */
export const DEFAULT_RULES = {
  cancelHours: 24,
  lowLessonThreshold: 3,
  expireWarnDays: 30,
}
