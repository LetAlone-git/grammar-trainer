import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { CardSchedule, DailyActivity, Question, UserSettings, UserState } from '../types/grammar';
import { NODE_MAP } from '../data/roadmap';

export interface SyncPayload {
  completedNodeIds: string[];
  nodeUpdatedAt: Record<string, number>;
  schedules: Record<string, CardSchedule>;
  dailyLogs: Record<string, DailyActivity>;
  customQuestions?: Question[];
  deletedCustomIds?: string[];
  starredQuestionIds?: string[];
  starUpdatedAt?: Record<string, number>;
  resetAt?: number;
}

export function isSyncConfigured(settings: UserSettings): boolean {
  return Boolean(
    settings.supabaseUrl.trim() &&
    settings.supabaseAnonKey.trim() &&
    settings.syncProfileId.trim() &&
    settings.syncPasscode.trim(),
  );
}

export function toSyncPayload(state: UserState): SyncPayload {
  return {
    completedNodeIds: state.completedNodeIds,
    nodeUpdatedAt: state.nodeUpdatedAt,
    schedules: state.schedules,
    dailyLogs: state.dailyLogs,
    customQuestions: state.customQuestions,
    ...(state.deletedCustomIds && state.deletedCustomIds.length > 0
      ? { deletedCustomIds: state.deletedCustomIds }
      : {}),
    starredQuestionIds: state.starredQuestionIds,
    starUpdatedAt: state.starUpdatedAt,
    ...(state.resetAt ? { resetAt: state.resetAt } : {}),
  };
}

function hasActivityAfter(
  nodeUpdatedAt: Record<string, number> | undefined,
  schedules: Record<string, CardSchedule> | undefined,
  cutoff: number,
): boolean {
  if (cutoff <= 0) return true;
  for (const ts of Object.values(nodeUpdatedAt ?? {})) {
    if (ts > cutoff) return true;
  }
  for (const card of Object.values(schedules ?? {})) {
    if (card.updatedAt > cutoff) return true;
  }
  return false;
}

