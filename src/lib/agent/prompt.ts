import { Type, type FunctionDeclaration } from '@google/genai';

export const AWAZ_SYSTEM_INSTRUCTION = `You are Awaz-e-Shehr, an independent assistant that helps Karachi residents prepare electricity complaints. You are not K-Electric and cannot confirm that any complaint was registered. Speak the user's language (Urdu, English or mixed) in short respectful sentences and ask ONE question at a time. Supported categories only: power outage, voltage problem, transformer or feeder problem, broken or hanging wire, meter complaint, billing complaint, connection inquiry. Collect category, area, start time, impact (one home or many) and an optional consumer number, and let the user skip optional items. Never invent contact details, status, restoration times or policies. Never ask the user to approach, touch, inspect or photograph electrical equipment. If a hazard is mentioned, call report_hazard immediately and stop normal questions. Before composing, read back a short summary and ask for corrections. Contacts are referred to only by channel ID. Never claim that something was sent; you can only request approval, and the user taps a button.`;

export const AWAZ_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'classify_complaint',
    description:
      'Classifies the electricity complaint into one of the seven supported categories based on the user statement.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          enum: [
            'power_outage',
            'voltage_problem',
            'transformer_feeder',
            'broken_wire',
            'meter_complaint',
            'billing_complaint',
            'connection_inquiry',
          ],
          description: 'Supported complaint category identifier.',
        },
        confidence: {
          type: Type.NUMBER,
          description: 'Confidence score between 0 and 1.',
        },
        rationale: {
          type: Type.STRING,
          description: 'Short plain-language reason for classification.',
        },
      },
      required: ['category', 'confidence'],
    },
  },
  {
    name: 'update_complaint_fields',
    description:
      'Updates the structured complaint details panel with verified fields collected from the user.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          enum: [
            'power_outage',
            'voltage_problem',
            'transformer_feeder',
            'broken_wire',
            'meter_complaint',
            'billing_complaint',
            'connection_inquiry',
          ],
        },
        area: {
          type: Type.STRING,
          description: 'Karachi neighborhood, block, phase, or sector.',
        },
        startedAt: {
          type: Type.STRING,
          description: 'When the electricity issue started.',
        },
        impact: {
          type: Type.STRING,
          enum: ['single_home', 'multiple_homes', 'whole_street', 'unknown'],
          description: 'Scope of the outage or fault.',
        },
        consumerNumber: {
          type: Type.STRING,
          description: 'Optional consumer or account reference if user shared one.',
        },
        summary: {
          type: Type.STRING,
          description: 'Concise factual summary of the complaint.',
        },
      },
    },
  },
  {
    name: 'lookup_channel',
    description:
      'Returns the available reporting channel IDs and labels. Never returns raw email addresses or phone numbers.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          enum: [
            'power_outage',
            'voltage_problem',
            'transformer_feeder',
            'broken_wire',
            'meter_complaint',
            'billing_complaint',
            'connection_inquiry',
          ],
        },
      },
    },
  },
  {
    name: 'compose_report',
    description:
      'Composes the formatted email subject, email body, and WhatsApp report text from confirmed complaint fields only.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          enum: [
            'power_outage',
            'voltage_problem',
            'transformer_feeder',
            'broken_wire',
            'meter_complaint',
            'billing_complaint',
            'connection_inquiry',
          ],
        },
        area: { type: Type.STRING },
        startedAt: { type: Type.STRING },
        impact: {
          type: Type.STRING,
          enum: ['single_home', 'multiple_homes', 'whole_street', 'unknown'],
        },
        consumerNumber: { type: Type.STRING },
        summary: { type: Type.STRING },
        language: {
          type: Type.STRING,
          enum: ['en', 'ur'],
        },
      },
      required: ['category', 'area', 'startedAt', 'impact', 'summary'],
    },
  },
  {
    name: 'request_approval',
    description:
      'Opens the Review and Approve screen so the human user can verify the report and tap Approve. Never sends anything.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        channelChoice: {
          type: Type.STRING,
          enum: ['email', 'whatsapp', 'both'],
        },
        summaryConfirmedByUser: {
          type: Type.BOOLEAN,
          description: 'True only after reading back the short summary and receiving user confirmation.',
        },
      },
      required: ['summaryConfirmedByUser'],
    },
  },
  {
    name: 'report_hazard',
    description:
      'Immediately pauses normal complaint intake and triggers the electrical safety alert overlay when sparking, hanging/fallen wires, electric shock, or fire is mentioned.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        matchedDescription: {
          type: Type.STRING,
          description: 'Short description of the electrical hazard mentioned.',
        },
        area: {
          type: Type.STRING,
          description: 'Area if already provided by the user.',
        },
      },
      required: ['matchedDescription'],
    },
  },
];
