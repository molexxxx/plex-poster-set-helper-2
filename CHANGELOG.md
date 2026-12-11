# Changelog

Release notes for Plex Poster Set Helper 2. The Build & Release workflow reads the
section whose heading matches the pushed tag and uses it as the GitHub release body,
so keep each version under its own `## What's new in vX.Y.Z` heading.

## What's new in v2.19.1

### MediUX works again after its move to mediux.io
MediUX moved from mediux.pro to mediux.io, and the old address stopped serving set pages: every MediUX search, linked set, and creator sync came back empty, with an HTTP 403 in the log. The app now reads MediUX through its new public API instead of loading its web pages.

- The sets panel, the Creators view, scheduled jobs, and Manual Import show the same sets as before, with posters, season posters, title cards, backdrops, download counts, and creator avatars.
- Links at the old mediux.pro address keep working. On start, the app moves saved schedule links and linked sets to mediux.io and loads applied-art thumbnails from MediUX's new image host. Art applied before the move still shows as applied, and jobs that only apply new artwork don't apply it again.
- A title's MediUX sets load in a second or two, where the old pages could take most of a minute for a title nobody had opened lately.
- Creator catalogs read much faster and use far less memory: about a minute and a half for a creator with nearly 1,900 sets, down from 5 to 8 minutes. Checking a creator for new sets takes a handful of small requests. Each followed creator's catalog is read again once, because the cached copy points at MediUX's old image host.
- A creator's sets now match your library by TMDB ID instead of by title and year.
- Links in MediUX's new forms work wherever the old ones did: creator links (`/users/name`) in the Creators follow box, the command palette, and scheduled jobs, and set, boxset, and title pages everywhere else. A collection page (`/collections/123`) can now be linked to a title too.
- If MediUX limits requests, the app waits the time MediUX asks for, and a creator catalog read that stops resumes where it left off.
- MediUX no longer needs the hidden browser. It is still used for ThePosterDB pages that need one.

## What's new in v2.19.0

### Sync a creator's movies, TV shows, or collections only
A scheduled job can now leave some kinds of title alone, so one creator can handle your TV shows while another handles your movies, even when both publish art for both.

- **Applies to**, in a job's **How it applies** and in the creator sync dialog, picks any of **Movies**, **TV shows**, and **Collections**. Every kind stays on until you turn one off, so existing jobs keep working as before.
- A job never applies art to a kind it leaves out. Art whose kind the set already shows, like a TV show set, a season poster, or collection art, is skipped without looking it up in Plex; a movie poster and a show's main poster look alike, so those are checked against the Plex title they match.
- The job's detail page shows the choice next to its artwork types.

## What's new in v2.18.0

### Shared data across computers
Running the app on more than one computer against the same Plex server no longer means each one keeps its own record. **Settings → Advanced → Shared data** keeps the library data in a folder they all reach, such as a OneDrive, Dropbox, Google Drive, or Syncthing folder.

- It covers the applied-art history behind the art filter, the Applied badges, and **Reset Posters**, plus linked sets, title mappings, and followed and hidden creators.
- The first computer to choose the folder copies its data there. Each one after it merges its own data in, so nothing is lost on either side. **Stop sharing** copies the folder's data back to that computer.
- Sign-in, the server address, schedules, and other settings stay on each computer, so two computers never run the same schedule.
- The data is a single file that the sync client copies whole, so let it finish syncing before you switch computers. If the folder can't be reached, the app keeps showing the last copy it read, Settings says so, and changes to that data aren't saved until the folder is back.
- In Docker, mount the synced folder into the container and type its path in Settings.

### ThePosterDB sets that did nothing on Apply
Some ThePosterDB sets showed in the sets panel, but Apply did nothing. The app sorts a set's posters into art for the title you're viewing and art for the set's other titles by name, and three kinds of names slipped through:

- A Plex title with a year or country after it, like **Inside Man (2022)**, never matched the site's plain **Inside Man**, so that show's ThePosterDB sets wouldn't apply.
- A number spelled out on one site and written as digits on the other, like **The Fantastic Four: First Steps** and **The Fantastic 4: First Steps**. These match now, so the movie finds its ThePosterDB sets on its own, with no link needed.
- A poster or set you linked to a title the site names differently. A linked poster, or a linked set that covers a single title, now applies to the title you linked it to.

### Apply says why when there is nothing to apply
When a set has nothing for the title you're viewing or the other titles in your library, or only art of types you've turned off, the set card now says so instead of ignoring the click.

### Updated runtime
- The app runs on Electron 45.6.0, which updates its built-in Chromium to 156.0.8078.114 and Node.js to 24.23.0, and fixes a renderer crash and Node.js timers stopping after a page reload.
- Playwright 1.65.2 updates the libraries it bundles that had security advisories. The hidden browser that reads MediUX and ThePosterDB stays on Chromium 159, so nothing is downloaded.

### Security fixes
- The Docker image's web server moves to @fastify/static 11.0.0, which refuses to serve dotfiles such as `.env` by default, and to @fastify/rate-limit 11.3.0. Its glob dependency moves to 14.0.7, which closes an advisory on unbounded brace expansion in ignore patterns.
- The tools that build the installers move to tar 8.1.0, cross-spawn 7.1.2, and minimatch 11.0.10, closing every open advisory against them. These run only while the app is built, never in the app or the Docker image.
- The MediUX page reader now recognizes a script end tag written with a space or attributes, such as `</script >`, which closes a CodeQL code scanning alert.

### Under the hood
The build and test tools moved to Vite 8.4.1, @vitejs/plugin-react 6.3.1, Vitest 5.1.2, eslint 10.16, typescript-eslint 8.74, concurrently 10.1, and Prettier 3.10.2, and the interface libraries to TanStack Query 5.108.4, lenis 1.3.30, and lucide-react 1.87.

## What's new in v2.17.6

### Updated browser engines
- The app runs on Electron 45.4.1, which updates its built-in Chromium to 156.0.8078.100 with fixes backported from Chromium, V8, ANGLE, FFmpeg, and PDFium.
- The hidden browser that reads MediUX and ThePosterDB moves to Chromium 159 (Playwright 1.65.1). The installers and the Docker image ship it, so nothing is downloaded, and the first start after updating checks once that it runs.

### Web server security releases
The Docker image's web server takes the fastify 5.12.8 and @fastify/static 10.1.12 security releases. Neither advisory affected this app: one needs a request timeout the server does not set, and the other needs directory listings, which it does not serve.

### Under the hood
- The Manual Import, Bulk Files, Reset Posters, log viewer, and first-run setup screens were split into smaller components and hooks, with no change in how they look or behave. New tests cover the helpers pulled out of them.
- The interface libraries moved to framer-motion 14.14, lucide-react 1.76, and zustand 5.1, and the build tools to Vite 8.3.8, @vitejs/plugin-react 6.3, typescript-eslint 8.73, concurrently 10.0.7, and Prettier 3.10.1.

## What's new in v2.17.5

### Franchise titles no longer time out on MediUX
v2.17.4 gave each collection set's own page a minute and a second try. A franchise title can list 20 or more collection sets (the first Harry Potter movie lists 20), and those pages are read four at a time, so on pages MediUX had not built lately a search could run past its 3-minute limit and show no MediUX sets at all.

