export interface RegisterCode {
  challengeId: string
  devCode?: string
  expiresIn: number
  retryAfter: number
  provider: string
  delivery: 'email' | 'console'
}

export async function requestEmailCode(
  base: string,
  email: string,
  purpose: 'register' | 'reset_password',
  deviceId = 'test-device',
): Promise<RegisterCode> {
  const response = await fetch(`${base}/api/auth/email/send`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, purpose, deviceId }),
  })
  const body = await response.json() as RegisterCode & { message?: string; error?: string }
  if (!response.ok) throw new Error(body.message || body.error || `send code failed: ${response.status}`)
  if (!body.challengeId || !body.devCode) throw new Error('console email provider did not return devCode')
  return body
}

export function requestRegisterCode(
  base: string,
  email: string,
  deviceId = 'test-device',
): Promise<RegisterCode> {
  return requestEmailCode(base, email, 'register', deviceId)
}

export function requestResetCode(
  base: string,
  email: string,
  deviceId = 'test-device',
): Promise<RegisterCode> {
  return requestEmailCode(base, email, 'reset_password', deviceId)
}

export async function registerAccount(
  base: string,
  input: {
    email: string
    password: string
    deviceId?: string
    deviceName?: string
    remember?: boolean
  },
): Promise<Response> {
  const code = await requestRegisterCode(base, input.email, input.deviceId)
  return fetch(`${base}/api/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email: input.email,
      password: input.password,
      remember: input.remember ?? true,
      deviceId: input.deviceId,
      deviceName: input.deviceName,
      challengeId: code.challengeId,
      code: code.devCode,
    }),
  })
}
