export type ChannelId = 'ke_email' | 'ke_whatsapp';

export interface DirectoryEntry {
  id: ChannelId;
  label: string;
  labelUr: string;
  value: string;
  description: string;
}

/**
 * Single source of truth for demo contact values.
 * UI displays labels; agent tools only reference channel IDs.
 */
export const CONTACT_DIRECTORY: Record<ChannelId, DirectoryEntry> = {
  ke_email: {
    id: 'ke_email',
    label: 'Complaint email',
    labelUr: 'شکایتی ای میل',
    value: 'ausafkhan7777@gmail.com',
    description: 'Demo inbox used during testing so no real complaints are sent to K-Electric.',
  },
  ke_whatsapp: {
    id: 'ke_whatsapp',
    label: 'Complaint WhatsApp',
    labelUr: 'شکایتی واٹس ایپ',
    value: '923713920266',
    description: 'Demo WhatsApp number formatted for click-to-chat.',
  },
};
