/**
 * Non-destructive target validation.
 *
 * Validation runs the exact `event consume` spec with `--dry-run`, so it proves
 * the id, the event key and the flags are accepted without opening a
 * subscription or waiting for an event. An `all` target has two physical
 * specs; both are dry-run independently and both must succeed.
 */
import type { Settings } from '../shared/settings.ts'
import { describeError, redact, truncate } from './log.ts'
import { createRunner, shortStderr } from './process.ts'
import { streamTag, subscriptionSpecs } from './targets.ts'
import type { CommandRunner, DwsTarget, SubscriptionSpec, ValidateResult } from './types.ts'

/** Authentication failures a dry-run may still report; a rejected plan is not valid. */
const AUTH_FAILURE = /(?:not\s+logged\s+in|未登录|请先登录|auth(?:entication)?\s+(?:required|expired)|unauthori[sz]ed)/i

export interface ValidateIo {
  readonly runner?: CommandRunner
  readonly timeoutMs?: number
}

/** Run one spec's `--dry-run`; error text is unprefixed and independent of the others. */
async function dryRun(
  spec: SubscriptionSpec,
  settings: Settings,
  runner: CommandRunner,
  timeoutMs: number,
): Promise<ValidateResult> {
  const args = [...spec.args, '--dry-run']
  let result
  try {
    result = await runner.run(args, { timeoutMs })
  } catch (error) {
    return { valid: false, error: describeError(error) }
  }

  if (result.error) return { valid: false, error: truncate(redact(`dws could not start: ${result.error}`), 240) }
  if (result.timedOut) return { valid: false, error: 'dws --dry-run timed out' }
  const output = `${result.stderr}\n${result.stdout}`
  if (AUTH_FAILURE.test(output)) {
    return { valid: false, error: 'dws is not authorized; run `dws auth login` first' }
  }
  if (result.code !== 0) {
    const detail = shortStderr(result.stderr) || shortStderr(result.stdout) || 'no diagnostic output'
    return {
      valid: false,
      error: truncate(redact(`dws --dry-run exited ${result.code ?? 'null'}: ${detail}`), 240),
    }
  }
  return { valid: true }
}

/**
 * Validate one target without creating anything.
 *
 * A thrown `ChannelError` becomes `{ valid: false, error }`; the caller never has
 * to distinguish a bad target from an unreachable dws. A plain target runs one
 * dry-run and keeps its exact error text. An `all` target runs both stream
 * specs, every one must pass, and a failure names the stream that failed
 * (`group_all: …` or `o2o_all: …`).
 */
export async function validateTarget(
  target: DwsTarget,
  settings: Settings,
  io: ValidateIo = {},
): Promise<ValidateResult> {
  let specs: SubscriptionSpec[]
  try {
    specs = subscriptionSpecs(target, settings)
  } catch (error) {
    return { valid: false, error: describeError(error) }
  }

  const runner = io.runner ?? createRunner({ command: settings.dws.binaryPath })
  const timeoutMs = io.timeoutMs ?? 15_000
  const multi = specs.length > 1
  let firstFailure: string | undefined
  for (const spec of specs) {
    const outcome = await dryRun(spec, settings, runner, timeoutMs)
    if (outcome.valid) continue
    const message = outcome.error ?? 'dws rejected the subscription'
    const tagged = multi ? truncate(redact(`${streamTag(spec.stream)}: ${message}`), 240) : message
    // Both specs are still executed so a broken pair reports both attempts, but
    // the first failing stream is the one surfaced to the owner.
    firstFailure ??= tagged
  }
  if (firstFailure !== undefined) return { valid: false, error: firstFailure }
  return { valid: true }
}
