# Throwlist: product requirements

Throwlist is an open list of email domains that hand out throwaway addresses: inboxes
anyone can open for a few minutes without signing up. Sites use it to refuse those
addresses at sign-up, where a throwaway inbox usually means a second free trial, a fake
account or abuse.

It is a safety net. It lists only domains proven to be throwaway today, and would rather
miss one than refuse a real person. The open-source lists and Throwlist's own collection
say which domains to look at; proof decides which are listed. It is published as plain
text files in a public GitHub repository, and every change to the list is a pull request.

## Why

- **The open lists name real companies.** They only grow. A domain that was throwaway in
  2015 and belongs to a law firm now is still on most of them, and they copy from each
  other, so several lists agreeing proves little. A review on 2026-12-23 found at least
  128 working organizations on Throwlist itself, every one named by at least two lists.
- **Throwaway services add domains all the time.** A web search for "temp email" returns
  dozens of services, many of which rotate through new domains weekly. Watching the
  services directly finds those domains before any list does.
- **A blocklist mistake is invisible.** The person refused at sign-up leaves, and nobody
  hears about it. A throwaway address that slips through costs a free trial.

## Principles

1. **No real person refused.** A domain that hosts real, lasting mailboxes is never on the
   list. The allowlist always wins, over every source and every proof.
2. **Every domain has proof, checked again every week.** No list, however careful, puts a
   domain on Throwlist by itself. When the proof goes, the domain comes off.
3. **Domains only.** The repository holds domain names and the public pages they were seen
   on. Never an email address, an inbox's contents, or anything about the people who use
   a site that consumes the list.
4. **Polite collection.** Robots rules and each service's terms are respected, every
   request identifies itself, and nothing is collected by getting around a bot check.
5. **Checked changes.** Nothing changes the published list without a pull request that passes
   the checks. A usual update merges by itself; an unusual one waits for a maintainer.
6. **Nothing fails quietly.** A source that stops, a reader that breaks or an update that
   waits reaches a person through an issue.

## What counts as a throwaway domain

**On the list:** a domain whose addresses a stranger can receive mail at without an
account, or with an account that exists only for minutes or hours: temporary inbox
sites, "10 minute mail" services, and their rotating domains. Forwarding services whose
addresses expire by design (TrashMail, Spamgourmet, Jetable) are on the list too, since
the address stops working.

**Not on the list:**
- Ordinary mail providers (Gmail, Outlook, iCloud, Yahoo, Proton, Fastmail, GMX, Zoho,
  Tuta and the like), whatever any source says.
- **Lasting forwarding and alias services** (Apple Hide My Email, Firefox Relay,
  DuckDuckGo Email Protection, SimpleLogin, addy.io, Proton Pass, 33mail, Fastmail masked
  email, Burner Mail, MySudo). They forward to a real, lasting inbox and protect people's
  privacy. They are published in a separate file, `relays.txt`, so a site can decide for
  itself; the main list never includes them.
- Public suffixes themselves (`co.uk`, `com.au`): a listed domain must be a registrable
  domain or a subdomain of one. Free subdomain and dynamic DNS hosts missing from the
  Public Suffix List (`mooo.com`, `us.to`) are treated as public suffixes too, in
  `data/shared_suffixes.txt`, so a person running their own mail on a subdomain is never
  refused.

## Sources

### Open-source lists

Read on every refresh. Each source's license is recorded in `sources.yml` and its notice
kept in `NOTICE`; a source is used only if its license allows redistribution.