- A search now stops reading collection sets two minutes after it started. A set it has not read by then shows as the title's page lists it, the way a set whose read failed showed before v2.17.4. Reads already under way finish in the background, so MediUX has those pages ready next time.
- Plex collection panels stop scanning member movies at the same point.
- Scraping a boxset in **Manual Import** still waits for every set.

### Under the hood
The schedule helpers and the Plex service were split into smaller files with no change in behavior.

## What's new in v2.17.4

### Collection sets get the longer MediUX wait
v2.17.3 gave MediUX title pages a minute and a second try but missed one more page that collection sets need. A collection set, like "Toy Story Collection", is read again from its own page to learn which poster belongs to which movie. That read still gave up after 25 seconds, and since those pages are rarely ready on MediUX's side it often did, so the set's posters could not be matched to the right movies.

- That read now gets the same minute and second try.
- A first try that times out and then succeeds no longer leaves an "HTTP fetch failed" warning in the log. Only a page that still cannot be read is logged as a warning.

## What's new in v2.17.3

### MediUX searches stop failing and hanging
MediUX takes 20 to 40 seconds to build the page for a title nobody has opened in a while. The app gave up after 25 seconds, logged "MediUX HTTP fetch failed: The operation was aborted due to timeout", and then loaded the page again in a hidden browser, which is slower still. Those titles showed no MediUX sets, and when the hidden browser got stuck, the sets panel stayed on "Still searching" for good.

- The app now waits up to a minute for a MediUX page and asks once more when there is no answer. MediUX keeps the page it built, so the second try is usually quick.
- A title MediUX has no sets for no longer gets a second load in the hidden browser.
- When MediUX is still searching after 10 seconds, the sets panel says it can take up to a minute for a title it has not served lately.
- If MediUX never answers, the panel says so and suggests **Refresh** instead of searching on.
- Scraping a MediUX link in **Manual Import**, or linking one to a title, gets the same longer wait and second try.
- A creator's catalog finishes sooner: the empty pages past its end no longer load again in the hidden browser.

### ThePosterDB results show sooner
ThePosterDB sets no longer wait on uploader avatars. A slow profile page used to hold back the whole list. Now the sets show at most 2 seconds after they are found, and an avatar that was still loading shows the next time the title's sets are loaded.

### Both sites
- A site search gives up after 3 minutes, so the sets panel no longer stays on "Still searching".
- Opening a title again while its search is still running joins that search instead of starting a second one.
- Starting the hidden browser, opening and closing its pages, and reading MediUX pages in it now have time limits.
- Errors read plainly, such as "the page did not load within 45 seconds", instead of including the hidden browser's internal log.

### Under the hood
The MediUX and ThePosterDB scrapers were split into smaller files with no change in behavior.

## What's new in v2.17.2

### Security: the Docker web UI requires your Plex account
The web UI's sign-in did not keep anyone out. Once you had signed in, any browser that could open the page got in without signing in, could read the Plex token the app stores, and could sign the app out of Plex. Anyone who could reach the port could also start a sign-in with their own Plex account and take the app over. The desktop app is not affected.

- Every browser now signs in to Plex itself, and only the Plex account the app is linked to gets in. Any other account is turned away and nothing changes.
- The Plex token stays on the server. The browser never receives it, and sign-in updates no longer carry it.
- **Sign out** in **Settings → Plex → Account** unlinks the account and signs every browser out. Canceling a sign-in only abandons that browser's attempt.
- A browser stays signed in for 30 days after its last visit, across container restarts.
- Starting a sign-in twice no longer leaves sign-in stuck until a restart, in the web UI or the desktop app.

**After updating,** each browser signs in once with your Plex account. Your Plex link, server, schedules, and history are untouched.

**If port 3939 was ever reachable from outside your home network,** through port forwarding or a reverse proxy, treat the token as exposed. Plex tokens don't expire, so this update cannot cancel one that was already copied. Update first and sign in once, so the app records which account owns it. Then remove **Plex Poster Set Helper 2** under **Authorized Devices** in your Plex account settings and sign in again. If you also use the desktop app and can't tell the entries apart, removing both is fine; the desktop app will ask you to sign in again.

### Fixes
- **Run later** on the job the Scheduler shows when it opens keeps that job in view. The detail pane used to switch to whichever job had moved to the top.

### Under the hood
The Library, Creators, Settings, and Scheduler screens were reorganized into smaller components with no change in behavior.

## What's new in v2.17.1

