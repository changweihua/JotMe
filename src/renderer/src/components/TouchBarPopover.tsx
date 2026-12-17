/**
 * Touch Bar 悬停详情卡片
 *
 * 鼠标停在底栏任意系统项上时向上弹出，展示「当前连接的设备等信息」并提供快捷操作：
 * - Wi-Fi：SSID / 信号 / 互联网 / 本机 IPv4 / 有线网，快捷开关 Wi-Fi、打开网络设置
 * - 蓝牙：已连接外设名称与电量，快捷开关蓝牙、打开蓝牙设置
 * - 音量：滑块直接设定系统主音量、静音与 ±10 步进、打开声音设置
 * - 电池 / CPU / 内存 / 亮度 / 时钟：各自的实时数值与系统设置 / 任务管理器入口
 *
 * 实时数据来自 hw-stats 推送，静态与慢字段来自 DeviceDetails（亮度异步回填）。
 * 卡片位于 .touchbar-panel 之外，避免被面板的 overflow:hidden 裁掉；
 * 窗口高度由主进程 touchbar:set-popover 同步扩展。
 */
import {
  Bluetooth,
  Clock,
  Cpu,
  Loader2,
  MemoryStick,
  Minus,
  Monitor,
  Plus,
  Power,
  Settings2,
  Sun,
  Volume2,
  Wifi,
  Battery as BatteryIcon,
} from 'lucide-react';
import { useI18n } from '../stores/languageStore';
import type { HwStats } from '../../../shared/hw-stats';
import type { DeviceDetails } from '../../../shared/touchbar';
import { useLiquidGlass } from '../hooks/useLiquidGlass';

export interface TouchBarPopoverProps {
  itemKey: string;
  /** 卡片左边距（相对 560px 窗口，已做边界收敛） */
  left: number;
  /** 小箭头在卡片内的水平位置 */
  arrowLeft: number;
  /** 卡片底边距（底栏高度 + 间隙） */
  bottom: number;
  hwStats: HwStats | null;
  volume: number | null;
  batteryLevel: number | null;
  details: DeviceDetails | null;
  now: Date;
  busyWifi: boolean;
  busyBt: boolean;
  busyBrightness: boolean;
  onToggleWifi: () => void;
  onToggleBt: () => void;
  onVolumeSet: (level: number) => void;
  onVolumeStep: (delta: number) => void;
  onVolumeMute: () => void;
  onBrightnessStep: (delta: number) => void;
  onOpenSettings: (uri: string) => void;
  onOpenTaskManager: () => void;
  /** 关闭淡出进行中（进出动画由 TouchBar 统一驱动） */
  leaving?: boolean;
}

const SETTINGS_URI: Record<string, string> = {
  wifi: 'ms-settings:network-wifi',
  bluetooth: 'ms-settings:bluetooth',
  volume: 'ms-settings:sound',
  battery: 'ms-settings:batterysaver',
  brightness: 'ms-settings:display',
  clock: 'ms-settings:dateandtime',
};

function Row({
  label,
  value,
  title,
}: {
  label: string;
  value?: React.ReactNode;
  title?: string;
}): React.JSX.Element {
  return (
    <div className="tb-row" title={title}>
      <span className="tb-row-label">{label}</span>
      <span className="tb-row-value">{value ?? '--'}</span>
    </div>
  );
}

