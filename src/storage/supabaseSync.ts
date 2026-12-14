import { createClient } from '@supabase/supabase-js';
import type { CardSchedule, DailyActivity, Question, UserState } from '../types/grammar';
import { NODE_MAP } from '../data/roadmap';

export interface SyncPayload {
  completedNodeIds: string[];
  nodeUpdatedAt: Record<string, number>;
  schedules: Record<string, CardSchedule>;
  dailyLogs: Record<string, DailyActivity>;
  customQuestions?: Question[];
}

export function mergeStates(local: UserState, remote: SyncPayload): UserState {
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
    const lt = local.nodeUpdatedAt?.[nid] ?? (localCompleted.has(nid) ? 1 : 0);
    const rt = remote.nodeUpdatedAt?.[nid] ?? (remoteCompleted.has(nid) ? 1 : 0);
    if (rt > lt) {
      if (remoteCompleted.has(nid)) mergedCompleted.push(nid);
      mergedNodeUpdatedAt[nid] = rt;
    } else {
      if (localCompleted.has(nid)) mergedCompleted.push(nid);
      mergedNodeUpdatedAt[nid] = lt;
    }
  }

  const mergedSchedules: Record<string, CardSchedule> = { ...local.schedules };
  for (const [qid, remoteCard] of Object.entries(remote.schedules ?? {})) {
    const localCard = mergedSchedules[qid];
    if (!localCard || remoteCard.updatedAt > localCard.updatedAt) {
      mergedSchedules[qid] = remoteCard;
    }
  }

  const mergedLogs: Record<string, DailyActivity> = { ...local.dailyLogs };
  for (const [date, rLog] of Object.entries(remote.dailyLogs ?? {})) {
    const lLog = mergedLogs[date];
    if (!lLog || rLog.total > lLog.total) {
      mergedLogs[date] = rLog;
    }
  }

  const customMap = new Map<string, Question>();
  for (const q of local.customQuestions ?? []) customMap.set(q.id, q);
  for (const q of remote.customQuestions ?? []) {
    if (q && q.id && NODE_MAP[q.nodeId]) customMap.set(q.id, q);
  }

  return {
    ...local,
    completedNodeIds: mergedCompleted,
    nodeUpdatedAt: mergedNodeUpdatedAt,
    schedules: mergedSchedules,
    dailyLogs: mergedLogs,
    customQuestions: Array.from(customMap.values()),
    lastSyncedAt: Date.now(),
  };
}

export async function syncWithSupabase(local: UserState): Promise<{
  ok: boolean;
  mergedState?: UserState;
  message: string;
}> {
  const { supabaseUrl, supabaseAnonKey, syncProfileId, syncPasscode } = local.settings;
  if (!supabaseUrl.trim() || !supabaseAnonKey.trim()) {
    return { ok: false, message: '请先在设置中填写 Supabase URL 与 Anon Key' };
  }
  if (!syncProfileId.trim() || !syncPasscode.trim()) {
    return { ok: false, message: '请填写同步档案名与个人同步口令' };
  }

  try {
    const client = createClient(supabaseUrl.trim(), supabaseAnonKey.trim());
    const compositeKey = `${syncProfileId.trim()}::${syncPasscode.trim()}`;

    const { data, error } = await client
      .from('grammar_progress')
      .select('payload')
      .eq('profile_key', compositeKey)
      .maybeSingle();

    if (error) {
      return { ok: false, message: `拉取云端失败：${error.message}` };
    }

    const merged = data?.payload
      ? mergeStates(local, data.payload as SyncPayload)
      : { ...local, lastSyncedAt: Date.now() };

    const payloadToPush: SyncPayload = {
      completedNodeIds: merged.completedNodeIds,
      nodeUpdatedAt: merged.nodeUpdatedAt,
      schedules: merged.schedules,
      dailyLogs: merged.dailyLogs,
      customQuestions: merged.customQuestions,
    };

    const { error: upsertError } = await client
      .from('grammar_progress')
      .upsert(
        {
          profile_key: compositeKey,
          payload: payloadToPush,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'profile_key' },
      );

    if (upsertError) {
      return { ok: false, message: `写入云端失败：${upsertError.message}` };
    }

    return { ok: true, mergedState: merged, message: '云端双向同步成功' };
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
    completedNodeIds: state.completedNodeIds,
    nodeUpdatedAt: state.nodeUpdatedAt,
    schedules: state.schedules,
    dailyLogs: state.dailyLogs,
    customQuestions: state.customQuestions,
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
  };
}
