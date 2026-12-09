import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'

const [address] = process.argv.slice(2)
const rpcUrl = process.env.SOLANA_DEVNET_RPC_URL || 'https://api.devnet.solana.com'
const faucetUrl = process.env.SOLANA_DEVNET_FAUCET_URL || 'https://solana.com/api/devnet-airdrop'
const cli = process.env.SOLANA_CLI_BIN || 'solana'
const keygen = process.env.SOLANA_KEYGEN_BIN || 'solana-keygen'
const pow = process.env.DEVNET_POW_BIN || 'devnet-pow'
const funderKeypair = process.env.SOLANA_DEVNET_FUNDER_KEYPAIR
const targetLamports = 30_000_000

if (!address || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) {
  console.error('Usage: node e2e/fund-devnet.mjs <connected-wallet-address>')
  process.exit(2)
}

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'], ...options })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk) => (stdout += chunk))
    child.stderr.on('data', (chunk) => (stderr += chunk))
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) resolve(stdout.trim())
      else reject(new Error(stderr.trim() || `${command} exited with status ${code}`))
    })
  })
}

async function rpc(method, params) {
  const response = await fetch(rpcUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(15_000),
  })
  if (!response.ok) throw new Error(`Devnet RPC returned HTTP ${response.status}`)
  const body = await response.json()
  if (body.error) throw new Error(`Devnet ${method} failed: ${body.error.message}`)
  return body.result
}

async function waitForSignature(signature) {
  const deadline = Date.now() + 60_000
  while (Date.now() < deadline) {
    const result = await rpc('getSignatureStatuses', [[signature], { searchTransactionHistory: true }])
    const status = result.value[0]
    if (status?.err) throw new Error('Devnet funding transaction failed')
    if (status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized') {
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000))
  }
  throw new Error('Devnet funding transaction was not confirmed within 60 seconds')
}

try {
  const { value: walletLamports } = await rpc('getBalance', [address, { commitment: 'confirmed' }])
  if (walletLamports >= 10_000) {
    console.log(`Fake Wallet already has enough Devnet SOL for the memo transaction`)
    process.exit(0)
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Could not check Fake Wallet Devnet balance')
  process.exit(1)
}

if (funderKeypair) {
  try {
    const receipt = await run(cli, [
      '--url',
      rpcUrl,
      '--keypair',
      funderKeypair,
      'transfer',
      address,
      '0.001',
      '--allow-unfunded-recipient',
    ])
    const signature = receipt.match(/\b[1-9A-HJ-NP-Za-km-z]{64,88}\b/)?.[0]
    if (!signature) throw new Error('Devnet funding transfer did not return a signature')
    await waitForSignature(signature)
    console.log(`Fake Wallet funded on devnet: ${signature}`)
    process.exit(0)
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Local Devnet funding failed')
    process.exit(1)
  }
}

const tempDir = await mkdtemp(join(tmpdir(), 'seekerlens-devnet-'))
const keypairPath = join(tempDir, 'faucet-keypair.json')

try {
  await run(keygen, ['new', '--no-bip39-passphrase', '--silent', '--outfile', keypairPath])

  const temporaryAddress = await run(keygen, ['pubkey', keypairPath])
  let faucetReceipt = ''
  let faucetError = ''
  try {
    const response = await fetch(faucetUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ address: temporaryAddress }),
      signal: AbortSignal.timeout(15_000),
    })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok || !payload.signature) {
      throw new Error(payload.error || `official faucet returned HTTP ${response.status}`)
    }
    await waitForSignature(payload.signature)
    faucetReceipt = `Official Solana faucet transfer confirmed: ${payload.signature}`
  } catch (error) {
    faucetError = error instanceof Error ? error.message : 'Official faucet request failed'
    try {
      // Public RPC airdrops are closed; the Foundation lists devnet-pow as its agent-safe faucet.
      faucetReceipt = await run(pow, [
        '--keypair-path',
        keypairPath,
        '--url',
        rpcUrl,
        'mine',
        '--target-lamports',
        String(targetLamports),
      ])
    } catch (error) {
      const fallbackError = error instanceof Error ? error.message : 'Proof-of-work faucet failed'
      throw new Error(`Official faucet: ${faucetError}; proof-of-work faucet: ${fallbackError}`)
    }
    if (/no faucets found/i.test(faucetReceipt)) {
      throw new Error(`Official faucet: ${faucetError}; proof-of-work faucet reports no funded pools`)
    }
  }
  const balanceOutput = await run(cli, ['--url', rpcUrl, 'balance', temporaryAddress, '--lamports'])
  const balanceLamports = Number.parseInt(balanceOutput, 10)
  if (!Number.isSafeInteger(balanceLamports) || balanceLamports <= 10_000) {
    throw new Error(`Devnet faucet returned no transferable SOL (balance: ${balanceOutput}; ${faucetReceipt})`)
  }
  const transferLamports = Math.min(1_000_000, Math.floor((balanceLamports - 10_000) / 2))
  const transferAmount = (transferLamports / 1_000_000_000).toFixed(9)
  const transferReceipt = await run(cli, [
    '--url',
    rpcUrl,
    '--keypair',
    keypairPath,
    'transfer',
    address,
    transferAmount,
    '--allow-unfunded-recipient',
  ])
  const signature = transferReceipt.match(/\b[1-9A-HJ-NP-Za-km-z]{64,88}\b/)?.[0]
  if (!signature) throw new Error('Devnet funding transfer did not return a signature')

  await waitForSignature(signature)
  console.log(`Fake Wallet funded on devnet: ${signature}`)
  if (process.env.DEBUG_DEVNET_FAUCET) console.log(faucetReceipt)
  process.exitCode = 0
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Devnet faucet request failed')
  process.exitCode = 1
} finally {
  await rm(tempDir, { recursive: true, force: true })
}
