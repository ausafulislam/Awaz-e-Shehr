import { CONTACT_DIRECTORY } from '@/config/directory';
import type { IWhatsappService } from './interfaces';

export const mockWhatsappService: IWhatsappService = {
  buildClickToChatUrl({ channelId, text }) {
    const entry = CONTACT_DIRECTORY[channelId];
    const cleanNumber = entry.value.replace(/[^\d]/g, '');
    return `https://wa.me/${cleanNumber}?text=${encodeURIComponent(text)}`;
  },

  async openWhatsApp({ channelId, text }) {
    await new Promise((resolve) => setTimeout(resolve, 300));
    const url = this.buildClickToChatUrl({ channelId, text });
    return {
      url,
      status: 'WhatsApp opened',
    };
  },
};
