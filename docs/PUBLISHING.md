# Publishing to npm

The npm package is `@link-assistant/money-making-machines`. Its repository URL
points to this repository so npm provenance identifies the correct source.
Both `package.json` and Changesets specify public access for the scoped package.

## Initial npm setup

An npm organization owner must grant the publisher permission to publish in the
`@link-assistant` scope. If the package does not exist yet, an authorized maintainer
must first publish it from the merged release commit with `npm login` followed by
`npm publish --access public`. This requires npm account access; GitHub permissions
alone do not grant access to the npm scope.

In the npm package's **Settings → Trusted publishing**, select **GitHub Actions**
and register these exact values:

| Setting             | Value                   |
| ------------------- | ----------------------- |
| Organization / user | `link-assistant`        |
| Repository          | `money-making-machines` |
| Workflow filename   | `release.yml`           |
| Environment         | Leave empty             |

See npm's [trusted publishing documentation](https://docs.npmjs.com/trusted-publishers/)
and [scoped public package guide](https://docs.npmjs.com/creating-and-publishing-scoped-public-packages/).

## Subsequent releases

Add a changeset targeting `'@link-assistant/money-making-machines'`. Merging it to
`main` runs `.github/workflows/release.yml`, which bumps the version and publishes
using OIDC. The same workflow handles manual instant releases. Both publishing
jobs use the `@link-assistant` scope, the public npm registry, `id-token: write`,
Node.js 22, and an npm update for trusted publishing (npm 11.5.1 or later and
Node.js 22.14.0 or later). No npm token secret is required after the trusted
publisher is configured.

Run `npm run test:release` to check the package identity, public access, workflow,
and scoped changeset validation and merging without publishing. To inspect the
package that would be published, run `npm publish --dry-run --ignore-scripts`.
