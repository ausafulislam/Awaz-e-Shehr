import { CONTACT_DIRECTORY } from '@/config/directory';
import type { IGmailService } from './interfaces';

export const mockGmailService: IGmailService = {
  async createDraft({ channelId, subject, body }) {
    await new Promise((resolve) => setTimeout(resolve, 450));
    const recipient = CONTACT_DIRECTORY[channelId];
    if (!recipient || !subject.trim() || !body.trim()) {
      throw new Error('Invalid draft parameters');
    }
    return {
      draftId: `mock-draft-${Date.now().toString(36)}`,
      status: 'Draft saved in your Gmail',
    };
  },

  async sendEmail({ channelId, subject, body, approvalToken }) {
    await new Promise((resolve) => setTimeout(resolve, 650));
    if (!approvalToken || !approvalToken.startsWith('approved-')) {
      throw new Error('Missing or invalid human approval token');
    }
    const recipient = CONTACT_DIRECTORY[channelId];
    if (!recipient || !subject.trim() || !body.trim()) {
      throw new Error('Invalid email payload');
    }
    return {
      messageId: `mock-msg-${Date.now().toString(36)}`,
      status: 'Email sent from your Gmail',
    };
  },
};
