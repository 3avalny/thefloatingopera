# The Floating Opera

## Scope
Build the mobile-first opportunity search in a separate development branch. Keep production, editorial workflows and source data unchanged. Do not merge, deploy publicly or alter live infrastructure without explicit release approval. No payments, advertising, subscriptions or notification flows in this release.

## Data and access
Keep private documents, databases, user information, credentials and real fixtures out of Git, CI logs and static assets. Use synthetic tests. Treat source snapshots as read-only. Separate owner-only preview from approved results on the server. Never fall back to preview data on empty results or errors. Protect staging pages and APIs including alternate hostnames. Use isolated storage and credentials. Do not run network monitors during tests.

## Search
One profession per search. Support multiple voices, OR within each facet, AND across facets, unique listing IDs. All opportunity types last, toggling every checkbox. Ask Solo or chorus only for singers selecting Jobs & Auditions. Default to both. Preserve non-job matches. Keep original voice labels. Explicit all voices matches every voice. Unknown is not all. Alto matches mezzo-soprano, contralto and countertenor for chorus only.
Keep the mobile prototype as visual reference. Respect reduced motion, preserve back navigation, selected filters and scroll position. Keep device theme and persistent manual override.

## Verification
Run python3 tools/audit_search.py /absolute/path/to/trusted-copy.sqlite --as-of YYYY-MM-DD with a trusted local snapshot only. This reports counts, never publication approval. Run relevant tests and record remaining gaps. Check anonymous denial before importing real staging records. Verify zero approved results remains empty. Report commit, tests and rollback instructions.
