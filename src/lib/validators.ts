import { z } from "zod";
import { isValidDateKey, isValidMonthKey, isValidTimezone } from "./date";

export const objectIdSchema = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid identifier format.");

export const dateKeySchema = z
  .string()
  .refine(isValidDateKey, "Date must be in valid YYYY-MM-DD format.");

export const monthKeySchema = z
  .string()
  .refine(isValidMonthKey, "Month must be in valid YYYY-MM format.");

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(60),
  email: z.string().trim().email("Enter a valid email address.").max(120).transform((v) => v.toLowerCase()),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password is too long."),
  timezone: z
    .string()
    .optional()
    .transform((v) => (v && isValidTimezone(v) ? v : "UTC")),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").max(120).transform((v) => v.toLowerCase()),
  password: z.string().min(1, "Password is required.").max(128),
});

export const settingsSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  timezone: z.string().refine(isValidTimezone, "Invalid timezone identifier.").optional(),
});

export const prioritySchema = z.enum(["low", "medium", "high"]);

export const goalScopeSchema = z.enum(["month", "week"]);

export const createGoalSchema = z
  .object({
    scope: goalScopeSchema,
    periodKey: z.string().trim(),
    title: z.string().trim().min(1, "Goal title is required.").max(180),
    targetLabel: z.string().trim().max(40).optional().nullable(),
  })
  .superRefine((val, ctx) => {
    if (val.scope === "month" && !isValidMonthKey(val.periodKey)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["periodKey"],
        message: "Month must be in valid YYYY-MM format.",
      });
    }
    if (val.scope === "week" && !isValidDateKey(val.periodKey)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["periodKey"],
        message: "Week must be in valid YYYY-MM-DD format.",
      });
    }
  });

export const updateGoalSchema = z.object({
  title: z.string().trim().min(1, "Goal title is required.").max(180).optional(),
  targetLabel: z.string().trim().max(40).optional().nullable(),
  isCompleted: z.boolean().optional(),
});

export const createTodoSchema = z.object({
  dateKey: dateKeySchema,
  title: z.string().trim().min(1, "Task title is required.").max(180),
  tag: z.string().trim().max(40).optional().nullable(),
  targetLabel: z.string().trim().max(40).optional().nullable(),
  priority: prioritySchema.default("medium"),
});

export const updateTodoSchema = z.object({
  title: z.string().trim().min(1).max(180).optional(),
  tag: z.string().trim().max(40).optional().nullable(),
  targetLabel: z.string().trim().max(40).optional().nullable(),
  priority: prioritySchema.optional(),
  isCompleted: z.boolean().optional(),
});

export const carryoverSchema = z.object({
  sourceDateKey: dateKeySchema,
  targetDateKey: dateKeySchema,
  includeCompleted: z.boolean().optional().default(false),
});

export const topicRenameSchema = z.object({
  title: z.string().trim().min(1, "Topic name is required.").max(140),
});

export const customInstructionsSchema = z.string().trim().max(2000).optional().nullable();

export const rawTextUploadSchema = z.object({
  title: z.string().trim().min(1, "Topic name is required.").max(140),
  rawText: z.string().trim().min(20, "Paste at least 20 characters of question content.").max(300_000),
  customInstructions: customInstructionsSchema,
});

export const optionLabelSchema = z.enum(["A", "B", "C", "D"]);

export const updateQuestionSchema = z.object({
  displayNumber: z.string().trim().min(1).max(20).optional(),
  subTopic: z.string().trim().min(1).max(80).optional(),
  pyqTag: z.string().trim().max(80).optional().nullable(),
  questionEn: z.string().trim().min(1).max(4000).optional(),
  questionHi: z.string().trim().max(4000).optional().nullable(),
  options: z
    .array(
      z.object({
        label: optionLabelSchema,
        text: z.string().trim().max(1000),
      })
    )
    .min(2)
    .max(4)
    .optional(),
  correctOption: z.union([optionLabelSchema, z.literal("")]).optional(),
  pdfSolution: z.string().trim().max(8000).optional(),
  hasDiagramWarning: z.boolean().optional(),
});

export const attemptSchema = z.object({
  selectedOption: z.union([optionLabelSchema, z.null()]).optional(),
  isMarkedForReview: z.boolean().optional(),
  isBookmarked: z.boolean().optional(),
  userNote: z.string().max(4000).nullable().optional(),
  dateKey: dateKeySchema.optional(),
});

export const tutorRequestSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("explain") }),
  z.object({ mode: z.literal("shortcut") }),
  z.object({
    mode: z.literal("doubt"),
    doubt: z.string().trim().min(2, "Enter your doubt.").max(800),
  }),
]);