| Source | License | A sighting counts as proof | Character |
| --- | --- | --- | --- |
| [disposable-email-domains/disposable-email-domains](https://github.com/disposable-email-domains/disposable-email-domains) | CC0 | No | Reviewed by hand until 2026, now mostly automatic additions |
| [7c/fakefilter](https://github.com/7c/fakefilter) | BSD-3-Clause | Yes | Automated daily from watched services, with first and last seen dates |
| [disposable/disposable-email-domains](https://github.com/disposable/disposable-email-domains), its own crawls | MIT | Yes | Domains its crawlers read from throwaway services, taken from its per-domain source map |
| [disposable/disposable-email-domains](https://github.com/disposable/disposable-email-domains), the other lists it compiles | MIT | No | throwaway.cloud and smaller lists, skipping the ones Throwlist reads directly |
| [FGRibreau/mailchecker](https://github.com/FGRibreau/mailchecker), [wesbos/burner-email-providers](https://github.com/wesbos/burner-email-providers), [unkn0w/disposable-email-domain-list](https://github.com/unkn0w/disposable-email-domain-list) | MIT | No | Large community lists that copy from each other |

### Our own collection

Throwlist watches the throwaway email services directly.

1. **A registry of services** (`services.yml`): each service's address, how its domains
   are read, its robots and terms status, when it was last checked, and whether it is
   active.
2. **Finding services:** a maintainer searches the web for "temp email", "temporary
   email", "disposable email", "10 minute mail", "fake email generator" and their
   equivalents in other languages, and adds new services to the registry. Search
   engines' terms forbid scraping their results, so finding services stays a person's
   job, never an automated search.
3. **Reading domains**, in order of preference:
   - a public API the service documents for listing its domains;
   - the service's own page, where it shows the domains it offers or the address it
     generated;
   - a headless browser for pages that build the address in script, only where the
     service's terms allow automated visits.
4. **Where terms forbid automated visits,** a maintainer may record the domains seen on a
   normal visit by hand, with the date and the page as evidence, and the service stays
   on `read: manual`.
5. **Observations** go in `observations.tsv`: domain, service, first and last seen, how
   it was read (`api`, `page` or `visit`) and the page. Readers never delete a row, so
   removing one is a correction.
6. **What collection never does:** solve or bypass a CAPTCHA or bot check, create
   accounts, send email, read inbox contents, or visit a service more than once per run.
   Each request carries `ThrowlistBot/<version> (+https://github.com/locksec/throwlist)`.

## Proof

A named domain is listed when one of these holds today. `domains.json` says which.

1. **`mail`: its mail goes to a throwaway service's server.** `mailservers.yml` names the
   servers throwaway services run, each added by hand after checking that no ordinary
   site's mail goes there. A domain counts when its MX record names one of them, or names a
   server at the same address, since many services give each domain its own server name on
   one machine. Only the domain's owner can set this, so nobody can get a real domain
   listed by naming it somewhere.
2. **`seen`: a throwaway service was seen handing it out in the last 30 days,** by
   Throwlist's own collection or by a source that watches the services. A source that gives
   no dates counts from the day its content last changed.
3. **`site`: it is a throwaway service's own domain,** marked `own` in `services.yml` by a
   person. Only for sites whose whole purpose is throwaway mail.

A domain with proof still waits for a person when it is among the 100,000 most popular
sites and is not a known throwaway service, or when it carries a mail provider's own name.

**Subdomains.** Some owners send the mail of every subdomain to a throwaway service, and
lists fill with thousands of random ones. The update asks about a made-up name under each
such domain. When that goes to a throwaway server too, and the domain takes no mail of its
own, the domain is listed in place of its subdomains. When only one subdomain was lent to
a throwaway service, as YOPmail's helpers do, only that subdomain is listed.

**What proof leaves out.** A dead throwaway domain has no mail servers, so it is not
listed; nobody can receive a sign-up mail there, and a site that checks for mail servers
refuses it anyway. A service that rents ordinary mailboxes for its domains, or hides
behind a large mail host, is caught only by a sighting.

## Building the list

1. **Normalize** every entry: lowercase, trim, strip a leading `*.` or `.`, convert
   international names to their ASCII form, drop anything that is not a valid domain.
2. **Guard** against the public suffix list and `data/shared_suffixes.txt`: a public
   suffix or an unknown top-level domain is never listed.
3. **Apply the allowlist,** which removes a domain and its subdomains whatever the proof,
   and move relay services to `relays.txt`.
4. **Look for proof** for every domain a source names and every domain already listed.
5. **Leave out** subdomains of listed domains, since sites check parents anyway.
6. **Report** what changed and why each removed domain lost its place, new domains that
   borrow a real provider's name, and mail servers that may belong to a throwaway service.

When DNS does not answer for a listed domain, its last proof stands until the next update.

## What is published

| File | Contents |
| --- | --- |
| `domains.txt` | The list: one domain per line, lowercase, ASCII, sorted |
| `domains.json` | The same domains with their proof, sources, first seen, last seen and MX status |
| `release.json` | On each release: its name, and the domain count and SHA-256 of each text file |
| `allowlist.txt` | Domains that are never listed, with a reason for each in `allowlist.yml` |
| `relays.txt` | Forwarding and alias services, kept apart from the list, from `relays.yml` |
| `mailservers.yml` | The mail servers throwaway services run |
| `services.yml` | The watched services, how each is read, and their own domains |
| `observations.tsv` | Domains seen on the watched services, with dates and the page |
| `sources.yml`, `NOTICE` | The open-source lists used, their licenses and notices |
| `data/shared_suffixes.txt` | Free subdomain and dynamic DNS hosts treated as public suffixes |
| `data/health.json` | When each source was last read and last changed, to notice one that stopped |
| `CHANGELOG.md` | Each release: counts added and removed |

**How a site uses it:** a domain is throwaway when it, or any parent domain of it, is in
`domains.txt` (so `abc.mailinator.com` matches `mailinator.com`). A site should follow the
latest release: an old copy misses new throwaway domains and keeps refusing people whose
domain has since come off. It must never depend on GitHub while someone signs up, so it
keeps a copy with its code, looks for a new release once a day, checks the files against
`release.json`, refuses a list that looks wrong, and keeps the last good one otherwise.

## Releases and upkeep

- **Weekly refresh,** run by a scheduled GitHub Action: read the open sources and the
  watched services, ask DNS about every named domain, open a pull request with the change
  report, and merge it once the checks pass.
- **A maintainer reviews** an update that `scripts/gate.js` holds. It holds one that would
  list a popular site or a mail provider's own name, add or remove far more than a usual
  week, drop a well-known throwaway service, or that was built while DNS or most of the
  sources could not be read.
- **One issue,** "The weekly update needs a look", carries whatever a person should know: an
  update that waits, a run that stopped, a source that no longer changes, a crawl that
  disappeared, a reader that finds nothing, a mail server that is gone. It closes itself.
- **Each merge is tagged** as a release, named by the date the list was built
  (`v2026.10.08`).
- **Reports from sites:** a site may report domains it sees often that are not listed
  (the domain only, never an address). A maintainer records where it was seen, or adds the
  service's mail server.
- **False positives:** an issue or pull request adds the domain to the allowlist with its
  reason; it is removed from the list in the next release.

## Technology

- Node.js with ES modules, no build step for the published files.
- Playwright for the headless reads only, once phase 3 starts.
- Tests run without the network: normalization, the public suffix guard, allowlist
  precedence, relay separation, each kind of proof, the gate, the health checks, and each
  service's reader against a saved copy of its page or API answer.
- GitHub Actions for the weekly refresh and for checks on every pull request.

## Not in scope

- An API or hosted service. Throwlist is files.
- Checking whether a particular address or mailbox exists (no SMTP probing).
- Role accounts (`admin@`, `noreply@`) and typo domains (`gmial.com`); possible later as
  separate files.

## Phases

1. **The merge:** the repository, normalization, the public suffix guard, the allowlist,
   relays, the two curated sources, published files, tests, and checks on pull requests.
   First release. *Done.*
2. **Our own collection:** the service registry, readers for services with public APIs
   and plain pages, and the first round of finding services by search. *Done: 231
   services in 23 languages, 18 with readers.*
3. **Headless reads** for script-built pages, where terms allow. 72 services build
   their addresses in script.
4. **Automation:** the weekly pull request, release tags, merging by itself. *Done.*
5. **More sources:** the larger lists. *Done.*
6. **Proof first:** no list can put a domain on Throwlist by itself, and every failure
   reaches a person. *Done, 2026-12-23.* It replaced "trusted on its own", "needs a second
   source", the paid mail host rule and the monthly MX check.

## Measures

- **No false positives:** no allowlisted or major provider ever listed; any report fixed in
  the next release.
- **Freshness:** days between a domain first appearing on a watched service and its
  release.
- **Coverage:** how many of the watched services' current domains are listed.
- **Proof:** every listed domain has one, no older than the last update.

## License

Code under MIT (`LICENSE`); Throwlist's own data under CC0 (`LICENSE-DATA`); each
source's notice kept in `NOTICE`.
