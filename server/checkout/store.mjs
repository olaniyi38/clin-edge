import pg from 'pg'
import { readFileSync } from 'node:fs'

export class CheckoutStore {
  constructor(pool) {
    this.pool = pool
  }

  static connect(connectionString) {
    if (!connectionString) throw new Error('DATABASE_URL is required for checkout storage')
    return new CheckoutStore(
      new pg.Pool({
        connectionString,
        max: 5,
        connectionTimeoutMillis: 5000,
        statement_timeout: 10000,
      }),
    )
  }

  async migrate() {
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')
      await client.query('SELECT pg_advisory_xact_lock(76820311)')
      await client.query(
        'CREATE TABLE IF NOT EXISTS acc_checkout_migrations (version integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
      )
      const { rowCount } = await client.query(
        'SELECT version FROM acc_checkout_migrations WHERE version=1',
      )
      if (!rowCount) {
        await client.query(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
        await client.query('INSERT INTO acc_checkout_migrations(version) VALUES(1)')
      }
      await client.query('COMMIT')
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }

  async create(order) {
    const { rows } = await this.pool.query(
      `WITH inserted AS (INSERT INTO acc_checkout_orders
      (reference,token_hash,idempotency_key,request_hash,product_code,buyer_name,buyer_email,amount,currency,mode)
      VALUES($1,$2,$3,$4,'ACC-E1',$5,$6,750000,'NGN','test')
      ON CONFLICT(idempotency_key) DO NOTHING RETURNING *),
      logged AS (INSERT INTO acc_checkout_audit(reference,action,actor) SELECT reference,'order.created','buyer' FROM inserted)
      SELECT * FROM inserted`,
      [
        order.reference,
        order.tokenHash,
        order.idempotencyKey,
        order.requestHash,
        order.name,
        order.email,
      ],
    )
    if (rows[0]) {
      return { order: rows[0], created: true }
    }
    const existing = await this.pool.query(
      'SELECT * FROM acc_checkout_orders WHERE idempotency_key=$1',
      [order.idempotencyKey],
    )
    return { order: existing.rows[0], created: false }
  }

  async get(reference) {
    return (
      await this.pool.query('SELECT * FROM acc_checkout_orders WHERE reference=$1', [reference])
    ).rows[0]
  }

  async getAttempt(key) {
    return (
      await this.pool.query('SELECT * FROM acc_checkout_orders WHERE idempotency_key=$1', [key])
    ).rows[0]
  }

  async initialize(reference, initializer) {
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')
      const order = (
        await client.query('SELECT * FROM acc_checkout_orders WHERE reference=$1 FOR UPDATE', [
          reference,
        ])
      ).rows[0]
      if (!order || !['PENDING', 'CHECKOUT_READY'].includes(order.status))
        throw new Error('Order cannot initialize')
      const url = order.authorization_url ?? (await initializer(order))
      if (!order.authorization_url) {
        await client.query(
          "UPDATE acc_checkout_orders SET authorization_url=$2,status='CHECKOUT_READY' WHERE reference=$1",
          [reference, url],
        )
        await client.query(
          "INSERT INTO acc_checkout_audit(reference,action,actor) VALUES($1,'payment.initialized','paystack-test')",
          [reference],
        )
      }
      await client.query('COMMIT')
      return url
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }

  async enqueue(reference) {
    await this.pool.query(
      `INSERT INTO acc_checkout_jobs(reference) VALUES($1)
      ON CONFLICT(reference) DO UPDATE SET state='QUEUED',due_at=now(),locked_until=NULL
      WHERE acc_checkout_jobs.state IN ('COMPLETE','FAILED')`,
      [reference],
    )
  }

  async takeJob() {
    const { rows } = await this.pool
      .query(`UPDATE acc_checkout_jobs SET state='PROCESSING',locked_until=now()+interval '30 seconds'
      WHERE reference=(SELECT reference FROM acc_checkout_jobs WHERE
        (state='QUEUED' AND due_at<=now()) OR (state='PROCESSING' AND locked_until<now())
        ORDER BY due_at FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`)
    return rows[0]
  }

  async finishJob(reference, retry) {
    await this.pool.query(
      `UPDATE acc_checkout_jobs SET attempts=attempts+1,
      state=CASE WHEN NOT $2 THEN 'COMPLETE' WHEN attempts>=7 THEN 'FAILED' ELSE 'QUEUED' END,
      due_at=now()+ make_interval(secs=>LEAST(300, power(2,LEAST(attempts+1,8))::int)),locked_until=NULL,
      reason=CASE WHEN $2 THEN 'verification_pending_or_unavailable' ELSE NULL END WHERE reference=$1`,
      [reference, retry],
    )
  }

  async recordResult(reference, transaction, actor) {
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')
      const order = (
        await client.query('SELECT * FROM acc_checkout_orders WHERE reference=$1 FOR UPDATE', [
          reference,
        ])
      ).rows[0]
      if (!order || ['VERIFIED', 'FAILED', 'REJECTED'].includes(order.status)) {
        await client.query('COMMIT')
        return order
      }
      const matches =
        transaction.reference === reference &&
        transaction.amount === order.amount &&
        transaction.currency === order.currency &&
        transaction.id &&
        transaction.domain === 'test'
      const inProgress = ['pending', 'ongoing', 'processing', 'queued', 'abandoned'].includes(
        transaction.status,
      )
      let status = !matches
        ? 'REJECTED'
        : transaction.status === 'success'
          ? 'VERIFIED'
          : inProgress
            ? order.status
            : ['failed', 'reversed'].includes(transaction.status)
              ? 'FAILED'
              : 'REJECTED'
      let reason = !matches ? 'transaction_mismatch' : null
      // A transaction may belong to only one order, including across concurrent workers.
      if (status === 'VERIFIED') {
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [transaction.id])
        const used = await client.query(
          'SELECT reference FROM acc_checkout_orders WHERE transaction_id=$1 AND reference<>$2',
          [transaction.id, reference],
        )
        if (used.rowCount) {
          status = 'REJECTED'
          reason = 'transaction_already_used'
        }
      }
      const { rows } = await client.query(
        `UPDATE acc_checkout_orders SET status=$2,gateway_status=$3,reason=$4,
        transaction_id=CASE WHEN $2='VERIFIED' THEN $5 ELSE NULL END,
        verified_at=CASE WHEN $2='VERIFIED' THEN now() ELSE NULL END WHERE reference=$1 RETURNING *`,
        [reference, status, transaction.status, reason, transaction.id],
      )
      await client.query(
        'INSERT INTO acc_checkout_audit(reference,action,actor) VALUES($1,$2,$3)',
        [
          reference,
          'verification.' + (inProgress && matches ? 'pending' : status.toLowerCase()),
          actor,
        ],
      )
      await client.query('COMMIT')
      return rows[0]
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }

  async close() {
    await this.pool.end()
  }
}
