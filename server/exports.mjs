const csvCell = (value) => {
  const text = value == null ? '' : String(value)
  return `"${text.replaceAll('"', '""')}"`
}

export function makeCsv(headers, rows) {
  return [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n'
}

export function exportCsv(ledger, kind) {
  const orders = ledger.getAllOrders().sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const reconciliation = ledger.reconcile()
  const columns = {
    Transactions: ['provisionalOrderId', 'finalizedOrderId', 'reference', 'createdAt', 'initializedAt', 'verifiedAt', 'refundedAt', 'amount', 'currency', 'status', 'attemptId', 'providerTransactionId', 'sourceAttribution', 'campaignCode'],
    Fulfilment: ['finalizedOrderId', 'reference', 'licenceId', 'licenceStatus', 'fulfilmentId', 'status', 'contentDelivered', 'sourceAttribution'],
    Campaign: ['reference', 'createdAt', 'campaignCode', 'sourceAttribution', 'attributionStatus', 'status'],
    Exceptions: ['reference', 'status', 'queueStatus', 'retryAttempts', 'lastErrorReason', 'refundedAt'],
    Dashboard: ['orders', 'pending', 'paid', 'revoked', 'entitlements', 'activeLicences', 'revokedLicences', 'fulfilmentRecords', 'queueWaiting', 'queueFailed', 'auditActions', 'syntheticAttributedOrders'],
  }
  if (!columns[kind]) return null
  if (kind === 'Dashboard') return makeCsv(columns[kind], [columns[kind].map((key) => reconciliation[key])])
  const rows = orders.map((order) => {
    const fulfilment = ledger.getFulfilment(order.reference)
    const entitlement = ledger.getEntitlement(order.reference)
    const queue = ledger.getQueue(order.reference)
    if (kind === 'Transactions') return [order.provisionalOrderId, order.finalizedOrderId, order.reference, order.createdAt, order.initializedAt, order.verifiedAt, order.refundedAt, order.amount, order.currency, order.status, order.attemptId, order.providerTransactionId, order.sourceAttribution, order.campaignCode]
    if (kind === 'Fulfilment') return [order.finalizedOrderId, order.reference, entitlement?.id, entitlement?.status, fulfilment?.id, fulfilment?.status, false, fulfilment?.sourceAttribution]
    if (kind === 'Campaign') return [order.reference, order.createdAt, order.campaignCode, order.sourceAttribution, order.sourceAttribution ? 'synthetic' : 'unknown', order.status]
    return [order.reference, order.status, queue?.status, queue?.attempts, queue?.lastErrorReason, order.refundedAt]
  })
  return makeCsv(columns[kind], rows)
}
