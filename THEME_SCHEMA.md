# Moonlit Ink Atlas theme schema

Themes keep `schemaVersion: 1`. Version 2 adds optional keys only. Unknown keys are ignored. Invalid v2 values fall back to defaults and never reject a theme.

Canonical v1 blocks: `palette`, `atmosphere`, `poster`. See the built-in files in `src/builtin-themes/` and imported Pro `theme.json` files.

## Optional v2 fields

```jsonc
{
  "schemaVersion": 1,
  "atmosphere": {
    "v2": {
      "enabled": true,
      "armillary": { "enabled": true, "mansionLabels": true, "directionLabels": true, "plane": "floor" },
      "silverMoon": true,
      "cloudMist": { "enabled": true, "opacity": 0.5 },
      "mountains": { "enabled": true, "layers": 4, "parallax": 1.0, "mistBands": true },
      "nodes": { "tiered": true },
      "links": { "curved": true, "bend": 0.10, "segments": 8 },
      "ripple": { "enabled": true, "span": 0.05 },
      "particles": { "kind": "dust", "density": 0.5 }
    }
  },
  "poster": {
    "sealText": "月映",
    "sealColor": "#5F788C",
    "v2": {
      "mounting": "stele-rubbing",
      "colophonCalendar": "both",
      "sealFollowsCreditToggle": true
    }
  }
}
```

`poster.v2.mounting` may be `handscroll-geshui`, `celadon-crackle`, `stele-rubbing`, or `v1`.

`poster.sealColor` values near vermilion / bright red fall back to `#4F6570`. Seals and the `Moonlit Ink Atlas` credit are drawn only when poster export `includeCredit` is true (off by default).

### Defaults when `atmosphere.v2` is absent

- Built-in `free-moonlit-ink`: armillary, silver moon, cloud mist, tiered nodes, curved links, ripple, dust particles.
- Built-in `free-xuan-paper`: ink mountains, tiered nodes, curved links, ripple, light mist particles.
- Imported v1 themes: `enabled: false` (v1 rendering) and mounting `"v1"`.
