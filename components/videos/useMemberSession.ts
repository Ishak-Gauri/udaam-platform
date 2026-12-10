"use client";

import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";

export interface MemberProfile {
  id: number;
  name: string;
  username: string;
  email: string;
  courses: { categoryId: number; name: string; slug: string; color: string; active: boolean }[];
  /** Single videos granted outside a course. */
  videos: { videoId: number; active: boolean }[];
}

export type MemberSession =
  | { status: "loading" }
  | { status: "guest" }
  | { status: "member"; user: MemberProfile };

// One lookup per page load, shared by the header and the player.
let pending: Promise<MemberSession> | null = null;

function loadSession(): Promise<MemberSession> {
  pending ??= api<{ user: MemberProfile }>("/member-auth/me", { session: "member" })
    .then((r): MemberSession => ({ status: "member", user: r.user }))
    .catch((err: unknown): MemberSession => {
      if (!(err instanceof ApiError) || err.status !== 401) pending = null; // retry later on network errors
      return { status: "guest" };
    });
  return pending;
}

export function resetMemberSession() {
  pending = null;
}

export function useMemberSession(): MemberSession {
  const [session, setSession] = useState<MemberSession>({ status: "loading" });
  useEffect(() => {
    let alive = true;
    loadSession().then((s) => alive && setSession(s));
    return () => {
      alive = false;
    };
  }, []);
  return session;
}

/**
 * True when the user may watch this video: current access to its whole course,
 * or to this single video. (The server checks the same rule before streaming.)
 */
export function canWatch(session: MemberSession, categoryId: number, videoId: number) {
  if (session.status !== "member") return false;
  const { courses, videos = [] } = session.user;
  return (
    courses.some((c) => c.categoryId === categoryId && c.active) ||
    videos.some((v) => v.videoId === videoId && v.active)
  );
}
