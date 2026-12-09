const [signature] = process.argv.slice(2)
const rpcUrl = process.env.SOLANA_DEVNET_RPC_URL || 'https://api.devnet.solana.com'

if (!signature || !/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(signature)) {
  console.error('A Solana transaction signature is required')
  process.exit(2)
}

async function getStatus() {
  const response = await fetch(rpcUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'getSignatureStatuses',
      params: [[signature], { searchTransactionHistory: true }],
    }),
    signal: AbortSignal.timeout(15_000),
  })
  if (!response.ok) throw new Error(`Devnet RPC returned HTTP ${response.status}`)
  const payload = await response.json()
  if (payload.error) throw new Error(`Devnet status request failed: ${payload.error.message}`)
  return payload.result.value[0]
}

try {
  const deadline = Date.now() + 60_000
  while (Date.now() < deadline) {
    const status = await getStatus()
    if (status?.err) throw new Error('The memo transaction failed on devnet')
    if (status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized') {
      console.log(`Devnet transaction confirmed: https://explorer.solana.com/tx/${signature}?cluster=devnet`)
      process.exit(0)
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000))
  }
  throw new Error('Devnet transaction was not confirmed within 60 seconds')
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Devnet transaction verification failed')
  process.exit(1)
}
