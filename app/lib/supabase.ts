import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "placeholder-key";

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// ── 타입 정의 ──────────────────────────────────────────────────────────────────

export interface FaceUser {
  id: string;
  name: string;
  descriptor: number[]; // 128차원 float 벡터
  created_at: string;
}

// ── DB 헬퍼 함수 ──────────────────────────────────────────────────────────────

/** 얼굴 사용자 등록 */
export async function registerFaceUser(
  name: string,
  descriptor: number[]
): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from("face_registrations")
    .insert({ name, descriptor });

  return { error: error?.message ?? null };
}

/** 등록된 모든 얼굴 사용자 조회 */
export async function getAllFaceUsers(): Promise<{
  data: FaceUser[];
  error: string | null;
}> {
  const { data, error } = await supabase
    .from("face_registrations")
    .select("id, name, descriptor, created_at")
    .order("created_at", { ascending: false });

  return {
    data: (data as FaceUser[]) ?? [],
    error: error?.message ?? null,
  };
}
