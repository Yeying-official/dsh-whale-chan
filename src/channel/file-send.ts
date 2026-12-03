/**
 * The file half of the outbound path.
 *
 * A file send reuses the same `chat +messages-send` command as a text reply but
 * switches the message type and hands dws one file instead of a markdown body:
 *
 * ```text
 * chat +messages-send --as user --ai-tag --idempotency-key <key> -f json --yes
 *   --msg-type file --file <name> [--chat-id <cid> | --user <uid> | --open-dingtalk-id <id>]
 * ```
 *
 * Two details are intentional:
 *
 * - `--file` carries only the **basename**. dws resolves it against its working
 *   directory, so the runner is invoked with `cwd = dirname(filePath)` and the
 *   caller's absolute path never appears on a command line or in a log.
 * - `--wait-delivery` is **not** sent. dws documents it for text/markdown/quote
 *   replies only; asking for a receipt on a file would be rejected before the
 *   upload. The outcome is therefore classified like any other send: exit 0 with
 *   a receipt is `sent`, a timeout or a receipt-less exit is `unknown` (never
 *   retried), and a definite rejection is `failed`.
 *
 * This module never touches the file itself: the app layer validates that the
 * path is a regular file inside the task workspace. The local checks here are
 * shape checks only — they make an unusable argument array impossible, not a
 * missing file impossible.
 */
import { basename, dirname, isAbsolute } from 'node:path'
import type { Settings } from '../shared/settings.ts'
import { ChannelError } from './errors.ts'
import { describeError } from './log.ts'
import { createRunner } from './process.ts'
import { classifySendOutcome, type SendDetail, type SenderIo } from './sender.ts'
import { parsePeerAddress, withProfile } from './targets.ts'
import type { CommandResult, FileSendRequest } from './types.ts'

/**
 * Ceiling for one file upload.
 *
 * A file is uploaded before the message is accepted, so a 20–100 MiB file can
 * legitimately take longer than a text send; three minutes gives a slow uplink
 * room while still bounding the command. A timeout is classified as `unknown`,
 * never retried: the upload may already have completed.
 */
export const FILE_SEND_TIMEOUT_MS = 180_000

/** A path that ends in a separator names a directory, not the file to send. */
const TRAILING_SEPARATOR = /[\\/]$/

/**
 * Build the `+messages-send --msg-type file` argument array.
 *
 * Every value is one argv element; nothing is concatenated into a shell string.
 * The target and the profile come last so the file name is a value of `--file`
 * and can never be read as a flag.
 */
export function buildFileSendArgs(request: FileSendRequest, settings: Settings): string[] {
  const key = request.idempotencyKey.trim()
  if (key === '') throw new ChannelError('invalid-outbound', 'file send has no idempotency key')

  const filePath = request.filePath
  if (filePath.trim() === '') throw new ChannelError('invalid-outbound', 'file send has no file path')
  if (!isAbsolute(filePath)) {
    throw new ChannelError('invalid-outbound', 'the file path must be absolute')
  }
  if (TRAILING_SEPARATOR.test(filePath)) {
    throw new ChannelError('invalid-outbound', 'the file path must name a file, not a directory')
  }
  const name = basename(filePath)
  if (name === '' || name === '.' || name === '..' || /[\\/]/.test(name)) {
    throw new ChannelError('invalid-outbound', 'the file path has no usable file name')
  }
  // A name starting with `-` would be read as a flag when dws parses `--file`;
  // the upload would target the wrong thing or fail. Refuse it locally.
  if (name.startsWith('-')) {
    throw new ChannelError('invalid-outbound', 'the file name must not start with a dash')
  }

  const args = [
    'chat',
    '+messages-send',
    '--as',
    'user',
    '--ai-tag',
    '--idempotency-key',
    key,
    '-f',
    'json',
    '--yes',
    '--msg-type',
    'file',
    '--file',
    name,
  ]

  const target = request.target
  if (target.kind === 'dm') {
    const address = parsePeerAddress(target.peerUserId)
    // Defense in depth: a target that starts with `-` must never reach argv as
    // the value of `--user`/`--open-dingtalk-id`, where dws could read it as a
    // flag even though the parser already refuses such ids.
    if (address.value.startsWith('-')) {
      throw new ChannelError('invalid-target', 'the peer id must not start with a dash')
    }
    args.push(address.flag, address.value)
  } else if (target.kind === 'group') {
    const conversationId = target.conversationId.trim()
    if (conversationId === '') {
      throw new ChannelError('invalid-target', 'file send target has no conversation id')
    }
    if (conversationId.startsWith('-')) {
      throw new ChannelError('invalid-target', 'the conversation id must not start with a dash')
    }
    args.push('--chat-id', conversationId)
  } else {
    throw new ChannelError('invalid-target', 'file send target has no usable kind')
  }

  return withProfile(args, settings)
}

/**
 * Send one file and keep the receipt/error detail.
 *
 * A request whose argument array cannot be built is refused before spawning:
 * without a usable key or path there is no safe retry and nothing to upload.
 */
export async function sendFileDetailed(
  request: FileSendRequest,
  settings: Settings,
  io: SenderIo = {},
): Promise<SendDetail> {
  let args: string[]
  try {
    args = buildFileSendArgs(request, settings)
  } catch (error) {
    return { result: 'failed', error: describeError(error) }
  }

  const runner = io.runner ?? createRunner({ command: settings.dws.binaryPath })
  let result: CommandResult
  try {
    result = await runner.run(args, {
      timeoutMs: io.timeoutMs ?? FILE_SEND_TIMEOUT_MS,
      // dws resolves `--file` against its working directory; the app already
      // proved this directory exists, because it resolved the file through it.
      cwd: dirname(request.filePath),
    })
  } catch (error) {
    return { result: 'failed', error: describeError(error) }
  }
  return classifySendOutcome(result)
}

/** Send one file and return only its result. */
export async function sendFile(
  request: FileSendRequest,
  settings: Settings,
  io: SenderIo = {},
): Promise<SendDetail['result']> {
  return (await sendFileDetailed(request, settings, io)).result
}
