# AliExpress Local Configuration Guide

## Overview
This guide explains how to configure the AliExpress Dropshipping integration for local development. The integration uses OAuth 2.0 authorization code flow with secure token storage.

## Required Environment Variables

Add these to your `backend/.env` file:

```bash
ALIEXPRESS_APP_KEY=your-app-key
ALIEXPRESS_APP_SECRET=your-app-secret
ALIEXPRESS_ENCRYPTION_KEY=your-generated-32-plus-character-key
ALIEXPRESS_API_BASE_URL=https://api-sg.aliexpress.com
ALIEXPRESS_REDIRECT_URI=https://your-frontend-domain/admin/aliexpress/callback
```

### Variable Details

| Variable | Required | Description |
|----------|----------|-------------|
| `ALIEXPRESS_APP_KEY` | Yes | Your AliExpress Open Platform App Key |
| `ALIEXPRESS_APP_SECRET` | Yes | Your AliExpress Open Platform App Secret |
| `ALIEXPRESS_ENCRYPTION_KEY` | Yes | Encryption key for stored tokens (min 32 chars) |
| `ALIEXPRESS_API_BASE_URL` | No | AliExpress API host; defaults to `https://api-sg.aliexpress.com` |
| `ALIEXPRESS_REDIRECT_URI` | Yes | Exact frontend OAuth callback URL registered with AliExpress |

The frontend `.env` uses only public values:

```bash
VITE_API_BASE_URL=https://your-backend-domain
VITE_SITE_URL=https://your-frontend-domain
VITE_ALIEXPRESS_REDIRECT_URI=https://your-frontend-domain/admin/aliexpress/callback
```

Never put `ALIEXPRESS_APP_SECRET`, `ALIEXPRESS_ENCRYPTION_KEY`, MongoDB credentials, or JWT secrets in frontend variables. `VITE_*` values are shipped to browsers.

## Generating the Encryption Key

Generate a secure 32+ character key:

```bash
# Option 1: Using Node.js
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Option 2: Using OpenSSL
openssl rand -hex 32

# Option 3: Using Python
python3 -c "import secrets; print(secrets.token_hex(32))"
```

Example output: `a1b2c3d4e5f6789012345678901234567890abcdef1234567890abcdef1234`

## Callback URL Configuration

### Local Development
Set both backend and frontend callback variables to:
- **Redirect URI**: `http://localhost:5173/admin/aliexpress/callback`

### Production
- **Redirect URI**: `https://yourdomain.com/admin/aliexpress/callback`

**Important**: The redirect URI must exactly match (including protocol, domain, and path) in both:
1. Your AliExpress Open Platform app settings
2. `ALIEXPRESS_REDIRECT_URI` in the backend environment
3. `VITE_ALIEXPRESS_REDIRECT_URI` in the frontend environment

## Setup Steps

### 1. Create AliExpress Open Platform Application
1. Go to [AliExpress Open Platform](https://open.aliexpress.com/)
2. Create a new application for "Dropshipping"
3. Note your `App Key` and `App Secret`
4. Configure the redirect URI as shown above

### 2. Configure Backend Environment
```bash
# Copy the example file
cp backend/.env.example backend/.env

# Edit with your credentials
# ALIEXPRESS_APP_KEY=your-key
# ALIEXPRESS_APP_SECRET=your-secret
# ALIEXPRESS_ENCRYPTION_KEY=your-generated-32-char-key
```

### 3. Start the Backend
```bash
cd backend
npm run dev
```

The backend will start without AliExpress credentials but AliExpress features will be unavailable until configured. The admin importer is at `/admin/aliexpress/import`; it shows whether server settings and the OAuth account are ready before enabling product search.

### 4. Verify Configuration
Once the backend is running, check the configuration status:

```bash
curl -H "Authorization: Bearer <admin-jwt>" \
  http://localhost:5000/api/admin/aliexpress/config
```

Response when not configured:
```json
{
  "data": { "appConfigured": false, "configured": false, "connected": false }
}
```

Response when server settings are configured but OAuth has not completed:
```json
{
  "data": { "appConfigured": true, "configured": false, "connected": false }
}
```

Response after OAuth:
```json
{
  "data": {
    "appConfigured": true,
    "configured": true,
    "connected": true,
    "scope": "product.read product.write",
    "expiresAt": "2026-12-01T12:00:00.000Z",
    "refreshExpiresAt": "2027-01-01T12:00:00.000Z",
    "updatedAt": "2026-11-28T12:00:00.000Z"
  }
}
```

## OAuth Flow

### Frontend Initiation
The frontend calls:
```
POST /api/admin/aliexpress/auth/initiate
Body: { "redirectUri": "<VITE_ALIEXPRESS_REDIRECT_URI>" }
```

Response:
```json
{
  "data": {
    "authUrl": "https://api-sg.aliexpress.com/oauth/authorize?client_id=...&redirect_uri=...&state=..."
  }
}
```

The frontend redirects the admin to `authUrl`.

### Callback Handling
After user authorizes, AliExpress redirects to your callback URL with `code` and `state` parameters. The frontend then calls:

```
POST /api/admin/aliexpress/auth/callback
Body: { "code": "...", "state": "...", "redirectUri": "<VITE_ALIEXPRESS_REDIRECT_URI>" }
```

### Security Features
- **State parameter**: Cryptographically random (32 bytes), single-use, expires in 10 minutes
- **Redirect URI validation**: Must exactly match the URI used in initiation
- **Secrets never leave server**: `appSecret` and `encryptionKey` are only used server-side
- **Tokens encrypted at rest**: AES-256-GCM encryption before MongoDB storage

## Disconnecting

To disconnect AliExpress integration:

```
POST /api/admin/aliexpress/disconnect
Body: { "appKey": "your-app-key" }
```

This permanently deletes stored tokens.

## Troubleshooting

### "AliExpress not configured" errors
Ensure `ALIEXPRESS_APP_KEY`, `ALIEXPRESS_APP_SECRET`, `ALIEXPRESS_ENCRYPTION_KEY`, and `ALIEXPRESS_REDIRECT_URI` are set in the backend environment, the matching public callback is set in the frontend environment, and both deployments have been restarted/rebuilt.

### "Invalid state" errors
- State expired (10 minute TTL)
- State already used (single-use)
- Redirect URI mismatch
- Ensure frontend uses the same `redirectUri` for initiation and callback

### "Token exchange failed"
- Verify `ALIEXPRESS_APP_KEY` and `ALIEXPRESS_APP_SECRET` are correct
- Check redirect URI matches exactly in AliExpress app settings
- Ensure the authorization code hasn't expired (codes are short-lived)

### Application starts but AliExpress features unavailable
This is expected behavior when credentials are not configured. The backend starts safely without exposing any secrets.

## Security Notes

- Never commit `.env` files to version control
- The `.env.example` file contains only placeholders
- Frontend never receives or sends `appSecret` or `encryptionKey`
- Production error messages return generic `INTERNAL_ERROR`; details logged server-side only
- Every admin route requires JWT authentication + RBAC (`suppliers:read`/`suppliers:write`/`suppliers:delete`)

## Testing with Mock Credentials

For automated testing without live AliExpress requests:

```bash
# Backend tests use mocked credentials automatically
cd backend
npm test -- test/aliexpressService.test.js test/adminAliExpressController.test.js
```

All tests pass without requiring live AliExpress API credentials.