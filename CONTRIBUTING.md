# Contributing to CreditFlow

CreditFlow is an educational portfolio project. Contributions are welcome, but scope and business rules must remain traceable to the documented baseline.

## Workflow

1. Read [the requirements](docs/03-requisitos-funcionales.md), [business rules](docs/05-reglas-negocio.md), and [architecture](docs/architecture/README.md).
2. Open or reference an issue describing the problem, relevant requirement/story ID, acceptance criteria and scope.
3. Create a focused branch (`feature/...`, `fix/...` or `docs/...`) from an up-to-date `main`.
4. Make small, meaningful changes; add tests and documentation when applicable.
5. Run `python3 scripts/check_docs.py`. Run the lint, formatting, typecheck, test and build commands in the [development guide](docs/development/README.md), including the dependency audit check.
6. Open a pull request using the template and explain any checks that are not applicable. Review before merging.

Use [Conventional Commits](https://www.conventionalcommits.org/) with a clear English subject, for example `docs: refine application workflow` or `feat(identity): implement login`. Do not rewrite shared history or fabricate prior commits. Use semantic versioning for actual releases.

## Acceptance and quality

- Maintain or explicitly revise traceability to RF, RNF, RN and HU identifiers.
- Check permission boundaries, invalid input, error cases and transactional behavior when relevant.
- Never commit real customer records, account credentials, private documents, production secrets or institutional data.
- Document limitations and unresolved design decisions instead of reporting unverified results.
- Keep English and Spanish overview pages consistent.
- Respect the [MIT license](LICENSE) and third-party rights.

## Current development status

Phases 1–2 cover design and Phase 3 persistence. Phase 4 provides the executable foundation; Phase 5A and 5B implement identity, customer ownership, catalog and simulation. Application workflow remains pending.
