export interface WebhookValidationResult {
  valid: boolean;
  normalized?: string;
  error?: string;
}

export function validateGoogleChatWebhookUrl(
  raw: string | null | undefined
): WebhookValidationResult {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return { valid: true, normalized: undefined };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      error: 'Please enter a valid Google Chat webhook URL starting with https://chat.googleapis.com/v1/spaces/...',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      error: 'Google Chat webhook URL must use HTTPS.',
    };
  }

  if (parsed.hostname.toLowerCase() !== 'chat.googleapis.com') {
    return {
      valid: false,
      error: 'Webhook URL host must be chat.googleapis.com.',
    };
  }

  if (
    !parsed.pathname.startsWith('/v1/spaces/') ||
    !/^\/v1\/spaces\/[A-Za-z0-9_-]+\/messages\/?$/.test(parsed.pathname)
  ) {
    return {
      valid: false,
      error: 'Webhook URL must point to a Google Chat Space (/v1/spaces/<SPACE_ID>/messages).',
    };
  }

  if (!parsed.searchParams.get('key') || !parsed.searchParams.get('token')) {
    return {
      valid: false,
      error: 'Google Chat webhook URL must include both key and token parameters.',
    };
  }

  return {
    valid: true,
    normalized: parsed.toString(),
  };
}

export function getGoogleChatSpaceCode(raw: string | null | undefined): string | null {
  const check = validateGoogleChatWebhookUrl(raw);
  if (!check.valid || !check.normalized) return null;
  try {
    const parsed = new URL(check.normalized);
    const parts = parsed.pathname.split('/');
    return parts[3] || null;
  } catch {
    return null;
  }
}
