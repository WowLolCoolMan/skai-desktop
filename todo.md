# TODO

## ARTEX integration follow-up

- Add first-class instance configuration and health checks, including authenticated HTTPS instances and a clearly labeled loopback default.
- Design a reviewed install/update/remove flow for ARTEX's Docker/PostgreSQL stack; pin versions and verify upstream release checksums/provenance before offering managed installation.
- Review ARTEX API/MCP capabilities and authentication before exposing any data or task actions inside Skai. Keep testing actions outside Skai until scope, authorization, approval, and audit controls can be represented and enforced end to end.
- Review AGPL-3.0 implications before bundling, modifying, or redistributing ARTEX components.
- Add Marketplace UI coverage for the External apps tab, ARTEX details, and the loopback-only open action.
