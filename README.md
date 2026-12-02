# itsdefnotleon radio

Static site that lists my internet radio stations. Nothing is hardcoded —
the station list is fetched at runtime from
`https://live.itsdefnotleon.qzz.io/api/stations`, and each card polls
`/api/nowplaying/{shortcode}` every 15s for track, artwork and listener count.

## Deploy to GitHub Pages

1. Create a repo and push these files to the root of the default branch:

   ```
   git init
   git add .
   git commit -m "radio site"
   git branch -M main
   git remote add origin git@github.com:<you>/<repo>.git
   git push -u origin main
   ```

2. Repo **Settings → Pages → Build and deployment**:
   - Source: *Deploy from a branch*
   - Branch: `main`, folder: `/ (root)`

3. Live at `https://<you>.github.io/<repo>/`.

`.nojekyll` is included so nothing gets filtered by Jekyll.

## Files

| File | What it does |
|---|---|
| `index.html` | Shell + sticky bottom player |
| `style.css` | Dark theme, CSS vars at the top if you want to re-colour |
| `app.js` | Fetches stations, polls now-playing, drives the `<audio>` element |

## Notes

- Adding or removing a station in AzuraCast changes the site automatically.
  Non-public stations are filtered out.
- Playback picks the default mount, falling back to `listen_url`.
- Requires the AzuraCast instance to send CORS headers (it does by default)
  and HTTPS on the stream URLs, since Pages is HTTPS-only.
