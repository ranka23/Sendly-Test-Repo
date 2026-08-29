# Sendly-Test-Repo

Webhook integration repo for GitHub agent bounty workflows (Sendly).

## Repository metadata

- **Owner:** Hazyshades
- **Full name:** Hazyshades/Sendly-Test-Repo
- **Repo ID:** 1287958084

## Bounty cases

| Case | Description | Reward |
|------|-------------|--------|
| **A** | Issue bounty escrow | Test USDC on ARC Testnet |
| **B** | Review-to-earn | Test USDC on ARC Testnet |

## Development

```bash
npm test
```

Runs the full static-analysis test suite with `node --test`. Node.js version is
pinned to 20.19.5 in `.nvmrc`. The suite reads the source files as text and
asserts the upload contracts with regular expressions.

### Source layout

| File | Responsibility |
|------|----------------|
| `Login.tsx` | `IncorrectUpload` — the Login-surface uploader (size guard, configurable endpoint, direct multipart POST). |
| `upload_file.tsx` | Thin re-export of `IncorrectUpload` from `Login.tsx`. |
| `components/FileUpload.tsx` | Reusable upload component; thin view over the shared hook. |
| `lib/useFileUpload.ts` | Shared hook: validation contract, multipart POST, `AbortController`, preview cleanup. |
| `components/file_upload_contract.cjs` | The canonical file-validation contract reused by the tests. |

### Test files

| Test file | What it verifies |
|-----------|------------------|
| `login_upload.test.js` | `Login.tsx` sends binary data through the shared uploader, guards size/empty/in-flight, and uses a configurable endpoint. |
| `upload_file.test.js` | `upload_file.tsx` re-exports `Login.tsx`; shared uploader is multipart and aborts on unmount. |
| `double_submit_race.test.js` | `Login.tsx` and `components/FileUpload.tsx` use a synchronous ref guard against re-entry. |
| `components/file_upload.test.js` | The shared validation contract + multipart upload + in-flight guards. |
| `file_upload_component.test.js` | The shared hook resets invalid selections and manages preview URLs. |

## Contributing

1. Comment `/attempt #NN` on the bounty issue before starting work.
2. Fork the repository and open a PR that references the issue (`Fixes #NN`).
3. After the PR is reviewed and merged, comment your ARC Testnet EVM address on
   the issue. The bounty is paid in test USDC on ARC Testnet.
