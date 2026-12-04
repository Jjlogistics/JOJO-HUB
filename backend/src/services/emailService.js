import nodemailer from 'nodemailer'
import { Resend } from 'resend'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import crypto from 'node:crypto'

export class EmailDeliveryUnavailableError extends Error {
  constructor() {
    super('Email verification delivery is not configured.')
    this.name = 'EmailDeliveryUnavailableError'
    this.code = 'EMAIL_DELIVERY_UNAVAILABLE'
  }
}

export class EmailDeliveryFailedError extends Error {
  constructor(cause) {
    super('Email verification could not be sent.')
    this.name = 'EmailDeliveryFailedError'
    this.code = 'EMAIL_DELIVERY_FAILED'
    if (cause) Object.defineProperty(this, 'cause', { value: cause, enumerable: false })
  }
}

const TRANSIENT_SMTP_CODES = new Set(['ETIMEDOUT', 'ECONNREFUSED', 'ENETUNREACH', 'ECONNRESET', 'EHOSTUNREACH'])

function isTransientSmtpError(error) {
  const code = error?.code
  if (typeof code === 'string' && TRANSIENT_SMTP_CODES.has(code)) return true
  const cause = error?.cause
  if (cause && typeof cause.code === 'string' && TRANSIENT_SMTP_CODES.has(cause.code)) return true
  return false
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function recipientWasAccepted(info, recipient) {
  if (!Array.isArray(info?.accepted)) return false
  const expectedAddress = recipient.trim().toLowerCase()
  return info.accepted.some((accepted) => {
    const address = typeof accepted === 'string' ? accepted : accepted?.address
    return typeof address === 'string' && address.trim().toLowerCase() === expectedAddress
  })
}

function buildVerificationMessage(from, to, link) {
  return {
    from,
    to,
    subject: 'Verify your JOJO HUB email address',
    text: [
      'Verify your email address to activate your JOJO HUB account:',
      link,
      '',
      'This link expires in 24 hours. If you did not create an account, you can ignore this email.',
    ].join('\n'),
    html: `<p>Verify your email address to activate your JOJO HUB account:</p><p><a href="${link}">Verify email address</a></p><p>This link expires in 24 hours. If you did not create an account, you can ignore this email.</p>`,
  }
}

export class EmailService {
  constructor(env, { createTransport = nodemailer.createTransport } = {}) {
    const frontendBaseUrl = env.FRONTEND_BASE_URL ||
      env.CLIENT_URL ||
      (env.NODE_ENV === 'development' ? 'http://localhost:5173' : undefined)
    this.from = env.EMAIL_USER || 'noreply@localhost'
    this.frontendBaseUrl = frontendBaseUrl
    this.devMode = false
    this.resendApiKey = env.RESEND_API_KEY
    this.resendClient = null

    const hasSmtp = Boolean(
      env.EMAIL_HOST && env.EMAIL_PORT && env.EMAIL_USER && env.EMAIL_PASS,
    )
    const hasResend = Boolean(env.RESEND_API_KEY)

    if (hasSmtp) {
      this.configured = true
      this.transport = createTransport({
        host: env.EMAIL_HOST,
        port: env.EMAIL_PORT,
        secure: env.EMAIL_PORT === 465,
        requireTLS: env.EMAIL_PORT !== 465,
        auth: { user: env.EMAIL_USER, pass: env.EMAIL_PASS },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
      })
    } else if (env.NODE_ENV === 'development') {
      this.configured = true
      this.devMode = true
      this.transport = null
    } else if (hasResend) {
      this.configured = true
      this.transport = null
    } else {
      this.configured = false
      this.transport = null
    }

    if (this.resendApiKey) {
      try {
        this.resendClient = new Resend(this.resendApiKey)
      } catch {
        this.resendClient = null
      }
    }
  }

  isConfigured() {
    return this.configured
  }

  async sendVerificationEmail(to, token) {
    const verificationUrl = new URL('/verify-email', this.frontendBaseUrl)
    verificationUrl.searchParams.set('token', token)
    const link = verificationUrl.toString()
    const message = buildVerificationMessage(this.from, to, link)

    if (this.devMode && !this.resendClient) {
      return this.sendDevVerificationEmail(to, token)
    }

    if (this.transport) {
      try {
        return await this.sendViaSmtpWithRetries(message, to)
      } catch (smtpError) {
        if (this.resendClient) {
          try {
            return await this.sendViaResend(message)
          } catch (resendError) {
            throw new EmailDeliveryFailedError(smtpError)
          }
        }
        throw new EmailDeliveryFailedError(smtpError)
      }
    }

    if (this.resendClient) {
      try {
        return await this.sendViaResend(message)
      } catch (resendError) {
        throw resendError
      }
    }

    if (this.devMode) {
      return this.sendDevVerificationEmail(to, token)
    }

    throw new EmailDeliveryUnavailableError()
  }

  async sendViaSmtpWithRetries(message) {
    if (!this.transport) return null

    const maxRetries = 3
    const baseDelayMs = 2000
    let lastError

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const deliveryInfo = await this.transport.sendMail(message)
        if (!recipientWasAccepted(deliveryInfo, message.to)) {
          const error = new Error('SMTP server did not accept the verification recipient.')
          error.code = 'SMTP_RECIPIENT_REJECTED'
          throw error
        }
        return deliveryInfo
      } catch (error) {
        lastError = error
        if (attempt < maxRetries && isTransientSmtpError(error)) {
          const delayMs = baseDelayMs * (2 ** attempt)
          console.warn(`[EmailService] SMTP transient error (attempt ${attempt + 1}/${maxRetries + 1}), retrying in ${delayMs}ms:`, error?.code || error?.cause?.code || 'unknown')
          await sleep(delayMs)
          continue
        }
        break
      }
    }

    throw lastError
  }

  async sendViaResend(message) {
    if (!this.resendClient) {
      throw new Error('Resend client is not initialized.')
    }

    const { data, error } = await this.resendClient.emails.send(message)

    if (error) {
      throw error
    }

    return {
      accepted: [message.to],
      rejected: [],
      messageId: data?.id || `resend-${crypto.randomBytes(16).toString('hex')}`,
    }
  }

  async sendDevVerificationEmail(to, token) {
    const verificationUrl = new URL('/verify-email', this.frontendBaseUrl)
    verificationUrl.searchParams.set('token', token)
    const link = verificationUrl.toString()

    const emailContent = [
      `To: ${to}`,
      'From: noreply@localhost',
      'Subject: Verify your JOJO HUB email address',
      '',
      'Verify your email address to activate your JOJO HUB account:',
      link,
      '',
      'This link expires in 24 hours. If you did not create an account, you can ignore this email.',
    ].join('\n')

    console.log('='.repeat(64))
    console.log('[DEV MODE] Verification email (SMTP not configured):')
    console.log(emailContent)
    console.log('='.repeat(64))

    try {
      const devDir = join(process.cwd(), 'dev-emails')
      await fs.mkdir(devDir, { recursive: true })
      const safeEmail = to.replace(/[^a-z0-9]/gi, '_')
      await fs.writeFile(
        join(devDir, `${Date.now()}-${safeEmail}.txt`),
        emailContent,
      )
    } catch (fsError) {
      console.warn('[DEV MODE] Could not write verification email to dev-emails directory:', fsError.message)
    }

    return {
      accepted: [to],
      rejected: [],
      messageId: `dev-${crypto.randomBytes(16).toString('hex')}`,
    }
  }
}