### Servers with more than one address
After signing in, the app could fail to reach a Plex server that every other device streams from fine, and say only "fetch failed". Plex lists every network address a server has, and the app took the first local one without checking it. On a TrueNAS server the first one listed belonged to its internal container network, which no other computer can reach. Thanks to @diabWH3 for the report and screenshots (#78).

- Sign-in now tries every address Plex lists for your server at the same time and keeps the best one that answers: an address on your own network first, then remote access, then Plex's relay. When a router blocks plex.direct names, the same address over plain http is tried as well.
- An address you entered yourself is kept as long as it answers, and an address that never answered is no longer saved.
- When the saved address stops answering, the app looks your server up again at launch and before a scheduled run, and switches to an address that works. An install already stuck on a bad address fixes itself after this update.
- Connection errors name the cause, such as "the connection timed out" or "the connection was refused", instead of "fetch failed". When sign-in cannot reach your server, **Settings → Plex → Server** says why under the address field.

### Docker: posters load through the app
The web UI now loads Plex posters through the app rather than straight from your Plex server, so your browser no longer needs a route to the address the container uses. Posters also show when you open the web UI from outside your network or through an HTTPS reverse proxy, and the Plex token no longer appears in image links.

### Other changes
- When the sets panel applies every artwork type while Settings picks fewer, the **Schedule** tooltip says "every artwork type" instead of listing all three.

## What's new in v2.17.0

### Pick artwork types per schedule
A schedule can now apply some artwork types and skip others: posters and backdrops for a show, for example, but not its title cards when the cards in a set are wrong. Thanks to @sandman4sure for the request (#76).

- **Artwork types** sits under **How it applies** when you edit a job. A job starts with the types picked in Settings and follows any change made there. Pick different types and the job keeps its own; **Use Settings** puts it back.
- The job details show which types a job applies and whether they come from Settings or were picked for that job.
- The creator sync dialog has the same choice. **Schedule** on a set in the Library Browser carries over the sets panel's types when they differ from Settings, and the button's tooltip names them.

### The same choice everywhere art is applied
**Settings → Artwork → MediUX asset types** is now **Artwork types**. It is the starting choice for every place that applies art, and each place can change it while you work:

- **Library Browser:** the Posters, Backdrops, and Title cards chips in the sets panel, as before, now announced as toggles to screen readers.
- **Creators:** **Types to apply** in an open set picks what that set's **Apply set** and the Apply buttons on the poster wall use. It used to follow Settings only.
- **Manual Import:** **Scrape URLs** and **Bulk Files** have the same toggles. Scrape URLs now reads every type and shows only the ones picked, so changing them needs no rescrape, and each row says how many files are hidden.

### Fixes
- Applying one title card or backdrop from the Creators file tabs did nothing when that type was off in Settings. A file you pick applies now.
- Scheduled jobs and Manual Import applied every ThePosterDB file regardless of the Settings types. They now apply the same types as MediUX links.

## What's new in v2.16.1

### Log actions say what happened
**Copy diagnostics**, **Save a copy**, **Clear logs**, and **Load earlier lines** reported their result only to screen readers, so clicking them looked like nothing happened. They now show a notice at the bottom of the logs that you can dismiss: green when done, red when something failed.

Copy diagnostics shows its notice in amber with a reminder to read the text before posting it publicly. Tokens and API keys are blanked, but error lines can still include your Plex server address and folder paths.

In Settings, **Save a copy** now shows "Saved" when it finishes, and a failed save or clear shows its reason under **Log files**.

## What's new in v2.16.0

### Logs that survive a restart
The log drawer used to show only the last 600 lines from the current launch. Quitting, an update restart, or a container restart emptied it, and a long overnight run did not fit even without one. The files on disk rotated by size, so nobody could tell how many days they held, and nothing in the app read them.

- Logs are saved one file per day and kept for **14 days** by default. **Settings → Advanced → Logs and cached data** offers 1, 3, 7, 14, 30, or 90 days and shows how far back they go and how much space they use. They never grow past 100 MB in all; the oldest day goes first.
- The drawer reads that history, with a heading for each day, a divider where each launch begins, and **Load earlier lines** at the top. It still follows new lines while you're at the bottom.
- Every line used to appear twice in the drawer, the second copy without a time. Each line now shows once.
- Plex tokens and API keys in URLs are blanked before anything is written.

### Finding and sharing what went wrong
- **All**, **Warnings and errors**, and **Errors** replace the seven level buttons, and a search field (Ctrl+F while the logs have focus) finds text in any line.
- Lines can be selected and copied. **Copy** copies the lines shown, and **Copy diagnostics** copies the app version, runtime, and the newest warnings and errors for a bug report.
- **Save a copy** on desktop and **Download logs** in Docker save the logs as a text file.
- Upload lines name the title ("Upload to "Severance (2022)" failed") instead of a Plex ID.
- **Clear logs** asks first and removes every log file, not only the newest.

### A full Logs page and a log window
- The expand button in the drawer, or **Open the Logs page** in the command palette, opens a full-height view with a day picker.
- **Open in new window** puts the logs in a window of their own on desktop, which reopens where you left it, or in a new browser tab in Docker.
- The drawer is easier to read and use: higher-contrast text, plain level names (JOB for scheduled runs, DETAIL for site reads), a height capped at 60% of the window and saved per browser, resizing from the keyboard, Escape to close, and no motion when reduced motion is on.

### Copy buttons in the Docker web page
Copy buttons in the Docker web page did nothing when it was opened over plain HTTP, which is the usual setup: the sign-in link, the commands in the update dialog, the setup command, and the browser path. They now copy.

## What's new in v2.15.1

### Anime list updates in Settings
Anime in HAMA libraries is matched through the Fribb anime-lists dataset, which maps AniDB IDs to TMDB. The app read its copy once per session and fetched a new one only if that copy was over a week old at the time, so a Docker container or an app left in the tray kept an old list indefinitely, and a stale copy held up the first anime match until the new one downloaded.

- **Settings → Artwork → Title matching** shows when the list was downloaded and how many titles it maps (about 16,000), with **Update now** to fetch the newest list at any time.
- The desktop app and the Docker server now update a downloaded list once a week, the same pace it is published. **Update the anime list automatically** turns this off.
- Matching keeps using the current copy while an update downloads. If an update fails, the current copy stays in use and Settings says why.
- The list is still downloaded only the first time a HAMA title needs it, so servers without anime never fetch it.

### Buttons that did nothing in Docker
In the Docker web page, actions that send no data to the server were rejected before they reached the app: deleting a scheduled job, deleting a bulk file in Manual Import, canceling a Manual Import run, **Sign out**, **Clear logs**, **Clear cached data**, and **Clean Bundles** on the Reset Posters page. They now work.

### Smaller fixes
- Menus size to their longest item, so **Re-read the whole catalog…** on the Creators page no longer wraps onto two lines inside a one-line row.

## What's new in v2.15.0

### Creators, rebuilt around the art
A creator's catalog is now a wall of posters, one per title, instead of a list of wide cards with small thumbnails. When a creator has several sets for one title, they show as small swatches under its poster; pick one and the poster and Apply follow it. Apply sits on the art itself, shown on hover or keyboard focus, with the title's state on the poster: Applied, Other set applied, Other art, or dimmed when the title isn't in your library. Clicking a poster opens a shelf under its row with the picked set large, every set the creator has for that title by name (such as Dolby, IMAX, or Teaser), and the set's posters, title cards, and backdrops grouped by type. The Posters, Backdrops, and Title cards tabs use the same tiles, with season and episode labels.

- A filter for **In my library**, **Not in library**, or **All** starts on your library, so a 1,900-set catalog opens on the 1,020 sets for titles you have.
- The header names the creator with one status line: sets, library matches, whether it's synced, and when the catalog was last checked, with **Check now** beside it.
- Choosing sets to sync is a **Select** mode instead of a checkbox on every card.
- The creator list works from the keyboard, ThePosterDB follows sit in their own group (they still open on ThePosterDB), and unfollowing moved off the invisible trash button.
- Your tab, page, search, and filter for each creator stay put while you visit other pages, and the Library Browser reopens on the view you left it on.

### Syncing a creator is a choice you can see
**Sync all** used to save a weekly job in one click, and its first run applied every matched set, about 700 titles for one large creator, over art you had picked from other creators. **Set up sync…** now opens a dialog that sets when it runs, whether it starts from **new uploads from today on** (nothing in your library changes now) or applies **everything now**, and **Only fill gaps**, with the number of titles it would touch stated before anything is saved. Opening it again on a synced creator edits that job.

When a title has several sets, a creator sync used to apply them newest first, so the oldest set ended up on top. They now apply oldest to newest, and the newest set wins. The Scheduler shows where each creator sync starts.

### Creator catalogs load in an instant
Opening a creator sent the whole cached catalog every time, about 5.5 MB for a 1,900-set creator, and over HTTP in Docker. A revisit now paints at once from the window's own copy and asks only whether anything changed, which costs nothing when it hasn't. Checks for new uploads send only the new or changed sets. Searching a creator no longer runs up to twenty lookups against Plex and MediUX per query when the catalog is already complete; that search now runs only for catalogs MediUX cuts short.

**Refresh** used to delete the cached catalog and crawl every page again, about eight minutes for a large creator, behind loading placeholders. **Check for new sets** keeps the cards on screen. A full re-read moved into the menu behind a confirmation, runs beside the cached catalog, and swaps in only when it finishes; if it fails, the cached catalog stays. A first crawl that is cut short by quitting the app, or by a page that fails to load, now resumes from where it stopped instead of starting over.

### A new Scheduler
The Scheduler is a job list in run order beside the selected job, which shows its schedule and pause switch, next run, the last result with any error written out, its links, how it applies, and its recent runs.

- **Stop** ends a running job between posters and keeps what it already applied; a job waiting in the queue can be taken out, and queued jobs show their place in line.
- Jobs that had problems on their last run are named in a notice that selects them, and deleting a job asks first.
- Times read like the rest of the app ("Every Sunday at 3:00 AM"), and run summaries group thousands.
- The job editor keeps keyboard focus inside, returns it to the button that opened it, and asks before discarding unsaved changes.
- With no jobs yet, the page explains what a job does and offers three ways to start: sync a creator, schedule a set, or paste links.

### Settings, rebuilt
Settings was nine stacked full-width cards, with labels about 1,400 pixels from their controls on a wide window. It is now a section list (Plex, Artwork, App, Advanced) beside rows that pair each label with its control. Every on and off choice is a switch named after its row.

- **Sign out** (was Disconnect) and **Clear cached data** ask first, and signing out keeps your library exclusions.
- **Schedule and Sync timing** under Artwork sets the schedule a new job gets from Schedule or Sync.
- The browser engine is one status row under Advanced, Launch at login joins App, and "Max Workers" became **Sets fetched at once**.
- Dropdown menus in Settings are no longer cut off by their row.

### Manual Import and Title Mappings move to Legacy tools
The Library Browser, the Scheduler, and Linked sets now cover most of what these two pages did, so they leave the navigation by default. **Settings → App → Legacy tools** brings them back and explains each page. They stay in the navigation for anyone with saved title mappings or a bulk file with links in it, and the command palette still finds them.

### Title Mappings work again
Saved title mappings had not been used for matching since the app moved to Electron, even though the page said they fix failed matches. Manual Import, scheduled jobs, and creator syncs now use them. A poster's TMDB ID match comes first, and a mapping applies only when the poster's year agrees with the mapped title, so mapping "The Office (US)" to "The Office" never pulls in sets for the 2001 UK series. Writing a year on the poster-site side, as in "The Office (2005)", maps one title per release.

### A cleaner window
- The title bar spells out the app's name with the 2 as an amber mark and names the page you're on.
- The floating dock is smaller and neater, and shows each button's name on keyboard focus too.
- The glowing gradient behind every page is now a solid background, and sliders, progress bars, and the sets panel's resize grip use flat colors.
- Hint and description text is brighter (at least 4.5:1 contrast), switches, checkboxes, and sliders show a focus ring from the keyboard, and the full-size image viewer works as a proper dialog.

### Lighter on your computer
The floating dock and the status pills on Creators posters drew a blur over scrolling grids, which was redrawn on every scroll frame; they use solid fills now. The window keeps at most three creators' catalogs for instant revisits, about 6 MB each for the largest catalogs. Electron's built-in spellchecker is off, so its dictionaries are never loaded.

### Security and dependencies
- Scraper requests are limited to theposterdb.com and mediux.pro pages, rebuilt from encoded path segments, so a crafted link in Manual Import, a linked set, or a job can't reach another address. In the Docker web UI that would have been a server-side request forgery.
- Electron 45.2.3, @fastify/static 10.1.10, and plex-oauth 2.2.1, plus updates to the build tools. joi and minimatch move past their published advisories, and `npm audit` reports no vulnerabilities.

## What's new in v2.14.0

### Quieter when idle, quicker between pages
The glow behind the window was redrawn on every refresh of the display, even with nothing happening, which kept about 15% of a processor core busy on a 165 Hz screen. It is now drawn once and looks the same, and the app does no work at all while it sits idle. Switching pages no longer waits for the previous page to slide away first: the new page shows at once, in a few milliseconds instead of about a quarter of a second.

### Smooth scrolling in the Library Browser
Scrolling the title grid and the sets panel with a mouse wheel now glides instead of stepping. It turns off when the system asks for less motion (**Animation effects** in Windows' Visual effects settings), and the Docker web UI keeps the browser's own scrolling.

### Your Plex account shows right after sign-in
After approving the Plex sign-in, Settings could fall back to the sign-in prompt while the status bar said Connected, and the account only appeared after leaving Settings and coming back. It now shows as soon as Plex confirms the sign-in.

### Applying a set leaves the sets panel in place
When an apply finished, the Current Plex Art strip at the top of the sets panel emptied into a loading row and rebuilt, shifting the list beneath it. It now stays where it is and swaps in the new art as it loads.

## What's new in v2.13.0

### Collection sets apply to the movie you opened
Opening a movie whose set also covers other films, such as a ThePosterDB set with Enchanted, Disenchanted, and an Enchanted collection poster, and pressing Apply could report "Applied 0" and change nothing. The card only counted the other movies you own toward what it would apply, so when you had none of them it left out the movie you were looking at, and the one poster left, the collection poster, had no Plex collection to go to. The movie you opened now always gets its poster, under a new **Apply to this title** option, and the card still offers every movie you own when you have more of the set. When Plex has no collection matching the set's collection poster, the **Apply collection poster** option is grayed out with a note saying so, and anything skipped during an apply is named in the result. (#68)

### Open sets and posters on their site
Each set card has a new button at the end of its actions that opens the set on MediUX or ThePosterDB. In the expanded preview, hovering a poster shows a button that opens it too: ThePosterDB posters open their own page, and MediUX posters open their set, since MediUX has no page per poster. On touch screens the buttons always show. (#69)

### Navigation that fits small screens
On a 1366x768 screen the floating dock sat on top of the sets panel and over whatever scrolled beneath it. On small windows, under 800 pixels tall or 1100 wide as measured after display scaling, such as a 1366x768 laptop or a 1080p screen at 150%, the dock now moves into the status bar, between the connection status and the version, where it takes its own space and covers nothing. Larger windows, including a 1080p laptop at 125%, keep the floating dock as before, and it now moves to the space left of the sets panel while the panel is open instead of covering it. To choose for yourself, **Settings → General → Navigation Dock** offers **Automatic** (the default), **Floating** to keep the floating dock everywhere, and **Status bar** to dock it everywhere. (#70)

Thanks to @diabWH3 for reporting all three.

## What's new in v2.12.0

### Plex artwork shows again
The Library Browser showed a letter placeholder for every title, and an empty Current Plex Art strip, when the Plex server is reached over plain HTTP, which is how sign-in connects to a server on the same network. The page's image rule only allowed secure addresses, so every Plex thumbnail was refused before it loaded. Plex artwork now loads over either kind of address. (#65)

### One poster per slot, and a pick when a set offers several
A set can carry several posters for the same place in Plex: a franchise set with collection art for the main series and its spin-off, or two variants of a movie poster. Applying such a set uploaded all of them in turn, and whichever came last stayed. One poster is now applied per slot: from a collection, the one named after that collection; otherwise the first. When a set offers a choice, the expanded preview marks the one that will be applied, and a click on another poster's check mark picks it instead. Applying from a movie or show sends each collection poster to the collection it names, so a franchise set fills both collections rather than piling onto one. (#66)

### Link a set to a title
When neither site finds a title, or finds the wrong thing, the new link button in the sets panel takes a MediUX or ThePosterDB link and attaches its sets to the title: a set, a poster (its set is used), or the title's own page on either site to take every set listed there. Linked sets list first, stay visible when their creator is hidden, carry a Linked badge, and are remembered until unlinked. The posters are classified against the title the same way the sites' own results are, so collection art and member movies land where they belong. (#67)

### ThePosterDB duplicates no longer hide a title's sets
ThePosterDB holds several entries for many titles, collections above all, and lists the newest first. The browse took the first one, which for "Marvel Cinematic Universe" was an empty duplicate, and reported no sets while the original entry held two pages of them. Every same-titled entry is now read and their sets merged, with the fullest entry as the title's page. An entry with no posters is also no longer sent to the headless browser as though it had failed to load. (#67)

Thanks to @diabWH3 for reporting all three.

## What's new in v2.11.1

### Title and link parsing fix
Some of the checks that read titles and job links slowed down sharply on input with very long runs of spaces or slashes. A single oversized job link sent to the Docker web page could keep the server busy for minutes. Titles from Plex, MediUX, and ThePosterDB and every job link are now read in one pass, so no input can stall the app this way. Matching results are unchanged.

### Issue forms
Issues are open on GitHub with short forms for bug reports, poster and matching problems, and feature ideas. Each asks for what's needed to help, such as the app version, how the app is installed, and the set link.

## What's new in v2.11.0

### Most downloaded sets first
The Library Browser's set list sorted every set alphabetically by uploader, which buried the most popular art. Sets are now listed most downloaded first. MediUX sets are ranked by their download counts, which now show on each card ("376 downloads"); ThePosterDB publishes no counts, so its sets keep the site's own downloads order. With **All** selected the two sites alternate rank by rank: MediUX's most downloaded set, then ThePosterDB's, then each site's second, and so on. The **MediUX** and **ThePosterDB** chips give a straight ranking for one site. Followed creators still come first and hidden creators still stay out of the list. MediUX collection pages carry no counts, so collection sets keep the alphabetical order.

### Larger set previews
Set previews in the panel are larger at every panel width (96 to 168 pixels wide, up from 56 to 104). The expanded "Preview N posters" thumbnails grow to match, and MediUX previews load at a higher resolution so they stay sharp on high-DPI screens.

### Security and dependency updates
Electron 44.9.3 brings the mitigation for the compromised eMudhra intermediate certificates. follow-redirects, used by Plex sign-in, no longer exposes credential headers on a cross-origin redirect, and the advisories in fastify, undici, fast-uri and ip-address, which the web UI server and the scrapers depend on, are patched. npm audit now reports no vulnerabilities. The app no longer ships electron-store, which it stopped using when settings moved to a plain JSON file. Playwright 1.64.1, fastify 5.12.7, electron-updater 6.8.12, React 19.3.1, Vite 8.3.5 and ESLint 10.13 are current.

Thanks to @Healzangels for the download-ranked set list and the larger previews.

## What's new in v2.10.0

### ThePosterDB sets in the Library Browser
The Library Browser now searches **ThePosterDB** alongside MediUX. Open any movie, show, or collection and both sites' sets appear in the same list, each card tagged with where it came from, and **All / MediUX / ThePosterDB** chips narrow the list to one site whenever both have something. Apply, Schedule, the Applied/Downloaded badges and the Reset page work the same for either source; scheduling a ThePosterDB set creates a quick-sync job for its `theposterdb.com/set/...` link. MediUX results appear as soon as they arrive while ThePosterDB is still being searched, and a title with more ThePosterDB sets than the panel reads gets a link to continue on the site.

ThePosterDB has no public ID search, so titles are matched by name and year. That has a useful side effect: titles Plex stores without a TMDB ID, where the panel previously showed only a "No TMDB match" message, now still get ThePosterDB sets, with a note explaining why MediUX is missing. The match walks several pages of search results and insists on the year, so an older film whose name was reused is found rather than mistaken for the remake, and titles with their own parenthetical, non-Latin names, and country suffixes such as "The Office (US)" resolve too.

Thumbnails on ThePosterDB pages are also read from the page's real artwork instead of falling back to the full-size image for every preview, and ThePosterDB uploaders show their avatar.

### Follow and hide creators from any set
Every set card in the Library Browser now has a **star** and an **eye** next to the uploader. The star follows them (their sets come first and are highlighted, as before), and now works for **ThePosterDB** creators too. The eye hides them: their sets drop out of every title's list, with a "N sets from hidden creators · Show" line to bring them back for that title. A creator is followed or hidden, never both, and the same name on MediUX and ThePosterDB counts as two different people. The **Creators** tab lists ThePosterDB follows, keeps hidden creators under a new **Hidden** heading where they can be unhidden, gains a **Hide** button in its header, and its follow box accepts a ThePosterDB profile link as well as a MediUX one.

### Dependency updates
Playwright 1.64, framer-motion 14.1, ESLint 10.12, TanStack Query 5.104.2, lucide-react 1.56 and @fastify/rate-limit 11.2.1 are current. The remaining npm audit entries all sit in electron-builder's packaging chain (sprintf-js through @electron/get 3), have no patched release yet, and are not part of the shipped app.

Thanks to @SteffenGivard for the ThePosterDB browsing and the follow and hide creator work.

## What's new in v2.9.2

### Applied art is recorded again in the web UI
In the Docker and web UI, applying a set from the Library Browser wrote the whole applied-poster history back through the web API. Once a couple of creators had been synced, that history grew past the API's size limit, the write was refused, and the failure was silent: the cards landed in Plex but the show still counted as having no art, so the Applied badge never appeared and the "No art applied" filter kept listing it. New records are now sent on their own and merged in the app itself, which is far smaller and also means a scheduled run and a manual apply can no longer overwrite each other's records. If a history write ever fails, the set's result now says so instead of staying quiet. Shows you applied by hand while this was broken need one more apply to get their record.

## What's new in v2.9.1

### Large sets no longer look stalled
A running job showed only which set it was on and how far through the catalog it was, so a big set, such as a full run of title cards for a long series, sat on the same line for minutes and looked frozen. The job card now also counts through the artwork in the current set, for example "Star Trek: The Next Generation (1987) · 412 of 1,876 · art 57 of 178".

## What's new in v2.9.0

### Clear cached data from Settings
Creator catalogs, series statuses, and the library listings behind the grid filters are cached so they load instantly, and a stale cache can look exactly like a bug. **Settings → General → Cached Data** now has a **Clear cached data** button that drops all three; the next use reads everything fresh (a large creator takes a few minutes to re-read). Your settings, applied-poster history, logs, and the bundled browser are not touched.

## What's new in v2.8.2

### The title fix now reaches cached creators
Creator catalogs are cached on disk with the show names parsed at crawl time, and a resync only re-reads sets that are new or changed. So after v2.8.1, a creator you had already synced kept the old, wrong names for their title-card-only sets, and those sets still came back "not in the library". The cache now carries a version; one written by an older build is discarded, and the next job run or visit to the Creators tab crawls the catalog again (a few minutes for a large creator) with the corrected names.

## What's new in v2.8.1

### Title-card-only sets find their show
A creator set that holds only title cards (no poster) was looked up in Plex by its set name, so "Battlestar Galactica (2004) Title Cards" was searched for word for word and came back "not in the library", in creator jobs and in the Creators tab alike. The show's name and year are now read from any file in the set ("Battlestar Galactica (2004) - S1 E1"), and set names with trailing words such as "Title Cards" or "Set" are parsed correctly too.

### Plex titles that carry a year
Plex often names a series with its first-aired year to tell namesakes apart, as in "Battlestar Galactica (2003)" or "Doctor Who (2005)". Those now count as exact title matches, with the year in the title considered alongside the item's own, instead of falling through to the fuzzy pass.

## What's new in v2.8.0

### Continuing or ended
The Library Browser's TV tabs gain a status filter: **Continuing** for series that are running, renewed, or in production, and **Ended** for ones that finished or were canceled. Use it with the art filter to find the ongoing shows that still need a schedule, and to skip ended shows that won't be getting new art. The verdict comes from TMDB when a key is set in Settings, looked up once per show and cached (continuing shows are re-checked weekly, ended ones every three months); without a key, a show counts as continuing when an episode aired in the last year.

### Much faster art filters
Filtering the grid used to read the whole library from Plex with every field, for each filter change and again every half minute. It now reads a light listing (no cast, genres, images, or summaries) and keeps it for five minutes, the "applied" filters read only the titles with history instead of the whole library, sorting and search run locally, and only the page on screen is read in full. Switching filters, sorts, or search terms on a filtered grid is now immediate.

## What's new in v2.7.1

### Sets land on the right entry in a crowded franchise
When a set's title and year didn't both line up exactly with a Plex entry, the matcher took the closest title within a year either side, so in a library holding the Battlestar Galactica miniseries (2003) next to the series "Battlestar Galactica (2003)" (2004), a set for the series could land on the miniseries. Its cards were then dropped one by one because the miniseries has no such seasons, and the run reported no problem. A candidate from the set's own year now wins unless its title is clearly the worse fit.

### Every reason a poster was not applied is now visible
A run's details list the titles whose matched Plex entry has no such season or episode (the sign of a lookalike match) and, for fill-gaps jobs, the titles left to other art. The run summary counts both, and the log records which Plex entry each title matched, with its year and library.

## What's new in v2.7.0

### Filter the Library Browser by applied artwork
A new dropdown next to the sort control narrows the grid to the titles you want to work on: **No art applied** to find what still needs sets, **Art applied**, **Applied, not scheduled** for titles whose art no job keeps updated (so you can schedule them or leave them, as with ended shows), or **Applied from @creator** for any creator whose art is on record. The filter works in each library tab and in the all-libraries search.

## What's new in v2.6.0

### Creator syncs read the whole catalog
A **Sync all** job for a creator only read the first page of their MediUX catalog, about 12 sets, so most of a prolific creator's shows were never applied even though the job reported success. Creator jobs now read every set, through the same cache the Creators view uses: the first run crawls the full catalog once, and later runs only fetch the pages that carry new or updated sets. A page that fails to load now counts as an error instead of looking like the end of the catalog, which also stops the Creators view from showing a short list on a slow connection.

### Jobs run one at a time
Jobs no longer run at the same time. When several are due together they run in the order shown on the Scheduler page, and the arrows on each card set that order. A job that is waiting shows as **Queued**, and **Run now** puts a job ahead of anything waiting. When two creators cover the same show, the job that runs later applies last.

### Only fill gaps
A new option for a backup creator. A job with **Only fill gaps** leaves any poster, season, or episode that other art already covers, whether from another job or something you applied by hand, and adds only what is missing. Put your main creator first in the list and give the backup this option. Art applied before this release does not record which episodes it filled, so it counts as covering the whole show.

### See what a run is doing and what it did
While a job runs, its card shows where it is: reading a creator's sets with a running count, or the show it is applying and how far through the catalog it is. Each run now records which titles got artwork, which failed, and which are not in your library. Open a job's recent runs and click a run to see the lists.

### Applied badges for creator syncs
Artwork applied by a creator sync is now recorded against its MediUX set, so the Library Browser shows the **Applied** and **Downloaded** badges for it, the same as a manual apply.

## What's new in v2.5.0

### Scheduling works over plain HTTP
Opening the Docker or unRAID web UI by its LAN address (for example `http://192.168.1.50:3939`) made **New Job**, the **Schedule** button on a set, and **Sync all weekly** silently do nothing, because browsers hide an API the scheduler relied on unless the page is served over HTTPS. Scheduling now works from any address.

### Smarter scheduled runs
- **Only new artwork:** each run now skips posters already applied to an item, so repeat syncs stop re-uploading the same images and Plex no longer piles up duplicate copies. Existing jobs switch to this behavior too; turn off **Only apply new artwork** on a job to re-apply the full set every run.
- Runs reconnect to Plex when the connection dropped (for example, when the container started before Plex) and say so clearly when they can't.
- A run that couldn't read any of its URLs is now reported as failed instead of succeeding with nothing applied, and a run with some failures shows as partly failed.
- The same job never runs twice at once, and jobs cut off by a shutdown are marked as interrupted instead of showing as running forever.

### A clearer Scheduler page
- Pick hourly, daily, weekly on any mix of days, monthly, or a custom cron expression, with a live preview of the next three runs. When the server runs in a different time zone than your browser, which is common in Docker, the editor says so.
- Each job shows its status, next and last run, and what the last run did, such as "3 posters applied · 118 already applied". Open **Recent runs** to see the last 10.
- URLs and schedules are checked as you type, duplicate URLs are removed, and errors explain what to fix. **Save & run** saves and starts a job in one step, Ctrl+Enter saves, and deleting asks for confirmation.
- **Run now** returns right away, and progress shows on the job card.

### Quick sync from the Library Browser
- **Schedule** on a set and **Sync all** on a creator share one default schedule, which you can change under **Scheduler → Quick sync**.
- Clicking again never creates duplicate jobs. A creator's selected sets are grouped into one job, and syncing all of a creator replaces their individual sets.
- **Scheduled** tags open the job in the Scheduler, and failures show right on the set.

### Security fix for the web UI
The web and Docker API accepted configuration changes without signing in, so any device that could reach the web UI could change settings, including the Plex server address, which could expose your Plex token. Changing configuration now requires a signed-in session.

### Under the hood
Electron 44.7, Vite 8.3.4, Vitest 5, typescript-eslint 8.71, and the rest of the development toolchain are updated. axios moves to 1.20.0, and shell-quote and http-cache-semantics are patched for the advisories published against them.

## What's new in v2.4.1

### Linux AppImage starts in sandboxed launchers again
The v2.4.0 AppImage stored its folders with owner-only permissions. Launching it normally was unaffected, but launchers that mount the image with the kernel's own driver, such as firejail, could not reach the app and stopped with "Permission denied". The release build now unpacks and repacks the image with its permissions intact and refuses to publish an AppImage that any user could not open.

### AppImage catalog listing
The AppStream file now uses the name the AppImage catalog reads, so the catalog page shows the app's summary, description, and a screenshot of the Library Browser.

### Under the hood
The browser executable check now handles Windows-style paths on every platform, and CI runs the unit tests on every push. undici is updated to 7.30.0 and brace-expansion to 1.1.21, 2.1.7, and 5.0.12, clearing the denial-of-service advisories published against both.

## What's new in v2.4.0

### Chromium ships with the app
First-run setup no longer downloads a browser. The Chromium headless shell that powers scraping is now bundled inside the Windows installer, the Linux AppImage and deb, and the Docker image, so a fresh install only runs a quick launch check and opens straight away. Existing installs pick up the bundled copy automatically.

### Setup that recovers instead of hanging
For the cases where a download is still needed, such as reinstalling from Settings, the installer was rebuilt from the ground up. It retries with backoff, watches for stalled downloads and stops them instead of waiting forever, detects system proxies, checks free disk space and folder permissions up front, and never treats a half-extracted browser as installed. When something does go wrong, the setup screen says what happened and how to fix it: no internet, a blocked download, a full disk, antivirus interference, or, on Linux, the exact package command for any missing system libraries. You can also switch to Google Chrome, Microsoft Edge, Brave, or Chromium if one is already installed, or point the app at any Chromium-based executable, from either the setup screen or **Settings → Browser Engine**.

### Linux AppImage improvements
The AppImage now uses the current static AppImage runtime, so it starts on stock Ubuntu 22.04 and 24.04 without installing libfuse2. It carries update information and ships with a companion .zsync file, so AppImageUpdate and compatible tools can update it in place, and it includes AppStream metadata for software centers and the AppImage catalog. The file is now named Plex-Poster-Set-Helper-2-<version>-x86_64.AppImage.

### Web mode hardening
The web and Docker API now rate limits requests per client, with a much smaller budget on the browser install and verification endpoints, and it only lets a client switch the scraping browser to one the server itself detected. Browsing for any other executable is a desktop-only action through the native file picker, and every stored browser path is re-validated before use.

### Dependency updates
Electron 44, Playwright 1.63, Fastify 5.12.5, React 19.3, Vite 8.3, and the rest of the toolchain are current, which clears every open security advisory.

## What's new in v2.3.0

### Collection posters apply correctly from the Collections tab
Browsing a Plex collection and applying a set that only carried a single collection-level poster used to do nothing - the poster was silently dropped and Apply no-oped. Those posters now apply to the collection, the **Apply collection poster** checkbox shows up for them, and its default scope enables it. The MediUX scraper also no longer mistakes a lone collection poster whose title includes a year (like "TRON (1982)") for a per-movie poster when the set has no other movies to route to.

### Smoother Library Browser side panel
Switching between titles in the Library Browser no longer jerks the panel around. Instead of sliding the old panel out while the new one slides in over it, the panel now stays put and its title and contents crossfade to the newly selected item. Clicking a poster card also keeps that card in view after the panel opens, rather than letting the grid reflow shift it off screen.

Thanks to @SanchoBlaze for the collection-poster fixes.

## What's new in v2.2.9

### Settings layout polish
The **General** and **Application** settings use a tighter, more modern layout: each option's control now sits compact and aligned on the right instead of stretching into an oversized full-width button, and the helper text gets the full row width so it no longer crams into a few narrow lines. The helper text was also tuned to be easier to read.

### Pagination polish
The pinned page controls on the **Reset Posters** and **Creators** views now blend flush with the background. The bottom fade behind them spans edge to edge instead of showing a boxed-in strip with a gap around it.

## What's new in v2.2.8

### Smoother pagination
The paginated lists in the **Reset Posters** page and the **Creators** browser are cleaner to navigate. Changing pages now snaps the list back to the top and the rows just appear, instead of the old row-by-row slide-in animation. The page controls now sit pinned at the bottom, flanking the floating dock, while the list scrolls cleanly underneath both, so the pager is always in reach without hiding your content.

### Readable Settings hints
The small helper text under each Settings field (like the TMDB API key note) was too dark and too small to read comfortably. It's now a lighter, slightly larger style.

## What's new in v2.2.7

### Cleaner Current Plex Art
The **Current Plex Art** strip no longer floods with unrelated posters. If a movie belonged to a large or smart collection - the kind Kometa builds, like "Trending Movies", "Top Pirated Movies", or "Metacritic Must See" - the strip used to pull in every member of those collections, burying the movie's own art under dozens of unrelated titles. It now shows only genuine franchise collections (Toy Story, Harry Potter) with their sibling movies and skips those organizational buckets entirely.

### Smoother Library Browser
Resizing, opening, and closing the Sets panel no longer shuffles and squishes the library thumbnails. The grid now snaps cleanly to its new width in one step instead of reflowing every frame, dragging the panel edge tracks the cursor without stutter, and the last poster column keeps a proper gap from the panel instead of tucking underneath it.

### Paginated Reset Posters
The **Reset Posters** list is now paginated (20 rows at a time) instead of rendering your entire applied-poster history at once, so large histories stay fast and smooth. This also fixes a bug where a long list would squish every row down to an unreadable sliver instead of scrolling.

## What's new in v2.2.6

### Fixed applying MediUX sets to movies and shows in the Library Browser
Applying a MediUX set to a movie or show from the Library Browser failed silently. The Apply button now correctly uploads the set's posters, backdrops, and title cards to the selected title. Collections were unaffected.

### Faster creator browsing with real pagination
Opening a MediUX creator no longer blocks on a full catalog crawl before showing anything. Sets now stream in as they are found, and the browser is **paginated** - only one page renders at a time, so even creators with thousands of sets stay fast and responsive instead of choking on one endless list. The crawl runs in the background, so you can switch creators or leave the Library Browser and come back to find it further along.

Creators are now **cached on disk** between launches: reopening one you've viewed before shows instantly with no loading spinner, and instead of re-scraping the whole catalog the app does a quick incremental check that only fetches genuinely new sets and stops as soon as it reaches ones you already have. Loading also no longer floods the log.

Thanks to @elliswalker for the crawl all creators and pagination work.

### Sort your library
The Library Browser grid has a new sort control: order any library (or your collections) by **Recently Added**, **Title**, **Release Year**, or **Last Played**, with a button to flip between ascending and descending. Your choice is remembered.

## What's new in v2.2.5

### Show or hide collections
A new **Collections** toggle under Settings → Libraries lets you hide Plex collections from the Library Browser (the Collections tab and collection results in search), the same way you include or exclude a library. It's on by default.

### Clearer in-app Docker update guide
The "Update your container" dialog is now organized into tabs by method (unraid, Docker Compose, run script) and opens to the one that best matches your system, showing the run-script command for your OS. The Docker guide documents the Compose update path too.

### Security hardening
An internal CodeQL pass: least-privilege permissions on the CI and release workflows, linear (non-backtracking) parsing of collection titles, and hostname-based URL matching in the scraper.

## What's new in v2.2.4

### Faster collection art in the Library Browser
Finding MediUX sets for a Plex collection is noticeably quicker. The member TMDB lookups and the per-set metadata fetches now run in parallel instead of one after another, and sets that were already scanned aren't re-fetched on the fallback passes.

### Browse current Plex art in a lightbox
The **Current Plex Art** strip is now clickable. Open any poster, season, or collection image full-screen and arrow through them with the same lightbox used elsewhere in the Library Browser.

### Docker: web UI only
The legacy headless scheduler container has been removed. The web UI already includes a built-in scheduler and is now the single supported container, so the Compose file, `run.sh` / `run.ps1` launchers, and unraid template are trimmed to match. The image no longer requests a 1 GB shared-memory bump (Chromium runs with `--disable-dev-shm-usage`, so the default is enough). Existing `/config` volumes carry over unchanged.

## What's new in v2.2.3

### Docker now ships the native web UI
The Docker image now builds and serves the native web UI on port `3939` instead of the old KasmVNC desktop. Open `http://<host>:3939` in your browser and sign in with Plex - no VNC client and no separate HTTPS port for clipboard support. The Compose file, `run.sh` / `run.ps1` launchers, and unraid template are all updated to the single 3939 port, and existing `/config` volumes carry over unchanged.

Thanks to @SanchoBlaze for the web UI Docker work.

## What's new in v2.2.2

### Windows desktop startup fixes
Packaged Windows builds no longer crash on launch (`electron-store` was ESM-only and incompatible with the packaged main process). Config now lives in `config.json` under your app data folder, with automatic migration from the old store file.

First-run Chromium setup, window visibility, and tray behaviour are more reliable on Windows. Startup diagnostics are written to `boot.log` in app data (or `%TEMP%\plex-poster-helper-boot.log`).

If the app seems to flash and quit, check Task Manager for leftover **Plex Poster Set Helper 2** processes from a previous run and end them before launching again.

## What's new in v2.2.0

### Plex collection posters
The Library Browser now has a **Collections** tab. Browse your Plex collections, discover matching MediUX sets, and apply a collection poster plus member movie posters in one go. Choose whether to update just the collection art, the child movies, or both.

### Current Plex Art strip
When you select a movie, show, or collection, a **Current Plex Art** row shows what's on Plex right now (poster, background, season art) so you can compare before applying a set.

### Library Browser layout
- Wider, resizable Sets panel (drag the left edge; width is remembered)
- Fluid layout that scales set previews and thumbnails with panel size
- MediUX set lists are cached for 30 minutes with a manual refresh button

### Docker / web mode
The Docker image now serves the app as a native web UI (no VNC desktop). Sign in with Plex to access the app in your browser.

## What's new in v2.1.2

### Anime (HAMA) now matches MediUX automatically
Anime libraries using the **HAMA** agent tag titles with an AniDB ID, which TMDB can't look up directly. The Library Browser would show "No TMDB match" and tell you to add a TMDB key, even when one was already set, and a key wouldn't have helped anyway. The app now converts AniDB IDs to TMDB automatically using the open-source [Fribb/anime-lists](https://github.com/Fribb/anime-lists) dataset (cached locally, downloaded once and refreshed weekly), so HAMA anime resolves and finds its MediUX sets, no TMDB key required. HAMA's IMDb-style IDs are recognized too.

### Clearer "no match" message
When an item genuinely can't be matched, the notice no longer tells you to add a TMDB key you already have. It now only suggests a key when one would actually help, and otherwise explains that the title's ID has no known TMDB mapping.

## What's new in v2.1.1

### Scheduled jobs now show poster previews in Reset Posters
Posters applied by a scheduled job were landing in the Reset Posters list with a blank placeholder instead of a thumbnail. Scheduled runs now record the poster preview (and the exact applied image URLs) just like a manual apply, so those items show their artwork and light up the "in library" markers. Items applied by earlier scheduled runs stay blank until the job runs again.

### Reset All keeps its progress when you leave the page
Starting a **Reset All** and navigating away no longer loses track of what's resetting. The reset now runs above the page, so leaving and coming back shows the live "Resetting… N/M" progress and each item's status, matching what the log already reported. Single resets survive navigation too.

## What's new in v2.1.0

### Reset Posters: free up space on your Plex server
The Reset Posters page can now delete the custom poster and background images this tool uploaded, not just switch the artwork back. Turn on **Delete uploaded images** and a reset also removes those uploaded files from your Plex server, then hit the new **Clean Bundles** button to reclaim the disk space right away instead of waiting on Plex's weekly maintenance.
- Clean Bundles tracks the real task and finishes exactly when Plex does, with no fixed wait.
- It stays available even after you've cleared every tracked poster.

### Reset Posters redesign
- Items now drop off the list on their own once reset, so there's no more hitting Refresh to see what's left.
- Source-colored rows (MediUX / ThePosterDB), larger poster thumbnails, and loading skeletons.
- With delete armed, the page and each row's button clearly warn before anything is removed.

### Sharper collection-set matching (MediUX)
Backdrops and title cards inside a MediUX collection set now route to the exact movie they belong to and match your library by **TMDB id**, recovering that id from the set's poster for the same movie. Fewer collection backdrops landing on the wrong item or going missing.

### Redesigned Browser Engine settings
The Chromium engine card got a fresh look: a little browser-window emblem with a live status light, the detected Chromium **build number**, and one-click **copy** for the executable path.

### Clearer Title Mappings guidance
When a TMDB API key is set, the Title Mappings page now confirms in green that the section is usually unnecessary (your library matches by id) while still letting you add a mapping as a fallback for the rare title that won't match on its own.

### Polish
- Reordered the dock so **Manual Import** sits before **Title Mappings**.
- Small layout fixes on the Library and Scheduler pages.

## What's new in v2.0.24

### Smarter matching for manual scrapes and bulk lists
Pasted MediUX links and saved bulk lists now match your library by **TMDB id** - the same exact matching the Library Browser uses - instead of guessing by title and year. That means fewer "not in library" misses and wrong-title applies, especially for TVDB/IMDb-agent libraries (such as anime via HAMA).

### Collection sets apply to the whole collection by default
Applying a MediUX collection set now spreads across every movie in the collection that's in your library, plus the collection poster, right out of the box. The per-set toggle still lets you narrow it back to just the title you're viewing.

### Redesigned manual import
- A cleaner tabbed header (**Scrape URLs** / **Bulk Files**) with a sliding indicator.
- A themed paste box - the stray white resize grip and chunky native scrollbar are gone.
- Quick **Browse** buttons open ThePosterDB and MediUX in your browser, right where you paste links.

### In-app Docker update guide
Docker and unraid builds can't self-update, and the container has no desktop to open a link on. The update notice now opens an in-app guide with copy-ready **pull, rebuild, restart** commands for unraid, Windows, Mac/Linux, and Compose.

### Now on unraid Community Applications
Install it straight from the unraid **Apps** tab - search _Plex Poster Helper_. It pulls the prebuilt Docker Hub image and gives you a WebUI button, no commands needed.

## What's new in v2.0.23

### Redesigned navigation: bottom dock
The left sidebar is gone, replaced by a floating dock at the bottom of the window. Navigation stays out of the way, pages get the full width, and the whole layout feels cleaner and more focused.

### Instant search (Ctrl/Cmd+F)
A new command palette puts everything a keystroke away. Press **Ctrl+F** (**Cmd+F** on macOS) from anywhere to:
- Jump straight to any page or Settings section
- Find a movie or show across all your libraries and open its MediUX sets
- Open a MediUX creator
No more hunting through menus.

### Smarter TMDB ID matching (optional API key)
Library matching now prefers exact TMDB IDs instead of guessing by title and year. Add a free TMDB v3 API key in **Settings** and the tool will:
- Match titles by ID, fixing most matching and title-mapping issues automatically
- Resolve TVDB/IMDb-agent libraries (such as anime via HAMA) to the correct TMDB entries

The key is optional. Without it, matching falls back to title and year as before.
