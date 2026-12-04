import { z } from 'zod';

export const ComplaintCategorySchema = z.enum([
  'power_outage',
  'voltage_problem',
  'transformer_feeder',
  'broken_wire',
  'meter_complaint',
  'billing_complaint',
  'connection_inquiry',
]);

export const ImpactSchema = z.enum(['single_home', 'multiple_homes', 'whole_street', 'unknown']);

export const StatusLabelSchema = z.enum([
  'Draft created',
  'Draft saved in your Gmail',
  'Email sent from your Gmail',
  'WhatsApp opened',
  'User says sent',
  'Reference number added',
]);

export const TranscriptItemSchema = z
  .object({
    sender: z.enum(['user', 'agent', 'system']),
    text: z.string().max(1500),
    isUrdu: z.boolean().optional(),
    timestamp: z.string().max(64),
  })
  .strict();

export const ComplaintPayloadSchema = z
  .object({
    category: ComplaintCategorySchema,
    categoryConfidence: z.number().min(0).max(1),
    area: z.string().min(1).max(200),
    startedAt: z.string().min(1).max(160),
    impact: ImpactSchema,
    consumerNumber: z.string().max(40).nullable().optional(),
    consumerRefMasked: z.string().max(40).nullable().optional(),
    hazardFlag: z.boolean().optional(),
    summary: z.string().min(1).max(1000),
    reportText: z.string().min(1).max(6000),
    emailSubject: z.string().max(300).optional(),
    channelChoice: z.enum(['email', 'whatsapp', 'both']),
    channelIds: z.array(z.enum(['ke_email', 'ke_whatsapp'])).min(1).max(2),
    saveTranscriptOptIn: z.boolean().optional(),
    transcript: z.array(TranscriptItemSchema).max(60).optional(),
  })
  .strict();

export type TranscriptItemInput = z.infer<typeof TranscriptItemSchema>;
