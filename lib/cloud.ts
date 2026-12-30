import { Connector, AuthTypes } from '@google-cloud/cloud-sql-connector'
import { ExternalAccountClient } from 'google-auth-library'
import { getVercelOidcToken } from '@vercel/oidc'
import { Pool } from 'pg'
import type { DB } from './db'

const runtime = 'velora-runtime@velora-pulz27.iam.gserviceaccount.com'
async function connect() {
  const auth = ExternalAccountClient.fromJSON({
    type: 'external_account',
    audience:
      '//iam.googleapis.com/projects/247692574056/locations/global/workloadIdentityPools/velora-vercel/providers/velora-production',
    subject_token_type: 'urn:ietf:params:oauth:token-type:jwt',
    token_url: 'https://sts.googleapis.com/v1/token',
    service_account_impersonation_url:
      'https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/' +
      runtime +
      ':generateAccessToken',
    subject_token_supplier: { getSubjectToken: async () => getVercelOidcToken() },
  })
  if (!auth) throw new Error('Missing Google identity client')
  auth.scopes = [
    'https://www.googleapis.com/auth/cloud-platform',
    'https://www.googleapis.com/auth/sqlservice.login',
  ]
  const connector = new Connector({ auth })
  const config = await connector.getOptions({
    instanceConnectionName: 'velora-pulz27:asia-southeast1:velora-fdc',
    authType: AuthTypes.IAM,
  })
  const pool = new Pool({
    ...config,
    user: runtime.replace('.gserviceaccount.com', ''),
    database: 'velora',
    max: 2,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000,
  })
  pool.on('error', (e) => console.warn('Idle Cloud SQL connection closed', e.name))
  return pool
}
let pending: Promise<Pool> | undefined
function connectionPool() {
  return (pending ??= connect().catch((e) => {
    pending = undefined
    throw e
  }))
}

// A single SELECT gets a consistent snapshot without joining the booking queue.
export const readCloud: DB = async (sql, ...args) => {
  const pool = await connectionPool()
  let i = 0
  return (
    await pool.query(
      sql.replace(/\?/g, () => '$' + ++i),
      args,
    )
  ).rows
}

export async function runCloud<T>(work: (db: DB) => Promise<T>) {
  const pool = await connectionPool()
  const c = await pool.connect()
  try {
    await c.query('BEGIN')
    await c.query('SELECT pg_advisory_xact_lock(270435)')
    const result = await work(async (sql, ...args) => {
      let i = 0
      return (
        await c.query(
          sql.replace(/\?/g, () => '$' + ++i),
          args,
        )
      ).rows
    })
    await c.query('COMMIT')
    return result
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {})
    throw e
  } finally {
    c.release()
  }
}
