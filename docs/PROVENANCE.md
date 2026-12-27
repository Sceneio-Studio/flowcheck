# Release provenance

**Status:** unresolved as of 2026-12-27. This note records the evidence available for the `v0.1.0-rc.1` source release and states clearly what cannot be proven.

## Verifiable anchors

- GitHub tag `v0.1.0-rc.1` points to commit `480a9c2704b1cbdd21a1f38ef0f3e95f3ef339d1`.
- The release asset `flowcheck-source-release.zip` has SHA-256 `ba89cb1d21fabbb9b77f14b93e75afb3275bacba5161f56969411223c7ebfd1f` and contains 151 files. Independent download and hash verification of the release asset passed.
- The first repository commit `5f5e640` is a clean source import of the supplied archive. Commits after the import contain repository-only fixes and documentation.
- The archive has no `.git` directory, refs, objects, pack files, or `HEAD`. ZIP entry timestamps show the packaging time (`2026-12-27 10:16`), not a commit time.
- `ZIP_CONTENTS.txt` (line 2) and `RELEASE_NOTES.md` name packaged revision `b3fa5e816433b0d0e269be43dbf4ab0072abfafb`.
- The earlier local-validation documents inside the same archive (`PROJECT_STATUS.md`, `RELEASE_REPORT.md`) name base revision `a632a37e180189565461b992f45894484d9bd0ec`.
- GitHub API lookups for both full SHAs in the public repository return HTTP 422, `No commit found for SHA`. Neither commit exists in the public history.
- No Git bundle, reflog, signed attestation, or CI log was supplied that links the packaged files to either commit or to a parent chain.

## Conclusion

The available artifacts cannot show whether `b3fa5e8` descends from `a632a37`, whether the two names identify the same tree, or what changed between them. Treat both identifiers as **unverified packaging-time labels**, not as commits in this repository. Use these verified anchors instead:

| Claim                  | Verified value                                                     |
| ---------------------- | ------------------------------------------------------------------ |
| Release tag commit     | `480a9c2704b1cbdd21a1f38ef0f3e95f3ef339d1`                         |
| Source archive SHA-256 | `ba89cb1d21fabbb9b77f14b93e75afb3275bacba5161f56969411223c7ebfd1f` |
| Imported file count    | 151 files                                                          |

## What would resolve the discrepancy

- The original repository, a `git bundle`, or a mirror that contains both commits and their objects.
- A signed attestation or CI log that maps the packaged archive to `b3fa5e8` and shows its parent chain back to `a632a37`.

Until one of those is provided, this discrepancy stays open and is listed in [`KNOWN_LIMITATIONS.md`](KNOWN_LIMITATIONS.md).

## Release handling rule

Keep the `v0.1.0-rc.1` tag fixed at `480a9c2`. Do not rewrite the tag or silently replace the release asset. Post-release fixes belong in new commits on `main`. Release notes should keep the archive hash separate from the repository tag commit.
