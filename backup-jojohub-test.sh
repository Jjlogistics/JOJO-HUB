#!/usr/bin/env bash
set -euo pipefail

PROJECT_ROOT='/c/Users/HP/OneDrive/Desktop/mypersonalproject'
BACKEND_ROOT="$PROJECT_ROOT/backend"

MONGODUMP_TOOL='/c/Users/HP/Downloads/mongodb-database-tools-windows-x86_64-100.20.1/mongodb-database-tools-windows-x86_64-100.20.1/bin/mongodump.exe'
BACKUP_ROOT='C:\JOJOHUB_BACKUPS'
TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
DESTINATION="C:\\JOJOHUB_BACKUPS\\jojohub_test-${TIMESTAMP}"

if [[ ! -f "$MONGODUMP_TOOL" ]]; then
  echo "mongodump.exe was not found." >&2
  exit 1
fi

cd "$BACKEND_ROOT"

NODE_BACKUP_SCRIPT=$(cat <<'NODE'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import 'dotenv/config'
import { resolveMongoTestConfig } from './src/config/mongoTestConfig.js'

const tool = process.env.MONGODUMP_TOOL
const backupRoot = process.env.BACKUP_ROOT
const destination = process.env.DESTINATION

if ([tool, backupRoot, destination].some(
  value => typeof value !== 'string' || value.trim().length === 0
)) {
  throw new Error('Required backup arguments are missing.')
}

if (!fs.existsSync(tool) || !fs.statSync(tool).isFile()) {
  throw new Error('mongodump.exe was not found.')
}

// Use backend/.env as the authoritative source for the guarded test target to
// avoid stale shell/process env overrides (dotenv does not override existing env).
const envFile = fs.readFileSync(path.join(process.cwd(), '.env'), 'utf8')
const envFromFile = (key) => {
  const match = envFile.match(new RegExp(`^${key}=(.*)$`, 'm'))
  return match ? match[1].trim() : ''
}
const originalTestUri = envFromFile('MONGODB_URI_TEST')
const guardedEnv = {
  ...process.env,
  MONGODB_URI: envFromFile('MONGODB_URI'),
  MONGODB_DATABASE: envFromFile('MONGODB_DATABASE'),
  MONGODB_URI_TEST: originalTestUri,
  MONGODB_DATABASE_TEST: envFromFile('MONGODB_DATABASE_TEST'),
  MONGODB_TEST_EXPECTED_HOST: envFromFile('MONGODB_TEST_EXPECTED_HOST'),
}

// Validate using project guards. Node.js driver has proven this same guarded
// source authenticates; do not rebuild/re-encode credentials for mongodump.
const target = resolveMongoTestConfig(guardedEnv)

if (target.databaseName !== 'jojohub_test') {
  throw new Error('The project guard did not resolve jojohub_test.')
}
if (target.host !== process.env.MONGODB_TEST_EXPECTED_HOST) {
  throw new Error('The project guard did not resolve the expected host.')
}
if (!originalTestUri) {
  throw new Error('MONGODB_URI_TEST is not configured.')
}

const configured = new URL(originalTestUri)

if (configured.protocol !== 'mongodb+srv:') {
  throw new Error('The configured test URI is not an Atlas SRV URI.')
}
if (configured.hostname !== process.env.MONGODB_TEST_EXPECTED_HOST) {
  throw new Error('The configured URI host does not match the guarded test host.')
}

const configuredUsername = decodeURIComponent(configured.username || '')
if (configuredUsername !== 'jojohub_test_user') {
  throw new Error('The configured test URI uses an unexpected username.')
}
if (!configured.password) {
  throw new Error('The configured test URI has no password.')
}

const configuredAuthSource = configured.searchParams.get('authSource')
if (configuredAuthSource && configuredAuthSource !== 'admin') {
  throw new Error('The configured test URI has an incompatible authSource.')
}
const configuredAuthMechanism = configured.searchParams.get('authMechanism')
if (configuredAuthMechanism && configuredAuthMechanism !== 'SCRAM-SHA-256') {
  throw new Error('The configured test URI has an incompatible authMechanism.')
}

if (fs.existsSync(destination)) {
  throw new Error('The backup destination already exists.')
}

if (fs.existsSync(backupRoot) && !fs.statSync(backupRoot).isDirectory()) {
  throw new Error('The backup root exists but is not a directory.')
}

// Create the destination root only after all validation checks pass.
fs.mkdirSync(backupRoot, { recursive: true })

// Pass the exact authoritative MONGODB_URI_TEST from backend/.env through a
// temporary JSON-compatible YAML config (mongodump 100.x). No credential
// transformation; no password in CLI args/output; temp file deleted after use.
const configPath = path.join(os.tmpdir(), `jojohub-mongodump-${randomUUID()}.yaml`)
const yamlString = value => JSON.stringify(value)

fs.writeFileSync(configPath, [
  `uri: ${yamlString(originalTestUri)}`,
  '',
].join('\n'), { encoding: 'utf8', flag: 'wx', mode: 0o600 })

let cleanedUp = false
const cleanup = () => {
  if (!cleanedUp) {
    cleanedUp = true
    fs.rmSync(configPath, { force: true })
  }
}

process.on('exit', cleanup)
process.on('SIGINT', () => {
  cleanup()
  process.exit(130)
})
process.on('SIGTERM', () => {
  cleanup()
  process.exit(143)
})

const child = spawn(tool, [
  '--config', configPath,
  '--db', 'jojohub_test',
  '--out', destination,
], { stdio: 'inherit', windowsHide: false })

child.on('error', error => {
  cleanup()
  throw error
})

child.on('close', code => {
  cleanup()
  process.exit(code ?? 1)
})
NODE
)

set +e
MONGODUMP_TOOL="$MONGODUMP_TOOL" \
BACKUP_ROOT="$BACKUP_ROOT" \
DESTINATION="$DESTINATION" \
node --input-type=module -e "$NODE_BACKUP_SCRIPT"
status=$?
set -e
unset NODE_BACKUP_SCRIPT
exit "$status"
