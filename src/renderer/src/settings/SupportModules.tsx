import type { ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Download, FolderOpen, RefreshCw } from 'lucide-react';
import { SettingsCard } from './ui';
import type { SettingsController } from './types';

/** 更新：版本信息、检查更新与安装 */
export function UpdatesModule({ c }: { c: SettingsController }): ReactNode {
  const { t, updateState } = c;
  const statusColor =
    updateState.status === 'error'
      ? 'text-red-500'
      : updateState.status === 'downloaded' || updateState.status === 'not_available'
        ? 'text-green-600 dark:text-green-400'
        : 'text-zinc-400';
  const statusIcon =
    updateState.status === 'downloaded' || updateState.status === 'not_available' ? (
      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
    ) : updateState.status === 'error' ? (
      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
    ) : (
      <Download className="w-3.5 h-3.5 shrink-0" />
    );

  return (
    <SettingsCard title={t('settings.navUpdates')} description={t('settings.descUpdates')}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            {t('settings.currentVersion', { version: c.currentVersion })}
          </p>
          <p className={`text-xs mt-1 flex items-center gap-1.5 ${statusColor}`}>
            {statusIcon}
            <span>{c.updateMessage}</span>
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={() => void c.checkUpdates()}
            disabled={c.isCheckingUpdate}
            className="flex items-center gap-1.5 px-3 py-2 text-sm rounded-md surface-card text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${c.isCheckingUpdate ? 'animate-spin' : ''}`} />
            {c.isCheckingUpdate ? t('settings.checkingUpdates') : t('settings.checkUpdates')}
          </button>
          {updateState.status === 'downloaded' && (
            <button
              type="button"
              onClick={() => void c.installUpdate()}
              className="flex items-center gap-1.5 px-3 py-2 text-sm rounded-md bg-blue-600 hover:bg-blue-700 text-white transition-colors"
            >
              <Download className="w-4 h-4" />
              {t('settings.restartInstall')}
            </button>
          )}
          {updateState.releaseUrl && (
            <button
              type="button"
              onClick={() => window.open(updateState.releaseUrl, '_blank')}
              className="px-3 py-2 text-sm rounded-md surface-card text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
            >
              {t('settings.openRelease')}
            </button>
          )}
        </div>
      </div>
    </SettingsCard>
  );
}

/** 关于：应用信息与备份目录入口 */
export function AboutModule({ c }: { c: SettingsController }): ReactNode {
  const { t } = c;
  return (
    <SettingsCard title={t('settings.navAbout')} description={t('settings.descAbout')}>
      <p className="text-sm text-zinc-500 dark:text-zinc-400">WorkPulse {c.currentVersion}</p>
      <p className="text-xs text-zinc-400 mt-1">{t('settings.aboutText')}</p>
      <button
        type="button"
        onClick={() => void c.openBackupDir()}
        className="flex items-center gap-1.5 mt-3 px-3 py-2 text-sm rounded-md surface-card text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
      >
        <FolderOpen className="w-4 h-4" />
        {t('settings.openBackupDir')}
      </button>
    </SettingsCard>
  );
}
