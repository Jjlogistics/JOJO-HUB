import nodemailer from 'nodemailer'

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

function recipientWasAccepted(info, recipient) {
  if (!Array.isArray(info?.accepted)) return false
  const expectedAddress = recipient.trim().toLowerCase()
  return info.accepted.some((accepted) => {
    const address = typeof accepted === 'string' ? accepted : accepted?.address
    return typeof address === 'string' && address.trim().toLowerCase() === expectedAddress
  })
}

export class EmailService {
  constructor(env, { createTransport = nodemailer.createTransport } = {}) {
    const frontendBaseUrl = env.FRONTEND_BASE_URL ||
      env.CLIENT_URL ||
      (env.NODE_ENV === 'development' ? 'http://localhost:5173' : undefined)
    this.from = env.EMAIL_USER
    this.frontendBaseUrl = frontendBaseUrl
    this.configured = Boolean(
      env.EMAIL_HOST && env.EMAIL_PORT && env.EMAIL_USER && env.EMAIL_PASS && frontendBaseUrl,
    )
    this.transport = this.configured
      ? createTransport({
        host: env.EMAIL_HOST,
        port: env.EMAIL_PORT,
        secure: env.EMAIL_PORT === 465,
        requireTLS: env.EMAIL_PORT !== 465,
        auth: { user: env.EMAIL_USER, pass: env.EMAIL_PASS },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
      })
      : null
  }

  isConfigured() {
    return this.configured
  }

  async sendVerificationEmail(to, token) {
    if (!this.transport || !this.frontendBaseUrl) {
      throw new EmailDeliveryUnavailableError()
    }

    const verificationUrl = new URL('/verify-email', this.frontendBaseUrl)
    verificationUrl.searchParams.set('token', token)
    const link = verificationUrl.toString()

    try {
      const deliveryInfo = await this.transport.sendMail({
        from: this.from,
        to,
        subject: 'Verify your JOJO HUB email address',
        text: [
          'Verify your email address to activate your JOJO HUB account:',
          link,
          '',
          'This link expires in 24 hours. If you did not create an account, you can ignore this email.',
        ].join('\n'),
        html: `<p>Verify your email address to activate your JOJO HUB account:</p><p><a href="${link}">Verify email address</a></p><p>This link expires in 24 hours. If you did not create an account, you can ignore this email.</p>`,
      })
      if (!recipientWasAccepted(deliveryInfo, to)) {
        const error = new Error('SMTP server did not accept the verification recipient.')
        error.code = 'SMTP_RECIPIENT_REJECTED'
        throw error
      }
    } catch (error) {
      throw new EmailDeliveryFailedError(error)
    }
  }
}
