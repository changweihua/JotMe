/**
 * IPC 领域：年度总结（沙画）
 * 使用 guardedHandle：sender 校验 + zod 校验 + IpcResult 统一包装
 */
import { guardedHandle } from '../ipc-guard';
import { ok } from '../../shared/ipc-result';
import { AnnualGetSummarySchema } from '../../shared/annual';
import { getAnnualSummary } from '../annual';

export function registerAnnualIpc(): void {
  guardedHandle('annual:getSummary', AnnualGetSummarySchema, (data) => {
    return ok(getAnnualSummary(data));
  });
}
