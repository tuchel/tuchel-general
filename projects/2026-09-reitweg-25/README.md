# Reitweg 25 design studio

A renovation planning portal and interactive Three.js model of the house and grounds in Bernried am Starnberger See.

[Open the public portal](https://tuchel.github.io/tuchel-general/reitweg-25/?view=model) · [Owner studio](https://reitweg-25-design-studio.tuchel.chatgpt.site/?view=model)

The portal includes renovation briefs, reference photographs, concept renders, floor plans, solar sizing scenarios, and a furnished 3D model with stackable renovation options. The model's light follows the calculated sun for the address in local German clock time, with sunrise, midday, golden-hour and dusk presets. Eye-level views can be walked: W, A, S and D on a keyboard, two thumbsticks on touch screens. More → Neighbors shows the buildings on the adjoining lots, Nos. 21 and 23 to the north and No. 27 to the south, as plain off-white massing from the Bavarian survey's 3D building models (LoD2, © Bayerische Vermessungsverwaltung, CC BY 4.0), placed by fitting this house's own LoD2 building to the model. The model picks a detail preset for the device: Detailed on computers, Balanced on phones and Model on weak or software graphics; `?quality=extreme|detailed|balanced|model` overrides it, and `?debug=perf` adds a readout of what each frame costs the graphics card and processor and how a resting path trace progresses. Extreme, offered on computers only, path-traces the view on WebGPU, in a background worker where the browser allows, once the camera has rested a second with no panel open, showing Open Image Denoise's cleaned image from 64 samples and stopping once more samples no longer change it (a browser without WebGPU keeps the live view), and adds a camera's depth of field, metering, sun shafts and grain, ray-marched cumulus with their shadows, a mirroring pool, wet paving that mirrors the house in rain, and photo-scanned CC0 surface textures from Poly Haven and ambientCG.

## Winter Garden · Oak Corner

Select **Changes → Winter Garden · Oak Corner** for the breakfast bar layout. Its arrow frames the floor plan. **Views → Ground floor → Kitchen** takes you inside. **Doors open** stacks four panels at the far end of each long face and swings the south door out. **Doors closed** restores the glazed envelope. The east end stays fixed.

For a direct link, add `&renovations=oakCorner` or `&renovations=oakCorner,oakDoorsOpen` to the model URL. The design uses the EP01 footprint and the house roof finish. The 3° roof assembly, posts, beams and openings are concepts requiring technical and permit review.

## Run locally

Requires Node.js 22.13 or newer. From this directory:

```sh
npm run install:ci
npm run dev
```

The local preview runs at http://localhost:5173. `npm run build` creates the Cloudflare Worker and client assets. `npx tsc --noEmit` checks types. `npm run check` runs every model check, as the pull request workflow does before a change is merged (`npm run check -- sun pool` runs two); `node scripts/check-house-<name>.mjs` runs one by itself: `sun` (solar geometry, daily events, lighting), `batching` (merged draws match the source scene in every floor and renovation state), `camera`, `materials`, `motion`, `setting`, `east-garden` (the planting by the main house's east terrace and north hedge stands where and as tall as photographed, and the swing set stands in the east meadow), `openings` (windows and doors stand where the photographs put them), `courtyard` (the courtyard paving lies flush with the lawn and stone steps lead up to its doors; the posts stand on plinths and the maple beside it is as tall as photographed), `north-garden` (the gravel strip round the main house, and the mulched bed, cherry, fence and flue by its north gable), `rooms` (the hall sideboard, the kitchen hood, lights and curtains, and the living room's hearth, mirror and curtains as photographed), `renovations` (add `--realism` for the detailed scene), `garage` (the front garage option: on the road line under the guest wing's roof pitch, four bins, the cobbled bin path, the fence and gates, and the well garden cleared to lawn with cherries in bloom), `layout` (Layout Updates: family room, library, living room), `interiors`, `pool`, `entrance`, `roofs` (nothing breaks through a roof), `sky-links` (walls and roof slopes take sky light only from their own side of walls and roofs), `walk` (eye-level walking stops at walls and climbs stairs), `tiers` (detail presets), `wet-mirror` (Extreme's wet paving mirrors the scene while it rains), `temporal` (Extreme's moving frames build on the image the view has gathered), `hdr` (Extreme shows its highlights above white on a screen that can), `soft-shadows` (Extreme's sun shadows soften with the distance to what casts them), `relief` (Extreme's scanned surfaces have depth seen at an angle), `air` (Extreme's lamps glow in mist, rain and snowfall, and mist lies in pools), `leaves` (Extreme's modelled leaves seen close: outline, veins, faces and sheen), `living` (Extreme's leaves, grass and water stir while the camera moves), `light-carry` (a traced view's light stays on its surfaces while the camera moves; `?carry=off` compares), `pacing` (work paused while away, lower resolution in motion, shaders compiled ahead), `motion-resolution` (Extreme's moving frames at the largest scale that holds 60 frames a second), `perf` (the `?debug=perf` readout), `trees` (only trees in view are drawn; woodland trees stand exactly as tall as given), `neighbors` (the neighbors' buildings fit the house's own survey outline and stand outside the plot), `horizon` (the distant land, the Alps included, meets published peaks at their true bearing and height), `forests` (the mapped woods beyond 120 m stand at a stand's height on the land's own height, as photographed from the east roof window), `tree-occlusion` (Extreme leaves out trees the house hides), and for Extreme `extreme` (path tracing at rest), `trace-scene` (the traced scene is prepared without holding the page), `worker` (the scene reaches the tracing worker whole, in pieces), `sharp-trace` (traced images keep the live view's texture detail), `room-probes` (the main rooms reflect themselves), `carry` (the traced look holds through small moves), `lens`, `clouds`, `mirror`, `webgpu` and `webgpu-renderer` (with `?renderer=webgpu`, the Model preset and Balanced's sky, sun, surfaces and indoor sky light are drawn by three's WebGPU renderer). `published` builds the public site and checks its files (below). `node scripts/build-horizon.mjs` rebuilds `lib/house-model/horizon.json`, the land out to 150 km as seen from the house, from open elevation tiles. `node scripts/build-neighbors.mjs` rebuilds `lib/house-model/neighbors.json` from the survey's LoD2 tile. `node scripts/build-forests.mjs` rebuilds `lib/house-model/forests.json` from OpenStreetMap's woodland outlines. `node scripts/build-materials.mjs` regenerates the surface textures in `public/assets/materials/`; `node scripts/build-scanned-materials.mjs` downloads and packs Extreme's scanned sets into `public/assets/materials/scanned/`, whose `manifest.json` credits each source.

## Status and data

This is the current portal source and bundled public assets. The public viewer deploys to GitHub Pages through the repository’s shared Pages workflow after merge to main. `npm run build:pages` creates `dist-pages`; `npm run preview:pages` previews that build under `/tuchel-general/reitweg-25/`. This build uses the same React and Three.js components without the server, and copies from `public/assets/` only what the viewer asks for (`build/published-assets.ts`): of the 201 photographs of the house, the four on the About page. Private editing and uploads remain hosted through Sites and the Owner sign in link opens that studio. The existing Sites project identifier is retained for the owner's publishing workflow. Owner editing requires the server-only `STUDIO_OWNER_EMAIL` configuration described in `.env.example`.

Original PDFs (exposé, operating costs and footprint review), local credentials, database contents and private uploads are excluded from this repository. The Pages build links the three PDFs to their existing public Sites URLs. The server build requires local copies in `public/assets/` when developing; those files remain ignored. The live site's existing document access is unchanged. Photographs, plan extracts, render prompts and calculation summaries are included.

## Model limits and open questions

The model combines plan-derived geometry, photographs and owner corrections; it is not a surveyed architectural model. Structural details, renovation dimensions and permit conditions still need professional confirmation. Sun angles are calculated; vegetation, terrain, material response and brightness are visual approximations. Sunrise and sunset assume an unobstructed horizon. Solar sizing uses the scenarios and assumptions recorded with the calculation assets.

Implementation and source notes are in `DESIGN-STUDIO.md`, `public/assets/house-model-source-notes.json` and the calculation scripts. Earlier development history remains in the Sites repository; this GitHub import starts with the current source snapshot.

<details>
<summary>Framework and hosting reference</summary>

# vinext-starter

A clean full-stack starter running on [vinext](https://github.com/cloudflare/vinext), with optional Cloudflare D1 and Drizzle support.

## Prerequisites

- Node.js `>=22.13.0`
- Portable: Windows, macOS, or Linux; no Bash required
- Managed Linux: managed Linux runtime with Bash, `flock`, `curl`, `sha256sum`, and GNU `timeout`
- Git is required only for publishing

## Sites Lifecycle

The Sites initializer copies the shared starter and selects managed-linux only when `SITES_MANAGED_LINUX_CONTAINER=1`; otherwise it selects portable. It saves the selection only in ignored `.sites-runtime/execution-profile.json`. Both profiles copy/configure first, then use the plugin's separate `install-dependencies.mjs` step to measure installation independently. Edit source under `app/` and follow the Sites skill for installation, preview, builds, and publishing.

Whenever reopening or moving a checkout, run `node <plugin-root>/scripts/configure-execution-profile.mjs` before project commands. Profile changes do not alter tracked source or require reinstalling otherwise-valid dependencies; restart an existing preview to use the new selection. Do not commit or upload `.sites-runtime/`.

This starter does not use `wrangler.jsonc`.

`install:ci` runs `npm ci` once against the shared lockfile, disables parent-workspace discovery, and includes required dev/optional dependencies despite production/omit settings. Sharp defaults to prebuilt binaries unless explicitly configured otherwise. Do not overlap installers.

- **Portable:** Preserve host HOME, npm cache, registry, proxy, temporary paths, retry/concurrency settings, and lifecycle-script policy. Use `--prefer-offline --no-audit --no-fund`.
- **Managed Linux:** Use the existing project-local HOME/cache/tmp setup and Linux install lock, tarball preflight, and timeout. Restore the image-seeded npm cache only when its lockfile hash matches; retain network fallback. Builds keep their existing timeout. These helpers are not invoked by the portable profile.

`scripts/sites-env.mjs` preserves the caller's HOME, npm cache, proxy, XDG, and temporary-directory configuration while defaulting Wrangler and Miniflare state to the checkout. If npm reports an unwritable cache, select a writable path with `npm_config_cache` for that install. The `dev` and `start` scripts also keep Wrangler logs inside the checkout. Generated `.sites-runtime/` and `.wrangler/` directories are disposable and ignored by Git.

On portable, `npm run dev` uses `vinext dev` with HMR, starting at port 5173. Vinext records the running server in ignored `.vinext/` state, rejects an ordinary duplicate launch, and recovers stale state after a stopped process; exactly simultaneous starts can race. Pass `--port <port>` or `--hostname <host>` after `npm run dev --` when needed; keep portable previews on loopback.

On managed Linux, use `sites-preview start` only for requested browser QA. The project's dev script runs Vite and accepts the supervisor's `--host 0.0.0.0 --port 4173 --strictPort` arguments. The internal browser uses `http://terminal.local:4173/`; it is not a user-facing URL. The supervisor owns the preview lifecycle. The ignored local profile survives the supervisor's cleared process environment.

The portable profile simulates ChatGPT sign-in only for loopback development requests. Visit `/signin-with-chatgpt?return_to=/` to sign in as `local_seedy` (`seedy@sites.test`, display name `Seedy`) and `/signout-with-chatgpt?return_to=/` to sign out. The development cookie preserves that identity across server restarts. Mock auth is disabled in the managed-linux profile and is not included in production builds; hosted authentication remains dispatch-owned.

The Worker uses `vinext/server/fetch-handler`, including Vinext's config-aware image handling. After building, `npm start` runs that Worker locally through Wrangler on `127.0.0.1`, sharing `.wrangler/state` with dev preview and local D1 migrations; it does not deploy the site or simulate sign-in. Use the URL printed by the server. Pass `npm start -- --port <port>` to select a different built-preview port.

Local previews use Miniflare's placeholder `Request.cf` metadata without a network lookup. Set `CLOUDFLARE_CF_FETCH_ENABLED=true` to opt into fetching preview metadata; this setting does not change hosted request metadata.

Local tool usage metrics are disabled by default. Set `WRANGLER_SEND_METRICS=true` to opt in.

## Included Shape

- edit site code under `app/`
- `app/chatgpt-auth.ts` provides optional dispatch-owned ChatGPT sign-in helpers
- `.openai/hosting.json` declares optional Sites D1 and R2 bindings
- `vite.config.ts` simulates declared bindings for local development
- `db/index.ts` reads the D1 binding from the Cloudflare Worker environment
- `db/schema.ts` starts intentionally empty
- `@cloudflare/workers-types` provides Worker types; `cloudflare-env.d.ts` declares optional `DB`/`BUCKET` bindings—update these declarations if binding names change
- `examples/d1/` contains an optional D1 example surface
- `drizzle.config.ts` supports local migration generation when needed

## Workspace Auth Headers

Signed-in visitors receive both `oai-authenticated-user-id` and `oai-authenticated-user-email`. Private Sites require every visitor to sign in; public Sites may also have anonymous visitors, for whom neither header is present.

The user ID is stable for the same user on the same Site and different across Sites. Use it as the durable user key; use email and name for display or contact purposes.

SIWC-authenticated workspace sites may also receive `oai-authenticated-user-full-name` when the user's SIWC profile has a non-empty `name` claim. The full-name value is percent-encoded UTF-8 and is accompanied by `oai-authenticated-user-full-name-encoding: percent-encoded-utf-8`.

Treat the full name as optional and fall back to email when it is absent:

```tsx
import { headers } from "next/headers";

export default async function Home() {
  const requestHeaders = await headers();
  const userId = requestHeaders.get("oai-authenticated-user-id");
  const email = requestHeaders.get("oai-authenticated-user-email");
  const encodedFullName = requestHeaders.get("oai-authenticated-user-full-name");
  const fullName =
    encodedFullName &&
    requestHeaders.get("oai-authenticated-user-full-name-encoding") ===
      "percent-encoded-utf-8"
      ? decodeURIComponent(encodedFullName)
      : null;

  const displayName = fullName ?? email;
  // ...
}
```

## Optional Dispatch-Owned ChatGPT Sign-In

Import the ready-to-use helpers from `app/chatgpt-auth.ts` when the site needs optional or required ChatGPT sign-in:

- Use `getChatGPTUser()` for optional signed-in UI.
- Use the returned `userId` as the stable user key for user-owned records; do not use email as a durable identifier.
- Use `requireChatGPTUser(returnTo)` for server-rendered pages that should send anonymous visitors through Sign in with ChatGPT.
- In a Server Component, start sign-in with `<a href={chatGPTSignInPath(returnTo)} target="_top">`. The auth helper module is server-only; do not import it into a Client Component.
- Do not use `fetch`, XHR, a client-side router, or a framework link that can prefetch the sign-in route. SIWC must start as a top-level navigation.
- Never request the AuthAPI authorization endpoint directly. The dispatch-owned `/signin-with-chatgpt` route must start the SIWC flow.
- Use `chatGPTSignOutPath(returnTo)` for browser sign-out links or actions.
- Pass a same-origin relative `returnTo` path for the destination after sign-in or sign-out. The helper validates and safely encodes it.
- Mark protected pages with `export const dynamic = "force-dynamic"` because they depend on per-request identity headers.

Dispatch owns `/signin-with-chatgpt`, `/signout-with-chatgpt`, `/callback`, the OAuth cookies, and identity header injection. Do not implement app routes for those reserved paths. Routes that do not import and call the helper remain anonymous-compatible.

SIWC establishes identity only; it does not prove workspace membership. Use the Sites hosting platform's access policy controls for workspace-wide restrictions, or enforce explicit server-side membership or allowlist checks.

Use SIWC for account pages, user-specific dashboards, saved records, and write actions tied to the current ChatGPT user. Leave public content anonymous.

## Local D1 migrations

For a D1-backed local preview, generate SQL with `npm run db:generate`. Build once through the Sites skill's build entrypoint (or `npm run build` for standalone use) to generate `dist/server/wrangler.json`, rebuilding if bindings change. From the project root, apply each pending migration in order:

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_example.sql
```

Replace the filename with the pending migration and `DB` with your D1 binding name if different. Use `.wrangler/state`, not `.wrangler/state/v3`; Wrangler adds the versioned directories. Do not replay migrations already applied locally. This updates only the preview database; publishing applies production migrations separately.

## Diagnostic Commands

- `npm run install:ci`: perform the one locked dependency install
- `npm run dev`: start the Vite/Vinext development server
- `npm run build`: build the deployable Sites artifact
- `npm run start`: preview the built Worker locally with D1/R2 support
- `npm run db:generate`: generate Drizzle migrations after schema changes

When using the Sites plugin, follow its skill instructions for installation, builds, and publishing. These npm commands remain available for standalone use.

The portable build runs Vinext directly without a host `timeout` command. The managed-linux build uses `scripts/build-verified.sh` and its existing `SITES_BUILD_TIMEOUT` setting.

## Learn More

- [vinext Documentation](https://github.com/cloudflare/vinext)
- [Drizzle D1 Guide](https://orm.drizzle.team/docs/get-started/d1-new)

</details>
