'use client';

import React from 'react';
import { AppShell } from './AppShell';
import { AuthSessionBootstrap } from './AuthSessionBootstrap';
import { DemoControlsDrawer } from './DemoControlsDrawer';
import { ConsentModal } from '@/components/voice/ConsentModal';
import { MicPermissionModal } from '@/components/voice/MicPermissionModal';
import { SafetyAlertOverlay } from '@/components/voice/SafetyAlertOverlay';
import { SessionEndedModal } from '@/components/voice/SessionEndedModal';
import { ServiceWorkerRegistration } from '@/components/pwa/ServiceWorkerRegistration';

export function GlobalOverlays({ children }: { children: React.ReactNode }) {
  return (
    <AppShell>
      <AuthSessionBootstrap />
      {children}
      <ConsentModal />
      <MicPermissionModal />
      <SafetyAlertOverlay />
      <SessionEndedModal />
      <DemoControlsDrawer />
      <ServiceWorkerRegistration />
    </AppShell>
  );
}
