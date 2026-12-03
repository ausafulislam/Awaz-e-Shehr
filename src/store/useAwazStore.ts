'use client';

import { create } from 'zustand';
import {
  authService,
  complaintsService,
  directoryService,
} from '@/services';
import type {
  ChannelChoice,
  ComplaintFields,
  ComplaintRecord,
  ComplaintStatusLabel,
  ConnectionState,
  Language,
  MicPermissionState,
  OrbState,
  ToastMessage,
  TranscriptMessage,
  UserProfile,
} from '@/types/awaz';

const EMPTY_FIELDS: ComplaintFields = {
  category: null,
  categoryConfidence: null,
  area: null,
  startedAt: null,
  impact: null,
  consumerNumber: null,
  hazardDetected: false,
  hazardNote: null,
  summary: null,
};

interface AwazStoreState {
  // User & Auth
  user: UserProfile | null;
  consentAccepted: boolean;
  demoMode: boolean;

  // Language & Accessibility
  language: Language;
  reduceMotion: boolean;

  // Voice & Orb State
  orbState: OrbState;
  audioLevel: number;
  frequencyData: number[];
  isMuted: boolean;
  textMode: boolean;
  micPermission: MicPermissionState;
  connectionState: ConnectionState;
  sessionActive: boolean;
  sessionSecondsElapsed: number;
  sessionEndedModalOpen: boolean;

  // Transcript & Intake
  transcript: TranscriptMessage[];
  fields: ComplaintFields;
  recentlyUpdatedFields: (keyof ComplaintFields)[];
  hazardOverlayOpen: boolean;

  // Review & Result
  channelChoice: ChannelChoice;
  latestResultRecord: ComplaintRecord | null;
  latestStatuses: ComplaintStatusLabel[];

  // Complaints History
  complaints: ComplaintRecord[];
  complaintsLoading: boolean;

  // UI Chrome & Overlays
  consentModalOpen: boolean;
  micModalOpen: boolean;
  demoControlsOpen: boolean;
  isOffline: boolean;
  serviceUnavailable: boolean;
  pwaHintDismissed: boolean;
  toasts: ToastMessage[];

  // Actions
  setLanguage: (lang: Language) => void;
  setReduceMotion: (val: boolean) => void;
  signInDemo: () => Promise<UserProfile>;
  signOut: () => Promise<void>;
  disconnectGmail: () => Promise<void>;
  connectGmail: () => Promise<void>;
  setConsentAccepted: (val: boolean) => void;
  setConsentModalOpen: (val: boolean) => void;
  setMicModalOpen: (val: boolean) => void;
  setMicPermission: (state: MicPermissionState) => void;
  setOrbState: (state: OrbState) => void;
  setAudioTelemetry: (level: number, freq?: number[]) => void;
  setIsMuted: (muted: boolean) => void;
  setTextMode: (textMode: boolean) => void;
  setConnectionState: (state: ConnectionState) => void;
  setSessionActive: (active: boolean) => void;
  tickSessionTimer: () => void;
  resetSessionTimer: () => void;
  setSessionEndedModalOpen: (open: boolean) => void;

  addTranscriptMessage: (msg: Omit<TranscriptMessage, 'id' | 'timestamp'>) => string;
  updateTranscriptMessage: (id: string, patch: Partial<TranscriptMessage>) => void;
  clearTranscript: () => void;

  updateFields: (patch: Partial<ComplaintFields>) => void;
  clearFields: () => void;
  setHazardOverlayOpen: (open: boolean) => void;

  setChannelChoice: (choice: ChannelChoice) => void;
  setLatestResult: (record: ComplaintRecord, statuses: ComplaintStatusLabel[]) => void;

  loadComplaints: () => Promise<void>;
  saveNewComplaint: (
    payload: Omit<ComplaintRecord, 'id' | 'uid' | 'createdAt' | 'updatedAt'>
  ) => Promise<ComplaintRecord>;
  updateComplaintRecord: (
    id: string,
    patch: Partial<Pick<ComplaintRecord, 'userReference' | 'status' | 'statuses'>>
  ) => Promise<void>;
  deleteComplaintRecord: (id: string) => Promise<void>;
  deleteAllUserData: () => Promise<void>;

