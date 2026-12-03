import { mockAgentService } from './mockAgentService';
import { mockAuthService } from './mockAuthService';
import { mockComplaintsService } from './mockComplaintsService';
import { mockDirectoryService } from './mockDirectoryService';
import { mockGmailService } from './mockGmailService';
import { mockWhatsappService } from './mockWhatsappService';
import { realAgentService } from './realAgentService';
import { realAuthService } from './realAuthService';
import { realComplaintsService } from './realComplaintsService';
import { realDirectoryService } from './realDirectoryService';
import { realGmailService } from './realGmailService';
import { realWhatsappService } from './realWhatsappService';

export * from './interfaces';

const USE_MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS === 'true';

export const agentService = USE_MOCKS ? mockAgentService : realAgentService;
export const authService = USE_MOCKS ? mockAuthService : realAuthService;
export const gmailService = USE_MOCKS ? mockGmailService : realGmailService;
export const whatsappService = USE_MOCKS ? mockWhatsappService : realWhatsappService;
export const complaintsService = USE_MOCKS ? mockComplaintsService : realComplaintsService;
export const directoryService = USE_MOCKS ? mockDirectoryService : realDirectoryService;
