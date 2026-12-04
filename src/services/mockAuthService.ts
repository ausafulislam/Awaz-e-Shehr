import { clearGmailSession, saveGmailSession } from '@/lib/gmailSession';
import type { UserProfile } from '@/types/awaz';
import type { IAuthService } from './interfaces';

const DEMO_USER: UserProfile = {
  uid: 'demo-user-karachi-01',
  displayName: 'Zara Khan',
  email: 'zara.khan@gmail.com',
  initials: 'ZK',
  photoURL: null,
  gmailConnected: true,
};

export const mockAuthService: IAuthService = {
  async signInWithGoogle(): Promise<UserProfile> {
    await new Promise((resolve) => setTimeout(resolve, 450));
    saveGmailSession(DEMO_USER.uid, 'mock-gmail-access-token');
    return { ...DEMO_USER };
  },

  async signOut(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 150));
    clearGmailSession(DEMO_USER.uid);
  },

  async disconnectGmail(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    clearGmailSession(DEMO_USER.uid);
  },

  async connectGmail(): Promise<{ connected: boolean; accessToken: string | null }> {
    await new Promise((resolve) => setTimeout(resolve, 350));
    saveGmailSession(DEMO_USER.uid, 'mock-gmail-access-token');
    return { connected: true, accessToken: 'mock-gmail-access-token' };
  },
};
