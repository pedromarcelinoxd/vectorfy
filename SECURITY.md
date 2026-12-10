# Security policy

## Reporting a vulnerability

Report privately through GitHub: [Report a vulnerability](https://github.com/pedromarcelinoxd/vectorfy/security/advisories/new). Do not open a public issue, pull request or discussion for it.

Include what you found, the steps or a proof of concept, and what an attacker gains.

This is a single-maintainer project. Targets, counted from the day you report:

| Step | Target |
| --- | --- |
| Acknowledge your report | 7 days |
| Confirm and triage (severity, whether it is in scope) | 14 days |
| Fix a high-severity issue | 30 days |
| Fix a medium or low-severity issue | 90 days |

The maintainer will keep you updated in the advisory, publish it once a fix is released, and credit you if you want to be named. There is no bug bounty.

## Supported versions

Only the production deployment and the `main` branch, unless this section says otherwise. While the version is below 1.0.0, fixes ship in the next release and older tags are not patched.

## In scope

Edit this list when the project has a real attack surface. It starts with what applies to any project.

- **Vulnerabilities in this repository's code** and in the dependencies it ships.
- **Supply chain:** a compromised or malicious dependency, workflow or build step that reaches what the project ships.
- **Violations of a privacy or security promise** made in the README.

## Out of scope

- **Hosting platform logs and behavior.** Report those to the platform.
- **Denial of service by volume.** Request flooding is handled by the platform's limits.
- **Missing headers or settings on hosts we do not control**, outdated browsers, and automated scanner output without a working exploit.
- Social engineering, physical attacks, and anything that requires a compromised device.

## Safe harbor

Good-faith research that follows this policy is welcome. Test against your own deployment or with a few requests to the hosted one, do not access or change other people's data, do not degrade the service, and give a reasonable time to fix before you disclose. The maintainer will not take legal action over research done this way.
