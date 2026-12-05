import { validateRegisterInput } from '../utils/authValidation.js'
import { sessionCookieOptions } from '../utils/cookieOptions.js'

function safeDiagnosticValue(value) {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value
  if (typeof value === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(value)) return value
  return undefined
}

function safeErrorDiagnostics(error) {
  const cause = error?.cause
  const command = typeof cause?.command === 'string' && /^[A-Z][A-Z -]{0,39}$/.test(cause.command)
    ? cause.command
    : undefined
  const responseCode = Number.isInteger(cause?.responseCode) &&
    cause.responseCode >= 100 && cause.responseCode <= 599
    ? cause.responseCode
    : undefined
  return {
    errorName: safeDiagnosticValue(error?.name) || 'Error',
    errorCode: safeDiagnosticValue(error?.code) ?? 'UNKNOWN',
    errorCodeName: safeDiagnosticValue(error?.codeName),
    causeName: safeDiagnosticValue(cause?.name),
    causeCode: safeDiagnosticValue(cause?.code),
    smtpResponseCode: responseCode,
    smtpCommand: command,
  }
}

export function createAuthController(authService, { emailService, disableEmailVerification } = {}) {
  const setSessionCookies = (res, accessToken, refreshToken) => {
    const cookieOptions = sessionCookieOptions()
    res.cookie('accessToken', accessToken, { ...cookieOptions, maxAge: 15 * 60 * 1000 })
    res.cookie('refreshToken', refreshToken, { ...cookieOptions, maxAge: 7 * 24 * 60 * 60 * 1000 })
  }
  const clearSessionCookies = (res) => {
    const cookieOptions = sessionCookieOptions()
    res.clearCookie('accessToken', cookieOptions)
    res.clearCookie('refreshToken', cookieOptions)
  }

  const safeAuthError = (error, fallbackCode, fallbackMessage) => {
    if (error?.name === 'AuthValidationError') {
      return { code: error.code || fallbackCode, message: error.message }
    }
    return { code: fallbackCode, message: fallbackMessage }
  }

  const verificationEmailUnavailable = (res) => res.status(503).json({
    error: {
      code: 'EMAIL_DELIVERY_UNAVAILABLE',
      message: 'Email verification is temporarily unavailable.',
    },
  })

  return {
    async register(req, res) {
      try {
        validateRegisterInput(req.body)
      } catch (error) {
        if (error?.name !== 'AuthValidationError') throw error
        return res.status(400).json({
          error: safeAuthError(error, 'INVALID_AUTH_REQUEST', 'Registration could not be completed.'),
        })
      }
      if (!disableEmailVerification && !emailService?.isConfigured()) return verificationEmailUnavailable(res)
      try {
        const user = await authService.register(req.body)
        if (!disableEmailVerification) {
          const token = await authService.createEmailVerificationToken(user.id)
          if (!token) throw new Error('Unable to create email verification token.')
          await emailService.sendVerificationEmail(user.email, token)
          res.status(201).json({
            user,
            verificationRequired: true,
          })
        } else {
          // Email verification disabled - mark user as verified
          const users = authService.getUsers()
          await users.updateById(user.id, { emailVerified: true })
          res.status(201).json({
            user: { ...user, emailVerified: true },
            verificationRequired: false,
          })
        }
      } catch (e) {
        if (e?.code === 'EMAIL_ALREADY_EXISTS') {
          res.status(409).json({
            error: {
              code: 'EMAIL_ALREADY_EXISTS',
              message: 'An account with this email already exists.',
            },
          })
          return
        }
        const isValidationError = e?.name === 'AuthValidationError'
        if (e?.code === 'EMAIL_DELIVERY_FAILED') {
          console.error('Verification email delivery failed after account creation', safeErrorDiagnostics(e))
          return res.status(503).json({
            error: {
              code: 'VERIFICATION_EMAIL_SEND_FAILED',
              message: 'Your account was created, but the verification email could not be sent. Please request another email.',
            },
          })
        }
        if (!isValidationError) {
          console.error('Registration failed', safeErrorDiagnostics(e))
        }
        res.status(isValidationError ? 400 : 500).json({
          error: safeAuthError(e, 'REGISTRATION_FAILED', 'Registration could not be completed.'),
        })
      }
    },
    async verifyEmail(req, res) {
      try {
        await authService.verifyEmail(req.body?.token)
        return res.json({ verified: true })
      } catch (error) {
        if (error?.code === 'INVALID_OR_EXPIRED_VERIFICATION_TOKEN') {
          return res.status(400).json({
            error: {
              code: 'INVALID_OR_EXPIRED_VERIFICATION_TOKEN',
              message: 'This verification link is invalid or has expired.',
            },
          })
        }
        console.error('Email verification failed', safeErrorDiagnostics(error))
        return res.status(500).json({
          error: {
            code: 'EMAIL_VERIFICATION_FAILED',
            message: 'Email verification could not be completed.',
          },
        })
      }
    },
    async resendVerification(req, res) {
      if (!emailService?.isConfigured()) return verificationEmailUnavailable(res)
      try {
        const challenge = await authService.createEmailVerificationForEmail(req.body?.email)
        if (challenge) {
          try {
            await emailService.sendVerificationEmail(challenge.email, challenge.token)
          } catch (error) {
            if (error?.code !== 'EMAIL_DELIVERY_FAILED') throw error
            console.error('Verification email resend failed', safeErrorDiagnostics(error))
          }
        }
        return res.status(202).json({
          message: 'If an unverified account exists, we will attempt to send a verification link. If it does not arrive, try again later or contact support.',
        })
      } catch (error) {
        console.error('Verification email resend failed', safeErrorDiagnostics(error))
        return res.status(503).json({
          error: {
            code: 'VERIFICATION_UNAVAILABLE',
            message: 'We could not process the verification email request. Please try again later.',
          },
        })
      }
    },
    async login(req, res) {
      try {
        const { user, accessToken, refreshToken } = await authService.login(
          req.body,
        );
        setSessionCookies(res, accessToken, refreshToken)
        res.json({ user, accessToken });
      } catch (e) {
        if (e?.code === 'EMAIL_NOT_VERIFIED') {
          return res.status(403).json({
            error: {
              code: 'EMAIL_NOT_VERIFIED',
              message: 'Verify your email address before signing in.',
            },
          })
        }
        res.status(401).json({ error: { code: 'INVALID_CREDENTIALS', message: 'Invalid credentials.' } });
      }
    },
    async refresh(req, res) {
      try {
        const token = req.cookies?.refreshToken || req.body?.refreshToken;
        const { accessToken, refreshToken } = await authService.refresh(token);
        if (refreshToken) {
          setSessionCookies(res, accessToken, refreshToken)
        }
        res.json({ accessToken });
      } catch (e) {
        if (e?.code === 'EMAIL_NOT_VERIFIED') {
          clearSessionCookies(res)
          return res.status(403).json({
            error: {
              code: 'EMAIL_NOT_VERIFIED',
              message: 'Verify your email address before signing in.',
            },
          })
        }
        res.status(401).json({ error: { code: 'AUTHENTICATION_FAILED', message: 'Authentication failed.' } });
      }
    },
    async logout(req, res) {
      try {
        await authService.logout(req.user.id, req.cookies?.refreshToken);
        clearSessionCookies(res)
        res.json({ ok: true });
      } catch (e) {
        console.error('LOGOUT ERROR', e);
        res.status(500).json({ error: { code: 'LOGOUT_FAILED', message: e?.message || 'Logout failed.' } });
      }
    },
    async me(req, res) {
      try {
        res.json({ user: await authService.getProfile(req.user.id) });
      } catch (e) {
        res.status(404).json({ error: { code: 'PROFILE_NOT_FOUND', message: 'Profile not found.' } });
      }
    },
    async updateProfile(req, res) {
      try {
        res.json({
          user: await authService.updateProfile(req.user.id, req.body),
        });
      } catch (e) {
        res.status(400).json({ error: safeAuthError(e, 'PROFILE_UPDATE_FAILED', 'Profile could not be updated.') });
      }
    },
    async changePassword(req, res) {
      try {
        await authService.changePassword(
          req.user.id,
          req.body.currentPassword,
          req.body.newPassword,
        );
        res.json({ ok: true });
      } catch (e) {
        const isCurrentPasswordFailure = e?.message === 'Current password is incorrect.'
        res.status(400).json({
          error: isCurrentPasswordFailure
            ? { code: 'INVALID_CREDENTIALS', message: 'Current password is incorrect.' }
            : safeAuthError(e, 'PASSWORD_CHANGE_FAILED', 'Password could not be changed.'),
        });
      }
    },
  };
}
