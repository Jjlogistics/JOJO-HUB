export function createAuthController(authService) {
  return {
    async register(req, res) {
      try {
        const user = await authService.register(req.body);
        res.status(201).json({ user });
      } catch (e) {
        res.status(400).json({ error: e.message });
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
        res.status(401).json({ error: e.message });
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
        res.status(401).json({ error: e.message });
      }
    },
    async logout(req, res) {
      await authService.logout(req.user.id, req.cookies?.refreshToken);
      res.clearCookie("accessToken");
      res.clearCookie("refreshToken");
      res.json({ ok: true });
    },
    async me(req, res) {
      try {
        res.json({ user: await authService.getProfile(req.user.id) });
      } catch (e) {
        res.status(404).json({ error: e.message });
      }
    },
    async updateProfile(req, res) {
      try {
        res.json({
          user: await authService.updateProfile(req.user.id, req.body),
        });
      } catch (e) {
        res.status(400).json({ error: e.message });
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
        res.status(400).json({ error: e.message });
      }
    },
  };
}
