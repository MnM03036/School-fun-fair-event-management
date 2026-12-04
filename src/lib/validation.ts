import { z } from "zod";

export const e164PhoneSchema = z
  .string()
  .trim()
  .transform((val) => {
    // Normalize common 10-digit Indian mobile inputs to +91 if no country code given
    const cleaned = val.replace(/[\s\-()]/g, "");
    if (/^[6-9]\d{9}$/.test(cleaned)) {
      return `+91${cleaned}`;
    }
    if (/^0[6-9]\d{9}$/.test(cleaned)) {
      return `+91${cleaned.slice(1)}`;
    }
    return cleaned;
  })
  .refine((val) => /^\+[1-9][0-9]{7,14}$/.test(val), {
    message: "Enter a valid mobile number (e.g. +919876543210 or 10-digit Indian number)",
  });

export const registerStudentSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(120),
  rollNumber: z.string().trim().min(1, "Roll number is required").max(40),
  collegeName: z.string().trim().min(2, "College name is required").max(160),
  department: z.string().trim().min(1, "Department is required").max(100),
  className: z.string().trim().min(1, "Class is required").max(60),
  phone: e164PhoneSchema,
});

export const verifyStudentSchema = z.object({
  approve: z.boolean(),
  rejectionReason: z.string().trim().max(300).optional(),
});

export const createSongRequestSchema = z.object({
  songTitle: z.string().trim().min(1, "Song title is required").max(140),
  artist: z.string().trim().max(120).optional().default(""),
  dedication: z.string().trim().max(240).optional().default(""),
});

export const reasonSchema = z.object({
  reason: z.string().trim().min(2, "Please provide a brief reason").max(300),
});

export const optionalReasonSchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

export const reorderQueueSchema = z.object({
  orderedSongRequestIds: z.array(z.string().uuid()),
});

export const castVoteSchema = z.object({
  selfieId: z.string().uuid(),
  displayName: z.string().trim().min(2, "Your name is required").max(100),
});

export const sendOtpSchema = z.object({
  phone: e164PhoneSchema,
  displayName: z.string().trim().min(2, "Your name is required").max(100),
});

export const verifyOtpSchema = z.object({
  phone: e164PhoneSchema,
  token: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit OTP"),
  displayName: z.string().trim().min(2).max(100).optional(),
});

export const updateEventSettingsSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  collegeName: z.string().trim().min(2).max(160).optional(),
  contestTitle: z.string().trim().min(2).max(120).optional(),
  timezone: z.string().trim().min(2).max(60).optional(),
  status: z.enum(["draft", "live", "archived"]).optional(),
  songControlMode: z.enum(["manual", "scheduled"]).optional(),
  songManualOpen: z.boolean().optional(),
  songOpensAt: z.string().datetime().nullable().optional(),
  songClosesAt: z.string().datetime().nullable().optional(),
  selfieControlMode: z.enum(["manual", "scheduled"]).optional(),
  selfieManualOpen: z.boolean().optional(),
  selfieOpensAt: z.string().datetime().nullable().optional(),
  selfieClosesAt: z.string().datetime().nullable().optional(),
  votingControlMode: z.enum(["manual", "scheduled"]).optional(),
  votingManualOpen: z.boolean().optional(),
  votingOpensAt: z.string().datetime().nullable().optional(),
  votingClosesAt: z.string().datetime().nullable().optional(),
  songCouponCost: z.number().int().min(1).max(20).optional(),
  selfieCouponCost: z.number().int().min(1).max(20).optional(),
});

export const adminLoginSchema = z.object({
  email: z.string().trim().email("Enter a valid email"),
  password: z.string().min(4, "Password is required"),
});

export const assignRoleSchema = z.object({
  email: z.string().trim().email(),
  displayName: z.string().trim().min(2).max(100),
  role: z.enum(["super_admin", "verification_admin", "dj_operator", "moderator"]),
});
