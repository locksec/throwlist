# Changelog

Each release is tagged with its date. Counts are domains in domains.txt.

## v2026.12.28

15,309 domains: 1,174 added, 49 removed.

## v2026.12.23.3

14,184 domains: 2,808 added, 18,146 removed.

A domain is now listed only with proof that it is throwaway today: its mail goes to a throwaway service's own server, a throwaway service was seen handing it out in the last 30 days, or it is a throwaway service's own site. Being on other blocklists no longer counts.

Of the domains removed, about 11,800 have mail but nothing shows a throwaway service using it, at least 128 of them working companies and organizations. About 6,000 have no mail servers, so nobody can receive a sign-up mail there. The rest did not answer, are covered by a listed parent, or belong to real mail and alias services such as cock.li, Burner Mail and MySudo.

`domains.json` gains `proof` and `mail_service`. Each release now carries `release.json`, with the SHA-256 of each text file.

## v2026.12.23

29,558 domains: 4,381 added, 548 removed. Every update since October in one, with all their sightings; from here on, updates merge by themselves once the checks pass.

## v2026.10.12

25,725 domains: 1,039 added, 212 removed.

## v2026.10.01

24,898 domains. First release.
