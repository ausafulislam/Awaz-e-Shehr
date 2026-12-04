import type { ComplaintRecord } from '@/types/awaz';
import type { IComplaintsService } from './interfaces';

const INITIAL_DEMO_COMPLAINTS: ComplaintRecord[] = [
  {
    id: 'cmp-karachi-101',
    uid: 'demo-user-karachi-01',
    category: 'power_outage',
    categoryConfidence: 0.96,
    area: 'Gulshan-e-Iqbal, Block 13-D',
    startedAt: 'Last night, 11:30 PM',
    impact: 'whole_street',
    consumerRefMasked: '••••4821',
    hazardFlag: false,
    summary:
      'Power outage in Gulshan-e-Iqbal Block 13-D affecting the whole street since 11:30 PM last night.',
    reportText:
      'Category: Power outage\nArea: Gulshan-e-Iqbal, Block 13-D\nStarted: Last night, 11:30 PM\nImpact: Whole street / block\nConsumer number: ••••4821\nSummary: Complete power outage on the street since last night. No electrical hazard observed.',
    emailSubject: 'Electricity Complaint: Power outage — Gulshan-e-Iqbal, Block 13-D',
    channelChoice: 'email',
    channelIds: ['ke_email'],
    status: 'Email sent from your Gmail',
    statuses: ['Draft created', 'Email sent from your Gmail'],
    gmailMessageId: 'mock-msg-8821a',
    createdAt: '2026-12-02T18:30:00.000Z',
    updatedAt: '2026-12-02T18:35:00.000Z',
  },
  {
    id: 'cmp-karachi-102',
    uid: 'demo-user-karachi-01',
    category: 'voltage_problem',
    categoryConfidence: 0.91,
    area: 'Clifton, Block 5',
    startedAt: 'Today, 09:00 AM',
    impact: 'multiple_homes',
    consumerRefMasked: null,
    hazardFlag: false,
    summary:
      'Low voltage fluctuation in Clifton Block 5 affecting multiple homes since 9:00 AM today.',
    reportText:
      'Category: Voltage problem\nArea: Clifton, Block 5\nStarted: Today, 09:00 AM\nImpact: Multiple homes\nConsumer number: Not provided\nSummary: Persistent low voltage causing appliances to trip across multiple apartments.',
    emailSubject: 'Electricity Complaint: Voltage problem — Clifton, Block 5',
    channelChoice: 'whatsapp',
    channelIds: ['ke_whatsapp'],
    status: 'WhatsApp opened',
    statuses: ['Draft created', 'WhatsApp opened'],
    createdAt: '2026-12-01T09:15:00.000Z',
    updatedAt: '2026-12-01T09:20:00.000Z',
  },
  {
    id: 'cmp-karachi-103',
    uid: 'demo-user-karachi-01',
    category: 'meter_complaint',
    categoryConfidence: 0.89,
    area: 'PECHS, Block 2',
    startedAt: '3 days ago',
    impact: 'single_home',
    consumerRefMasked: '••••9014',
    hazardFlag: false,
    summary: 'Digital electricity meter display blank in PECHS Block 2 for the past 3 days.',
    reportText:
      'Category: Meter complaint\nArea: PECHS, Block 2\nStarted: 3 days ago\nImpact: One home only\nConsumer number: ••••9014\nSummary: Digital meter screen is completely blank while supply remains active.',
    emailSubject: 'Electricity Complaint: Meter complaint — PECHS, Block 2',
    channelChoice: 'email',
    channelIds: ['ke_email'],
    status: 'Reference number added',
    statuses: ['Draft created', 'Draft saved in your Gmail', 'Email sent from your Gmail', 'Reference number added'],
    userReference: 'KE-USER-774920',
    createdAt: '2026-11-29T12:00:00.000Z',
    updatedAt: '2026-11-29T14:10:00.000Z',
  },
];

let memoryRecords: ComplaintRecord[] = [...INITIAL_DEMO_COMPLAINTS];

export const mockComplaintsService: IComplaintsService = {
  async listComplaints(uid: string): Promise<ComplaintRecord[]> {
    await new Promise((resolve) => setTimeout(resolve, 250));
    return memoryRecords
      .filter((item) => item.uid === uid)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  async saveComplaint(record): Promise<ComplaintRecord> {
    await new Promise((resolve) => setTimeout(resolve, 250));
    const now = new Date().toISOString();
    const created: ComplaintRecord = {
      ...record,
      id: `cmp-${Date.now().toString(36)}`,
      createdAt: now,
      updatedAt: now,
    };
    memoryRecords = [created, ...memoryRecords];
    return created;
  },

  async updateComplaint(id, patch): Promise<ComplaintRecord | null> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    let updated: ComplaintRecord | null = null;
    memoryRecords = memoryRecords.map((item) => {
      if (item.id !== id) return item;
      const nextStatuses = [...item.statuses];
      let nextStatus = patch.status ?? item.status;

      if (patch.markWhatsappOpened || patch.status === 'WhatsApp opened') {
        if (!nextStatuses.includes('WhatsApp opened')) {
          nextStatuses.push('WhatsApp opened');
        }
        nextStatus = 'WhatsApp opened';
      }
      if (patch.markUserSent || patch.status === 'User says sent') {
        if (!nextStatuses.includes('User says sent')) {
          nextStatuses.push('User says sent');
        }
        nextStatus = 'User says sent';
      }

      updated = {
        ...item,
        ...patch,
        status: nextStatus,
        statuses: patch.statuses ?? nextStatuses,
        updatedAt: new Date().toISOString(),
      };
      return updated;
    });
    return updated;
  },

  async deleteComplaint(id: string): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    memoryRecords = memoryRecords.filter((item) => item.id !== id);
  },

  async deleteAllForUser(uid: string): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 250));
    memoryRecords = memoryRecords.filter((item) => item.uid !== uid);
  },
};
