# Throwlist

Throwlist is a list of email domains that hand out throwaway addresses: inboxes anyone can open for a few minutes without signing up. Use it to refuse those addresses at sign-up, where they usually mean a second free trial, a fake account or abuse.

Every domain on it is proven throwaway today: its mail goes to a throwaway service's own server, or a throwaway service was seen handing it out in the last 30 days. Being on somebody else's blocklist is not enough. Real mail providers are never on it, and neither are privacy relays like Apple's Hide My Email.

It is a safety net, so it would rather miss a throwaway domain than refuse a real person. [`CHANGELOG.md`](CHANGELOG.md) has the count for each release.

## Files

| File | What it is |
| --- | --- |
| [`domains.txt`](domains.txt) | The list. One domain per line, lowercase ASCII, sorted. |
| [`domains.json`](domains.json) | The same domains with the proof for each, who named it, and when it was seen. |
| [`relays.txt`](relays.txt) | Forwarding and alias services that reach a real inbox. Never on the main list. |
| [`allowlist.txt`](allowlist.txt) | Real mail providers that are never listed. |

Each [release](https://github.com/locksec/throwlist/releases) also carries `release.json`, with the release's name and the SHA-256 of each text file.

## Using it

Check the address's domain and each of its parents: `someone@abc.mailinator.com` is throwaway because `mailinator.com` is listed.

The latest release is always at the same address:

```sh
curl -LO https://github.com/locksec/throwlist/releases/latest/download/domains.txt
```

Throwaway domains come and go every week, and a domain that passes to a real owner leaves the list, so an old copy gets worse in both directions. Follow the latest release, but never make a sign-up wait on GitHub:

1. Keep a copy of the list with your code, for when nothing newer is at hand.
2. Once a day, read `release.json`. When its `release` is new, download the files and check them against its SHA-256 values.
3. Refuse a download that looks wrong: far smaller than the copy you have, without `mailinator.com`, or with `gmail.com`.
4. Store what passes and use it. When anything fails, keep using what you have.

JavaScript:

```js
import { readFileSync } from 'node:fs';
import { domainToASCII } from 'node:url';

const throwaway = new Set(readFileSync('domains.txt', 'utf8').split('\n').filter(Boolean));

export function isThrowaway(email) {
  const domain = domainToASCII(email.split('@').pop().trim().toLowerCase().replace(/\.$/, ''));
  const labels = domain.split('.');
  return labels.some((_, i) => throwaway.has(labels.slice(i).join('.')));
}
```

Python:

```python
throwaway = set(open("domains.txt").read().split())

def is_throwaway(email: str) -> bool:
    domain = email.rsplit("@", 1)[-1].strip().lower().rstrip(".").encode("idna").decode()
    labels = domain.split(".")
    return any(".".join(labels[i:]) in throwaway for i in range(len(labels)))
```

## What is on the list

Domains whose addresses anyone can receive mail at without an account, or with an account that lasts only minutes or hours: temp inbox sites, "10 minute mail" services and the domains they rotate through. Forwarding services whose addresses expire by design, like TrashMail and Spamgourmet, are on it too.

Never on the list:

- Real mail providers: Gmail, Outlook, iCloud, Yahoo, Proton, Fastmail, GMX, Zoho, Tuta and about 140 more, in [`allowlist.yml`](allowlist.yml).
- Lasting forwarding and alias services: Apple Hide My Email, Firefox Relay, DuckDuckGo Email Protection, SimpleLogin, addy.io, Proton Pass and others, in [`relays.txt`](relays.txt).
- Hosts that give anyone a subdomain, like `mooo.com` or `us.to`. A throwaway service's own subdomain on one can be listed, but never the host itself.

## Proof

The [open lists credited below](#credits) are long and useful, but they name real companies too: domains that were throwaway years ago and belong to a law firm or a guest house now. So Throwlist takes only the names from them, and lists a domain when it finds one of these:

| `proof` | What it means |
| --- | --- |
| `mail` | The domain's mail goes to a server that a throwaway service runs, from [`mailservers.yml`](mailservers.yml). Only the domain's owner can point its mail there. |
| `seen` | A throwaway service was seen handing it out in the last 30 days, by Throwlist or by a source that watches the services. |
| `site` | It is a throwaway service's own domain, reviewed by hand in [`services.yml`](services.yml). |

The proof is checked again in every weekly update. When a domain expires or changes hands, its mail moves, the proof goes, and it comes off the list. A popular site is never listed without a person's review, whatever the proof.

## Domains Throwlist found itself

Throwlist searches the web for temp mail services in 23 languages ("temp mail", "email jetable", "Wegwerf E-Mail", "correo temporal", "临时邮箱", "временная почта" and many more), visits each service, and records the domains it hands out.

[`observations.tsv`](observations.tsv) lists every domain Throwlist recorded, with the service, the page and the date. [`services.yml`](services.yml) describes each service. In `domains.json` these domains carry the source `throwlist`.

## How it is kept current

Every Monday the update downloads the open lists, reads the services that publish their domains openly, and asks DNS where the mail of every named domain goes. ThrowlistBot follows robots.txt and each service's terms and makes one request per service. Changes are released once they pass the checks.

An update waits for a person when it would list a popular site or a mail provider's own name, change far more than usual, drop a well-known throwaway service, or when DNS or most of the lists could not be read. When a list stops changing or a reader stops working, the update still goes out and [an issue](https://github.com/locksec/throwlist/issues) says so.

### domains.json

```json
{"domain":"sharklasers.com","mail_service":"Guerrilla Mail","sources":["dea","disposable-crawls","disposable-lists","fakefilter","mailchecker","throwlist","unkn0w","wesbos"],"services":["guerrillamail.com"],"first_seen":"2025-02-09","last_seen":"2026-12-23","mx":true,"proof":"mail"}
```

| Field | Meaning |
| --- | --- |
| `proof` | Why it is listed: `mail`, `seen` or `site`, as above. |
| `mail_service` | The throwaway service that receives its mail, or `null` when it is not known. |
| `sources` | Who names the domain, from [`sources.yml`](sources.yml). `throwlist` means Throwlist saw it itself. |
| `services` | The temp mail services Throwlist saw handing it out. |
| `first_seen` | When it was first recorded. |
| `last_seen` | When a temp mail service was last seen handing it out, or `null` if never. |
| `mx` | Whether it had mail servers at the last check. `false` with `mail` proof means only its subdomains receive mail. |

## Reporting a domain

- [A throwaway domain that is missing](https://github.com/locksec/throwlist/issues/new?template=add-domain.yml): send the domain and the page that hands it out.
- [A real provider on the list](https://github.com/locksec/throwlist/issues/new?template=false-positive.yml): it comes off in the next release.

## Credits

Throwlist builds on these open lists, with thanks to their maintainers: [disposable-email-domains](https://github.com/disposable-email-domains/disposable-email-domains), [FakeFilter](https://github.com/7c/fakefilter), [disposable/disposable-email-domains](https://github.com/disposable/disposable-email-domains), [MailChecker](https://github.com/FGRibreau/mailchecker), [burner-email-providers](https://github.com/wesbos/burner-email-providers) and [disposable-email-domain-list](https://github.com/unkn0w/disposable-email-domain-list).

## Maintaining

Node.js 22 or later.

| Command | What it does |
| --- | --- |
| `npm run refresh` | Runs the whole update: `fetch`, `collect`, `dns` and `build`. Writes the change report to `report.md`. |
| `npm run dns` | Asks DNS where the mail of every named domain goes. |
| `npm run build` | Rebuilds the published files from what the last `fetch`, `collect` and `dns` stored. |
| `npm run observe -- <service> <domain> --page <url>` | Records a domain seen on a service. |
| `npm run check` | Checks the published files. Runs on every push, and before every release. |
| `npm run gate` | Says whether an automatic update can publish by itself, against main and a ranking of popular sites ([Tranco](https://tranco-list.eu)). |
| `npm test` | Runs the tests. |

Every Monday a GitHub Action runs the refresh and saves the result on `main` once the checks pass, which becomes a release tagged with its date. The change report is on the run's page. When `npm run gate` finds something unusual, nothing is published until a person runs the refresh by hand with "Publish even if it looks unusual" ticked. Anything that needs a person goes on one issue, "The weekly update needs a look", which closes itself when there is nothing left on it.

To keep a domain listed after its sightings expire, add its service's mail server to `mailservers.yml`. First make sure no ordinary site's mail goes there: a web host's shared server would list its customers.

## License

Code under the [MIT License](LICENSE). Throwlist's own data is public domain under [CC0](LICENSE-DATA). Domains from the lists above stay under their own licenses; [`NOTICE`](NOTICE) keeps each one's notice.
