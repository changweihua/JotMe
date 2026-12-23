import type { ReactNode } from 'react';
import { Button, Spinner } from 'glisse';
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
        : 'text-text-tertiary';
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
          <p className="text-body text-text-secondary">
            {t('settings.currentVersion', { version: c.currentVersion })}
          </p>
          <p className={`text-caption mt-1 flex items-center gap-1.5 ${statusColor}`}>
            {statusIcon}
            <span>{c.updateMessage}</span>
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="glass"
            disabled={c.isCheckingUpdate}
            loading={c.isCheckingUpdate}
            onClick={() => void c.checkUpdates()}
            icon={<RefreshCw />}
          >
            {c.isCheckingUpdate ? t('settings.checkingUpdates') : t('settings.checkUpdates')}
          </Button>
          {updateState.status === 'downloaded' && (
            <Button variant="filled" onClick={() => void c.installUpdate()} icon={<Download />}>
              {t('settings.restartInstall')}
            </Button>
          )}
          {updateState.releaseUrl && (
            <Button variant="glass" onClick={() => window.open(updateState.releaseUrl, '_blank')}>
              {t('settings.openRelease')}
            </Button>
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
      <p className="text-body text-text-tertiary">
        {t('app.name')} {c.currentVersion}
      </p>
      <p className="text-caption text-text-tertiary mt-1">{t('settings.aboutText')}</p>
      <Button
        variant="glass"
        className="mt-3"
        onClick={() => void c.openBackupDir()}
        icon={<FolderOpen />}
      >
        {t('settings.openBackupDir')}
      </Button>
    </SettingsCard>
  );
}