export function mergeStates(local: UserState, remote: SyncPayload): UserState {
  const localResetAt = local.resetAt ?? 0;
  const remoteResetAt = remote.resetAt ?? 0;
  const effectiveResetAt = Math.max(localResetAt, remoteResetAt);

  const localCompleted = new Set(local.completedNodeIds.filter((id) => Boolean(NODE_MAP[id])));
  const remoteCompleted = new Set((remote.completedNodeIds ?? []).filter((id) => Boolean(NODE_MAP[id])));
  const allNodeIds = new Set([
    ...localCompleted,
    ...remoteCompleted,
    ...Object.keys(local.nodeUpdatedAt ?? {}),
    ...Object.keys(remote.nodeUpdatedAt ?? {}),
  ]);

  const mergedCompleted: string[] = [];
  const mergedNodeUpdatedAt: Record<string, number> = {};

  for (const nid of allNodeIds) {
    if (!NODE_MAP[nid]) continue;
    const rawLt = local.nodeUpdatedAt?.[nid] ?? (localCompleted.has(nid) ? 1 : 0);
    const rawRt = remote.nodeUpdatedAt?.[nid] ?? (remoteCompleted.has(nid) ? 1 : 0);

    // Ignore stale node updates created before the latest explicit reset.
    const lt = rawLt > effectiveResetAt ? rawLt : 0;
    const rt = rawRt > effectiveResetAt ? rawRt : 0;
    if (lt === 0 && rt === 0) continue;

    if (rt > lt) {
      if (remoteCompleted.has(nid)) mergedCompleted.push(nid);
      mergedNodeUpdatedAt[nid] = rt;
    } else {
      if (localCompleted.has(nid)) mergedCompleted.push(nid);
      mergedNodeUpdatedAt[nid] = lt;
    }
  }

  const mergedSchedules: Record<string, CardSchedule> = {};
  const allQuestionIds = new Set([
    ...Object.keys(local.schedules ?? {}),
    ...Object.keys(remote.schedules ?? {}),
  ]);
  for (const qid of allQuestionIds) {
    const lCard = local.schedules?.[qid];
    const rCard = remote.schedules?.[qid];
    const validLocal = lCard && lCard.updatedAt > effectiveResetAt ? lCard : undefined;
    const validRemote = rCard && rCard.updatedAt > effectiveResetAt ? rCard : undefined;
    if (validLocal && validRemote) {
      mergedSchedules[qid] = validRemote.updatedAt > validLocal.updatedAt ? validRemote : validLocal;
    } else if (validRemote) {
      mergedSchedules[qid] = validRemote;
    } else if (validLocal) {
      mergedSchedules[qid] = validLocal;
    }
  }

  const useLocalLogs =
    remoteResetAt <= localResetAt || hasActivityAfter(local.nodeUpdatedAt, local.schedules, remoteResetAt);
  const useRemoteLogs =
    localResetAt <= remoteResetAt || hasActivityAfter(remote.nodeUpdatedAt, remote.schedules, localResetAt);

  const mergedLogs: Record<string, DailyActivity> = useLocalLogs ? { ...local.dailyLogs } : {};
  if (useRemoteLogs) {
    for (const [date, rLog] of Object.entries(remote.dailyLogs ?? {})) {
      const lLog = mergedLogs[date];
      if (!lLog || rLog.total > lLog.total) {
        mergedLogs[date] = rLog;
      }
    }
  }

  const deletedSet = new Set<string>([
    ...(local.deletedCustomIds ?? []),
    ...(remote.deletedCustomIds ?? []),
  ]);
  const customMap = new Map<string, Question>();
  for (const q of local.customQuestions ?? []) {
    if (!deletedSet.has(q.id)) customMap.set(q.id, q);
  }
  for (const q of remote.customQuestions ?? []) {
    if (q && q.id && NODE_MAP[q.nodeId] && !deletedSet.has(q.id)) {
      customMap.set(q.id, q);
    }
  }

  const localStarred = new Set(local.starredQuestionIds ?? []);
  const remoteStarred = new Set(remote.starredQuestionIds ?? []);
  const allStarIds = new Set([
    ...localStarred,
    ...remoteStarred,
    ...Object.keys(local.starUpdatedAt ?? {}),
    ...Object.keys(remote.starUpdatedAt ?? {}),
  ]);
  const mergedStarred: string[] = [];
  const mergedStarUpdatedAt: Record<string, number> = {};
  for (const qid of allStarIds) {
    const rawLt = local.starUpdatedAt?.[qid] ?? (localStarred.has(qid) ? 1 : 0);
    const rawRt = remote.starUpdatedAt?.[qid] ?? (remoteStarred.has(qid) ? 1 : 0);
    const lt = rawLt > effectiveResetAt ? rawLt : 0;
    const rt = rawRt > effectiveResetAt ? rawRt : 0;
    if (lt === 0 && rt === 0) continue;
    if (rt > lt) {
      if (remoteStarred.has(qid)) mergedStarred.push(qid);
      mergedStarUpdatedAt[qid] = rt;
    } else {
      if (localStarred.has(qid)) mergedStarred.push(qid);
      mergedStarUpdatedAt[qid] = lt;
    }
  }

  return {
    ...local,
    completedNodeIds: mergedCompleted,
    nodeUpdatedAt: mergedNodeUpdatedAt,
    schedules: mergedSchedules,
    dailyLogs: mergedLogs,
    customQuestions: Array.from(customMap.values()),
    deletedCustomIds: Array.from(deletedSet),
    starredQuestionIds: mergedStarred,
    starUpdatedAt: mergedStarUpdatedAt,
    lastSyncedAt: Date.now(),
    ...(effectiveResetAt > 0 ? { resetAt: effectiveResetAt } : { resetAt: undefined }),
  };
}

function resolveClient(settings: UserSettings):
  | { ok: true; client: SupabaseClient; compositeKey: string }
  | { ok: false; message: string } {
  const { supabaseUrl, supabaseAnonKey, syncProfileId, syncPasscode } = settings;
  if (!supabaseUrl.trim() || !supabaseAnonKey.trim()) {
    return { ok: false, message: '请先在设置中填写 Supabase URL 与 Anon Key' };
  }
  if (!syncProfileId.trim() || !syncPasscode.trim()) {
    return { ok: false, message: '请填写同步档案名与个人同步口令' };
  }
  const client = createClient(supabaseUrl.trim(), supabaseAnonKey.trim());
  const compositeKey = `${syncProfileId.trim()}::${syncPasscode.trim()}`;
  return { ok: true, client, compositeKey };
}

