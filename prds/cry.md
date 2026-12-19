# Cry

2026-12-19 21:04 UTC

Add a manual Cry mood to Emote and Edit. All styles get a sad expression. On People, let water gather at the lower lids before drops roll down each cheek at different times. Keep the water attached to the face through turns and zoom. Reduced motion keeps a stationary bead. Clear tears when Cry ends.

Check mood selection, expression, switching, phone fit, eye detail and cheek placement in local Chrome.

## Production release

2026-12-19 21:26 UTC

Publish the nineteenth mood with the Portrait inspector intact. Verify the published files and URLs against a clean build. Exercise the Cry link, both pickers, expression changes, moving and stationary tears, and the cleared state on the live site. Check all nine styles and phone layouts. Keep unrelated proposals local.

## Live verification

2026-12-19 21:31 UTC

[Commit cae73ed](https://github.com/waynesutton/agent-life/commit/cae73edbdfde235da0efab03a3b6965fefb96b57) shipped as Convex static release 35c5d659. All 40 files and 31 entry URLs matched the tested build. The [Cry link](https://secret-bass-765.convex.site/?style=people&mood=cry) and its embed returned the expected pages. The [health check](https://secret-bass-765.convex.site/api/health) passed.

BrowserBear verified Cry in Emote and Edit at 320, 375, 390, 430, 568, 667, 844 and 1280 px. On People, the rendered tears moved down both cheeks, followed head turns, held still under simulated reduced motion, disappeared during tracking and cleared on repeat tap or a mood change. Verified the shared link for [Hana](https://secret-bass-765.convex.site/?style=people&mood=cry#p=AQAlOgAyOScSIkQyRAFMMk0BAgAqMh0eLxMLEgAAAAAAAAAaMgAAAEoYADIyJzJWMgEBHy1AMlI-). All 110 pose and release checks and 54 Party loops passed on the live site. These checks ran in Chrome on a Mac with simulated phone sizes and tracking input.

Before release, the isolated production build passed 576 Emote checks and 235 interface checks. The SDK proposal stayed local.
