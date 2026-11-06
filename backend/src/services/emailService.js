export class EmailService {
  constructor() {
    this.provider = process.env.EMAIL_PROVIDER || 'console'
  }
  async send({ to, subject, text }) {
    if (this.provider === 'console' || process.env.NODE_ENV !== 'production') {
      console.info('[EmailService:console] to=%s subject=%s', to, subject)
      return { delivered: true, provider: 'console' }
    }
    throw new Error('Email provider not configured.')
  }
}
