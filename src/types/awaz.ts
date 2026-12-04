export type OrbState =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'muted'
  | 'error'
  | 'hazard';

export type Language = 'en' | 'ur';

export type ComplaintCategory =
  | 'power_outage'
  | 'voltage_problem'
  | 'transformer_feeder'
  | 'broken_wire'
  | 'meter_complaint'
  | 'billing_complaint'
  | 'connection_inquiry';

export type ImpactLevel = 'single_home' | 'multiple_homes' | 'whole_street' | 'unknown';

export type ChannelChoice = 'email' | 'whatsapp' | 'both';

/**
 * Strictly constrained honest status labels per PRD Section 11.
 * Never use "Registered" or "Received".
 */
export type ComplaintStatusLabel =
  | 'Draft created'
  | 'Draft saved in your Gmail'
  | 'Email sent from your Gmail'
  | 'WhatsApp opened'
  | 'User says sent'
  | 'Reference number added';

export interface ComplaintFields {
  category: ComplaintCategory | null;
  categoryConfidence: number | null;
  area: string | null;
  startedAt: string | null;
  impact: ImpactLevel | null;
  consumerNumber: string | null;
  hazardDetected: boolean;
  hazardNote: string | null;
  summary: string | null;
}

export interface ComposedReport {
  emailSubject: string;
  emailBody: string;
  whatsappText: string;
}

export interface ComplaintRecord {
  id: string;
  uid: string;
  category: ComplaintCategory;
  categoryConfidence: number;
  area: string;
  startedAt: string;
  impact: ImpactLevel;
  consumerRefMasked: string | null;
  hazardFlag: boolean;
  summary: string;
  reportText: string;
  emailSubject?: string;
  channelChoice: ChannelChoice;
  channelIds: ('ke_email' | 'ke_whatsapp')[];
  status: ComplaintStatusLabel;
  statuses: ComplaintStatusLabel[];
  gmailMessageId?: string;
  userReference?: string;
  createdAt: string; // ISO UTC
  updatedAt: string; // ISO UTC
}

export interface TranscriptMessage {
  id: string;
  sender: 'user' | 'agent' | 'system';
  text: string;
  isUrdu?: boolean;
  isInterim?: boolean;
  timestamp: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  initials: string;
  photoURL?: string | null;
  gmailConnected: boolean;
}

export type MicPermissionState =
  | 'prompt'
  | 'granted'
  | 'denied'
  | 'not-found'
  | 'unsupported';

export type ConnectionState = 'connected' | 'connecting' | 'reconnecting' | 'offline' | 'unavailable';

export interface ToastMessage {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  title: string;
  description?: string;
}

export type AudioLevelCallback = (level: number, frequencyData: Uint8Array) => void;

export interface AudioLevelSource {
  subscribe: (callback: AudioLevelCallback) => () => void;
  stop: () => void;
}