  setDemoControlsOpen: (open: boolean) => void;
  setIsOffline: (offline: boolean) => void;
  setServiceUnavailable: (unavailable: boolean) => void;
  dismissPwaHint: () => void;
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  removeToast: (id: string) => void;
}

export const useAwazStore = create<AwazStoreState>((set, get) => ({
  user: null,
  consentAccepted: false,
  demoMode: true,

  language: 'en',
  reduceMotion: false,

  orbState: 'idle',
  audioLevel: 0,
  frequencyData: new Array(40).fill(0),
  isMuted: false,
  textMode: false,
  micPermission: 'prompt',
  connectionState: 'connected',
  sessionActive: false,
  sessionSecondsElapsed: 0,
  sessionEndedModalOpen: false,

  transcript: [],
  fields: { ...EMPTY_FIELDS },
  recentlyUpdatedFields: [],
  hazardOverlayOpen: false,

  channelChoice: 'email',
  latestResultRecord: null,
  latestStatuses: [],

  complaints: [],
  complaintsLoading: false,

  consentModalOpen: false,
  micModalOpen: false,
  demoControlsOpen: false,
  isOffline: false,
  serviceUnavailable: false,
  pwaHintDismissed: false,
  toasts: [],

  setLanguage: (language) => set({ language }),
  setReduceMotion: (reduceMotion) => set({ reduceMotion }),

  signInDemo: async () => {
    const profile = await authService.signInWithGoogle();
    set({ user: profile });
    await get().loadComplaints();
    return profile;
  },

  signOut: async () => {
    await authService.signOut();
    set({
      user: null,
      consentAccepted: false,
      complaints: [],
      sessionActive: false,
      orbState: 'idle',
    });
  },

  disconnectGmail: async () => {
    await authService.disconnectGmail();
    const current = get().user;
    if (current) {
      set({ user: { ...current, gmailConnected: false } });
    }
  },

  connectGmail: async () => {
    const ok = await authService.connectGmail();
    const current = get().user;
    if (current && ok) {
      set({ user: { ...current, gmailConnected: true } });
    }
  },

  setConsentAccepted: (consentAccepted) => set({ consentAccepted }),
  setConsentModalOpen: (consentModalOpen) => set({ consentModalOpen }),
  setMicModalOpen: (micModalOpen) => set({ micModalOpen }),
  setMicPermission: (micPermission) => set({ micPermission }),
  setOrbState: (orbState) => set({ orbState }),
  setAudioTelemetry: (audioLevel, freq) =>
    set((state) => ({
      audioLevel,
      frequencyData: freq ?? state.frequencyData,
    })),
  setIsMuted: (isMuted) =>
    set({
      isMuted,
      orbState: isMuted ? 'muted' : 'listening',
    }),
  setTextMode: (textMode) => set({ textMode }),
  setConnectionState: (connectionState) => set({ connectionState }),
  setSessionActive: (sessionActive) => set({ sessionActive }),

  tickSessionTimer: () => {
    const next = get().sessionSecondsElapsed + 1;
    if (next >= 300) {
      set({
        sessionSecondsElapsed: 300,
        sessionActive: false,
        orbState: 'idle',
        sessionEndedModalOpen: true,
      });
    } else {
      set({ sessionSecondsElapsed: next });
    }
  },

  resetSessionTimer: () => set({ sessionSecondsElapsed: 0, sessionEndedModalOpen: false }),
  setSessionEndedModalOpen: (sessionEndedModalOpen) => set({ sessionEndedModalOpen }),

  addTranscriptMessage: (msg) => {
    const id = `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const entry: TranscriptMessage = {
      ...msg,
      id,
      timestamp: new Date().toISOString(),
    };
    set((state) => ({ transcript: [...state.transcript, entry] }));
    return id;
  },

  updateTranscriptMessage: (id, patch) => {
    set((state) => ({
      transcript: state.transcript.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }));
  },

  clearTranscript: () => set({ transcript: [] }),

  updateFields: (patch) => {
    const updatedKeys = Object.keys(patch) as (keyof ComplaintFields)[];
    set((state) => ({
      fields: { ...state.fields, ...patch },
      recentlyUpdatedFields: updatedKeys,
    }));
    setTimeout(() => {
      set((state) => ({
        recentlyUpdatedFields: state.recentlyUpdatedFields.filter(
          (k) => !updatedKeys.includes(k)
        ),
      }));
    }, 1200);
  },

  clearFields: () => set({ fields: { ...EMPTY_FIELDS }, recentlyUpdatedFields: [] }),

  setHazardOverlayOpen: (hazardOverlayOpen) =>
    set((state) => ({
      hazardOverlayOpen,
      orbState: hazardOverlayOpen ? 'hazard' : state.orbState === 'hazard' ? 'idle' : state.orbState,
    })),

  setChannelChoice: (channelChoice) => set({ channelChoice }),

  setLatestResult: (latestResultRecord, latestStatuses) =>
    set({ latestResultRecord, latestStatuses }),

  loadComplaints: async () => {
    const uid = get().user?.uid || 'demo-user-karachi-01';
    set({ complaintsLoading: true });
    try {
      const items = await complaintsService.listComplaints(uid);
      set({ complaints: items, complaintsLoading: false });
    } catch {
      set({ complaintsLoading: false });
    }
  },

  saveNewComplaint: async (payload) => {
    const uid = get().user?.uid || 'demo-user-karachi-01';
    const created = await complaintsService.saveComplaint({ ...payload, uid });
    set((state) => ({
      complaints: [created, ...state.complaints],
      latestResultRecord: created,
      latestStatuses: created.statuses,
    }));
    return created;
  },

  updateComplaintRecord: async (id, patch) => {
    const updated = await complaintsService.updateComplaint(id, patch);
    if (!updated) return;
    set((state) => ({
      complaints: state.complaints.map((c) => (c.id === id ? updated : c)),
      latestResultRecord:
        state.latestResultRecord?.id === id ? updated : state.latestResultRecord,
      latestStatuses:
        state.latestResultRecord?.id === id ? updated.statuses : state.latestStatuses,
    }));
  },

  deleteComplaintRecord: async (id) => {
    await complaintsService.deleteComplaint(id);
    set((state) => ({
      complaints: state.complaints.filter((c) => c.id !== id),
    }));
  },

  deleteAllUserData: async () => {
    const uid = get().user?.uid || 'demo-user-karachi-01';
    await complaintsService.deleteAllForUser(uid);
    set({
      complaints: [],
      transcript: [],
      fields: { ...EMPTY_FIELDS },
      latestResultRecord: null,
      latestStatuses: [],
    });
  },

  setDemoControlsOpen: (demoControlsOpen) => set({ demoControlsOpen }),
  setIsOffline: (isOffline) =>
    set((state) => ({
      isOffline,
      connectionState: isOffline ? 'offline' : 'connected',
      orbState: isOffline ? 'error' : state.orbState === 'error' ? 'idle' : state.orbState,
    })),
  setServiceUnavailable: (serviceUnavailable) =>
    set({
      serviceUnavailable,
      connectionState: serviceUnavailable ? 'unavailable' : 'connected',
    }),
  dismissPwaHint: () => set({ pwaHintDismissed: true }),

  addToast: (toast) => {
    const id = `toast-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    set((state) => ({ toasts: [...state.toasts, { ...toast, id }] }));
    setTimeout(() => {
      get().removeToast(id);
    }, 4500);
  },

  removeToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),
}));

export function getChannelDestinationInfo(channelId: 'ke_email' | 'ke_whatsapp', language: Language) {
  const dest = directoryService.getChannelDestination(channelId);
  return {
    label: language === 'ur' ? dest.labelUr : dest.label,
    value: dest.value,
  };
}
