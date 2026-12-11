export type PolicyType = 'HEALTH' | 'HEALTH_TOP_UP' | 'MOTOR' | 'FIRE' | 'HOME' | 'WAREHOUSE' | 'TRAVEL' | 'PA' | 'LIFE'

export interface User {
  id: number
  fullName: string | null
  email: string
  emailVerified: boolean
  mobile: string | null
  mobileVerified: boolean
  countryCode: string
  pictureUrl?: string | null
  onboardingComplete: boolean
  avatarInitial: string
}

export interface Settings {
  enableAllNotifications: boolean
  remindersEnabled: boolean
  renewalsEnabled: boolean
  renewalLeadDays: number
}

export interface Agency {
  id: number
  name: string
  shortName: string | null
  logoUrl: string | null
  brandColor: string | null
}

export interface AgentAgency {
  id: number
  agency: Agency
  ownedByName: string
  agentCode?: string | null
}

export interface Client {
  id: number
  fullName: string
  mobile: string | null
  email?: string | null
  city?: string | null
  notes?: string | null
  dob?: string | null
  address?: string | null
  familyId?: number | null
  familyName?: string | null
  relation?: Relation | null
  createdAt: string
  policyCount: number
  initials: string
}

export interface Policy {
  id: number
  agency: Agency
  productName: string | null
  policyType: PolicyType
  policyNumber: string | null
  startDate: string | null
  expiryDate: string | null
  premium: number | null
  sumInsured: number | null
  renewedOn: string | null
  membersCovered?: string | null
  lastNudgedAt?: string | null
  lastNudgeChannel?: string | null
  nudgeCount?: number
  documentName: string | null
  hasDocument: boolean
  lapsed?: boolean
  awaitingDetails?: boolean
  termYear?: number | null
  renewedFromId?: number | null
  successorPolicyId?: number | null
  clientId: number
  clientName: string
  clientMobile: string | null
  clientInitials: string
  daysLeft: number | null
  status: 'ACTIVE' | 'EXPIRING' | 'EXPIRED' | 'LAPSED' | 'RENEWED'
}

export interface Resource {
  id: number
  title: string
  category: string
  agency: Agency | null
  fileName: string
  fileType: string
  sizeBytes: number
  uploadedOn: string
}

export interface Reminder {
  id: number
  title: string
  remindWhen: string
  date: string
  time: string | null
  allDay: boolean
  done: boolean
  clientId: number | null
  policyId: number | null
  note?: string | null
}

export interface AppNotification {
  id: number
  type: 'RENEWAL' | 'REMINDER' | 'SYSTEM'
  title: string
  body: string
  read: boolean
  createdAt: string
  clientId: number | null
  policyId: number | null
  deepLink: string | null
}

export interface AuthConfig {
  googleClientId: string
  googleEnabled: boolean
  devLoginEnabled: boolean
  devLoginDefaultEmail: string
}

export type Relation = 'HEAD' | 'SPOUSE' | 'CHILD' | 'PARENT' | 'SIBLING' | 'GRANDPARENT' | 'IN_LAW' | 'OTHER'

export interface Family {
  id: number
  name: string
  headClientId: number | null
  headName: string | null
  memberCount: number
  policyCount: number
  totalPremium: number
  totalSumInsured: number
  upcomingRenewals: number
  leadDays: number
  members: Client[]
  policies?: Policy[]
}

export interface ClientFamily {
  id: number
  name: string
  headClientId: number | null
  members: Client[]
  totalPremium: number
}

export interface NudgeInfo {
  message: string
  phone: string | null
  whatsappUrl: string | null
  smsUrl: string | null
  lastNudgedAt: string | null
  lastNudgeChannel: string | null
  nudgeCount: number
  providerEnabled: boolean
  providerName: string | null
  history: { id: number; channel: string; message: string; status: string; sentAt: string }[]
}

export interface ScanField { value: any; confidence: number; source: string }
export interface ScanMember { name: string; relation: string | null; dob: string | null; age: number | null }
export interface ScanDiff { target: 'CLIENT' | 'POLICY'; field: string; label: string; current: any; extracted: any; confidence: number }
export interface ScanResult {
  method: 'PDF_TEXT' | 'OCR_PDF' | 'OCR_IMAGE' | 'PLAIN_TEXT' | 'GEMINI_PDF_TEXT' | 'GEMINI_PDF_IMAGE' | 'GEMINI_IMAGE'
  pages: number
  millis: number
  fields: Record<string, ScanField>
  members: ScanMember[]
  warnings: string[]
  match: null | {
    clientId: number
    clientName: string
    matchedBy: string
    confidence: number
    policyId: number | null
    policyName: string | null
    diff: ScanDiff[]
  }
  text: string
}

export interface ReportData {
  from: string
  to: string
  totals: {
    due: number; renewed: number; lapsed: number; upcoming: number; retentionRate: number | null
    renewedPremium: number; lapsedPremium: number; upcomingPremium: number
    inForcePolicies: number; inForcePremium: number; inForceSumInsured: number
    newPolicies: number; newPremium: number; clients: number; families: number
    nudges: number; nudgedPolicies: number; nudgedThenRenewed: number
  }
  monthly: { month: string; label: string; due: number; renewed: number; lapsed: number; upcoming: number; renewedPremium: number; nudges: number }[]
  byInsurer: { name: string; color: string | null; count: number; premium: number; sumInsured: number; share: number }[]
  byCategory: { name: string; color: null; count: number; premium: number; sumInsured: number; share: number }[]
  topClients: { clientId: number; name: string; initials: string; familyName: string | null; policies: number; premium: number }[]
  topFamilies: { familyId: number; name: string; members: number; policies: number; premium: number }[]
  nudgesByChannel: Record<string, number>
  lapsedList: { dueDate: string; policyId: number; clientId: number; clientName: string; insurer: string; category: string; productName: string | null; premium: number | null; lastNudgedAt: string | null }[]
}
