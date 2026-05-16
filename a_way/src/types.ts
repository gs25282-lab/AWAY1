export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  friendCode?: string;
  friends: string[];
  isSecretMode?: boolean;
  createdAt: string;
}

export interface Group {
  id: string;
  name: string;
  members: string[];
  createdBy: string;
  createdAt: string;
  description?: string;
}

export interface Availability {
  id?: string;
  groupId: string;
  userId: string;
  date: string;
  timeBlocks: string[]; // ["14:00", "15:00", "18:00"] 형태로 저장
}

export interface Place {
  placeId: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  addedBy: string;
  category?: string;
}

export enum TravelMode {
  WALKING = 'WALKING',
  TRANSIT = 'TRANSIT',
  DRIVING = 'DRIVING'
}

export enum ScheduleStatus {
  PLANNING = 'PLANNING',
  CONFIRMED = 'CONFIRMED',
  COMPLETED = 'COMPLETED'
}

export interface TransitStep {
  type: 'BUS' | 'SUBWAY' | 'WALK';
  lineName?: string; // e.g., "143", "Line 2"
  instruction: string;
  durationMinutes: number;
}

export interface TransitOption {
  id: string;
  totalDuration: number;
  steps: TransitStep[];
  departureTime?: string; // Estimated departure or wait time
}

export interface RouteSegment {
  fromPlaceId: string;
  toPlaceId: string;
  travelMode: TravelMode;
  options: TransitOption[];
}

export interface Message {
  id?: string;
  groupId?: string;
  scheduleId?: string;
  senderId: string;
  senderName: string;
  senderPhoto?: string;
  content: string;
  timestamp: any;
}

export interface Schedule {
  id: string;
  groupId: string;
  ownerId: string;
  title?: string;
  members: string[];
  date: string;
  places: Place[];
  optimizedOrder: number[];
  travelMode: TravelMode;
  status: ScheduleStatus;
  memo?: string;
  meetingPoint?: Place;
  selectedTime?: string;
  lastOptimizedAt?: string;
  optimizationSummary?: string;
  routeSegments?: RouteSegment[]; 
}

export type NotificationType = 'friend_request' | 'schedule_invite' | 'friend_added_you';
export type NotificationStatus = 'pending' | 'accepted' | 'declined' | 'accepted_by_secret';

export interface AppNotification {
  id: string;
  toUserId: string;
  fromUserId: string;
  fromUserName: string;
  fromUserPhoto?: string;
  type: NotificationType;
  status: NotificationStatus;
  data?: any; // e.g., { scheduleId: '...', scheduleTitle: '...' }
  createdAt: any;
}