function Meter({ value }: { value: number }): React.JSX.Element {
  return (
    <div className="tb-meter">
      <div className="tb-meter-fill" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

function Action({
  icon,
  label,
  onClick,
  busy = false,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  busy?: boolean;
}): React.JSX.Element {
  return (
    <button className="tb-action" onClick={onClick} disabled={busy}>
      {busy ? <Loader2 size={12} className="spin" /> : icon}
      <span>{label}</span>
    </button>
  );
}

export default function TouchBarPopover(props: TouchBarPopoverProps): React.JSX.Element {
  // 液态玻璃镜面高光跟随：卡片是独立玻璃面，单独一份 ref + rAF 节流
  const {
    ref: cardGlassRef,
    onMouseMove: cardGlassMove,
    onMouseLeave: cardGlassLeave,
  } = useLiquidGlass<HTMLDivElement>();
  const {
    itemKey,
    left,
    arrowLeft,
    bottom,
    hwStats,
    volume,
    batteryLevel,
    details,
    now,
    busyWifi,
    busyBt,
    busyBrightness,
    onToggleWifi,
    onToggleBt,
    onVolumeSet,
    onVolumeStep,
    onVolumeMute,
    onBrightnessStep,
    onOpenSettings,
    onOpenTaskManager,
    leaving = false,
  } = props;

  const { t, resolvedLanguage } = useI18n();
  const localeCode = resolvedLanguage === 'zh' ? 'zh-CN' : 'en-US';

  let title = t('tb.details');
  let badge = '';
  let badgeTone: 'ok' | 'warn' | 'off' = 'off';
  let body: React.ReactNode = <div className="tb-empty">{t('tb.empty')}</div>;
  let actions: React.ReactNode = null;

  switch (itemKey) {
    case 'wifi': {
      const wifi = hwStats?.wifi ?? null;
      const eth = hwStats?.ethernet ?? null;
      const connected = wifi?.connected === true;
      title = t('tb.wifi.title');
      badge = !wifi
        ? t('tb.wifi.noAdapter')
        : connected
          ? t('tb.connected')
          : wifi.available
            ? t('tb.disconnected')
            : t('tb.unavailable');
      badgeTone = connected ? 'ok' : 'warn';
      const signalText = [t('tb.signal0'), t('tb.signal1'), t('tb.signal2'), t('tb.signal3')];
      body = (
        <>
          <Row
            label={t('tb.wifi.ssid')}
            value={wifi?.ssid ?? (connected ? t('tb.hiddenNetwork') : '--')}
            title={wifi?.ssid ?? undefined}
          />
          <Row
            label={t('tb.signalStrength')}
            value={
              wifi?.signal !== null && wifi?.signal !== undefined
                ? `${wifi.signal}% · ${signalText[wifi.bars]}`
                : '--'
            }
          />
          <Row
            label={t('tb.internet')}
            value={
              wifi === null || wifi.hasInternet === null || wifi.hasInternet === undefined
                ? t('tb.checking')
                : wifi.hasInternet
                  ? t('tb.reachable')
                  : t('tb.noInternet')
            }
          />
          <Row label={t('tb.ipv4')} value={details?.ipv4 ?? t('tb.reading')} />
          <Row
            label={t('tb.wired')}
            value={eth?.connected ? (eth.name ?? t('tb.connected')) : t('tb.disconnected')}
          />
        </>
      );
      actions = (
        <>
          <Action
            icon={<Power size={12} />}
            label={t('tb.wifi.toggle')}
            onClick={onToggleWifi}
            busy={busyWifi}
          />
          <Action
            icon={<Settings2 size={12} />}
            label={t('tb.wifi.settings')}
            onClick={() => onOpenSettings(SETTINGS_URI.wifi)}
          />
        </>
      );
      break;
    }
    case 'bluetooth': {
      const bt = hwStats?.bluetooth ?? null;
      const devices = bt?.devices ?? [];
      title = t('tb.bt.title');
      badge = !bt
        ? t('tb.bt.unknown')
        : bt.available
          ? devices.length > 0
            ? t('tb.bt.devices', { n: devices.length })
            : t('tb.bt.none')
          : t('tb.bt.noAdapter');
      badgeTone = devices.length > 0 ? 'ok' : 'off';
      body = (
        <div className="tb-device-list">
          {devices.length > 0 ? (
            devices.slice(0, 4).map((d, i) => (
              <div className="tb-device" key={`${d.name}-${i}`}>
                <Bluetooth size={12} className="tb-device-icon" />
                <span className="tb-device-name" title={d.name}>
                  {d.name}
                </span>
                <span className="tb-device-battery">
                  {d.battery === null ? t('tb.bt.batteryUnknown') : `${d.battery}%`}
                </span>
              </div>
            ))
          ) : (
            <div className="tb-empty">{t('tb.bt.empty')}</div>
          )}
          {devices.length > 4 && (
            <div className="tb-empty">{t('tb.bt.more', { n: devices.length - 4 })}</div>
          )}
        </div>
      );
      actions = (
        <>
          <Action
            icon={<Power size={12} />}
            label={t('tb.bt.toggle')}
            onClick={onToggleBt}
            busy={busyBt}
          />
          <Action
            icon={<Settings2 size={12} />}
            label={t('tb.bt.settings')}
            onClick={() => onOpenSettings(SETTINGS_URI.bluetooth)}
          />
        </>
      );
      break;
    }
    case 'volume': {
      title = t('tb.volume.title');
      badge = volume === null ? t('tb.volume.readFailed') : `${volume}%`;
      badgeTone = volume !== null ? 'ok' : 'warn';
      body = (
        <>
          <input
            className="tb-slider"
            type="range"
            min={0}
            max={100}
            value={volume ?? 0}
            aria-label={t('tb.volume.aria')}
            onChange={(e) => onVolumeSet(Number(e.target.value))}
          />
          <Row
            label={t('tb.output')}
            value={details?.audioDevice ?? t('tb.reading')}
            title={details?.audioDevice ?? undefined}
          />
          <Row label={t('tb.volume.hint')} value={t('tb.volume.hintValue')} />
        </>
      );
      actions = (
        <>
          <Action icon={<Minus size={12} />} label="−10" onClick={() => onVolumeStep(-10)} />
          <Action icon={<Plus size={12} />} label="+10" onClick={() => onVolumeStep(10)} />
          <Action icon={<Volume2 size={12} />} label={t('tb.mute')} onClick={onVolumeMute} />
          <Action
            icon={<Settings2 size={12} />}
            label={t('tb.volume.settings')}
            onClick={() => onOpenSettings(SETTINGS_URI.volume)}
          />
        </>
      );
      break;
    }
    case 'battery': {
      const charging = hwStats?.charging ?? null;
      const powerSaving = hwStats?.powerSaving ?? null;
      title = t('tb.battery.title');
      badge = batteryLevel === null ? t('tb.unknown') : `${batteryLevel}%`;
      badgeTone = batteryLevel !== null && batteryLevel <= 20 ? 'warn' : 'ok';
      body = (
        <>
          <Meter value={batteryLevel ?? 0} />
          <Row
            label={t('tb.powerSource')}
            value={hwStats?.onBattery ? t('tb.onBattery') : t('tb.acPower')}
          />
          <Row
            label={t('tb.charging')}
            value={
              charging === null
                ? t('tb.unknown')
                : charging
                  ? t('tb.chargingOn')
                  : t('tb.chargingOff')
            }
          />
          <Row
            label={t('tb.powerSaving')}
            value={powerSaving === null ? t('tb.unknown') : powerSaving ? t('tb.on') : t('tb.off')}
          />
        </>
      );
      actions = (
        <Action
          icon={<BatteryIcon size={12} />}
          label={t('tb.battery.settings')}
          onClick={() => onOpenSettings(SETTINGS_URI.battery)}
        />
      );
      break;
    }
    case 'cpu': {
      const cpu = hwStats?.cpu ?? null;
      title = t('tb.cpu.title');
      badge = cpu === null ? t('tb.sampling') : `${Math.round(cpu)}%`;
      badgeTone = cpu !== null && cpu >= 80 ? 'warn' : 'ok';
      body = (
        <>
          <Meter value={cpu ?? 0} />
          <Row
            label={t('tb.model')}
            value={details?.cpuModel ?? t('tb.reading')}
            title={details?.cpuModel ?? undefined}
          />
          <Row
            label={t('tb.cores')}
            value={details?.cpuCores ? t('tb.coresValue', { n: details.cpuCores }) : '--'}
          />
        </>
      );
      actions = (
        <Action icon={<Cpu size={12} />} label={t('tb.taskManager')} onClick={onOpenTaskManager} />
      );
      break;
    }
    case 'memory': {
      const pct = hwStats?.memUsedPct ?? 0;
      title = t('tb.mem.title');
      badge = hwStats ? `${Math.round(pct)}%` : t('tb.sampling');
      badgeTone = pct >= 85 ? 'warn' : 'ok';
      body = (
        <>
          <Meter value={pct} />
          <Row
            label={t('tb.mem.usage')}
            value={hwStats ? `${hwStats.memUsedGB} / ${hwStats.memTotalGB} GB` : '--'}
          />
        </>
      );
      actions = (
        <Action
          icon={<MemoryStick size={12} />}
          label={t('tb.taskManager')}
          onClick={onOpenTaskManager}
        />
      );
      break;
    }
    case 'brightness': {
      const level = details?.brightness ?? null;
      title = t('tb.brightness.title');
      badge = level === null ? t('tb.reading') : `${level}%`;
      badgeTone = 'ok';
      body = (
        <>
          <Meter value={level ?? 0} />
          <Row label={t('tb.brightness.current')} value={level === null ? '--' : `${level}%`} />
          <Row
            label={t('tb.brightness.software')}
            value={
              details?.brightnessSupported === false
                ? t('tb.brightness.unsupported')
                : t('tb.brightness.available')
            }
          />
        </>
      );
      actions = (
        <>
          <Action
            icon={<Minus size={12} />}
            label="−10%"
            onClick={() => onBrightnessStep(-10)}
            busy={busyBrightness}
          />
          <Action
            icon={<Plus size={12} />}
            label="+10%"
            onClick={() => onBrightnessStep(10)}
            busy={busyBrightness}
          />
          <Action
            icon={<Monitor size={12} />}
            label={t('tb.display.settings')}
            onClick={() => onOpenSettings(SETTINGS_URI.brightness)}
          />
        </>
      );
      break;
    }
    case 'clock': {
      title = t('tb.clock.title');
      badge = now.toLocaleTimeString(localeCode, { hour: '2-digit', minute: '2-digit' });
      badgeTone = 'ok';
      body = (
        <>
          <Row
            label={t('tb.date')}
            value={now.toLocaleDateString(localeCode, {
              year: 'numeric',
              month: 'long',
              day: 'numeric',
              weekday: 'long',
            })}
          />
          <Row label={t('tb.time')} value={now.toLocaleTimeString(localeCode)} />
        </>
      );
      actions = (
        <Action
          icon={<Clock size={12} />}
          label={t('tb.clock.settings')}
          onClick={() => onOpenSettings(SETTINGS_URI.clock)}
        />
      );
      break;
    }
    default:
      title = t('tb.details');
      badge = t('tb.noData');
      body = <div className="tb-empty">{t('tb.noDetail')}</div>;
      break;
  }

  // 标题图标仅用于视觉锚定，与底栏图标保持同一套语义
  const titleIcon: React.ReactNode =
    itemKey === 'wifi' ? (
      <Wifi size={13} />
    ) : itemKey === 'bluetooth' ? (
      <Bluetooth size={13} />
    ) : itemKey === 'volume' ? (
      <Volume2 size={13} />
    ) : itemKey === 'battery' ? (
      <BatteryIcon size={13} />
    ) : itemKey === 'cpu' ? (
      <Cpu size={13} />
    ) : itemKey === 'memory' ? (
      <MemoryStick size={13} />
    ) : itemKey === 'brightness' ? (
      <Sun size={13} />
    ) : (
      <Clock size={13} />
    );

  return (
    <div
      ref={cardGlassRef}
      onMouseMove={cardGlassMove}
      onMouseLeave={cardGlassLeave}
      className={`touchbar-popover touchbar-surface flg-glass flg-glass--rimless${leaving ? ' is-leaving' : ''}`}
      style={{ left, bottom }}
      // 卡片内的滑块 / 按钮不能触发底栏拖拽
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="touchbar-popover-arrow" style={{ left: arrowLeft }} />
      <div className="touchbar-popover-head">
        <span className="tb-title">
          {titleIcon}
          {title}
        </span>
        <span className={`tb-badge tb-badge-${badgeTone}`}>{badge}</span>
      </div>
      {/* key 让图标间切换时内容重新挂载，播放一次淡入；实时数值刷新不会重放 */}
      <div className="touchbar-popover-body" key={itemKey}>
        {body}
      </div>
      <div className="touchbar-popover-actions">{actions}</div>
    </div>
  );
}
