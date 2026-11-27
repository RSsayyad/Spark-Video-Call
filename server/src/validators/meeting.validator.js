import { z } from 'zod';
import { isValidMeetingCode, normalizeMeetingCode } from '../utils/meetingCode.js';

export const createMeetingSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .optional()
});

export const guestJoinSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, 'Display name must be at least 2 characters')
    .max(80, 'Display name cannot exceed 80 characters'),
  meetingCode: z
    .string()
    .trim()
    .transform((val) => normalizeMeetingCode(val))
    .refine((val) => isValidMeetingCode(val), 'Invalid meeting code format (expected xxx-xxxx-xxx)')
});

export const meetingCodeParamSchema = z.object({
  code: z
    .string()
    .trim()
    .transform((val) => normalizeMeetingCode(val))
    .refine((val) => isValidMeetingCode(val), 'Invalid meeting code format')
});

export const chatMessageSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(2000, 'Message cannot exceed 2000 characters')
});

export function validatePayload(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) {
    const errors = result.error.issues.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message
    }));
    return { ok: false, errors };
  }
  return { ok: true, data: result.data };
}
