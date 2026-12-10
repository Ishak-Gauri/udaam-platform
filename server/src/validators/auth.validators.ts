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

export const resetPasswordSchema = z.object({
  token: z.string().min(20).max(200),
  password: passwordRule,
});
