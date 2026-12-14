# Storyboard Table

A freeform storyboard canvas: scenes, songs, sketches and connectable story marks on a zoomable grid or textured board. Log in with a username and password, keep your boards in Supabase, and share a link where anyone can comment as a user or a guest.

Static site (no build step). Hosts for free on GitHub Pages.

## Structure

```
index.html          desktop editor (phones are auto-sent to mobile.html; add ?desktop to stay)
mobile.html         touch viewer + commenter (pinch zoom, tap to comment)
projects.html       your projects: open, rename, duplicate, export, delete, import
css/app.css         all styles
js/config.js        your Supabase URL + anon key  <-- edit this
js/consts.js        backgrounds, colors, helpers
js/supa.js          Supabase client, auth, stories, comments
js/auth.js          login / create account dialog
js/comments.js      comments panel
js/io.js            export / import (.storyboard.json, validated on import)
js/mobile.js        mobile board
js/projects.js      projects page
js/app.js           the editor (canvas, cards, marks, drawing, undo, saving)
supabase/schema.sql database tables + security rules
supabase/migration_comment_notes.sql  run once if you already have a database
```

## Setup

1. **Create a Supabase project** at supabase.com.
2. **Run the schema:** SQL Editor > New query > paste `supabase/schema.sql` > Run.
3. **Turn off email confirmation:** Authentication > Providers > Email > disable *Confirm email*. (Usernames are stored as fake emails, so there is no inbox to confirm.)
4. **Add your keys:** Project Settings > API. Copy the Project URL and the `anon` public key into `js/config.js`. Never use the `service_role` key.
5. **Try it locally:** modules need a web server, not `file://`.
   `python3 -m http.server 8000` then open http://localhost:8000
6. **Publish on GitHub:**
   ```
   git init && git add . && git commit -m "Storyboard Table"
   git branch -M main
   git remote add origin https://github.com/YOU/storyboard.git
   git push -u origin main
   ```
   Then on GitHub: Settings > Pages > Deploy from branch > `main` / root.

## Upgrading an existing database

Run `supabase/migration_comment_notes.sql` once (adds the columns that pin comments to the board or a card).

## Sharing and comments

Comments are small yellow notes. Click/tap an object or empty spot, write, Post. Notes stuck to a scene or marker move with it. First-time visitors get an “invited to comment” popup.

Export/Import: Export downloads a `.storyboard.json` (comments are not included). Import is in the editor and on the projects page and always creates new projects.

(Original notes follow.)

Open a story, click **Share**, tick *Anyone with the link can view and comment*, and copy the link (`?v=<story id>`). Visitors get a read-only board plus a Comments panel. Logged-in users comment under their username; guests type a name and are labelled "(guest)". You can delete any comment on your stories.

## Things to know

- **No password reset.** There is no real email. A forgotten password can only be reset by you in the Supabase dashboard (Authentication > Users).
- **Sign-up says email invalid?** Change `EMAIL_DOMAIN` in `js/config.js` to a domain you own.
- **Drawings are stored inside the story row** as image data. A board with many sketches gets heavy. Moving images to Supabase Storage is the upgrade path.
- **Two devices at once:** last save wins.
- **Guest spam:** anyone with a public link can post. Turn sharing off, or delete comments. For heavier protection add CAPTCHA or an Edge Function rate limit.
