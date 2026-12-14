export type Role = 'customer' | 'coach' | 'admin'
export type CourseType = 'long' | 'private'
export type BookingStatus =
  | 'pending' // 待教练确认
  | 'confirmed' // 已确认
  | 'completed' // 已上课（已扣课）
  | 'cancelled' // 已取消
  | 'no_show' // 未到场

export interface UserProfile {
  _id: string
  role: Role
  nickName: string
  avatarUrl: string
  phone?: string
  status: 'active' | 'disabled'
}

export interface Student {
  _id: string
  name: string
  gender: 'male' | 'female' | 'unknown'
  birthday?: string
  level?: string
  guardianPhone?: string
  note?: string
  status: 'active' | 'archived'
}

export interface Coach {
  _id: string
  userId?: string
  name: string
  avatar: string
  phone?: string
  tags: string[]
  intro: string
  years: number
  sort?: number
  status: 'active' | 'inactive'
}

export interface CoachApplication {
  _id: string
  userId?: string
  name: string
  phone?: string
  avatar?: string
  years: number
  tags: string[]
  intro: string
  status: 'pending' | 'approved' | 'rejected'
  rejectReason?: string
  createdText?: string
  reviewedText?: string
  createdAtText?: string
  updatedAtText?: string
}

export interface CoachBlacklist {
  _id: string
  userId: string
  name: string
  phone?: string
  reason: string
  until?: string | null
  untilText: string
  daysLeft: number
  status: 'active' | 'removed'
  statusText: string
  createdAtText: string
}

export interface CourseTypeItem {
  _id: string
  name: string
  type: CourseType
  desc: string
  status: 'active' | 'inactive'
}

export interface PackageItem {
  _id: string
  courseTypeId: string
  courseTypeName: string
  name: string
  lessons: number
  price: number
  validDays: number
  sort?: number
  status: 'active' | 'inactive'
}

export interface StudentPackage {
  _id: string
  studentId: string
  studentName: string
  packageId: string
  packageName: string
  courseType: CourseType
  totalLessons: number
  usedLessons: number
  remainLessons: number
  expireDate: string
  price?: number
  purchasedAt?: string
  status: 'active' | 'expired' | 'used_up'
}

export interface Booking {
  _id: string
  type: CourseType
  source: 'class' | 'slot'
  studentId: string
  studentName: string
  coachId: string
  coachName: string
  date: string
  start: string
  end: string
  status: BookingStatus
  studentPackageId: string
}

export interface Banner {
  _id: string
  title: string
  image: string
  link?: string
  sort: number
}

export interface Campaign {
  _id: string
  title: string
  cover?: string
  summary: string
  startAt: string
  endAt: string
}

export interface LessonReminder {
  _id: string
  studentName: string
  packageName: string
  remainLessons: number
  expireDate: string
  daysLeft: number
}

export interface HomeSummary {
  banners: Banner[]
  campaigns: Campaign[]
  upcoming: Booking[]
  lessonSummary: {
    activePackages: number
    remainLessons: number
    reminders: LessonReminder[]
  }
}

export interface WorkbenchData {
  needProfile: boolean
  coach?: { name: string; tags: string[] }
  todayCount: number
  pendingCount: number
  reviewCount: number
  students: number
  todayBookings: Booking[]
}

export interface ClassSchedule {
  weekday: number
  start: string
  end: string
}

export interface ClassItem {
  _id: string
  name: string
  courseTypeId: string
  courseTypeName: string
  coachId: string
  coachName: string
  schedules: ClassSchedule[]
  capacity: number
  startDate: string
  endDate: string
  note?: string
  status: 'active' | 'inactive'
  enrolled?: number
}

export interface Slot {
  _id: string
  coachId: string
  coachName: string
  date: string
  start: string
  end: string
  capacity: number
  booked: number
  status: 'open' | 'closed'
}

export interface Review {
  _id: string
  bookingId: string
  studentId: string
  studentName?: string
  coachId: string
  coachName?: string
  date?: string
  start?: string
  end?: string
  content: string
  rating?: number
  tags?: string[]
  createdAt?: string
}

export interface Order {
  _id: string
  orderNo: string
  studentId: string
  studentName: string
  packageId: string
  packageName: string
  courseType: CourseType
  lessons: number
  validDays: number
  amount: number
  status: 'pending' | 'reviewing' | 'paid' | 'rejected' | 'cancelled' | 'refunded'
  payMethod: string
  rejectReason?: string
  createdAt?: string
  paidAt?: string
  paymentSubmittedAt?: string
  reviewedAt?: string
}
