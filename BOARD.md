# Umbra delivery board

Owner: @241812-ctrl · CS 301 L · Candidate 241812-v2

| Story | Operator outcome and acceptance criteria | Depends on | Evidence | Review state |
|---|---|---|---|---|
| U1 | Director can choose the best feasible network. Seeded oracle agrees, changed budget preserves frozen plans. | Validated inputs | evidence/science.json, evidence/change.txt | Local checks passed |
| U2 | Observer can retry without duplicating evidence. Two competing commands have a single winner. | U1 | evidence/network.txt, evidence/browser.txt | Local checks passed |
| U3 | Analyst reproduces the sealed verdict and v4 from the journal. Restored data yields H4 at v9. | U2 | evidence/db.txt, evidence/independent.txt | Local checks passed |
| U4 | Operator can lose one API and recover. Repeated run records 100 unique decisions, zero failures and alert evidence. | U2, U3 | evidence/alert.json, evidence/rollback.txt, evidence/dashboard.png | Lab verified |
| U5 | Independent reviewer completes negative-time task, records difficulty and verifies a change. | U1–U3 | Attach genuine usability record | Awaiting participant |
| U6 | Release owner promotes a reviewed revision with green checks, a registry digest and protected environment approval. | U1–U5 | Attach run, image and deployment URLs | Awaiting review |

## Definition of done

A story is complete after implementation, reproducible tests, independent review and verification in the intended deployment. Preserve the starter tag. Record changes to these rows alongside the PR and deployment evidence.
