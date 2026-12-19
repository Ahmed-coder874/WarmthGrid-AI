export type EmailEventType =
  | 'welcome'
  | 'application_submitted'
  | 'application_approved'
  | 'application_rejected'
  | 'donation_registered'
  | 'donation_status_changed'
  | 'support_submitted'
  | 'support_reply'
  | 'account_security'

export interface RenderedEmailTemplate {
  subject: string
  html: string
  text: string
}

export interface EmailTemplateData {
  recipientName?: string
  applicationType?: string
  applicationId?: string
  remarks?: string
  donationId?: string
  category?: string
  quantity?: number
  centreName?: string
  status?: string
  ticketId?: string
  ticketSubject?: string
  messagePreview?: string
  securityAction?: string
  actionUrl?: string
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function safeUrl(value?: string): string | undefined {
  if (!value) return undefined
  const trimmed = value.trim()
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed
  }
  return undefined
}

function wrapLayout(title: string, greeting: string, bodyParagraphs: string[], cta?: { label: string; url: string }): string {
  const safeTitle = escapeHtml(title)
  const safeGreeting = escapeHtml(greeting)
  const paragraphsHtml = bodyParagraphs
    .map((p) => `<p style="margin:0 0 14px;color:#334155;font-size:15px;line-height:1.6;">${escapeHtml(p)}</p>`)
    .join('\n')
  const ctaHtml = cta
    ? `<p style="margin:24px 0 8px;"><a href="${escapeHtml(cta.url)}" style="display:inline-block;background:#1b4332;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:10px;">${escapeHtml(cta.label)}</a></p>`
    : ''

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${safeTitle}</title>
</head>
<body style="margin:0;padding:0;background:#f7f4ee;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border:1px solid #e6dfd2;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="background:#1b4332;padding:20px 28px;">
              <p style="margin:0;color:#ffffff;font-size:18px;font-weight:700;letter-spacing:-0.01em;">WarmthGrid AI</p>
              <p style="margin:4px 0 0;color:#cfe2d8;font-size:12px;">Turning donated warmth into delivered warmth.</p>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <h1 style="margin:0 0 16px;color:#0f172a;font-size:20px;line-height:1.3;">${safeTitle}</h1>
              <p style="margin:0 0 14px;color:#0f172a;font-size:15px;font-weight:600;">${safeGreeting}</p>
              ${paragraphsHtml}
              ${ctaHtml}
            </td>
          </tr>
          <tr>
            <td style="background:#faf8f3;border-top:1px solid #e6dfd2;padding:16px 28px;">
              <p style="margin:0;color:#64748b;font-size:12px;line-height:1.5;">
                This is an automated service notification from WarmthGrid AI. Please sign in to the application to view full details or reply to support messages.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

function buildResult(
  subject: string,
  title: string,
  recipientName: string | undefined,
  paragraphs: string[],
  ctaLabel?: string,
  actionUrl?: string,
): RenderedEmailTemplate {
  const greeting = recipientName?.trim() ? `Hello ${recipientName.trim()},` : 'Hello,'
  const cleanUrl = safeUrl(actionUrl)
  const cta = ctaLabel && cleanUrl ? { label: ctaLabel, url: cleanUrl } : undefined
  const textLines = [
    'WarmthGrid AI — Turning donated warmth into delivered warmth.',
    '',
    title,
    '',
    greeting,
    '',
    ...paragraphs.flatMap((p) => [p, '']),
    ...(cta ? [`${cta.label}: ${cta.url}`, ''] : []),
    'Sign in to WarmthGrid AI to view full details or respond.',
  ]
  return {
    subject: subject.replace(/[\r\n]+/g, ' ').trim().slice(0, 140),
    html: wrapLayout(title, greeting, paragraphs, cta),
    text: textLines.join('\n'),
  }
}

export function renderEmailTemplate(
  eventType: EmailEventType,
  data: EmailTemplateData,
): RenderedEmailTemplate {
  switch (eventType) {
    case 'welcome':
      return buildResult(
        'Welcome to WarmthGrid AI',
        'Welcome to WarmthGrid AI',
        data.recipientName,
        [
          'Your donor account is ready. You can register winter relief donations, track your donation history, apply for additional roles, and reach our team through in-app Support & Messages.',
        ],
        'Open Dashboard',
        data.actionUrl,
      )
    case 'application_submitted':
      return buildResult(
        `Role application received (${data.applicationType ?? 'Access'})`,
        'Role Application Submitted',
        data.recipientName,
        [
          `We received your ${data.applicationType ?? 'access'} application${data.applicationId ? ` (Reference: ${data.applicationId})` : ''}.`,
          'An administrator will review your request. You can track progress anytime on My Applications.',
        ],
        'View My Applications',
        data.actionUrl,
      )
    case 'application_approved':
      return buildResult(
        `Role application approved (${data.applicationType ?? 'Access'})`,
        'Application Approved',
        data.recipientName,
        [
          `Your ${data.applicationType ?? 'role'} application has been approved.`,
          'Please sign out and sign back in to refresh your account role permissions.',
          ...(data.remarks ? [`Administrator remarks: ${data.remarks}`] : []),
        ],
        'Sign In to WarmthGrid AI',
        data.actionUrl,
      )
    case 'application_rejected':
      return buildResult(
        `Role application update (${data.applicationType ?? 'Access'})`,
        'Application Decision Update',
        data.recipientName,
        [
          `Your ${data.applicationType ?? 'role'} application was not approved at this time.`,
          ...(data.remarks ? [`Reason: ${data.remarks}`] : []),
          'You can view the decision details on My Applications or contact us via Support & Messages.',
        ],
        'View My Applications',
        data.actionUrl,
      )
    case 'donation_registered':
      return buildResult(
        `Donation registered: ${data.category ?? 'Winter supplies'}`,
        'Donation Registered',
        data.recipientName,
        [
          `Thank you! Your donation${data.quantity ? ` of ${data.quantity}` : ''}${data.category ? ` ${data.category}` : ''}${data.centreName ? ` at ${data.centreName}` : ''} has been recorded.`,
          ...(data.donationId ? [`Donation reference: ${data.donationId}`] : []),
          'You can track its status from My Donations.',
        ],
        'Track My Donations',
        data.actionUrl,
      )
    case 'donation_status_changed':
      return buildResult(
        `Donation status updated: ${data.status ?? 'Updated'}`,
        'Donation Status Updated',
        data.recipientName,
        [
          `Your donation${data.donationId ? ` (${data.donationId})` : ''} status is now: ${data.status ?? 'updated'}.`,
          ...(data.remarks ? [`Note: ${data.remarks}`] : []),
        ],
        'View Donation Status',
        data.actionUrl,
      )
    case 'support_submitted':
      return buildResult(
        `New support request: ${data.ticketSubject ?? 'Support inquiry'}`,
        'Support Request Submitted',
        data.recipientName,
        [
          `A support request${data.ticketId ? ` (${data.ticketId})` : ''} was submitted: "${data.ticketSubject ?? 'Support inquiry'}".`,
          ...(data.messagePreview ? [data.messagePreview] : []),
        ],
        'Open Support & Messages',
        data.actionUrl,
      )
    case 'support_reply':
      return buildResult(
        `Reply on support request: ${data.ticketSubject ?? 'Support conversation'}`,
        'New Support Reply',
        data.recipientName,
        [
          `There is a new reply on your support request${data.ticketId ? ` (${data.ticketId})` : ''}: "${data.ticketSubject ?? 'Support conversation'}".`,
          ...(data.messagePreview ? [data.messagePreview] : []),
        ],
        'View Conversation',
        data.actionUrl,
      )
    case 'account_security':
      return buildResult(
        'WarmthGrid AI account security notice',
        'Account Security Notice',
        data.recipientName,
        [
          `A security-related update occurred on your account: ${data.securityAction ?? 'account details updated'}.`,
          'If you did not perform this action, change your password immediately and contact an administrator through Support & Messages.',
        ],
        'Review My Profile',
        data.actionUrl,
      )
  }
}
