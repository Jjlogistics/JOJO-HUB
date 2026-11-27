export function createAuthController(authService) {
  const safeAuthError = (error, fallbackCode, fallbackMessage) => {
    if (error?.name === 'AuthValidationError') {
      return { code: error.code || fallbackCode, message: error.message }
    }
    return { code: fallbackCode, message: fallbackMessage }
  }

  return {
    async register(req, res) {
      try {
        const user = await authService.register(req.body);
        res.status(201).json({ user });
      } catch (e) {
        res.status(400).json({ error: safeAuthError(e, 'REGISTRATION_FAILED', 'Registration could not be completed.') });
      }
    },
    async login(req, res) {
      try {
        const { user, accessToken, refreshToken } = await authService.login(
          req.body,
        );
        res.cookie("accessToken", accessToken, {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          maxAge: 15 * 60 * 1000,
        });
        res.cookie("refreshToken", refreshToken, {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          maxAge: 7 * 24 * 60 * 60 * 1000,
        });
        res.json({ user, accessToken });
      } catch (e) {
        res.status(401).json({ error: { code: 'INVALID_CREDENTIALS', message: 'Invalid credentials.' } });
      }
    },
    async refresh(req, res) {
      try {
        const token = req.cookies?.refreshToken || req.body?.refreshToken;
        const { accessToken, refreshToken } = await authService.refresh(token);
        if (refreshToken)
          res.cookie("refreshToken", refreshToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            maxAge: 7 * 24 * 60 * 60 * 1000,
          });
        res.json({ accessToken });
      } catch (e) {
        res.status(401).json({ error: { code: 'AUTHENTICATION_FAILED', message: 'Authentication failed.' } });
      }
    },
    async logout(req, res) {
      try {
        await authService.logout(req.user.id, req.cookies?.refreshToken);
        res.clearCookie("accessToken");
        res.clearCookie("refreshToken");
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
