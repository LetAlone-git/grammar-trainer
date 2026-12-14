import { useRef, useState } from 'react';
import { AlertTriangle, Cloud, CloudDownload, CloudUpload, Download, Moon, Play, RefreshCw, RotateCcw, Sparkles, Sun, Trash2, Upload } from 'lucide-react';
import type { Question, UserSettings, UserState } from '../types/grammar';
import { NODE_MAP } from '../data/roadmap';
import { isActiveMistake } from '../engine/scheduler';
import { getCorrectDisplay, TYPE_LABELS } from '../utils/questionDisplay';
import { resetLearningProgress } from '../storage/db';
import {
  exportStateJson,
  isSyncConfigured,
  parseImportJson,
  pullStateFromSupabase,
  pushStateToSupabase,
  syncWithSupabase,
} from '../storage/supabaseSync';

interface SettingsPageProps {
  state: UserState;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onReplaceState: (next: UserState) => void;
  onDeleteCustomQuestion: (questionId: string) => void;
  onDrillQuestion: (question: Question) => void;
}

export function SettingsPage({
  state,
  onUpdateSettings,
  onReplaceState,
  onDeleteCustomQuestion,
  onDrillQuestion,
}: SettingsPageProps) {
  const [syncing, setSyncing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [manageAiOpen, setManageAiOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [clearAiQuestions, setClearAiQuestions] = useState(false);
  const [clearCloud, setClearCloud] = useState(true);
  const [resetting, setResetting] = useState(false);
  const [resetMsg, setResetMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const syncConfigured = isSyncConfigured(state.settings);
  const completedStepsCount = state.completedNodeIds.length;
  const practicedCount = Object.keys(state.schedules).length;
  const activeMistakesCount = Object.values(state.schedules).filter((s) => isActiveMistake(s)).length;
  const dailyLogsCount = Object.keys(state.dailyLogs).length;
  const hasResettableData =
    completedStepsCount > 0 ||
    practicedCount > 0 ||
    dailyLogsCount > 0 ||
    state.customQuestions.length > 0;

  const handleConfirmReset = async () => {
    setResetting(true);
    const next = resetLearningProgress(state, { clearCustomQuestions: clearAiQuestions });
    onReplaceState(next);
    setStatusMsg(null);

    if (syncConfigured && clearCloud) {
      const res = await pushStateToSupabase(next);
      setResetting(false);
      setConfirmResetOpen(false);
      setClearAiQuestions(false);
      if (res.ok && res.updatedState) {
        onReplaceState(res.updatedState);
        setResetMsg({
          type: 'ok',
          text: clearAiQuestions
            ? '已重置本地与云端学习进度、错题记录及 AI 加练题（API 与同步配置已保留）'
            : '已重置本地与云端学习进度、刷题及错题记录（API、同步配置与 AI 加练题已保留）',
        });
      } else {
        setResetMsg({
          type: 'err',
          text: `本地已重置，但清空云端失败：${res.message}`,
        });
      }
      return;
    }

    setResetting(false);
    setConfirmResetOpen(false);
    setClearAiQuestions(false);
    setResetMsg({
      type: 'ok',
      text: clearAiQuestions
        ? '已重置本地学习进度、刷题与错题记录及 AI 加练题（API 与同步配置已保留）'
        : '已重置本地学习进度与刷题、错题记录（API、同步配置与 AI 加练题已保留）',
    });
  };

  const handleCloudSync = async () => {
    setSyncing(true);
    setStatusMsg(null);
    const res = await syncWithSupabase(state);
    setSyncing(false);
    if (res.ok && res.mergedState) {
      onReplaceState(res.mergedState);
      setStatusMsg({ type: 'ok', text: res.message });
    } else {
      setStatusMsg({ type: 'err', text: res.message });
    }
  };

  const handleForcePush = async () => {
    setSyncing(true);
    setStatusMsg(null);
    const res = await pushStateToSupabase(state);
    setSyncing(false);
    if (res.ok && res.updatedState) {
      onReplaceState(res.updatedState);
      setStatusMsg({ type: 'ok', text: res.message });
    } else {
      setStatusMsg({ type: 'err', text: res.message });
    }
  };

  const handleForcePull = async () => {
    setSyncing(true);
    setStatusMsg(null);
    const res = await pullStateFromSupabase(state);
    setSyncing(false);
    if (res.ok && res.pulledState) {
      onReplaceState(res.pulledState);
      setStatusMsg({ type: 'ok', text: res.message });
    } else {
      setStatusMsg({ type: 'err', text: res.message });
    }
  };

  const handleExport = () => {
    const json = exportStateJson(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `grammar-trainer-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg({ type: 'ok', text: '已导出 JSON 学习进度与自定义题库备份' });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const payload = parseImportJson(text);
      onReplaceState({
        ...state,
        completedNodeIds: payload.completedNodeIds,
        nodeUpdatedAt: payload.nodeUpdatedAt,
        schedules: payload.schedules,
        dailyLogs: payload.dailyLogs,
        customQuestions: payload.customQuestions ?? state.customQuestions,
        deletedCustomIds: payload.deletedCustomIds ?? state.deletedCustomIds,
        starredQuestionIds: payload.starredQuestionIds ?? state.starredQuestionIds,
        starUpdatedAt: payload.starUpdatedAt ?? state.starUpdatedAt,
        resetAt: payload.resetAt,
      });
      setStatusMsg({ type: 'ok', text: '已成功恢复学习进度与错题记录' });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : '导入失败，请检查 JSON 文件',
      });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="mx-auto max-w-[740px] px-4 py-6 sm:py-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight" style={{ color: 'var(--ink-primary)' }}>
          设置与双端同步
        </h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--ink-secondary)' }}>
          1,100+ 静态全解析题库默认离线零配置可用；如需双端云同步或无限 AI 同考点加练，可按需配置下方两项。
        </p>
      </div>

      {/* Study preferences */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <h2 className="text-sm font-bold" style={{ color: 'var(--ink-primary)' }}>
          学习节拍与外观
        </h2>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-medium" style={{ color: 'var(--ink-primary)' }}>
              每日目标题量
            </div>
            <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              建议每日 15–25 题（约 15–20 分钟），搭配 40 分钟看书与伴读
            </div>
          </div>
          <select
            value={state.settings.dailyGoal}
            onChange={(e) => onUpdateSettings({ dailyGoal: Number(e.target.value) })}
            className="rounded-lg border px-3 py-2 text-sm font-medium"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink-primary)',
            }}
          >
            {[10, 15, 20, 25, 30, 40].map((n) => (
              <option key={n} value={n}>
                {n} 题 / 天
              </option>
            ))}
          </select>
        </div>

        <div
          className="flex items-center justify-between gap-3 border-t pt-4"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div>
            <div className="text-sm font-medium" style={{ color: 'var(--ink-primary)' }}>
              界面主题
            </div>
            <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              白天纸感模式 / 夜间深海护眼模式
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              onUpdateSettings({ theme: state.settings.theme === 'dark' ? 'light' : 'dark' })
            }
            className="inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold cursor-pointer"
            style={{
              borderColor: 'var(--border-strong)',
              color: 'var(--ink-primary)',
            }}
          >
            {state.settings.theme === 'dark' ? (
              <>
                <Sun className="h-4 w-4" />
                <span>切换浅色纸感</span>
              </>
            ) : (
              <>
                <Moon className="h-4 w-4" />
                <span>切换深色护眼</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Optional AI infinite drill */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4" style={{ color: 'var(--accent-cobalt)' }} />
            <h2 className="text-sm font-bold" style={{ color: 'var(--ink-primary)' }}>
              可选：AI 同考点无限加练配置
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              已沉淀 AI 加练题：{state.customQuestions.length} 道
            </span>
            {state.customQuestions.length > 0 && (
              <button
                type="button"
                onClick={() => setManageAiOpen((v) => !v)}
                className="rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer hover:opacity-85"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--accent-cobalt)' }}
              >
                {manageAiOpen ? '收起管理' : '管理题库'}
              </button>
            )}
          </div>
        </div>

        {manageAiOpen && state.customQuestions.length > 0 && (
          <div
            className="max-h-72 overflow-y-auto rounded-xl border divide-y animate-reveal"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            {state.customQuestions.map((q) => {
              const node = NODE_MAP[q.nodeId];
              return (
                <div
                  key={q.id}
                  className="flex items-start justify-between gap-3 p-3 text-xs"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: 'var(--accent-cobalt-soft)',
                          color: 'var(--accent-cobalt)',
                        }}
                      >
                        {TYPE_LABELS[q.type]}
                      </span>
                      <span style={{ color: 'var(--ink-muted)' }}>
                        {node ? `${node.stepCode} · ${node.title}` : q.nodeId}
                      </span>
                    </div>
                    <p className="font-editorial text-sm truncate" style={{ color: 'var(--ink-primary)' }}>
                      {q.sentence}
                    </p>
                    <p style={{ color: 'var(--semantic-ok)' }}>
                      答案：{getCorrectDisplay(q)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onDrillQuestion(q)}
                      aria-label="单刷这道 AI 题"
                      className="rounded-lg border p-1.5 cursor-pointer hover:opacity-85"
                      style={{ borderColor: 'var(--border-strong)', color: 'var(--accent-cobalt)' }}
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCustomQuestion(q.id)}
                      aria-label="删除这道 AI 题"
                      className="rounded-lg border p-1.5 cursor-pointer hover:opacity-85"
                      style={{ borderColor: 'var(--semantic-err)', color: 'var(--semantic-err)' }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
          遇到顽固难点觉得本节内置题还不够刷时，填入你自己的 API Key 后，即可在「伴读路线」任意步骤点击「AI +5」实时生成带完整解析的同考点新题（密钥仅保存在你当前浏览器本地）。
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1 text-xs">
            <span style={{ color: 'var(--ink-secondary)' }}>接口类型</span>
            <select
              value={state.settings.aiProvider}
              onChange={(e) => {
                const provider = e.target.value as 'gemini' | 'openai-compatible';
                onUpdateSettings({
                  aiProvider: provider,
                  aiModel: provider === 'gemini' ? 'gemini-2.5-flash' : 'deepseek-chat',
                });
              }}
              className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-primary)',
              }}
            >
              <option value="gemini">Google Gemini API</option>
              <option value="openai-compatible">OpenAI 兼容接口（DeepSeek / SiliconFlow 等）</option>
            </select>
          </label>

          <label className="space-y-1 text-xs">
            <span style={{ color: 'var(--ink-secondary)' }}>模型名称</span>
            <input
              type="text"
              value={state.settings.aiModel}
              onChange={(e) => onUpdateSettings({ aiModel: e.target.value })}
              placeholder={state.settings.aiProvider === 'gemini' ? 'gemini-2.5-flash' : 'deepseek-chat'}
              className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-primary)',
              }}
            />
          </label>

          {state.settings.aiProvider === 'openai-compatible' && (
            <label className="space-y-1 text-xs sm:col-span-2">
              <span style={{ color: 'var(--ink-secondary)' }}>API Base URL</span>
              <input
                type="url"
                value={state.settings.aiBaseUrl}
                onChange={(e) => onUpdateSettings({ aiBaseUrl: e.target.value })}
                placeholder="https://api.deepseek.com/v1"
                className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--ink-primary)',
                }}
              />
            </label>
          )}

          <label className="space-y-1 text-xs sm:col-span-2">
            <span style={{ color: 'var(--ink-secondary)' }}>API Key</span>
            <input
              type="password"
              value={state.settings.aiApiKey}
              onChange={(e) => onUpdateSettings({ aiApiKey: e.target.value })}
              placeholder="填入后自动保存至本地浏览器"
              className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-primary)',
              }}
            />
          </label>
        </div>
      </div>

      {/* Supabase Cloud Sync */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4" style={{ color: 'var(--accent-cobalt)' }} />
            <h2 className="text-sm font-bold" style={{ color: 'var(--ink-primary)' }}>
              Supabase 免费云端双端同步
            </h2>
          </div>
          {state.lastSyncedAt && (
            <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              上次同步：{new Date(state.lastSyncedAt).toLocaleString()}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1 text-xs sm:col-span-2">
            <span style={{ color: 'var(--ink-secondary)' }}>Supabase Project URL</span>
            <input
              type="url"
              placeholder="https://xxxxx.supabase.co"
              value={state.settings.supabaseUrl}
              onChange={(e) => onUpdateSettings({ supabaseUrl: e.target.value })}
              className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-primary)',
              }}
            />
          </label>
          <label className="space-y-1 text-xs sm:col-span-2">
            <span style={{ color: 'var(--ink-secondary)' }}>Supabase Anon Public Key</span>
            <input
              type="password"
              placeholder="eyJhbGciOi..."
              value={state.settings.supabaseAnonKey}
              onChange={(e) => onUpdateSettings({ supabaseAnonKey: e.target.value })}
              className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-primary)',
              }}
            />
          </label>
          <label className="space-y-1 text-xs">
            <span style={{ color: 'var(--ink-secondary)' }}>档案名（双端保持一致）</span>
            <input
              type="text"
              value={state.settings.syncProfileId}
              onChange={(e) => onUpdateSettings({ syncProfileId: e.target.value })}
              className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-primary)',
              }}
            />
          </label>
          <label className="space-y-1 text-xs">
            <span style={{ color: 'var(--ink-secondary)' }}>个人同步口令（建议 12 位以上）</span>
            <input
              type="password"
              placeholder="双端填相同口令"
              value={state.settings.syncPasscode}
              onChange={(e) => onUpdateSettings({ syncPasscode: e.target.value })}
              className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-primary)',
              }}
            />
          </label>
        </div>

        <label
          className="flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs cursor-pointer"
          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
        >
          <div>
            <div className="font-semibold" style={{ color: 'var(--ink-primary)' }}>
              自动双向同步
            </div>
            <div style={{ color: 'var(--ink-muted)' }}>
              打开/切回网页时自动拉取合并，勾选进度或答题后自动后台上传
            </div>
          </div>
          <input
            type="checkbox"
            checked={state.settings.autoSync}
            onChange={(e) => onUpdateSettings({ autoSync: e.target.checked })}
            className="h-4 w-4 shrink-0"
          />
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCloudSync}
            disabled={syncing}
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: 'var(--accent-cobalt)' }}
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? '正在同步...' : '立即双向同步'}</span>
          </button>

          <button
            type="button"
            onClick={handleForcePush}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer disabled:opacity-50"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-primary)' }}
            title="丢弃云端差异，把当前这台设备的进度强制写入云端"
          >
            <CloudUpload className="h-3.5 w-3.5" />
            <span>以本端覆盖云端</span>
          </button>

          <button
            type="button"
            onClick={handleForcePull}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer disabled:opacity-50"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-primary)' }}
            title="丢弃本端差异，直接拉取云端进度覆盖本端"
          >
            <CloudDownload className="h-3.5 w-3.5" />
            <span>从云端拉取覆盖</span>
          </button>
        </div>

        {statusMsg && (
          <p
            className="text-xs font-medium"
            style={{
              color: statusMsg.type === 'ok' ? 'var(--semantic-ok)' : 'var(--semantic-err)',
            }}
          >
            {statusMsg.text}
          </p>
        )}
      </div>

      {/* JSON Backup fallback */}
      <div className="surface-card rounded-2xl p-5 space-y-3">
        <h2 className="text-sm font-bold" style={{ color: 'var(--ink-primary)' }}>
          离线备份与导入（零依赖兜底）
        </h2>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold cursor-pointer"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-primary)' }}
          >
            <Download className="h-3.5 w-3.5" />
            <span>导出 JSON 备份</span>
          </button>

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold cursor-pointer"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-primary)' }}
          >
            <Upload className="h-3.5 w-3.5" />
            <span>从 JSON 恢复</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>
      </div>

      {/* Reset Learning Progress */}
      <div
        className="surface-card rounded-2xl p-5 space-y-4"
        style={{
          borderColor: confirmResetOpen ? 'var(--semantic-err)' : 'var(--border-hairline)',
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 flex-1 min-w-[220px]">
            <div className="flex items-center gap-2">
              <RotateCcw className="h-4 w-4" style={{ color: 'var(--semantic-err)' }} />
              <h2 className="text-sm font-bold" style={{ color: 'var(--ink-primary)' }}>
                重置学习进度与刷题记录
              </h2>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
              清空已勾选的 84 步路线图进度、全部刷题与间隔复习排期、错题诊所记录及打卡日志；保留你的 AI Key、Supabase 云同步配置与界面设置。
            </p>
          </div>

          {!confirmResetOpen && (
            <button
              type="button"
              onClick={() => {
                setResetMsg(null);
                setClearAiQuestions(false);
                setClearCloud(true);
                setConfirmResetOpen(true);
              }}
              disabled={!hasResettableData}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold cursor-pointer transition-opacity hover:opacity-85 disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
              style={{
                borderColor: 'var(--semantic-err)',
                backgroundColor: 'var(--semantic-err-soft)',
                color: 'var(--semantic-err)',
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>重置学习数据</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs" style={{ color: 'var(--ink-muted)' }}>
          <span>已学步骤：{completedStepsCount} 步</span>
          <span>已练题目：{practicedCount} 题</span>
          <span>活跃错题：{activeMistakesCount} 题</span>
          <span>打卡天数：{dailyLogsCount} 天</span>
        </div>

        {confirmResetOpen && (
          <div
            className="rounded-xl border p-4 space-y-3 animate-reveal"
            style={{
              backgroundColor: 'var(--semantic-err-soft)',
              borderColor: 'var(--semantic-err)',
            }}
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--semantic-err)' }} />
              <div className="space-y-1 text-xs">
                <div className="font-bold" style={{ color: 'var(--semantic-err)' }}>
                  确认要重置学习进度与刷题、错题记录吗？
                </div>
                <p className="leading-relaxed" style={{ color: 'var(--ink-primary)' }}>
                  此操作会立即清空本地的路线图进度、复习排期、错题本与每日统计且无法撤销（建议先通过上方「导出 JSON 备份」留档）。API Key 与云同步配置将保留。
                </p>
              </div>
            </div>

            {syncConfigured && (
              <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--ink-primary)' }}>
                <input
                  type="checkbox"
                  checked={clearCloud}
                  onChange={(e) => setClearCloud(e.target.checked)}
                  className="h-3.5 w-3.5 rounded"
                />
                <span>同时清空云端同步进度（推荐，防止自动同步把旧进度拉回）</span>
              </label>
            )}

            {state.customQuestions.length > 0 && (
              <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--ink-primary)' }}>
                <input
                  type="checkbox"
                  checked={clearAiQuestions}
                  onChange={(e) => setClearAiQuestions(e.target.checked)}
                  className="h-3.5 w-3.5 rounded"
                />
                <span>同时清空已沉淀的 {state.customQuestions.length} 道 AI 加练题</span>
              </label>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={resetting}
                onClick={() => {
                  setConfirmResetOpen(false);
                  setClearAiQuestions(false);
                }}
                className="rounded-lg border px-3.5 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--ink-primary)',
                }}
              >
                取消
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={() => void handleConfirmReset()}
                className="rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer hover:opacity-90 disabled:opacity-50"
                style={{ backgroundColor: 'var(--semantic-err)' }}
              >
                {resetting ? '正在重置...' : '确认重置'}
              </button>
            </div>
          </div>
        )}

        {resetMsg && (
          <p
            className="text-xs font-medium"
            style={{
              color: resetMsg.type === 'ok' ? 'var(--semantic-ok)' : 'var(--semantic-err)',
            }}
          >
            {resetMsg.text}
          </p>
        )}
      </div>
    </div>
  );
}
