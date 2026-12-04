import type { ChannelId, DirectoryEntry } from '@/config/directory';
import type {
  ChannelChoice,
  ComplaintCategory,
  ComplaintFields,
  ComplaintRecord,
  ComplaintStatusLabel,
  ComposedReport,
  ImpactLevel,
  Language,
  OrbState,
  TranscriptMessage,
  UserProfile,
} from '@/types/awaz';

export interface ServerComplaintPayload {
  category: ComplaintCategory;
  categoryConfidence: number;
  area: string;
  startedAt: string;
  impact: ImpactLevel;
  consumerNumber?: string | null;
  consumerRefMasked?: string | null;
  hazardFlag?: boolean;
  summary: string;
  reportText: string;
  emailSubject?: string;
  channelChoice: ChannelChoice;
  channelIds: ChannelId[];
  saveTranscriptOptIn?: boolean;
  transcript?: Pick<TranscriptMessage, 'sender' | 'text' | 'isUrdu' | 'timestamp'>[];
}

export interface IDirectoryService {
  lookupChannel(category: ComplaintCategory | null): Promise<DirectoryEntry[]>;
  getChannelLabel(channelId: ChannelId, language?: Language): string;
  getChannelDestination(channelId: ChannelId): DirectoryEntry;
}

export interface IAuthService {
  signInWithGoogle(options?: { useRedirect?: boolean }): Promise<UserProfile>;
  signOut(): Promise<void>;
  disconnectGmail(): Promise<void>;
  connectGmail(options?: { useRedirect?: boolean }): Promise<{
    connected: boolean;
    accessToken: string | null;
  }>;
}

export interface IGmailService {
  issueApproval(params: {
    channelId: 'ke_email' | 'ke_whatsapp';
    subject: string;
    body: string;
  }): Promise<{ approvalToken: string; approvalId: string; expiresAt: string }>;

  createDraft(params: {
    channelId: 'ke_email';
    subject: string;
    body: string;
    complaintId?: string;
    complaintPayload?: ServerComplaintPayload;
  }): Promise<{
    draftId: string;
    status: ComplaintStatusLabel;
    complaint?: ComplaintRecord;
  }>;

  sendEmail(params: {
    channelId: 'ke_email';
    subject: string;
    body: string;
    approvalToken: string;
    complaintId?: string;
    complaintPayload?: ServerComplaintPayload;
  }): Promise<{
    messageId: string;
    status: ComplaintStatusLabel;
    complaint?: ComplaintRecord;
  }>;
}

export interface IWhatsappService {
  buildClickToChatUrl(params: {
    channelId: 'ke_whatsapp';
    text: string;
  }): string;

  openWhatsApp(params: {
    channelId: 'ke_whatsapp';
    text: string;
    approvalToken?: string;
    complaintId?: string;
    complaintPayload?: ServerComplaintPayload;
    deferStatus?: boolean;
  }): Promise<{
    url: string;
    status: ComplaintStatusLabel;
    deferred?: boolean;
    complaint?: ComplaintRecord;
  }>;
}

export interface IComplaintsService {
  listComplaints(uid: string): Promise<ComplaintRecord[]>;
  saveComplaint(
    record: Omit<ComplaintRecord, 'id' | 'createdAt' | 'updatedAt'> & {
      consumerNumber?: string | null;
      saveTranscriptOptIn?: boolean;
      transcript?: Pick<TranscriptMessage, 'sender' | 'text' | 'isUrdu' | 'timestamp'>[];
    }
  ): Promise<ComplaintRecord>;
  updateComplaint(
    id: string,
    patch: Partial<Pick<ComplaintRecord, 'userReference' | 'status' | 'statuses'>> & {
      markWhatsappOpened?: boolean;
      markUserSent?: boolean;
    }
  ): Promise<ComplaintRecord | null>;
  deleteComplaint(id: string): Promise<void>;
  deleteAllForUser(uid: string): Promise<void>;
}

export interface AgentTurnResponse {
  replyText: string;
  replyIsUrdu?: boolean;
  updatedFields: Partial<ComplaintFields>;
  hazardTriggered: boolean;
  hazardReason?: string;
  readyForReview?: boolean;
  confirmationRequest?: {
    channelIds: ('ke_email' | 'ke_whatsapp')[];
  };
  submitRequest?: {
    channelIds: ('ke_email' | 'ke_whatsapp')[];
  };
  suggestedChannel?: ChannelChoice;
}

export interface ScenarioStep {
  delayMs: number;
  orbState: OrbState;
  speaker?: 'user' | 'agent';
  text?: string;
  isUrdu?: boolean;
  interim?: boolean;
  fieldUpdates?: Partial<ComplaintFields>;
  triggerHazard?: boolean;
  requestConfirmation?: {
    channelIds: ('ke_email' | 'ke_whatsapp')[];
  };
  navigateToReview?: boolean;
}

export interface IAgentService {
  processUserInput(params: {
    input: string;
    currentFields: ComplaintFields;
    language: Language;
    pendingConfirmation?: {
      channelIds: ('ke_email' | 'ke_whatsapp')[];
      confirmed: boolean;
      readbackCompleted: boolean;
    } | null;
    userDisplayName?: string;
  }): Promise<AgentTurnResponse>;

  composeReport(
    fields: ComplaintFields,
    language?: Language,
    userDisplayName?: string
  ): ComposedReport;
  getScenarioA(): ScenarioStep[];
  getScenarioB(): ScenarioStep[];
}