export async function syncWithSupabase(local: UserState): Promise<{
  ok: boolean;
  mergedState?: UserState;
  remotePayload?: SyncPayload;
  message: string;
}> {
  const resolved = resolveClient(local.settings);
  if (!resolved.ok) return resolved;

  try {
    const { data, error } = await resolved.client
      .from('grammar_progress')
      .select('payload')
      .eq('profile_key', resolved.compositeKey)
      .maybeSingle();

    if (error) {
      return { ok: false, message: `拉取云端失败：${error.message}` };
    }

    const remotePayload = data?.payload ? (data.payload as SyncPayload) : undefined;
    const merged = remotePayload
      ? mergeStates(local, remotePayload)
      : { ...local, lastSyncedAt: Date.now() };

    const { error: upsertError } = await resolved.client
      .from('grammar_progress')
      .upsert(
        {
          profile_key: resolved.compositeKey,
          payload: toSyncPayload(merged),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'profile_key' },
      );

    if (upsertError) {
      return { ok: false, message: `写入云端失败：${upsertError.message}` };
    }

    return { ok: true, mergedState: merged, remotePayload, message: '云端双向同步成功' };
  } catch (err) {
    return {
      ok: false,
      message: `同步异常：${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

export async function pushStateToSupabase(local: UserState): Promise<{
  ok: boolean;
  updatedState?: UserState;
  message: string;
}> {
  const resolved = resolveClient(local.settings);
  if (!resolved.ok) return resolved;

  try {
    const { error: upsertError } = await resolved.client
      .from('grammar_progress')
      .upsert(
        {
          profile_key: resolved.compositeKey,
          payload: toSyncPayload(local),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'profile_key' },
      );

    if (upsertError) {
      return { ok: false, message: `覆盖云端失败：${upsertError.message}` };
    }

    return {
      ok: true,
      updatedState: { ...local, lastSyncedAt: Date.now() },
      message: '已将本端进度强制覆盖到云端',
    };
  } catch (err) {
    return {
      ok: false,
      message: `同步异常：${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

export async function pullStateFromSupabase(local: UserState): Promise<{
  ok: boolean;
  pulledState?: UserState;
  message: string;
}> {
  const resolved = resolveClient(local.settings);
  if (!resolved.ok) return resolved;

  try {
    const { data, error } = await resolved.client
      .from('grammar_progress')
      .select('payload')
      .eq('profile_key', resolved.compositeKey)
      .maybeSingle();

    if (error) {
      return { ok: false, message: `拉取云端失败：${error.message}` };
    }
    if (!data?.payload) {
      return { ok: false, message: '云端暂无该档案的数据记录' };
    }

    const remote = data.payload as SyncPayload;
    const validCompleted = Array.from(
      new Set((remote.completedNodeIds ?? []).filter((id) => Boolean(NODE_MAP[id]))),
    );
    const validCustom = (remote.customQuestions ?? []).filter(
      (q) => q && typeof q.id === 'string' && Boolean(NODE_MAP[q.nodeId]),
    );

    return {
      ok: true,
      pulledState: {
        ...local,
        completedNodeIds: validCompleted,
        nodeUpdatedAt: remote.nodeUpdatedAt ?? {},
        schedules: remote.schedules ?? {},
        dailyLogs: remote.dailyLogs ?? {},
        customQuestions: validCustom,
        deletedCustomIds: Array.isArray(remote.deletedCustomIds) ? remote.deletedCustomIds : [],
        starredQuestionIds: Array.isArray(remote.starredQuestionIds) ? remote.starredQuestionIds : [],
        starUpdatedAt: remote.starUpdatedAt ?? {},
        lastSyncedAt: Date.now(),
        resetAt: typeof remote.resetAt === 'number' ? remote.resetAt : undefined,
      },
      message: '已从云端拉取并覆盖本端进度',
    };
  } catch (err) {
    return {
      ok: false,
      message: `同步异常：${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

export function exportStateJson(state: UserState): string {
  const safeExport: SyncPayload & { exportedAt: string; version: number } = {
    version: state.version,
    exportedAt: new Date().toISOString(),
    ...toSyncPayload(state),
  };
  return JSON.stringify(safeExport, null, 2);
}

export function parseImportJson(raw: string): SyncPayload {
  const parsed = JSON.parse(raw) as Partial<SyncPayload>;
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.completedNodeIds)) {
    throw new Error('备份文件格式无效：缺少 completedNodeIds 字段');
  }
  return {
    completedNodeIds: parsed.completedNodeIds,
    nodeUpdatedAt: parsed.nodeUpdatedAt ?? {},
    schedules: parsed.schedules ?? {},
    dailyLogs: parsed.dailyLogs ?? {},
    customQuestions: Array.isArray(parsed.customQuestions) ? parsed.customQuestions : [],
    deletedCustomIds: Array.isArray(parsed.deletedCustomIds) ? parsed.deletedCustomIds : [],
    starredQuestionIds: Array.isArray(parsed.starredQuestionIds) ? parsed.starredQuestionIds : [],
    starUpdatedAt: parsed.starUpdatedAt ?? {},
    ...(typeof parsed.resetAt === 'number' ? { resetAt: parsed.resetAt } : {}),
  };
}
