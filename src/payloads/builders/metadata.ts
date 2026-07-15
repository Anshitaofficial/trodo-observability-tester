// createMetadata() — assembles the workspace + user metadata attached to a run.

import type { AttrValue, BuildContext, RunMetadata } from '../../types'

export function createMetadata(
  ctx: BuildContext,
  agentName: string,
  extra?: Record<string, AttrValue>,
): RunMetadata {
  return {
    teamId: ctx.teamId,
    account: ctx.account,
    distinctId: ctx.distinctId,
    conversationId: ctx.conversationId,
    agentName,
    extra: {
      'trodo.fired_at': ctx.firedAtIso,
      'trodo.tester': 'trodo-observability-pattern-tester',
      ...extra,
    },
  }
}
