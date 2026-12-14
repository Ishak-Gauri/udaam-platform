import { z } from "zod";

export const loginSchema = z.object({
  // Username or email
  username: z.string().trim().min(1, "Username is required").max(190),
  password: z.string().min(1, "Password is required").max(200),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(190),
});

export const passwordRule = z
  .string()
  .min(10, "Use at least 10 characters")
  .max(200)
  .regex(/[a-z]/, "Add a lowercase letter")
  .regex(/[A-Z]/, "Add an uppercase letter")
  .regex(/[0-9]/, "Add a number");

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password").max(200),
  password: passwordRule,
});

/** Admin → Edit profile. The current password is needed to change the login (username/email). */
export const profileSchema = z.object({
  name: z.string().trim().min(2, "Name is too short").max(120),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Use at least 3 characters")
    .max(60)
    .regex(/^[a-z0-9._-]+$/, "Only letters, numbers, dot, dash and underscore"),
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(190),
  currentPassword: z.string().max(200).optional(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(20).max(200),
  password: passwordRule,
});
