import {
  renderEmailTemplate,
  type EmailEventType,
  type EmailTemplateData,
} from './emailTemplates.js'

export type EmailSendStatus =
  | 'sent'
  | 'skipped_unconfigured'
  | 'failed'
  | 'skipped_duplicate'

export interface EmailSendResult {
  status: EmailSendStatus
  messageId?: string
  reason?: string
}

export interface EmailTransportInput {
  from: string
  to: string
  subject: string
  html: string
  text: string
  configurationSet?: string
}

export interface EmailTransport {
  send: (input: EmailTransportInput) => Promise<{ messageId?: string }>
}

export interface SendNotificationEmailInput {
  eventType: EmailEventType
  toEmail: string
  data: EmailTemplateData
  dedupeKey?: string
}

const EMAIL_PATTERN = /^[^\s@<>()[\]\\,;:"]{1,64}@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,63}$/

export function isValidEmailAddress(value?: string | null): boolean {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (trimmed.length === 0 || trimmed.length > 254) return false
  if (trimmed.includes('\r') || trimmed.includes('\n')) return false
  return EMAIL_PATTERN.test(trimmed)
}

export function getEmailConfig() {
  const senderEmail = process.env.SES_SENDER_EMAIL?.trim()
  const configurationSet = process.env.SES_CONFIGURATION_SET?.trim() || undefined
  const sandboxMode = process.env.SES_SANDBOX_MODE !== 'false'
  const appBaseUrl = process.env.APP_BASE_URL?.trim() || undefined
  return {
    configured: Boolean(senderEmail && isValidEmailAddress(senderEmail)),
    senderEmail: senderEmail && isValidEmailAddress(senderEmail) ? senderEmail : undefined,
    configurationSet,
    sandboxMode,
    appBaseUrl,
  }
}

const sentDedupeKeys = new Set<string>()

export function resetEmailDedupeCacheForTests(): void {
  sentDedupeKeys.clear()
}

/**
 * Sends a transactional WarmthGrid notification email through an injected SESv2 transport.
 * When no verified sender identity or transport is configured, it fails honestly with
 * `skipped_unconfigured` and never claims an email was sent or delivered.
 */
export async function sendNotificationEmail(
  input: SendNotificationEmailInput,
  transport?: EmailTransport | null,
): Promise<EmailSendResult> {
  if (!isValidEmailAddress(input.toEmail)) {
    return {
      status: 'failed',
      reason: 'Recipient email address is invalid.',
    }
  }

  const dedupeKey = input.dedupeKey?.trim()
  if (dedupeKey && sentDedupeKeys.has(dedupeKey)) {
    return {
      status: 'skipped_duplicate',
      reason: 'Duplicate notification email suppressed.',
    }
  }

  const config = getEmailConfig()
  if (!config.configured || !config.senderEmail || !transport) {
    return {
      status: 'skipped_unconfigured',
      reason:
        'Amazon SES sending is not configured (no verified sender identity or SES transport available).',
    }
  }

  const rendered = renderEmailTemplate(input.eventType, {
    ...input.data,
    actionUrl:
      input.data.actionUrl ??
      (config.appBaseUrl ? `${config.appBaseUrl.replace(/\/$/, '')}` : undefined),
  })

  try {
    const res = await transport.send({
      from: config.senderEmail,
      to: input.toEmail.trim().toLowerCase(),
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      configurationSet: config.configurationSet,
    })
    if (dedupeKey) {
      sentDedupeKeys.add(dedupeKey)
      if (sentDedupeKeys.size > 1000) {
        const first = sentDedupeKeys.values().next().value
        if (first) sentDedupeKeys.delete(first)
      }
    }
    return {
      status: 'sent',
      messageId: res.messageId,
    }
  } catch (err) {
    const errName = err instanceof Error ? err.name : 'EmailSendError'
    // Never log recipient addresses or message content to CloudWatch.
    console.warn(`[WarmthGrid Email] SES send failed (${errName}).`)
    return {
      status: 'failed',
      reason: config.sandboxMode
        ? 'Email delivery failed (SES sandbox restricts sending to verified recipient addresses).'
        : 'Email delivery failed.',
    }
  }
}
