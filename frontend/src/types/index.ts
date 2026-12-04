export type UserRole = 'PUBLIC_USER' | 'STAFF' | 'ORGANIZATION_ADMIN' | 'SUPER_ADMIN';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  organizationId?: string | null;
  officeId?: string | null;
  departmentId?: string | null;
}

export interface WaitEstimate {
  isClosed: boolean;
  baseWaitMinutes: number;
  minWaitMinutes: number;
  maxWaitMinutes: number;
  waitRangeLabel: string;
  loadBadge: string;
  loadLevel: 'LOW' | 'MODERATE' | 'HIGH' | 'CLOSED';
  queueRangeLabel: string;
}

export interface ObservationInsight {
  confidenceScore: number;
  confidenceLabel: 'High' | 'Medium' | 'Low';
  officialAgeMinutes: number;
  recentObservationCount: number;
  crowdConsensus: string | null;
  discrepancyFlag: boolean;
  blendedNote: string;
}

export interface Counter {
  _id: string;
  officeId: string;
  departmentId: string | { _id: string; name: string };
  name: string;
  status: 'OPEN' | 'CLOSED';
}

export interface QueueData {
  _id: string;
  serviceId: string;
  officeId: string;
  departmentId: string;
  currentSize: number;
  avgServiceTime: number;
  activeCounters: number;
  delayReason: string;
  isDelayed: boolean;
  lastOfficialUpdateAt: string;
  updatedBy?: { _id: string; name: string; role: string } | null;
}

export interface ServiceDetail {
  _id: string;
  name: string;
  description: string;
  avgServiceTimeMinutes: number;
  status: string;
  queue: QueueData | null;
  openCounters: number;
  closedCounters: number;
  estimate: WaitEstimate;
  observationInsight: ObservationInsight;
}

export interface DepartmentDetail {
  _id: string;
  name: string;
  description: string;
  counters: Counter[];
  openCountersCount: number;
  closedCountersCount: number;
  services: ServiceDetail[];
}

export interface OfficeSummaryItem {
  _id: string;
  name: string;
  category: 'Retail Branch' | 'Loans & Mortgage' | 'Corporate & Forex' | 'NRI & Wealth';
  address: string;
  city: string;
  operatingHours: string;
  organizationId?: { _id: string; name: string; type: string };
  summary: {
    serviceCount: number;
    totalWaiting: number;
    openCounters: number;
    closedCounters: number;
    lastOfficialUpdateAt: string | null;
    overallEstimate: WaitEstimate;
  };
}

export interface OfficeFullResponse {
  office: OfficeSummaryItem;
  departments: DepartmentDetail[];
  recommendedTimes: {
    hasEnoughData?: boolean;
    bestWindowLabel: string;
    bestHour: number | null;
    hourlyProfile: {
      hour: number;
      label: string;
      avgWait: number | null;
      sampleCount?: number;
      confidence?: string;
      source?: string;
    }[];
  };
  recentObservations: Array<{
    _id: string;
    serviceId: string;
    crowdLevel: 'LOW' | 'MODERATE' | 'HIGH';
    observedWaitMinutes?: number | null;
    note: string;
    createdAt: string;
  }>;
  recentFeedback: Array<{
    _id: string;
    rating: number;
    accuracy: string;
    comment: string;
    createdAt: string;
  }>;
}
