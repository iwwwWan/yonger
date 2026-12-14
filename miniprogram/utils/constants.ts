import type { BookingStatus, CourseType } from '../types/models'

export const COURSE_TYPE_LABEL: Record<CourseType, string> = {
  long: '长训课',
  private: '私教课',
}

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  pending: '待确认',
  confirmed: '已确认',
  completed: '已完成',
  cancelled: '已取消',
  no_show: '未到场',
}

export const BOOKING_STATUS_CLASS: Record<BookingStatus, string> = {
  pending: 'tag-warn',
  confirmed: 'tag-brand',
  completed: 'tag-ok',
  cancelled: 'tag-gray',
  no_show: 'tag-danger',
}
