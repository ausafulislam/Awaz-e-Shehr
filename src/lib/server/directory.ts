import type { ChannelId } from '@/config/directory';

export interface ServerDirectoryEntry {
  id: ChannelId;
  label: string;
  labelUr: string;
  value: string;
  description: string;
}

const SERVER_DIRECTORY: Record<ChannelId, ServerDirectoryEntry> = {
  ke_email: {
    id: 'ke_email',
    label: 'Complaint email',
    labelUr: 'شکایتی ای میل',
    value: process.env.DEMO_COMPLAINT_EMAIL?.trim() || 'ausafkhan7777@gmail.com',
    description: 'Demo inbox used during testing so no real complaints are sent to K-Electric.',
  },
  ke_whatsapp: {
    id: 'ke_whatsapp',
    label: 'Complaint WhatsApp',
    labelUr: 'شکایتی واٹس ایپ',
    value: process.env.DEMO_COMPLAINT_WHATSAPP?.trim() || '923713920266',
    description: 'Demo WhatsApp number formatted for click-to-chat.',
  },
};

export function getServerDirectoryLabels() {
  return Object.values(SERVER_DIRECTORY).map(({ id, label, labelUr, description }) => ({
    id,
    label,
    labelUr,
    description,
  }));
}

export function getServerDirectoryDestination(channelId: ChannelId): ServerDirectoryEntry {
  const entry = SERVER_DIRECTORY[channelId];
  if (!entry) {
    throw new Error('Unknown directory channel');
  }
  return entry;
}
