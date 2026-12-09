# End-to-end tests

The Vitest suite mocks the Mobile Wallet Adapter transport, so it never proves the app can actually
talk to a wallet. These tests do: the real app, on an emulator, handing off to a real wallet app and
back.

```bash
npm run e2e
```

They are not part of `npm run ci` — they need an emulator, so they run when you ask for them.

## Setup

An Android emulator, the app installed on it, and a wallet app to talk to.

**1. Emulator and app.** Start an Android emulator or connect a device, then run `npm run android`
from `mobile/`. This builds and installs the dev client and starts the JavaScript server. Leave the
server running for the test. The app displays the connected public wallet address in its account
section so the test can request a devnet faucet airdrop.

**2. Install fakewallet.** The tests drive
[fakewallet](https://github.com/solana-mobile/mobile-wallet-adapter), a wallet built for testing:

```bash
gh release download v2.1.1 -R solana-mobile/mobile-wallet-adapter \
  -p fakewallet-v1-debug.apk --dir /tmp/seekerlens-e2e
adb install -r /tmp/seekerlens-e2e/fakewallet-v1-debug.apk
```

**3. One wallet at a time.** With two wallets installed Android raises a chooser, and the detour is
slow enough that the association times out before anyone picks. Disable the others for the run:

```bash
adb shell pm disable-user --user 0 com.solflare.mobile   # adb shell pm enable ... to restore
```

With more than one device attached, pin the target: `export ANDROID_SERIAL=emulator-5554`.

## Why fakewallet

A shipping wallet makes these tests worse in every way. It wants a passcode, its approvals are
slide gestures, it warns about unrecognised dev-server origins, and it cannot be made to fail on
demand. fakewallet has none of that, and it exposes buttons that force specific failures:

| Button                               | Failure it injects           |
| ------------------------------------ | ---------------------------- |
| `btn_decline`                        | the user rejects the request |
| `btn_simulate_internal_error`        | the wallet fails internally  |
| `btn_simulate_cluster_not_supported` | the cluster is not supported |
| `btn_simulate_invalid_payloads`      | the payload is rejected      |

Those paths are the point. The happy path breaks loudly; a swallowed rejection or an unhandled
promise is what actually ships. Every failure test asserts three things — the app stays unbound, it
tells the user something went wrong, and it does not leak an unhandled rejection.

The transaction test uses existing Devnet SOL in Fake Wallet when available. Otherwise, it funds a
temporary local keypair from the Solana Foundation faucet, then sends up to 0.001 SOL to Fake
Wallet (leaving room for the temporary sender's fee). If the direct faucet endpoint is unavailable,
it falls back to the Foundation-listed proof-of-work faucet.
Public Devnet RPC no longer serves `requestAirdrop`. The helper deletes the temporary keypair after
funding; Fake Wallet still signs the app transaction. The fallback requires `devnet-pow` and the
Solana CLI (`solana` and `solana-keygen`). Set `DEVNET_POW_BIN`, `SOLANA_CLI_BIN`, or
`SOLANA_KEYGEN_BIN` if the commands are not on `PATH`. Set `SOLANA_DEVNET_RPC_URL` to select
another Devnet RPC endpoint, or `SOLANA_DEVNET_FAUCET_URL` to use a compatible direct faucet.

To fund Fake Wallet from an already-funded local Solana keypair, set
`SOLANA_DEVNET_FUNDER_KEYPAIR` to that keypair file. The helper sends 0.001 Devnet SOL to the
connected Fake Wallet account and waits for confirmation; it never prints or uploads the keypair.

## Testing against a real wallet

Point the tests at a shipping wallet by installing it instead, and expect to drive the approvals by
hand — the passcode in particular is yours to type. Useful as an occasional compatibility check,
not as something to run on every change.

## How it finds things

Every element is located through `uiautomator dump` by resource id or text, then tapped at the
centre of its reported bounds. No coordinates are hardcoded, so the tests survive a different screen
size or density.

Both apps expose a full accessibility tree, including the wallet — dump it yourself while a screen is
up to find a selector:

```bash
adb shell uiautomator dump /sdcard/ui.xml && adb shell cat /sdcard/ui.xml
```

When a dump looks empty, check the byte count before concluding the screen is unreadable. Grepping
only for `text=` misses screens that are rich in `resource-id` and have almost no text.

## Timing

Two windows close faster than you would expect, and both look like unrelated failures:

- **The association expires while the wallet is locked.** Unlock the wallet before starting a flow,
  not after the app asks for it.
- **A transaction's blockhash expires in well under a minute.** Anything that screenshots, thinks,
  then taps will miss it.

This is why the tests are a script rather than a person clicking, and why each approve sequence runs
without pausing in the middle.
