import type { ChannelId, DirectoryEntry } from '@/config/directory';
import type {
  ChannelChoice,
  ComplaintCategory,
  ComplaintFields,
  ComplaintRecord,
  ComplaintStatusLabel,
  ComposedReport,
  Language,
  OrbState,
  UserProfile,
} from '@/types/awaz';

export interface IDirectoryService {
  lookupChannel(category: ComplaintCategory | null): Promise<DirectoryEntry[]>;
  getChannelLabel(channelId: ChannelId, language?: Language): string;
  getChannelDestination(channelId: ChannelId): DirectoryEntry;
}

export interface IAuthService {
  signInWithGoogle(): Promise<UserProfile>;
  signOut(): Promise<void>;
  disconnectGmail(): Promise<void>;
  connectGmail(): Promise<boolean>;
}

export interface IGmailService {
  createDraft(params: {
    channelId: 'ke_email';
    subject: string;
    body: string;
  }): Promise<{ draftId: string; status: ComplaintStatusLabel }>;

  sendEmail(params: {
    channelId: 'ke_email';
    subject: string;
    body: string;
    approvalToken: string;
  }): Promise<{ messageId: string; status: ComplaintStatusLabel }>;
}

export interface IWhatsappService {
  buildClickToChatUrl(params: {
    channelId: 'ke_whatsapp';
    text: string;
  }): string;

  openWhatsApp(params: {
    channelId: 'ke_whatsapp';
    text: string;
  }): Promise<{ url: string; status: ComplaintStatusLabel }>;
}

export interface IComplaintsService {
  listComplaints(uid: string): Promise<ComplaintRecord[]>;
  saveComplaint(record: Omit<ComplaintRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<ComplaintRecord>;
  updateComplaint(
    id: string,
    patch: Partial<Pick<ComplaintRecord, 'userReference' | 'status' | 'statuses'>>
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
  readyForReview: boolean;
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
  navigateToReview?: boolean;
}

export interface IAgentService {
  processUserInput(params: {
    input: string;
    currentFields: ComplaintFields;
    language: Language;
  }): Promise<AgentTurnResponse>;

  composeReport(fields: ComplaintFields, language?: Language): ComposedReport;
  getScenarioA(): ScenarioStep[];
  getScenarioB(): ScenarioStep[];
}
