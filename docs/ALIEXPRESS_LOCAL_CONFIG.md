# AliExpress Local Configuration Guide

## Overview
This guide explains how to configure the AliExpress Dropshipping integration for local development. The integration uses OAuth 2.0 authorization code flow with secure token storage.

## Required Environment Variables

Add these to your `backend/.env` file:

```bash
# AliExpress Dropshipping (Express backend migration).
# Credentials from the approved AliExpress Dropshipping application.
ALIEXPRESS_APP_KEY=your-app-key-here
ALIEXPRESS_APP_SECRET=your-app-secret-here
ALIEXPRESS_ENCRYPTION_KEY=your-encryption-key-at-least-32-chars
```

### Variable Details

| Variable | Required | Description |
|----------|----------|-------------|
| `ALIEXPRESS_APP_KEY` | Yes | Your AliExpress Open Platform App Key |
| `ALIEXPRESS_APP_SECRET` | Yes | Your AliExpress Open Platform App Secret |
| `ALIEXPRESS_ENCRYPTION_KEY` | Yes | Encryption key for stored tokens (min 32 chars) |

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
For local development, configure your AliExpress app with:
- **Redirect URI**: `http://localhost:5173/admin/aliexpress/callback`

### Production
- **Redirect URI**: `https://yourdomain.com/admin/aliexpress/callback`

**Important**: The redirect URI must exactly match (including protocol, domain, and path) in both:
1. Your AliExpress Open Platform app settings
2. The `redirectUri` parameter sent from the frontend during OAuth initiation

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

The backend will start without AliExpress credentials but AliExpress features will be unavailable until configured.

### 4. Verify Configuration
Once the backend is running, check the configuration status:

```bash
curl -H "Authorization: Bearer <admin-jwt>" \
  http://localhost:5000/api/admin/aliexpress/config
```

Response when not configured:
```json
{
  "data": { "configured": false }
}
```

Response when configured (after OAuth):
```json
{
  "data": {
    "configured": true,
    "appKey": "your-app-key",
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
Body: { "redirectUri": "http://localhost:5173/admin/aliexpress/callback" }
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
Body: { "code": "...", "state": "...", "redirectUri": "http://localhost:5173/admin/aliexpress/callback" }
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
Ensure all three environment variables are set in `backend/.env` and the backend has been restarted.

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